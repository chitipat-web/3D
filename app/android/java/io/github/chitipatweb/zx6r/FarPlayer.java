package io.github.chitipatweb.zx6r;

import android.app.Activity;
import android.content.res.AssetManager;
import android.opengl.EGL14;
import android.opengl.EGLConfig;
import android.opengl.EGLContext;
import android.opengl.EGLDisplay;
import android.opengl.EGLSurface;
import android.graphics.PixelFormat;
import android.opengl.GLES30;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Process;
import android.util.Log;
import android.view.Choreographer;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.IntBuffer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Draws the game with OpenGL ES, under a page that is seen through. The page
 * (src/far.js) writes down what is to be drawn, and this plays it: what each word
 * says stands there, at SAY. The iPhone has one of its own
 * (../../../../../../ios/ZX6R/FarPlayer.swift), and both are told the same.
 */
final class FarPlayer implements SurfaceHolder.Callback, Choreographer.FrameCallback {
    /** It cannot go on; nothing: the card has begun anew, and so does the page. */
    interface Trouble { void is(String why); }
    /** Asks the page for the picture that will be seen then (ms); done once it is through with it. */
    interface Call { void beat(double seen, Runnable done); }

    private static final String TAG = "far";
    private static final int AHEAD = 2; // pictures under way at the same time
    private static final int TIME_ELAPSED = 0x88BF, DISJOINT = 0x8FBB;

    final SurfaceView glass;
    private final AssetManager assets;
    private final File kept; // programs as the card has them, so that the next start is quicker
    private final Trouble trouble;
    private final HandlerThread thread = new HandlerThread("far", Process.THREAD_PRIORITY_DISPLAY);
    private final Handler gl;
    private final Handler ui;

    FarPlayer(Activity a, String version, Trouble trouble) {
        this.trouble = trouble;
        assets = a.getAssets();
        kept = new File(a.getCacheDir(), "programs-" + version);
        ui = new Handler(a.getMainLooper());
        glass = new SurfaceView(a);
        glass.getHolder().setFormat(PixelFormat.RGBX_8888); // nothing is behind it
        glass.getHolder().addCallback(this);
        thread.start();
        gl = new Handler(thread.getLooper());
        gl.post(() -> {
            try {
                begin();
            } catch (RuntimeException e) {
                fail(e);
            }
        });
    }

    // ---- shared by several threads
    private final AtomicInteger drawing = new AtomicInteger(); // pieces on their way through here
    private final Object lock = new Object();
    private long since = System.nanoTime(), own, card;
    private int beats, shown, late, cards;
    private volatile String bad;

    private static final class Lost extends IllegalStateException { }

    private void fail(Throwable e) {
        if (e instanceof Lost) {
            if (bad != null) return;
            bad = "การ์ดจอเริ่มใหม่";
            ui.post(() -> trouble.is(null));
            return;
        }
        Log.e(TAG, "it does not draw", e);
        fail(e.getMessage() == null ? e.toString() : e.getMessage());
    }

    private void fail(String why) {
        if (bad != null) return;
        bad = why.length() > 400 ? why.substring(0, 400) : why;
        Log.e(TAG, "BAD far: " + why);
        ui.post(() -> trouble.is(bad));
    }

    /** Since it was last asked for: seconds, beats of the screen, pictures, nothing, those that were late; ms a picture: the card, this app. */
    String count() {
        synchronized (lock) {
            long now = System.nanoTime();
            String all = "[" + (now - since) / 1e9 + "," + beats + "," + shown + ",0," + late + "," + card / 1e6 / Math.max(1, cards) + "," + own / 1e6 / Math.max(1, shown) + "]";
            since = now;
            own = card = 0;
            beats = shown = late = cards = 0;
            return all;
        }
    }

    // ---- the beat of the screen, on the app's own thread
    private Call call;
    private boolean quick, resting, beating;
    private int asked; // pictures the page is at
    private int skip, turns;
    private float rate = 60;

    void start(Call call) {
        this.call = call;
        beat();
    }

    /** as many pictures a second as the screen shows, or 60 */
    void pace(boolean quick) { this.quick = quick; }

    void rest(boolean on) {
        resting = on;
        if (!on) asked = 0;
        beat();
    }

    private void beat() {
        if (beating || resting || call == null) return;
        beating = true;
        Choreographer.getInstance().postFrameCallback(this);
    }

    @Override
    public void doFrame(long at) {
        beating = false;
        if (resting || call == null) return;
        beat();
        if (turns++ % 60 == 0 && glass.getDisplay() != null) rate = Math.max(30, glass.getDisplay().getRefreshRate());
        int each = quick ? 1 : Math.max(1, (int) (rate + 5) / 60);
        if (++skip < each) return;
        skip = 0;
        // when the page or the card is behind, the next picture is late, and not all those after it
        boolean go = asked < 2 && asked + drawing.get() < AHEAD + 1;
        synchronized (lock) {
            beats++;
            if (!go) late++;
        }
        if (!go) return;
        asked++;
        call.beat(at / 1e6 + 2000 / rate, () -> asked = Math.max(0, asked - 1));
    }

    /** The page is gone, and with it all that was drawn for it. */
    void stop() {
        call = null;
        if (bad == null) bad = "ปิดแล้ว";
        glass.getHolder().removeCallback(this);
        gl.post(this::end);
        thread.quitSafely();
    }

    // ---- from the page, in its order
    private static final int MOST = 32 << 20; // bytes that may wait here
    private static final class Piece {
        final byte[] data;
        final int at;
        Piece(byte[] data, int at) { this.data = data; this.at = at; }
    }
    private int next = 1;
    private final Map<Integer, Piece> waiting = new HashMap<>();
    private final Object done = new Object();
    private volatile int through = 1; // as "next", for everyone
    private final AtomicLong load = new AtomicLong();

    /** What the number says it is, from "at" on; what came along with another before is left out. */
    void take(int n, byte[] data, int at) {
        drawing.incrementAndGet();
        load.addAndGet(data.length);
        gl.post(() -> {
            try {
                if (n < next) return;
                waiting.put(n, new Piece(data, at));
                more();
            } finally {
                drawing.decrementAndGet();
                load.addAndGet(-data.length);
                told();
            }
        });
    }

    private void more() {
        for (Piece p; (p = waiting.remove(next)) != null; next++) run(p.data, p.at);
    }

    private void told() {
        synchronized (done) {
            through = next;
            done.notifyAll();
        }
    }

    /** The first number that is not through yet; not before that one is (0: at once), nor with too much waiting here. */
    int through(int n) {
        long end = System.nanoTime() + 30_000_000_000L;
        synchronized (done) {
            try {
                while ((through <= n || load.get() > MOST) && bad == null && System.nanoTime() < end) done.wait(200);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
        return through;
    }

    /**
     * The page waits for the answer. from: the first number that is in it, for one that brings others along;
     * that has to be the next one.
     * What comes back begins with a letter: 0 the answer follows, 1 the number that is missing, 2 what went wrong.
     */
    String read(int n, int from, byte[] data) {
        String[] got = {"2ไม่ตอบ"};
        CountDownLatch ready = new CountDownLatch(1);
        boolean there = gl.post(() -> {
            try {
                if (from != next && bad == null) { // less: meanwhile some of it has come by itself, and must not be drawn twice
                    got[0] = "1" + next;
                    return;
                }
                byte[] answer = run(data, 0);
                next = n + 1;
                more();
                got[0] = bad != null ? "2" + bad : "0" + (answer == null ? "" : new String(answer, StandardCharsets.ISO_8859_1));
            } finally {
                told();
                ready.countDown();
            }
        });
        try {
            if (there) ready.await(300, TimeUnit.SECONDS); // the first time all shaders are made meanwhile
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        return got[0];
    }

    private byte[] run(byte[] data, int at) {
        if (bad != null) return null;
        long t = System.nanoTime();
        waited = 0;
        try {
            return play(data, at);
        } catch (RuntimeException | IOException e) {
            fail(e);
            return null;
        } finally {
            synchronized (lock) { own += System.nanoTime() - t - waited; }
        }
    }

    // ---- the card
    private EGLDisplay display = EGL14.EGL_NO_DISPLAY;
    private EGLContext context = EGL14.EGL_NO_CONTEXT;
    private EGLConfig config;
    private EGLSurface none = EGL14.EGL_NO_SURFACE; // while there is no window
    private EGLSurface window = EGL14.EGL_NO_SURFACE;
    private int step = 256; // between the values of two draws
    private float finest = 1;
    private boolean timed;

    private void begin() {
        display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY);
        int[] v = new int[2];
        if (!EGL14.eglInitialize(display, v, 0, v, 1)) throw new IllegalStateException("EGL ไม่เริ่ม");
        int[] want = {EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8, EGL14.EGL_DEPTH_SIZE, 0,
                EGL14.EGL_RENDERABLE_TYPE, 0x40 /* ES 3 */, EGL14.EGL_SURFACE_TYPE, EGL14.EGL_WINDOW_BIT | EGL14.EGL_PBUFFER_BIT, EGL14.EGL_NONE};
        EGLConfig[] all = new EGLConfig[64];
        int[] n = new int[1];
        if (!EGL14.eglChooseConfig(display, want, 0, all, 0, all.length, n, 0) || n[0] < 1) throw new IllegalStateException("เครื่องนี้ไม่มี OpenGL ES 3");
        config = all[0];
        for (int i = n[0] - 1, least = 1 << 30; i >= 0; i--) { // nothing more than asked for
            int size = 0;
            for (int k : new int[]{EGL14.EGL_BUFFER_SIZE, EGL14.EGL_DEPTH_SIZE, EGL14.EGL_STENCIL_SIZE, EGL14.EGL_SAMPLES}) size += EGL14.eglGetConfigAttrib(display, all[i], k, v, 0) ? v[0] : 99;
            if (size > least) continue;
            least = size;
            config = all[i];
        }
        context = EGL14.eglCreateContext(display, config, EGL14.EGL_NO_CONTEXT, new int[]{EGL14.EGL_CONTEXT_CLIENT_VERSION, 3, EGL14.EGL_NONE}, 0);
        none = EGL14.eglCreatePbufferSurface(display, config, new int[]{EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE}, 0);
        if (context == EGL14.EGL_NO_CONTEXT || !EGL14.eglMakeCurrent(display, none, none, context)) throw new IllegalStateException("เครื่องนี้ไม่มี OpenGL ES 3");
        // the page counts on these, as it does in a browser
        String able = " " + GLES30.glGetString(GLES30.GL_EXTENSIONS) + " ";
        if (!able.contains(" GL_EXT_color_buffer_float ") && !able.contains(" GL_EXT_color_buffer_half_float ")) throw new IllegalStateException("การ์ดจอวาดลงภาพแบบละเอียดไม่ได้");
        if (able.contains(" GL_EXT_disjoint_timer_query ")) {
            GLES30.glGenQueries(clocks.length, clocks, 0);
            GLES30.glBeginQuery(TIME_ELAPSED, clocks[0]);
            GLES30.glEndQuery(TIME_ELAPSED);
            timed = GLES30.glGetError() == 0;
        }
        GLES30.glGetIntegerv(GLES30.GL_UNIFORM_BUFFER_OFFSET_ALIGNMENT, v, 0);
        step = Math.max(16, v[0]);
        if (able.contains(" GL_EXT_texture_filter_anisotropic ")) {
            float[] f = new float[1];
            GLES30.glGetFloatv(0x84FF, f, 0);
            finest = f[0];
        }
        GLES30.glPixelStorei(GLES30.GL_UNPACK_ALIGNMENT, 1);
        GLES30.glPixelStorei(GLES30.GL_PACK_ALIGNMENT, 1);
        for (int i = 0; i < KINDS.length; i++) nothing(i);
        for (int i = 0; i < rooms.length; i++) rooms[i] = room(wide[i] = 1 << 20);
        check("เริ่ม");
        String who = GLES30.glGetString(GLES30.GL_RENDERER) + " " + GLES30.glGetString(GLES30.GL_VERSION);
        Log.i(TAG, "drawn by " + who + (timed ? ", timed" : ""));
        kept.mkdirs();
        File by = new File(kept, "by");
        if (!who.equals(text(by))) { // another version of the card's own software
            File[] old = kept.listFiles();
            if (old != null) for (File f : old) f.delete();
            try (FileOutputStream o = new FileOutputStream(by)) {
                o.write(who.getBytes(StandardCharsets.UTF_8));
            } catch (IOException e) {
                // then not: only slower
            }
        }
    }

    private static String text(File f) {
        try (InputStream i = new FileInputStream(f)) {
            return new String(all(i), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return "";
        }
    }

    private static byte[] all(InputStream i) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream(1 << 15);
        byte[] some = new byte[1 << 14];
        for (int n; (n = i.read(some)) > 0; ) o.write(some, 0, n);
        return o.toByteArray();
    }

    private void end() {
        if (display == EGL14.EGL_NO_DISPLAY) return;
        EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT);
        if (window != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(display, window);
        if (none != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(display, none);
        if (context != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(display, context);
        window = none = EGL14.EGL_NO_SURFACE;
        context = EGL14.EGL_NO_CONTEXT;
    }

    // ---- the window: comes and goes with the app, while what is on the card stays
    @Override public void surfaceCreated(SurfaceHolder h) {
        if (Build.VERSION.SDK_INT >= 30) h.getSurface().setFrameRate(rate, android.view.Surface.FRAME_RATE_COMPATIBILITY_DEFAULT);
        gl.post(() -> {
            if (context == EGL14.EGL_NO_CONTEXT || !h.getSurface().isValid()) return;
            close();
            window = EGL14.eglCreateWindowSurface(display, config, h.getSurface(), new int[]{EGL14.EGL_NONE}, 0);
            if (window == null || window == EGL14.EGL_NO_SURFACE) window = EGL14.EGL_NO_SURFACE;
            else EGL14.eglMakeCurrent(display, window, window, context);
        });
    }

    @Override public void surfaceChanged(SurfaceHolder h, int format, int w, int height) { }

    @Override public void surfaceDestroyed(SurfaceHolder h) { // nothing may be drawn on it after this
        CountDownLatch gone = new CountDownLatch(1);
        if (!gl.post(() -> { close(); gone.countDown(); })) return;
        try {
            gone.await(2, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private void close() {
        if (window == EGL14.EGL_NO_SURFACE) return;
        EGL14.eglMakeCurrent(display, none, none, context);
        EGL14.eglDestroySurface(display, window);
        window = EGL14.EGL_NO_SURFACE;
    }

    // ---- the tape
    private byte[] b;
    private ByteBuffer words;

    private int w(int i) { return words.getInt(i << 2); }
    private float f(int i) { return Float.intBitsToFloat(words.getInt(i << 2)); }
    private ByteBuffer bytes(int from, int n) { return bytes(b, from << 2, n); }

    // Not from the middle of a list of Java's own: up to Android 11 the phone gives back
    // the wrong place in it afterwards, and falls over.
    private ByteBuffer stage = ByteBuffer.allocateDirect(1 << 20);
    private ByteBuffer bytes(byte[] all, int from, int n) {
        if (stage.capacity() < n) stage = ByteBuffer.allocateDirect(n + (n >> 2));
        stage.clear();
        stage.put(all, from, n).flip();
        return stage;
    }

    private byte[] play(byte[] data, int start) throws IOException {
        b = data;
        words = ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN);
        int end = data.length >> 2;
        values(start >> 2, end);
        byte[] answer = null;
        int draws = 0;
        for (int at = start >> 2; at < end; ) {
            int what = b[at << 2] & 255, n = w(at) >>> 8, a = at + 1;
            at = a + n;
            if (at > end) throw new IllegalStateException("ข้อมูลขาดตอน");
            switch (what) {
                case 8: draw(a, draws++); break;
                case 7: case 25: case 26: break; // by "values"
                case 6: maps(a, n); break;
                case 5: shape = w(a); break;
                case 4: pipe(looks.get(w(a))); break;
                case 2: GLES30.glViewport(w(a), w(a + 1), w(a + 2), w(a + 3)); break;
                case 3: GLES30.glScissor(w(a), w(a + 1), w(a + 2), w(a + 3)); break;
                case 9:
                    corners(GLES30.GL_COPY_WRITE_BUFFER, w(a));
                    GLES30.glBufferSubData(GLES30.GL_COPY_WRITE_BUFFER, w(a + 1), w(a + 2), bytes(a + 3, w(a + 2)));
                    break;
                case 1: pass(a); break;
                case 12: wipe(a); break;
                case 10: paint(a, n); break;
                case 11: free(textures.get(w(a))); GLES30.glGenerateMipmap(textures.get(w(a)).kind); break;
                case 13: gone.add(new int[]{w(a), w(a + 1)}); break;
                case 14: answer = glance(a); break;
                case 15:
                    ByteBuffer back = ByteBuffer.allocate(n * 4).order(ByteOrder.LITTLE_ENDIAN);
                    for (int i = 0; i < n; i++) back.putInt(w(a + i) + 1);
                    answer = back.array();
                    break;
                case 0: finish(); break;
                case 20: buffer(a, n); break;
                case 21: texture(a); break;
                case 22: sampler(a); break;
                case 23: store(a); break;
                case 24: target(a); break;
                case 27: shapes.put(w(a), shape(a, n)); break;
                default: throw new IllegalStateException("ไม่รู้จักคำสั่ง " + what);
            }
        }
        b = null;
        words = null;
        return answer;
    }

    // ---- the shaders, and the values they read
    private static final class Program {
        String name;
        int id, vertex, pixel;
        boolean ready, dirty = true;
        int[] block = new int[0];
        int room, place; // where the values are, as they are now
        String[] maps = {};
        int[] kinds = {};
    }
    private final Map<Integer, Program> programs = new HashMap<>();
    private final int[] rooms = new int[AHEAD + 2]; // one after the other, so that none is written that the card still reads
    private final int[] wide = new int[AHEAD + 2];
    private final ArrayList<Integer> small = new ArrayList<>(); // too small for this picture: until its end
    private int room, used;
    private ByteBuffer laid = ByteBuffer.allocateDirect(1 << 18).order(ByteOrder.nativeOrder());
    private int[] places = new int[2048]; // for each draw of this piece: which buffer, where in it

    private static int room(int size) {
        int[] id = new int[1];
        GLES30.glGenBuffers(1, id, 0);
        GLES30.glBindBuffer(GLES30.GL_UNIFORM_BUFFER, id[0]);
        GLES30.glBufferData(GLES30.GL_UNIFORM_BUFFER, size, null, GLES30.GL_DYNAMIC_DRAW);
        return id[0];
    }

    // All the values of a piece go to the card at once, before anything of it is drawn.
    private void values(int from, int end) throws IOException {
        int n = 0, size = 0;
        Program p = null;
        for (int at = from; at < end; ) {
            int what = b[at << 2] & 255, many = w(at) >>> 8, a = at + 1;
            at = a + many;
            if (at > end) throw new IllegalStateException("ข้อมูลขาดตอน");
            switch (what) {
                case 4: {
                    Look l = looks.get(w(a));
                    if (l == null) throw new IllegalStateException("ไม่มีรูปแบบการวาด " + w(a));
                    p = l.program;
                    break;
                }
                case 7: {
                    Program q = programs.get(w(a) >>> 16);
                    int first = w(a) & 65535;
                    if (q == null || first + many - 1 > q.block.length) throw new IllegalStateException("ค่าอยู่นอกที่");
                    for (int i = 1; i < many; i++) q.block[first + i - 1] = w(a + i);
                    q.dirty = true;
                    break;
                }
                case 8: {
                    if (p == null) throw new IllegalStateException("ไม่มีรูปแบบการวาด");
                    if (p.dirty && p.block.length > 0) {
                        int long_ = (p.block.length * 4 + step - 1) / step * step;
                        if (size + long_ > laid.capacity()) {
                            ByteBuffer more = ByteBuffer.allocateDirect(laid.capacity() * 2 + long_).order(ByteOrder.nativeOrder());
                            laid.position(0).limit(size);
                            more.put(laid);
                            laid = more;
                        }
                        laid.clear();
                        laid.position(size);
                        laid.asIntBuffer().put(p.block);
                        p.place = -1 - size; // in this piece; becomes the place in the room below
                        p.dirty = false;
                        fresh.add(p);
                        size += long_;
                    }
                    if (n + 2 > places.length) places = Arrays.copyOf(places, n * 2);
                    places[n++] = p.room;
                    places[n++] = p.place;
                    break;
                }
                case 25: program(a); break;
                case 26: looks.put(w(a), new Look(a, many)); break;
                default:
            }
        }
        if (size == 0) return;
        if (used + size > wide[room]) { // what is drawn already still reads the old one
            small.add(rooms[room]);
            rooms[room] = room(wide[room] = (used + size) * 2);
            used = 0;
        }
        GLES30.glBindBuffer(GLES30.GL_UNIFORM_BUFFER, rooms[room]);
        laid.position(0).limit(size);
        GLES30.glBufferSubData(GLES30.GL_UNIFORM_BUFFER, used, size, laid);
        laid.clear();
        for (int i = 0; i < n; i += 2) if (places[i + 1] < 0) {
            places[i] = rooms[room];
            places[i + 1] = used - 1 - places[i + 1];
        }
        for (Program q : fresh) if (q.place < 0) {
            q.room = rooms[room];
            q.place = used - 1 - q.place;
        }
        fresh.clear();
        used += size;
    }
    private final ArrayList<Program> fresh = new ArrayList<>();

    private void program(int a) throws IOException {
        Program p = new Program();
        p.name = String.format("%08x%08x", w(a + 1), w(a + 2));
        String all;
        try (InputStream i = assets.open("glsl/" + p.name)) {
            all = new String(all(i), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IOException("ไม่มีเชดเดอร์ " + p.name);
        }
        // bytes of the values / name:kind:how many … / corners NUL pixels: tools/build-apk.mjs
        int one = all.indexOf('\n'), two = all.indexOf('\n', one + 1), half = all.indexOf('\0');
        p.block = new int[Integer.parseInt(all.substring(0, one)) / 4];
        ArrayList<String> names = new ArrayList<>();
        ArrayList<Integer> kinds = new ArrayList<>();
        if (two > one + 1) for (String m : all.substring(one + 1, two).split(" ")) {
            String[] x = m.split(":");
            int many = Integer.parseInt(x[2]);
            for (int i = 0; i < Math.max(1, many); i++) {
                names.add(many > 0 ? x[0] + "[" + i + "]" : x[0]);
                kinds.add(Integer.parseInt(x[1]));
            }
        }
        p.maps = names.toArray(new String[0]);
        p.kinds = new int[kinds.size()];
        for (int i = 0; i < p.kinds.length; i++) p.kinds[i] = kinds.get(i);
        p.id = GLES30.glCreateProgram();
        if (!known(p)) {
            GLES30.glProgramParameteri(p.id, GLES30.GL_PROGRAM_BINARY_RETRIEVABLE_HINT, 1);
            p.vertex = half(GLES30.GL_VERTEX_SHADER, all.substring(two + 1, half));
            p.pixel = half(GLES30.GL_FRAGMENT_SHADER, all.substring(half + 1));
            GLES30.glAttachShader(p.id, p.vertex);
            GLES30.glAttachShader(p.id, p.pixel);
            GLES30.glLinkProgram(p.id); // many cards do this on the side: asked for when it is needed
        }
        programs.put(w(a), p);
    }

    private static int half(int kind, String text) {
        int s = GLES30.glCreateShader(kind);
        GLES30.glShaderSource(s, text);
        GLES30.glCompileShader(s);
        return s;
    }

    private boolean known(Program p) {
        File f = new File(kept, p.name);
        if (!f.exists()) return false;
        try (DataInputStream i = new DataInputStream(new FileInputStream(f))) {
            int format = i.readInt();
            byte[] all = all(i);
            GLES30.glProgramBinary(p.id, format, bytes(all, 0, all.length), all.length);
        } catch (IOException e) {
            return false;
        }
        GLES30.glGetError();
        int[] good = new int[1];
        GLES30.glGetProgramiv(p.id, GLES30.GL_LINK_STATUS, good, 0);
        if (good[0] == 0) f.delete();
        return good[0] != 0;
    }

    private void ready(Program p) {
        if (p.ready) return;
        p.ready = true;
        int[] v = new int[1];
        GLES30.glGetProgramiv(p.id, GLES30.GL_LINK_STATUS, v, 0);
        if (v[0] == 0) throw new IllegalStateException(p.name + ": " + GLES30.glGetShaderInfoLog(p.vertex) + GLES30.glGetShaderInfoLog(p.pixel) + GLES30.glGetProgramInfoLog(p.id));
        if (p.vertex != 0) {
            GLES30.glDeleteShader(p.vertex);
            GLES30.glDeleteShader(p.pixel);
            GLES30.glGetProgramiv(p.id, GLES30.GL_PROGRAM_BINARY_LENGTH, v, 0);
            if (v[0] > 0) {
                ByteBuffer all = ByteBuffer.allocateDirect(v[0]);
                int[] n = new int[1], format = new int[1];
                GLES30.glGetProgramBinary(p.id, v[0], n, 0, format, 0, all);
                byte[] some = new byte[n[0]];
                all.get(some);
                File f = new File(kept, p.name + ".new");
                try (DataOutputStream o = new DataOutputStream(new FileOutputStream(f))) {
                    o.writeInt(format[0]);
                    o.write(some);
                    o.close();
                    f.renameTo(new File(kept, p.name));
                } catch (IOException e) {
                    f.delete(); // no room: only slower
                }
            }
        }
        use(p.id);
        if (p.block.length > 0) GLES30.glUniformBlockBinding(p.id, 0, 0);
        for (int i = 0; i < p.maps.length; i++) {
            int at = GLES30.glGetUniformLocation(p.id, p.maps[i]);
            if (at >= 0) GLES30.glUniform1i(at, i);
        }
        check(p.name);
    }

    // ---- how it draws
    private final class Look {
        final Program program;
        final int mode;
        final int[] w;
        final int inputs;

        Look(int a, int n) {
            program = programs.get(w(a + 1));
            if (program == null) throw new IllegalStateException("ไม่มีโปรแกรม " + w(a + 1));
            mode = w(a + 2);
            w = new int[n - 3];
            for (int i = 0; i < w.length; i++) w[i] = FarPlayer.this.w(a + 3 + i);
            String key = Arrays.toString(Arrays.copyOfRange(w, 21, w.length));
            Integer known = sorts.get(key);
            if (known == null) sorts.put(key, known = sorts.size());
            inputs = known;
        }
    }
    private final Map<Integer, Look> looks = new HashMap<>();
    private final Map<String, Integer> sorts = new HashMap<>(); // of corners
    private Look look;
    private int shape = -1;

    // what the card has been told, so that it is not told twice
    private int program = -1, mask = -1, writes = -1, vao = -1, unit = -1, valuesOf = -1, valuesAt = -1;
    private final int[] on = new int[0x10000 >> 4]; // by the number of what is switched: 0 not known, 1 off, 2 on
    private int[] blend = {}, sides = {}, push = {};
    private int depth;
    private final int[] seen = new int[32];

    private void on(int k, boolean yes) {
        int is = yes ? 2 : 1, at = k & 0xfff;
        if (on[at] == is) return;
        on[at] = is;
        if (yes) GLES30.glEnable(k); else GLES30.glDisable(k);
    }
    private void use(int id) {
        if (program != id) GLES30.glUseProgram(program = id);
    }
    private void mask(int m) {
        if (mask != m) GLES30.glColorMask(((mask = m) & 1) != 0, (m & 2) != 0, (m & 4) != 0, (m & 8) != 0);
    }
    private void writes(int yes) {
        if (writes != yes) GLES30.glDepthMask((writes = yes) != 0);
    }

    private void pipe(Look l) {
        if (l == null) throw new IllegalStateException("ไม่มีรูปแบบการวาด");
        if (l == look) return;
        look = l;
        ready(l.program);
        use(l.program.id);
        int[] w = l.w;
        on(GLES30.GL_BLEND, w[0] != 0);
        if (w[0] != 0 && !same(blend, w, 1, 6)) {
            blend = Arrays.copyOfRange(w, 1, 7);
            GLES30.glBlendEquationSeparate(w[1], w[2]);
            GLES30.glBlendFuncSeparate(w[3], w[4], w[5], w[6]);
        }
        mask(w[7]);
        on(GLES30.GL_DEPTH_TEST, w[8] != 0);
        if (depth != w[9]) GLES30.glDepthFunc(depth = w[9]);
        writes(w[10]);
        on(GLES30.GL_CULL_FACE, w[11] != 0);
        if (!same(sides, w, 11, 2)) {
            sides = Arrays.copyOfRange(w, 11, 13);
            if (w[11] != 0) GLES30.glCullFace(w[11]);
            GLES30.glFrontFace(w[12]);
        }
        on(GLES30.GL_POLYGON_OFFSET_FILL, w[13] != 0);
        if (w[13] != 0 && !same(push, w, 14, 2)) {
            push = Arrays.copyOfRange(w, 14, 16);
            GLES30.glPolygonOffset(Float.intBitsToFloat(w[14]), Float.intBitsToFloat(w[15]));
        }
        on(GLES30.GL_SAMPLE_ALPHA_TO_COVERAGE, w[16] != 0);
    }

    private static boolean same(int[] is, int[] w, int from, int n) {
        if (is.length != n) return false;
        for (int i = 0; i < n; i++) if (is[i] != w[from + i]) return false;
        return true;
    }

    private void maps(int a, int n) {
        int[] kinds = look.program.kinds;
        for (int i = 0; i < n && i < kinds.length; i++) {
            Texture t = textures.get(w(a + i));
            int id = t != null && t.kind == kinds[i] ? t.id : blank[slot(kinds[i])];
            if (seen[i] == id) continue;
            seen[i] = id;
            unit(i);
            GLES30.glBindTexture(kinds[i], id);
        }
    }
    private void unit(int i) {
        if (unit != i) GLES30.glActiveTexture(GLES30.GL_TEXTURE0 + (unit = i));
    }

    private void draw(int a, int n) {
        Program p = look.program;
        if (p.block.length > 0) {
            int from = places[n * 2], at = places[n * 2 + 1];
            if (from != valuesOf || at != valuesAt) GLES30.glBindBufferRange(GLES30.GL_UNIFORM_BUFFER, 0, valuesOf = from, valuesAt = at, p.block.length * 4);
        }
        Shape s = shapes.get(shape);
        if (s == null) throw new IllegalStateException("ไม่มีรูปทรง " + shape);
        long key = (long) shape << 32 | look.inputs;
        Integer v = vaos.get(key);
        if (v == null) vaos.put(key, v = arrange(s, look.w));
        if (vao != v) GLES30.glBindVertexArray(vao = v);
        int count = w(a), first = w(a + 1), times = w(a + 2), type = w(a + 3);
        if (type != 0) {
            int at = first * (type == GLES30.GL_UNSIGNED_INT ? 4 : 2);
            if (times == 1) GLES30.glDrawElements(look.mode, count, type, at);
            else GLES30.glDrawElementsInstanced(look.mode, count, type, at, times);
        } else if (times == 1) GLES30.glDrawArrays(look.mode, first, count);
        else GLES30.glDrawArraysInstanced(look.mode, first, count, times);
    }

    // ---- corners
    private static final class Shape { int index; int[] w; }
    private final Map<Integer, Integer> buffers = new HashMap<>();
    private final Map<Integer, Shape> shapes = new HashMap<>();
    private final Map<Long, Integer> vaos = new HashMap<>();

    private int corners(int kind, int id) {
        Integer known = buffers.get(id);
        if (known == null) {
            int[] n = new int[1];
            GLES30.glGenBuffers(1, n, 0);
            buffers.put(id, known = n[0]);
        }
        if (kind == GLES30.GL_ELEMENT_ARRAY_BUFFER && vao != 0) GLES30.glBindVertexArray(vao = 0);
        GLES30.glBindBuffer(kind, known);
        return known;
    }

    private void buffer(int a, int n) {
        int size = w(a + 1), kind = w(a + 2) != 0 ? GLES30.GL_ELEMENT_ARRAY_BUFFER : GLES30.GL_ARRAY_BUFFER;
        corners(kind, w(a));
        GLES30.glBufferData(kind, size, n > 3 ? bytes(a + 3, size) : null, GLES30.GL_STATIC_DRAW);
    }

    private Shape shape(int a, int n) {
        Shape s = new Shape();
        s.index = w(a + 1);
        s.w = new int[n - 2];
        for (int i = 0; i < s.w.length; i++) s.w[i] = w(a + 2 + i);
        for (Long k : new ArrayList<>(vaos.keySet())) if (k >> 32 == w(a)) forget(k); // told anew
        return s;
    }

    private int arrange(Shape s, int[] w) {
        int[] v = new int[1];
        GLES30.glGenVertexArrays(1, v, 0);
        GLES30.glBindVertexArray(vao = v[0]);
        for (int i = 21, k = 0; i + 6 < w.length; i += 7, k += 3) { // place, numbers, type, 0…1, stride, per instance, whole
            Integer from = buffers.get(s.w[k + 1]);
            if (from == null) throw new IllegalStateException("จุดมุมหายไป");
            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, from);
            GLES30.glEnableVertexAttribArray(w[i]);
            if (w[i + 6] != 0) GLES30.glVertexAttribIPointer(w[i], w[i + 1], w[i + 2], w[i + 4], s.w[k + 2]);
            else GLES30.glVertexAttribPointer(w[i], w[i + 1], w[i + 2], w[i + 3] != 0, w[i + 4], s.w[k + 2]);
            GLES30.glVertexAttribDivisor(w[i], w[i + 5]);
        }
        if (s.index != 0) GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, buffers.get(s.index));
        return v[0];
    }

    private void forget(long key) {
        Integer v = vaos.remove(key);
        if (v == null) return;
        if (vao == v) vao = -1;
        GLES30.glDeleteVertexArrays(1, new int[]{v}, 0);
    }

    // ---- pictures
    private static final int[] KINDS = {0xDE1, 0x8513, 0x806F, 0x8C1A};
    private static int slot(int kind) { return kind == 0xDE1 ? 0 : kind == 0x8513 ? 1 : kind == 0x806F ? 2 : 3; }
    private static final class Texture { int id, kind, format; int[] how; }
    private final Map<Integer, Texture> textures = new HashMap<>();
    private final Map<Integer, Integer> stores = new HashMap<>();
    private final int[] blank = new int[4];

    /** how its numbers are handed over: { which, of what kind } */
    private static int[] sort(int format) {
        switch (format) {
            case 0x8058: case 0x8C43: return new int[]{0x1908, 0x1401};
            case 0x881A: return new int[]{0x1908, 0x140B};
            case 0x8814: return new int[]{0x1908, 0x1406};
            case 0x8229: return new int[]{0x1903, 0x1401};
            case 0x822B: return new int[]{0x8227, 0x1401};
            case 0x822D: return new int[]{0x1903, 0x140B};
            case 0x822F: return new int[]{0x8227, 0x140B};
            case 0x822E: return new int[]{0x1903, 0x1406};
            case 0x8230: return new int[]{0x8227, 0x1406};
            default: throw new IllegalStateException("ภาพแบบ " + Integer.toHexString(format));
        }
    }

    // to work on a picture, away from the ones that are looked at
    private void free(Texture t) { free(t.kind, t.id); }
    private void free(int kind, int id) {
        unit(15);
        GLES30.glBindTexture(kind, id);
        seen[15] = -1;
    }

    private void nothing(int i) {
        int[] id = new int[1];
        GLES30.glGenTextures(1, id, 0);
        blank[i] = id[0];
        free(KINDS[i], id[0]);
        ByteBuffer one = ByteBuffer.allocateDirect(4);
        if (i == 0) GLES30.glTexImage2D(KINDS[i], 0, 0x8058, 1, 1, 0, 0x1908, 0x1401, one);
        else if (i == 1) for (int k = 0; k < 6; k++) GLES30.glTexImage2D(0x8515 + k, 0, 0x8058, 1, 1, 0, 0x1908, 0x1401, one);
        else GLES30.glTexImage3D(KINDS[i], 0, 0x8058, 1, 1, 1, 0, 0x1908, 0x1401, one);
        GLES30.glTexParameteri(KINDS[i], GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_NEAREST);
    }

    private void texture(int a) {
        Texture t = textures.get(w(a));
        if (t == null) textures.put(w(a), t = new Texture());
        else GLES30.glDeleteTextures(1, new int[]{t.id}, 0);
        int[] id = new int[1];
        GLES30.glGenTextures(1, id, 0);
        t.id = id[0];
        t.kind = w(a + 1);
        t.format = w(a + 2);
        Arrays.fill(seen, -1); // a number may be given again
        free(t);
        if (t.kind == 0xDE1 || t.kind == 0x8513) GLES30.glTexStorage2D(t.kind, w(a + 6), t.format, w(a + 3), w(a + 4));
        else GLES30.glTexStorage3D(t.kind, w(a + 6), t.format, w(a + 3), w(a + 4), w(a + 5));
        if (t.how != null) sample(t);
        empty(t, t.kind == 0xDE1 ? 1 : w(a + 5));
        remake(w(a));
        check("ภาพ " + w(a + 3) + "x" + w(a + 4) + " " + Integer.toHexString(t.format));
    }

    // A browser begins with nothing in a picture, and the game counts on that (the parts
    // that the light of the surroundings is never drawn to). Here it is whatever was there.
    private void empty(Texture t, int layers) {
        boolean deep = t.format == 0x81A5 || t.format == 0x81A6 || t.format == 0x8CAC;
        int place = deep ? GLES30.GL_DEPTH_ATTACHMENT : GLES30.GL_COLOR_ATTACHMENT0;
        if (wiper == 0) {
            int[] id = new int[1];
            GLES30.glGenFramebuffers(1, id, 0);
            wiper = id[0];
        }
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, wiper);
        on(GLES30.GL_SCISSOR_TEST, false);
        mask(15);
        writes(1);
        look = null;
        GLES30.glClearColor(0, 0, 0, 0);
        GLES30.glClearDepthf(1);
        for (int i = 0; i < layers; i++) {
            if (t.kind == 0xDE1 || t.kind == 0x8513) GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, place, t.kind == 0x8513 ? 0x8515 + i : 0xDE1, t.id, 0);
            else GLES30.glFramebufferTextureLayer(GLES30.GL_FRAMEBUFFER, place, t.id, 0, i);
            if (GLES30.glCheckFramebufferStatus(GLES30.GL_FRAMEBUFFER) == GLES30.GL_FRAMEBUFFER_COMPLETE) GLES30.glClear(deep ? GLES30.GL_DEPTH_BUFFER_BIT : GLES30.GL_COLOR_BUFFER_BIT);
        }
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, place, 0xDE1, 0, 0);
    }
    private int wiper;

    private void sampler(int a) {
        Texture t = textures.get(w(a));
        if (t == null) return;
        t.how = new int[]{w(a + 1), w(a + 2), w(a + 3), w(a + 4), w(a + 5), w(a + 6)};
        free(t);
        sample(t);
    }

    private void sample(Texture t) {
        GLES30.glTexParameteri(t.kind, GLES30.GL_TEXTURE_WRAP_S, t.how[0]);
        GLES30.glTexParameteri(t.kind, GLES30.GL_TEXTURE_WRAP_T, t.how[1]);
        GLES30.glTexParameteri(t.kind, GLES30.GL_TEXTURE_WRAP_R, t.how[2]);
        GLES30.glTexParameteri(t.kind, GLES30.GL_TEXTURE_MIN_FILTER, t.how[3]);
        GLES30.glTexParameteri(t.kind, GLES30.GL_TEXTURE_MAG_FILTER, t.how[4]);
        if (finest > 1) GLES30.glTexParameterf(t.kind, 0x84FE, Math.max(1, Math.min(finest, t.how[5])));
    }

    private void paint(int a, int n) {
        Texture t = textures.get(w(a));
        int level = w(a + 1), layer = w(a + 2), x = w(a + 3), y = w(a + 4), wide = w(a + 5), high = w(a + 6);
        if (t == null || wide <= 0 || high <= 0) return;
        free(t);
        int[] s = sort(t.format);
        ByteBuffer rows = bytes(a + 7, (n - 7) * 4);
        if (t.kind == 0xDE1) GLES30.glTexSubImage2D(0xDE1, level, x, y, wide, high, s[0], s[1], rows);
        else if (t.kind == 0x8513) GLES30.glTexSubImage2D(0x8515 + layer, level, x, y, wide, high, s[0], s[1], rows);
        else GLES30.glTexSubImage3D(t.kind, level, x, y, layer, wide, high, 1, s[0], s[1], rows);
    }

    private void store(int a) {
        int[] id = new int[1];
        Integer old = stores.get(w(a));
        if (old != null) {
            id[0] = old;
            GLES30.glDeleteRenderbuffers(1, id, 0);
        }
        GLES30.glGenRenderbuffers(1, id, 0);
        GLES30.glBindRenderbuffer(GLES30.GL_RENDERBUFFER, id[0]);
        GLES30.glRenderbufferStorageMultisample(GLES30.GL_RENDERBUFFER, w(a + 4), w(a + 1), w(a + 2), w(a + 3));
        stores.put(w(a), id[0]);
        remake(w(a));
        check("ที่วาด " + w(a + 2) + "x" + w(a + 3) + " " + Integer.toHexString(w(a + 1)));
    }

    // ---- where to
    private static final class Target {
        int id, w, h, format;
        boolean deep, coloured;
        int[] of; // what it consists of, as the page says it
    }
    private final Map<Integer, Target> targets = new HashMap<>();
    private Target into; // of the pass that is on
    private int out, put, deepOut;
    private boolean keep, onGlass; // the page wants to have the picture; something of this one is on the screen
    private int sheet, sheetOf, sheetWide, sheetHigh;

    private void target(int a) {
        Target t = new Target();
        t.w = w(a + 9);
        t.h = w(a + 10);
        t.format = w(a + 12);
        if (w(a) == 0) {
            Target was = targets.get(0);
            keep = w(a + 1) != 0;
            t.coloured = true;
            t.format = 0x8058;
            if (keep) t.id = sheet(t.w, t.h);
            else if (was == null || was.w != t.w || was.h != t.h) ui.post(() -> glass.getHolder().setFixedSize(t.w, t.h));
            targets.put(0, t);
            return;
        }
        t.coloured = w(a + 1) != 0;
        t.deep = w(a + 5) != 0;
        t.of = new int[8];
        for (int i = 0; i < 8; i++) t.of[i] = w(a + 1 + i);
        attach(t);
        targets.put(w(a), t);
    }

    private void attach(Target t) {
        int[] id = {t.id};
        if (t.id == 0) GLES30.glGenFramebuffers(1, id, 0);
        t.id = id[0];
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, t.id);
        for (int i = 0; i <= 4; i += 4) {
            int place = i == 0 ? GLES30.GL_COLOR_ATTACHMENT0 : GLES30.GL_DEPTH_ATTACHMENT, kind = t.of[i], which = t.of[i + 1], level = t.of[i + 2], layer = t.of[i + 3];
            if (kind == 2) GLES30.glFramebufferRenderbuffer(GLES30.GL_FRAMEBUFFER, place, GLES30.GL_RENDERBUFFER, stores.get(which));
            if (kind != 1) continue;
            Texture x = textures.get(which);
            if (x.kind == 0xDE1 || x.kind == 0x8513) GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, place, x.kind == 0x8513 ? 0x8515 + layer : 0xDE1, x.id, level);
            else GLES30.glFramebufferTextureLayer(GLES30.GL_FRAMEBUFFER, place, x.id, level, layer);
        }
        if (!t.coloured) {
            GLES30.glDrawBuffers(1, new int[]{GLES30.GL_NONE}, 0);
            GLES30.glReadBuffer(GLES30.GL_NONE);
        }
        int s = GLES30.glCheckFramebufferStatus(GLES30.GL_FRAMEBUFFER);
        if (s != GLES30.GL_FRAMEBUFFER_COMPLETE) throw new IllegalStateException("ที่วาดใช้ไม่ได้ " + Integer.toHexString(s) + " " + t.w + "x" + t.h + " " + Integer.toHexString(t.format));
    }

    private static boolean uses(Target t, int id) { return t.of != null && (t.of[0] != 0 && t.of[1] == id || t.of[4] != 0 && t.of[5] == id); }

    // one of its parts is another now
    private void remake(int id) {
        for (Target t : targets.values()) if (uses(t, id)) attach(t);
    }

    // As long as something is drawn there, a picture that was dropped stays in the memory.
    private void dissolve(int id) {
        for (Iterator<Target> i = targets.values().iterator(); i.hasNext(); ) {
            Target t = i.next();
            if (!uses(t, id)) continue;
            GLES30.glDeleteFramebuffers(1, new int[]{t.id}, 0);
            i.remove();
        }
    }

    // where a picture goes that the page wants to have itself
    private int sheet(int w, int h) {
        if (sheet != 0 && sheetWide == w && sheetHigh == h) return sheet;
        int[] id = new int[1];
        if (sheet == 0) {
            GLES30.glGenFramebuffers(1, id, 0);
            sheet = id[0];
        } else GLES30.glDeleteTextures(1, new int[]{sheetOf}, 0);
        GLES30.glGenTextures(1, id, 0);
        sheetOf = id[0];
        sheetWide = w;
        sheetHigh = h;
        Arrays.fill(seen, -1);
        free(0xDE1, sheetOf);
        GLES30.glTexStorage2D(0xDE1, 1, 0x8058, w, h);
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, sheet);
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, 0xDE1, sheetOf, 0);
        return sheet;
    }

    private void pass(int a) {
        leave();
        clock();
        Target t = targets.get(w(a));
        if (t == null) throw new IllegalStateException("ไม่มีที่วาด " + w(a));
        into = t;
        int colour = w(a + 1), deep = w(a + 4);
        out = w(a + 2);
        put = w(a + 3);
        deepOut = w(a + 5);
        if (w(a) == 0 && !keep) onGlass = true;
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, t.id);
        if (colour == 2 && t.coloured) toss(GLES30.GL_FRAMEBUFFER, t.id == 0 ? GLES30.GL_COLOR : GLES30.GL_COLOR_ATTACHMENT0);
        if (deep == 2 && t.deep) toss(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT);
        int clear = (colour == 1 && t.coloured ? GLES30.GL_COLOR_BUFFER_BIT : 0) | (deep == 1 && t.deep ? GLES30.GL_DEPTH_BUFFER_BIT : 0);
        if (clear != 0) {
            on(GLES30.GL_SCISSOR_TEST, false);
            wipe(a + 6, clear);
        }
        on(GLES30.GL_SCISSOR_TEST, true);
    }

    private void wipe(int a, int what) {
        if ((what & GLES30.GL_COLOR_BUFFER_BIT) != 0) {
            mask(15);
            GLES30.glClearColor(f(a), f(a + 1), f(a + 2), f(a + 3));
        }
        if ((what & GLES30.GL_DEPTH_BUFFER_BIT) != 0) {
            writes(1);
            GLES30.glClearDepthf(f(a + 4));
        }
        GLES30.glClear(what);
        look = null; // the masks are others now
    }

    private void wipe(int a) { // only what the scissors leave
        int m = w(a);
        wipe(a + 1, ((m & 1) != 0 ? GLES30.GL_COLOR_BUFFER_BIT : 0) | ((m & 2) != 0 ? GLES30.GL_DEPTH_BUFFER_BIT : 0));
    }

    private final int[] tossed = new int[1];
    private void toss(int where, int what) {
        tossed[0] = what;
        GLES30.glInvalidateFramebuffer(where, 1, tossed, 0);
    }

    // the end of a pass: what nobody looks at any more need not leave the card's own small memory
    private void leave() {
        Target t = into;
        if (t == null) return;
        into = null;
        if (t.id == 0) return;
        if ((out & 2) != 0) {
            on(GLES30.GL_SCISSOR_TEST, false);
            GLES30.glBindFramebuffer(GLES30.GL_READ_FRAMEBUFFER, t.id);
            GLES30.glBindFramebuffer(GLES30.GL_DRAW_FRAMEBUFFER, targets.get(put).id);
            GLES30.glBlitFramebuffer(0, 0, t.w, t.h, 0, 0, t.w, t.h, GLES30.GL_COLOR_BUFFER_BIT, GLES30.GL_NEAREST);
        }
        int where = (out & 2) != 0 ? GLES30.GL_READ_FRAMEBUFFER : GLES30.GL_FRAMEBUFFER;
        if ((out & 1) == 0 && t.coloured) toss(where, GLES30.GL_COLOR_ATTACHMENT0);
        if (deepOut == 0 && t.deep) toss(where, GLES30.GL_DEPTH_ATTACHMENT);
    }

    // ---- the end of a picture
    private final ArrayList<int[]> gone = new ArrayList<>();
    private long waited;
    private int pictures;

    private void finish() {
        leave();
        clocked();
        if (onGlass) {
            onGlass = false;
            long t = System.nanoTime();
            if (window == EGL14.EGL_NO_SURFACE) GLES30.glFlush();
            else if (!EGL14.eglSwapBuffers(display, window)) {
                int e = EGL14.eglGetError();
                if (e == EGL14.EGL_CONTEXT_LOST) throw new Lost();
                Log.w(TAG, "not shown: " + Integer.toHexString(e)); // the window is on its way out
            }
            waited += System.nanoTime() - t;
            synchronized (lock) { shown++; }
        } else GLES30.glFlush();
        for (int[] g : gone) {
            if (g[0] == 1) {
                Integer id = buffers.remove(g[1]);
                if (id == null) continue;
                for (Long k : new ArrayList<>(vaos.keySet())) {
                    Shape s = shapes.get((int) (k >> 32));
                    boolean of = s == null || s.index == g[1];
                    if (s != null) for (int i = 1; i < s.w.length; i += 3) of |= s.w[i] == g[1];
                    if (of) forget(k);
                }
                GLES30.glDeleteBuffers(1, new int[]{id}, 0);
            } else if (g[0] == 2) {
                Texture x = textures.remove(g[1]);
                if (x == null) continue;
                dissolve(g[1]);
                GLES30.glDeleteTextures(1, new int[]{x.id}, 0);
                Arrays.fill(seen, -1);
            } else {
                Integer id = stores.remove(g[1]);
                if (id == null) continue;
                dissolve(g[1]);
                GLES30.glDeleteRenderbuffers(1, new int[]{id}, 0);
            }
        }
        gone.clear();
        room = (room + 1) % rooms.length;
        used = 0;
        for (int id : small) GLES30.glDeleteBuffers(1, new int[]{id}, 0);
        small.clear();
        valuesOf = -1;
        for (Program p : programs.values()) p.dirty = true; // their values are in the room before
        if (++pictures % 30 == 0) check("ภาพ");
    }

    // how long the card is at it: the answer comes some pictures later
    private final int[] clocks = new int[4];
    private final boolean[] runs = new boolean[4];
    private int clock;
    private boolean ticking;

    private void clock() {
        if (!timed || ticking || pictures % 4 != 0) return;
        int[] v = new int[1];
        if (runs[clock]) {
            GLES30.glGetQueryObjectuiv(clocks[clock], GLES30.GL_QUERY_RESULT_AVAILABLE, v, 0);
            if (v[0] == 0) return;
            GLES30.glGetQueryObjectuiv(clocks[clock], GLES30.GL_QUERY_RESULT, v, 0);
            int[] broken = new int[1];
            GLES30.glGetIntegerv(DISJOINT, broken, 0);
            long ns = v[0] & 0xffffffffL;
            if (broken[0] == 0 && ns > 0 && ns < 1_000_000_000L) synchronized (lock) {
                card += ns;
                cards++;
            }
        }
        GLES30.glBeginQuery(TIME_ELAPSED, clocks[clock]);
        ticking = true;
    }

    private void clocked() {
        if (!ticking) return;
        GLES30.glEndQuery(TIME_ELAPSED);
        ticking = false;
        runs[clock] = true;
        clock = (clock + 1) % clocks.length;
    }

    private void check(String what) {
        int e = GLES30.glGetError();
        if (e == GLES30.GL_OUT_OF_MEMORY) throw new IllegalStateException("หน่วยความจำไม่พอ: " + what);
        if (e != 0) throw new IllegalStateException("การ์ดจอ " + Integer.toHexString(e) + ": " + what);
    }

    // ---- what the page wants to see
    private byte[] glance(int a) {
        leave();
        int id = w(a), x = w(a + 1), y = w(a + 2), wide = w(a + 3), high = w(a + 4), each = w(a + 5);
        if (wide <= 0) { // only until everything is ready
            for (Program p : programs.values()) ready(p);
            look = null;
            GLES30.glFinish();
            return new byte[0];
        }
        Target t = targets.get(id);
        if (t == null || (id == 0 && !keep)) throw new IllegalStateException("ไม่มีภาพให้ดู");
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, t.id);
        boolean fine = t.format != 0x8058 && t.format != 0x8C43 && t.format != 0x8229 && t.format != 0x822B;
        // not every card hands all of them over as they are
        ByteBuffer full = ByteBuffer.allocateDirect(wide * high * (fine ? 16 : 4)).order(ByteOrder.nativeOrder());
        GLES30.glReadPixels(x, y, wide, high, 0x1908, fine ? 0x1406 : 0x1401, full);
        boolean half = sort(t.format)[1] == 0x140B;
        int one = !fine ? 1 : half ? 2 : 4, many = each / one, row = wide * each;
        ByteBuffer answer = ByteBuffer.allocate(row * high).order(ByteOrder.LITTLE_ENDIAN);
        for (int i = 0; i < high; i++) {
            answer.position((id == 0 ? high - 1 - i : i) * row); // the page has the upper rows first
            for (int k = 0; k < wide * 4; k++) {
                if (k % 4 >= many) continue;
                int at = (i * wide * 4 + k) * (fine ? 4 : 1);
                if (!fine) answer.put(full.get(at));
                else if (half) answer.putShort(half(full.getFloat(at)));
                else answer.putFloat(full.getFloat(at));
            }
        }
        check("ภาพสำหรับหน้าเกม");
        return answer.array();
    }

    private static short half(float v) {
        int f = Float.floatToRawIntBits(v), sign = f >>> 16 & 0x8000, e = (f >>> 23 & 255) - 112, m = f & 0x7fffff;
        if (e >= 31) return (short) (sign | 0x7c00);
        if (e <= 0) return (short) (e < -10 ? sign : sign | (m | 0x800000) >> 14 - e);
        return (short) (sign | e << 10 | m >> 13);
    }
}
