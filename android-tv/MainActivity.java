package com.getwatchpath.tv;

import android.app.Activity;
import android.os.Bundle;
import android.graphics.Color;
import android.graphics.Bitmap;
import android.view.*;
import android.widget.*;
import android.webkit.*;

public final class MainActivity extends Activity {
    private static final String HOME = "https://getwatchpath.com/tv/";
    private WebView web;
    private FrameLayout root;
    private View video;
    private WebChromeClient.CustomViewCallback videoCallback;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(9,11,16));
        setContentView(root);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(9,11,16));
        root.addView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(true);
        settings.setSupportZoom(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onShowCustomView(View v, CustomViewCallback cb) {
                if (video != null) { cb.onCustomViewHidden(); return; }
                video = v;
                videoCallback = cb;
                root.addView(v);
                v.requestFocus();
            }
            @Override public void onHideCustomView() { hideVideo(); }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request.isForMainFrame()) return !HOME.equals(request.getUrl().toString());
                String scheme = request.getUrl().getScheme();
                return !("https".equals(scheme)||"about".equals(scheme)||"blob".equals(scheme));
            }
            @Override public void onPageStarted(WebView view, String url, Bitmap icon) {
                if (!HOME.equals(url)) view.stopLoading();
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError error) {
                if (req.isForMainFrame()) offline();
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse error) {
                if (req.isForMainFrame()) offline();
            }
        });
        web.requestFocus();
        web.loadUrl(HOME);
    }
    private void offline() {
        if (root.findViewWithTag("retry") != null) return;
        Button b = new Button(this);
        b.setTag("retry");
        b.setText("WatchPath is unavailable. Select to retry");
        b.setOnClickListener(v -> { root.removeView(b); web.requestFocus(); web.loadUrl(HOME); });
        root.addView(b,new FrameLayout.LayoutParams(-2,-2,Gravity.CENTER));
        b.requestFocus();
    }
    private void hideVideo() {
        if (video == null) return;
        root.removeView(video);
        video = null;
        videoCallback.onCustomViewHidden();
        web.requestFocus();
    }
    @Override public boolean dispatchKeyEvent(android.view.KeyEvent event) {
        if (event.getAction()==android.view.KeyEvent.ACTION_DOWN &&
            event.getKeyCode()==android.view.KeyEvent.KEYCODE_DPAD_CENTER && video==null) {
            web.evaluateJavascript("/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)", yes -> {
                if ("true".equals(yes)) {
                    android.view.inputmethod.InputMethodManager ime = getSystemService(android.view.inputmethod.InputMethodManager.class);
                    ime.showSoftInput(web,0);
                }
            });
        }
        return super.dispatchKeyEvent(event);
    }
    @Override public void onBackPressed() {
        if (video != null) { hideVideo(); return; }
        web.evaluateJavascript("Boolean(window.tvBack && window.tvBack())", value -> {
            if (!"true".equals(value)) finish();
        });
    }
    @Override protected void onPause() {
        hideVideo();
        web.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        web.onResume();
    }
    @Override protected void onStop() {
        // Never leave an unlocked profile in the background on a shared TV.
        if (!isFinishing()) web.loadUrl(HOME);
        super.onStop();
    }
    @Override protected void onDestroy() {
        root.removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
