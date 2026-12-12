package com.aziz.freetv;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

public class MainActivity extends Activity {
    private WebView web;
    private View customView;
    private WebChromeClient.CustomViewCallback customCallback;
    private FrameLayout fullscreenContainer;

    /** Launch a URL outside the WebView (YouTube app if present, else browser). */
    void launchExternal(String url) {
        Uri uri = Uri.parse(url);
        // Prefer the YouTube app for youtube links
        try {
            Intent yt = new Intent(Intent.ACTION_VIEW, uri);
            yt.setPackage("com.google.android.youtube");
            startActivity(yt);
            return;
        } catch (ActivityNotFoundException e) {
            // fall through to generic browser / chooser
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException e) {
            // no handler at all — ignore, stay in app
        }
    }

    static boolean isYouTubeUrl(String url) {
        if (url == null) return false;
        Uri u = Uri.parse(url);
        String host = u.getHost();
        if (host == null) return false;
        host = host.toLowerCase();
        return host.equals("youtube.com") || host.endsWith(".youtube.com")
            || host.equals("youtu.be") || host.equals("m.youtube.com");
    }

    public class Bridge {
        @JavascriptInterface
        public void openExternal(String url) {
            if (url == null) return;
            final String u = url;
            runOnUiThread(new Runnable() {
                @Override public void run() { launchExternal(u); }
            });
        }

        /** v0.4: direct media (Archive.org / Blender / own media) plays in the
         *  native Media3 ExoPlayer activity — never YouTube (embed only). */
        @JavascriptInterface
        public void playNative(String url, String title) {
            if (url == null) return;
            final String u = url;
            final String t = title == null ? "" : title;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    Intent i = new Intent(MainActivity.this, PlayerActivity.class);
                    i.putExtra(PlayerActivity.EXTRA_URL, u);
                    i.putExtra(PlayerActivity.EXTRA_TITLE, t);
                    startActivity(i);
                }
            });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "FreeTVBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                // v0.3: the official YouTube embed player (youtube.com/embed/...) runs
                // INSIDE the app — never intercept it, and never intercept sub-frame loads.
                if (url.contains("youtube.com/embed/")) return false;
                if (!request.isForMainFrame()) return false;
                if (isYouTubeUrl(url)) { launchExternal(url); return true; }
                return false;
            }
            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                // v0.5: never intercept the official embed player (see above).
                if (url != null && url.contains("youtube.com/embed/")) return false;
                if (isYouTubeUrl(url)) { launchExternal(url); return true; }
                return false;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                // HTML5 video fullscreen (TV remote OK / fullscreen button)
                if (customView != null) { callback.onCustomViewHidden(); return; }
                customView = view;
                customCallback = callback;
                fullscreenContainer = new FrameLayout(MainActivity.this);
                fullscreenContainer.addView(view);
                setContentView(fullscreenContainer);
            }
            @Override
            public void onHideCustomView() {
                if (customView == null) return;
                setContentView(web);
                customView = null;
                if (customCallback != null) customCallback.onCustomViewHidden();
            }
        });
        setContentView(web);
        web.requestFocus();
        if (savedInstanceState == null) {
            loadCatalogue();
        }
    }

    /**
     * v0.5 fix for YouTube embed errors 151/153 ("video player configuration
     * error") seen on a real TV: the catalogue used to load from
     * file:///android_asset/, i.e. a null/file origin with no HTTP Referer,
     * and YouTube's embed player now rejects embeds without a proper
     * referrer/origin. Loading the same asset HTML with an https base URL
     * gives the page (and therefore the embed iframe) a real origin, so the
     * iframe request carries Referer: https://freetv.app/. The catalogue
     * only references absolute https URLs (Archive.org, thumbnails, embed),
     * so no relative asset breaks; the JS bridge is unaffected.
     */
    private void loadCatalogue() {
        try {
            InputStream in = getAssets().open("freetv.html");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            in.close();
            String html = out.toString("UTF-8");
            web.loadDataWithBaseURL("https://freetv.app/", html, "text/html", "UTF-8", null);
        } catch (Exception e) {
            // Fallback only if the asset cannot be read (should not happen).
            web.loadUrl("file:///android_asset/freetv.html");
        }
    }

    @Override
    public void onBackPressed() {
        if (customView != null) {
            web.getWebChromeClient().onHideCustomView();
        } else if (web != null && web.canGoBack()) {
            web.goBack(); // JS popstate handler closes the player overlay
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (web != null) web.saveState(outState);
    }

    @Override
    protected void onRestoreInstanceState(Bundle savedInstanceState) {
        super.onRestoreInstanceState(savedInstanceState);
        if (web != null) web.restoreState(savedInstanceState);
    }
}
