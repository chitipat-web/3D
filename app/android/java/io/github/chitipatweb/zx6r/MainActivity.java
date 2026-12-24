package io.github.chitipatweb.zx6r;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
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
import android.widget.TextView;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.URISyntaxException;
import java.util.HashMap;
import java.util.Map;

/** One full-screen page, served from the files inside the app. */
public class MainActivity extends Activity {
    // A secure address of the app's own: nothing is asked of the network.
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";

    private WebView web;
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
        getWindow().setAttributes(p);
    }

    private void open() {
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
        web.setBackgroundColor(getColor(R.color.stage));
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(false);
        web.setLongClickable(false);
        web.setOnLongClickListener(v -> true); // holding the throttle is not selecting text
        web.setWebViewClient(new Pages());
        web.addJavascriptInterface(new Bridge(), "ZX6RApp");
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        setContentView(web);
        web.loadUrl(HOME);
        web.requestFocus();
    }

    private void giveUp() {
        web = null;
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
        reopen = false;
    }

    @Override
    protected void onPause() { // sound and picture stop with it
        inFront = false;
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        web = null;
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
            v.destroy();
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

    // ---- what the page asks of the phone (src/app.js)
    private class Bridge {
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
