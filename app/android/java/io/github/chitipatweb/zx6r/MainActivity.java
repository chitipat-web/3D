package io.github.chitipatweb.zx6r;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.URISyntaxException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.json.JSONException;
import org.json.JSONObject;

/** One full-screen page, served from the files inside the app. */
public class MainActivity extends Activity {
    // A secure address of the app's own: nothing is asked of the network.
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";

    private WebView web;
    private FrameLayout stage; // the app's own drawing below, the page above
    private volatile FarPlayer far; // draws, where it can; else the page does
    private volatile int page; // they are counted: what an old one still says is left out
    private boolean seen; // this one has begun
    private boolean wire; // bytes can come from the page as they are
    private String why; // it does not draw
    private float fast = 60; // pictures a second that the screen can show
    private boolean inFront;
    private boolean reopen;
    private long lastEnd = -120_000; // when the page's process last ended by itself

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(p);
        }
        quicken();
        open();
    }

    /** Asks for the quickest the screen can do at this size: many stay at 60 otherwise. */
    @SuppressWarnings("deprecation")
    private void quicken() {
        android.view.Display d = getWindowManager().getDefaultDisplay();
        android.view.Display.Mode now = d.getMode();
        android.view.Display.Mode best = now;
        for (android.view.Display.Mode m : d.getSupportedModes()) {
            if (m.getPhysicalWidth() == now.getPhysicalWidth() && m.getPhysicalHeight() == now.getPhysicalHeight()
                    && m.getRefreshRate() > best.getRefreshRate() && m.getRefreshRate() < 121) best = m;
        }
        WindowManager.LayoutParams p = getWindow().getAttributes();
        p.preferredDisplayModeId = best.getModeId();
        fast = best.getRefreshRate();
        getWindow().setAttributes(p);
    }

    private void open() {
        close();
        far = drawer();
        try {
            web = new WebView(this);
        } catch (RuntimeException e) { // being updated, or switched off
            giveUp();
            return;
        }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // lap records
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setTextZoom(100); // the layout has its own sizes for small screens
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setBackgroundColor(far == null ? getColor(R.color.stage) : 0);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(false);
        web.setLongClickable(false);
        web.setOnLongClickListener(v -> true); // holding the throttle is not selecting text
        web.setWebViewClient(new Pages());
        web.addJavascriptInterface(new Bridge(), "ZX6RPhone"); // phone.js makes ZX6RApp of it
        wire = far != null && wired();
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        stage = new FrameLayout(this);
        if (far != null) stage.addView(far.glass);
        stage.addView(web);
        setContentView(stage);
        web.loadUrl(HOME);
        web.requestFocus();
    }

    /** The page, and whoever draws for it. */
    private void close() {
        if (far != null) far.stop();
        far = null;
        seen = false;
        if (web == null) return;
        if (stage != null) stage.removeAllViews();
        web.destroy();
        web = null;
    }

    // ---- who draws
    // The app itself does (FarPlayer.java), under a page that is seen through. Unless
    // someone wants it otherwise, or it had trouble with that before: then the page
    // draws, as it does in a browser, until the next version comes.
    private static final String CHOICE = "draw-by", BAD = "draw-bad", WHY = "draw-why", FELL = "draw-fell";

    private SharedPreferences store() { return getSharedPreferences("draw", MODE_PRIVATE); }

    @SuppressLint("ApplySharedPref") // the app may not live long enough for "apply"
    private FarPlayer drawer() {
        SharedPreferences store = store();
        why = null;
        if ("web".equals(store.getString(CHOICE, null))) return null;
        if (version().equals(store.getString(BAD, null))) {
            why = store.getString(WHY, "?");
            return null;
        }
        // ended while it was on the screen, and once more after that
        int times = store.getInt(FELL, 0);
        if (times > 1) {
            why = "แอปปิดเองสองครั้งติดกัน";
            store.edit().putString(BAD, version()).putString(WHY, why).putInt(FELL, 0).commit();
            return null;
        }
        store.edit().putInt(FELL, times + 1).commit();
        return new FarPlayer(this, version(), this::trouble);
    }

    private String version() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            return "";
        }
    }

    /** It cannot go on: from now on the page draws. No reason: the card has begun anew, and so do both. */
    private void trouble(String why) {
        if (far == null || web == null) return;
        if (why != null) store().edit().putString(BAD, version()).putString(WHY, why).putInt(FELL, 0).apply();
        open();
    }

    /** Where the WebView can hand over bytes: what the page has drawn comes here, its page and its number first. */
    private boolean wired() {
        try {
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER)) return false;
            WebViewCompat.addWebMessageListener(web, "ZX6RWire", Collections.singleton("https://" + HOST), (v, m, from, main, answer) -> {
                FarPlayer far = this.far;
                if (far == null || m.getType() != WebMessageCompat.TYPE_ARRAY_BUFFER) return;
                byte[] all = m.getArrayBuffer();
                ByteBuffer head = ByteBuffer.wrap(all).order(ByteOrder.LITTLE_ENDIAN);
                if (head.getInt(0) == page) far.take(head.getInt(4), all, 8);
            });
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    private void giveUp() {
        close();
        TextView t = new TextView(this);
        t.setText(R.string.too_old);
        t.setTextColor(0xff15171a);
        t.setPadding(64, 256, 64, 64);
        t.setTextSize(18);
        setContentView(t);
    }

    // ---- the whole screen
    private void fill() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (has) fill();
    }

    @Override
    protected void onResume() {
        super.onResume();
        inFront = true;
        if (reopen) open();
        else if (web != null) web.onResume();
        if (far != null) {
            store().edit().putInt(FELL, Math.max(1, store().getInt(FELL, 0))).apply();
            far.rest(false);
        }
        reopen = false;
    }

    @Override
    protected void onPause() { // sound and picture stop with it
        inFront = false;
        if (web != null) web.onPause();
        if (far != null) {
            far.rest(true);
            store().edit().putInt(FELL, 0).apply(); // what happens now is not its fault
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        close();
        super.onDestroy();
    }

    /** Back: out of the ride or a window on the page first, then out of the app. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web == null) {
            finish();
            return;
        }
        web.evaluateJavascript("!!(window.zx6rBack && window.zx6rBack())", done -> {
            if (!"true".equals(done)) moveTaskToBack(true);
        });
    }

    // ---- files, and links that lead out
    private static final Map<String, String> TYPES = new HashMap<>();
    static {
        TYPES.put("html", "text/html");
        TYPES.put("js", "text/javascript");
        TYPES.put("css", "text/css");
        TYPES.put("woff2", "font/woff2");
        TYPES.put("hdr", "application/octet-stream");
    }

    private class Pages extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String path = u.getPath() == null ? "" : u.getPath().replaceFirst("^/", "");
            String type = TYPES.get(path.substring(path.lastIndexOf('.') + 1));
            try {
                if (type == null) throw new IOException(path);
                return new WebResourceResponse(type, type.startsWith("text/") ? "utf-8" : null, getAssets().open("page/" + path));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost())) return false;
            if (!r.hasGesture()) return true; // only what was tapped
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, u);
                String page = null;
                if ("intent".equals(u.getScheme())) { // the AR viewer
                    Intent asked = Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME);
                    page = asked.getStringExtra("browser_fallback_url");
                    i = new Intent(Intent.ACTION_VIEW, asked.getData()).setPackage(asked.getPackage());
                }
                if (!"https".equals(i.getScheme())) return true;
                try {
                    startActivity(i);
                } catch (ActivityNotFoundException e) {
                    if (page != null && page.startsWith("https://")) startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(page)));
                }
            } catch (URISyntaxException | ActivityNotFoundException e) {
                // nothing on this phone opens it
            }
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            if (v != web) return false;
            giveUp(); // out of memory, mostly while in the background
            if (!inFront) { // onResume opens it again
                reopen = true;
                return true;
            }
            long now = SystemClock.elapsedRealtime();
            boolean again = now - lastEnd < 120_000;
            lastEnd = now;
            if (!again) open(); // twice in a row: it would only go on
            return true;
        }
    }

    // ---- what the page asks of the phone (phone.js, src/app.js)
    private class Bridge {
        /** A page begins. */
        @JavascriptInterface
        public String about() {
            CountDownLatch ready = new CountDownLatch(1);
            JSONObject is = new JSONObject();
            runOnUiThread(() -> {
                if (seen && far != null) { // again, by itself: whoever draws for it begins anew, too
                    stage.removeView(far.glass);
                    far.stop();
                    far = new FarPlayer(MainActivity.this, version(), MainActivity.this::trouble);
                    stage.addView(far.glass, 0);
                }
                seen = true;
                page++;
                try {
                    is.put("page", page).put("draws", far != null).put("why", why == null ? JSONObject.NULL : why).put("fast", Math.round(fast)).put("wire", wire);
                } catch (JSONException e) {
                    // none of these can go wrong
                }
                ready.countDown();
            });
            try {
                ready.await(20, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            return is.toString();
        }

        // What the page has drawn, one letter for each byte (FarPlayer.java).
        private byte[] bytes(String letters) {
            char[] all = letters.toCharArray();
            byte[] b = new byte[all.length];
            for (int i = 0; i < b.length; i++) b[i] = (byte) all[i];
            return b;
        }

        @JavascriptInterface
        public void take(int from, int n, String letters) {
            FarPlayer far = MainActivity.this.far;
            if (far == null || from != page) return;
            far.take(n, bytes(letters), 0);
            far.through(0); // not more than there is room for
        }

        @JavascriptInterface
        public String read(int from, int n, int first, String letters) {
            FarPlayer far = MainActivity.this.far;
            return far == null || from != page ? "2ไม่มีใครวาด" : far.read(n, first, bytes(letters));
        }

        @JavascriptInterface
        public int through(int from, int n) {
            FarPlayer far = MainActivity.this.far;
            return far == null || from != page ? Integer.MAX_VALUE : far.through(n);
        }

        @JavascriptInterface
        public String shown() {
            FarPlayer far = MainActivity.this.far;
            return far == null ? "[]" : far.count();
        }

        @JavascriptInterface
        public void quick(boolean on) {
            runOnUiThread(() -> { if (far != null) far.pace(on); });
        }

        /** The page wants to be called for every picture. */
        @JavascriptInterface
        public void beats(int from) {
            runOnUiThread(() -> {
                FarPlayer far = MainActivity.this.far;
                WebView web = MainActivity.this.web;
                if (far == null || web == null || from != page) return;
                far.start((seen, done) -> web.evaluateJavascript("ZX6RApp.beat(" + seen + "," + System.nanoTime() / 1e6 + "," + far.through(0) + ");0", v -> done.run()));
            });
        }

        @JavascriptInterface
        public void failed(int from, String why) {
            runOnUiThread(() -> { if (from == page) trouble(why == null ? "?" : why); });
        }

        /** "web": the page; anything else: the app, if it can. */
        @JavascriptInterface
        public void drawBy(String who) {
            runOnUiThread(() -> {
                store().edit().putString(CHOICE, who).putInt(FELL, 0).remove(BAD).remove(WHY).apply();
                open();
            });
        }

        private OutputStream out;
        private Uri at;
        private String kind;

        @JavascriptInterface
        public void awake(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        /** Starts a file; add() takes it piece by piece; end() says where it is, or "". */
        @JavascriptInterface
        public synchronized boolean save(String name, String type) {
            String plain = name.replaceAll("[^A-Za-z0-9._-]", "_");
            kind = type;
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, plain);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, type);
                    v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    boolean picture = type.startsWith("image/");
                    boolean film = type.startsWith("video/");
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, picture ? Environment.DIRECTORY_PICTURES + "/ZX-6R" : film ? Environment.DIRECTORY_MOVIES + "/ZX-6R" : Environment.DIRECTORY_DOWNLOADS);
                    at = getContentResolver().insert(picture ? MediaStore.Images.Media.EXTERNAL_CONTENT_URI : film ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    out = at == null ? null : getContentResolver().openOutputStream(at);
                } else { // the app's own folder needs no permission
                    File f = new File(getExternalFilesDir(null), plain);
                    at = Uri.fromFile(f);
                    out = new FileOutputStream(f);
                }
            } catch (IOException | RuntimeException e) {
                out = null;
            }
            return out != null;
        }

        @JavascriptInterface
        public synchronized boolean add(String piece) {
            try {
                out.write(Base64.decode(piece, Base64.DEFAULT));
                return true;
            } catch (IOException | RuntimeException e) {
                return false;
            }
        }

        @JavascriptInterface
        public synchronized String end(boolean good) {
            if (out == null) return "";
            try {
                out.close();
            } catch (IOException e) {
                good = false;
            }
            out = null;
            if (Build.VERSION.SDK_INT < 29) {
                if (good) return at.getPath();
                new File(at.getPath()).delete();
                return "";
            }
            if (!good) {
                getContentResolver().delete(at, null, null);
                return "";
            }
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.IS_PENDING, 0);
            getContentResolver().update(at, v, null, null);
            return kind.startsWith("image/") ? "Pictures/ZX-6R" : kind.startsWith("video/") ? "Movies/ZX-6R" : "Download";
        }

        /** Hands the file kept last to another app; the phone asks which. */
        /** A few words to a friend, through whichever app is chosen. */
        @JavascriptInterface
        public void invite(String text) {
            Intent ask = Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null);
            runOnUiThread(() -> {
                try {
                    startActivity(ask);
                } catch (RuntimeException e) {
                    // nothing here can take it
                }
            });
        }

        @JavascriptInterface
        public synchronized boolean share() {
            if (at == null || Build.VERSION.SDK_INT < 29) return false; // a file of our own folder stays there
            Intent send = new Intent(Intent.ACTION_SEND).setType(kind).putExtra(Intent.EXTRA_STREAM, at).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(null, at)); // so that the chosen app may read it
            Intent ask = Intent.createChooser(send, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            runOnUiThread(() -> {
                try {
                    startActivity(ask);
                } catch (RuntimeException e) {
                    // nothing here can take it
                }
            });
            return true;
        }
    }
}
