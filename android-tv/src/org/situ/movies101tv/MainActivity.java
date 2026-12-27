package org.situ.movies101tv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.KeyStore;
import java.security.cert.Certificate;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;

public class MainActivity extends Activity {

    private static final String HOME_URL = "https://101movies-8df.pages.dev/";
    private static final String BACKUP_URL = "https://101movies-8df.pages.dev/";
    private static final long DOUBLE_BACK_EXIT_WINDOW_MS = 2000L;
    private static final int TARGET_TV_CSS_WIDTH = 1920;

    private static final Set<String> IN_APP_HOSTS = new HashSet<>(Arrays.asList(
            "101movies-8df.pages.dev"
    ));

    private FrameLayout rootLayout;
    private WebView webView;
    private FrameLayout fullscreenContainer;
    private LinearLayout errorOverlay;
    private TextView errorDetailView;
    private Button retryButton;

    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private boolean pageLoadFailed = false;
    private String lastAttemptedUrl = HOME_URL;
    private long lastBackPressMs = 0L;
    private OnBackInvokedCallback backInvokedCallback;
    private SSLSocketFactory legacySslSocketFactory;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(Color.BLACK);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.BLACK);
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);
        webView.setScrollBarStyle(View.SCROLLBARS_INSIDE_OVERLAY);

        fullscreenContainer = new FrameLayout(this);
        fullscreenContainer.setBackgroundColor(Color.BLACK);
        fullscreenContainer.setVisibility(View.GONE);

        errorOverlay = buildErrorOverlay();

        FrameLayout.LayoutParams matchParent = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        );
        rootLayout.addView(webView, matchParent);
        rootLayout.addView(fullscreenContainer, matchParent);
        rootLayout.addView(errorOverlay, matchParent);
        setContentView(rootLayout);

        applyImmersiveMode();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) {
            legacySslSocketFactory = createLegacySslSocketFactory();
        }
        configureWebView();
        registerApi33BackHandler();

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            loadTargetUrl(resolveLaunchUrl(getIntent()));
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String launchUrl = resolveLaunchUrl(intent);
        if (!HOME_URL.equals(launchUrl)) {
            loadTargetUrl(launchUrl);
        }
    }

    private String resolveLaunchUrl(Intent intent) {
        if (intent != null && intent.getData() != null) {
            Uri uri = intent.getData();
            if (isAllowedInAppUri(uri)) {
                return uri.toString();
            }
        }
        return HOME_URL;
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setTextZoom(100);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setSupportMultipleWindows(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            settings.setAllowFileAccessFromFileURLs(false);
            settings.setAllowUniversalAccessFromFileURLs(false);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        }

        DisplayMetrics dm = getResources().getDisplayMetrics();
        int physicalWidthPx = Math.max(dm.widthPixels, dm.heightPixels);
        int initialScalePct = Math.max(25, Math.round((physicalWidthPx * 100f) / TARGET_TV_CSS_WIDTH));
        webView.setInitialScale(initialScalePct);

        webView.addJavascriptInterface(new TvAppBridge(), "TvAppBridge");

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            cookies.setAcceptThirdPartyCookies(webView, true);
        }

        final Bitmap blackPoster = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
        blackPoster.eraseColor(Color.BLACK);

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                super.onProgressChanged(view, newProgress);
                if (newProgress >= 20) {
                    applyTvViewportScale();
                }
            }

            @Override
            public Bitmap getDefaultVideoPoster() {
                return blackPoster;
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) {
                    onHideCustomView();
                }
                customView = view;
                customViewCallback = callback;
                fullscreenContainer.removeAllViews();
                fullscreenContainer.addView(
                        view,
                        new FrameLayout.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT
                        )
                );
                fullscreenContainer.setVisibility(View.VISIBLE);
                webView.setVisibility(View.INVISIBLE);
                applyImmersiveMode();
                fullscreenContainer.requestFocus();
            }

            @Override
            public void onHideCustomView() {
                exitCustomFullscreen();
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP && request != null) {
                    return handleNavigationUri(request.getUrl());
                }
                return false;
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return url != null && handleNavigationUri(Uri.parse(url));
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                pageLoadFailed = false;
                if (url != null && !url.isEmpty()) {
                    lastAttemptedUrl = url;
                }
            }

            @Override
            public void onPageCommitVisible(WebView view, String url) {
                super.onPageCommitVisible(view, url);
                applyTvViewportScale();
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                applyTvViewportScale();
                if (!pageLoadFailed && errorOverlay.getVisibility() == View.VISIBLE) {
                    errorOverlay.setVisibility(View.GONE);
                }
                if (errorOverlay.getVisibility() != View.VISIBLE && customView == null) {
                    webView.requestFocus();
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && request != null && error != null) {
                    if (!request.isForMainFrame()) return;
                    int code = error.getErrorCode();
                    if (code == ERROR_CONNECT || code == ERROR_HOST_LOOKUP || code == ERROR_TIMEOUT
                            || code == ERROR_UNKNOWN || code == ERROR_IO || code < 0) {
                        if (code == ERROR_UNKNOWN && "net::ERR_ABORTED".equals(String.valueOf(error.getDescription()))) {
                            return;
                        }
                        showErrorOverlay(String.valueOf(error.getDescription()));
                    }
                }
            }

            @SuppressWarnings("deprecation")
            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
                    if (failingUrl != null && !failingUrl.equals(lastAttemptedUrl)) return;
                    if ("net::ERR_ABORTED".equals(description)) return;
                    showErrorOverlay(description);
                }
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                if (handler != null) {
                    handler.cancel();
                }
                if (error == null) return;
                String failingUrl = error.getUrl();
                if (failingUrl == null || failingUrl.isEmpty()) return;
                boolean isMainFrame = failingUrl.equals(lastAttemptedUrl);
                if (!isMainFrame) {
                    try {
                        isMainFrame = isAllowedInAppUri(Uri.parse(failingUrl));
                    } catch (Exception ignored) {}
                }
                if (isMainFrame) {
                    showErrorOverlay("SSL " + error.getPrimaryError());
                }
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (legacySslSocketFactory != null
                        && Build.VERSION.SDK_INT < Build.VERSION_CODES.N
                        && request != null
                        && "GET".equalsIgnoreCase(request.getMethod())) {
                    Uri uri = request.getUrl();
                    if (uri != null && "https".equalsIgnoreCase(uri.getScheme()) && !isAllowedInAppUri(uri)) {
                        WebResourceResponse intercepted = fetchWithLegacyTrust(uri.toString(), request.getRequestHeaders());
                        if (intercepted != null) {
                            return intercepted;
                        }
                    }
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && view == webView) {
                    exitCustomFullscreen();
                    if (webView != null) {
                        ViewGroup parent = (ViewGroup) webView.getParent();
                        if (parent != null) {
                            parent.removeView(webView);
                        }
                        try {
                            webView.setWebViewClient(null);
                            webView.setWebChromeClient(null);
                            webView.setDownloadListener(null);
                            webView.destroy();
                        } catch (Exception ignored) {}
                    }
                    webView = new WebView(MainActivity.this);
                    webView.setBackgroundColor(Color.BLACK);
                    webView.setFocusable(true);
                    webView.setFocusableInTouchMode(true);
                    webView.setScrollBarStyle(View.SCROLLBARS_INSIDE_OVERLAY);
                    rootLayout.addView(
                            webView,
                            0,
                            new FrameLayout.LayoutParams(
                                    ViewGroup.LayoutParams.MATCH_PARENT,
                                    ViewGroup.LayoutParams.MATCH_PARENT
                            )
                    );
                    configureWebView();
                    errorOverlay.setVisibility(View.GONE);
                    loadTargetUrl(lastAttemptedUrl != null && !lastAttemptedUrl.isEmpty() ? lastAttemptedUrl : HOME_URL);
                    return true;
                }
                return super.onRenderProcessGone(view, detail);
            }
        });
    }

    /** Exposes the installed APK version to the web UI for update checks. */
    public class TvAppBridge {

        @JavascriptInterface
        public String getVersionName() {
            try {
                PackageInfo info = getPackageManager()
                        .getPackageInfo(getPackageName(), 0);
                return info.versionName != null ? info.versionName : "";
            } catch (PackageManager.NameNotFoundException e) {
                return "";
            }
        }

        @JavascriptInterface
        public int getVersionCode() {
            try {
                PackageInfo info = getPackageManager()
                        .getPackageInfo(getPackageName(), 0);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    return (int) info.getLongVersionCode();
                }
                return info.versionCode;
            } catch (PackageManager.NameNotFoundException e) {
                return 0;
            }
        }
    }

    private LinearLayout buildErrorOverlay() {
        boolean zh = isZhLocale();

        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setGravity(Gravity.CENTER);
        container.setBackgroundColor(Color.BLACK);
        container.setPadding(dp(48), dp(32), dp(48), dp(32));
        container.setVisibility(View.GONE);

        TextView titleView = new TextView(this);
        titleView.setText(zh ? "无法连接到 101Movies" : "Unable to connect to 101Movies");
        titleView.setTextColor(Color.WHITE);
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        titleView.setTypeface(Typeface.DEFAULT_BOLD);
        titleView.setGravity(Gravity.CENTER);

        errorDetailView = new TextView(this);
        errorDetailView.setText(zh ? "请检查网络连接或稍后重试。" : "Check your internet connection and try again.");
        errorDetailView.setTextColor(Color.parseColor("#999999"));
        errorDetailView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        errorDetailView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams detailLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        detailLp.topMargin = dp(10);
        detailLp.bottomMargin = dp(24);
        errorDetailView.setLayoutParams(detailLp);

        LinearLayout buttonRow = new LinearLayout(this);
        buttonRow.setOrientation(LinearLayout.HORIZONTAL);
        buttonRow.setGravity(Gravity.CENTER);

        retryButton = createTvButton(zh ? "重试" : "Retry");
        retryButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                errorOverlay.setVisibility(View.GONE);
                loadTargetUrl(lastAttemptedUrl != null && !lastAttemptedUrl.isEmpty() ? lastAttemptedUrl : HOME_URL);
            }
        });

        Button backupButton = createTvButton(zh ? "防迷路页面" : "Backup");
        LinearLayout.LayoutParams backupLp = (LinearLayout.LayoutParams) backupButton.getLayoutParams();
        backupLp.leftMargin = dp(16);
        backupButton.setLayoutParams(backupLp);
        backupButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                errorOverlay.setVisibility(View.GONE);
                loadTargetUrl(BACKUP_URL);
            }
        });

        buttonRow.addView(retryButton);
        buttonRow.addView(backupButton);

        container.addView(titleView);
        container.addView(errorDetailView);
        container.addView(buttonRow);
        return container;
    }

    private Button createTvButton(String label) {
        Button btn = new Button(this);
        btn.setText(label);
        btn.setAllCaps(false);
        btn.setTextColor(Color.WHITE);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        btn.setBackgroundResource(R.drawable.tv_btn_bg);
        btn.setPadding(dp(26), dp(12), dp(26), dp(12));
        btn.setFocusable(true);
        btn.setFocusableInTouchMode(true);
        btn.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        ));
        return btn;
    }

    private void showErrorOverlay(String reason) {
        pageLoadFailed = true;
        boolean zh = isZhLocale();
        String baseMsg = zh
                ? "请检查网络连接，或打开防迷路备用页获取最新地址。"
                : "Please check your network connection or open the backup page.";
        if (reason != null && !reason.trim().isEmpty() && !"null".equals(reason)) {
            errorDetailView.setText(baseMsg + " (" + reason.trim() + ")");
        } else {
            errorDetailView.setText(baseMsg);
        }
        errorOverlay.setVisibility(View.VISIBLE);
        retryButton.post(new Runnable() {
            @Override
            public void run() {
                retryButton.requestFocus();
            }
        });
    }

    private void loadTargetUrl(String url) {
        pageLoadFailed = false;
        lastAttemptedUrl = url;
        webView.loadUrl(url);
    }

    private boolean isAllowedInAppUri(Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme();
        if (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme)) {
            return false;
        }
        String host = uri.getHost();
        if (host == null) return false;
        String lower = host.toLowerCase(Locale.ROOT);
        return IN_APP_HOSTS.contains(lower) || lower.endsWith(".101movies-8df.pages.dev");
    }

    private boolean handleNavigationUri(Uri uri) {
        if (uri == null) return false;
        if (isAllowedInAppUri(uri)) {
            return false;
        }
        String scheme = uri.getScheme();
        String lowerScheme = scheme != null ? scheme.toLowerCase(java.util.Locale.ROOT) : "";
        if (!"http".equals(lowerScheme) && !"https".equals(lowerScheme) && !"mailto".equals(lowerScheme)) {
            return true;
        }
        try {
            Intent external = new Intent(Intent.ACTION_VIEW, uri);
            external.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(external);
        } catch (Exception ignored) {
            // TV boxes without an external browser or mail app should fail safely
        }
        return true;
    }

    private void exitCustomFullscreen() {
        if (customView == null) return;
        fullscreenContainer.removeAllViews();
        fullscreenContainer.setVisibility(View.GONE);
        webView.setVisibility(View.VISIBLE);
        if (customViewCallback != null) {
            try {
                customViewCallback.onCustomViewHidden();
            } catch (Exception ignored) {}
            customViewCallback = null;
        }
        customView = null;
        applyImmersiveMode();
        webView.requestFocus();
    }

    private void registerApi33BackHandler() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            backInvokedCallback = new OnBackInvokedCallback() {
                @Override
                public void onBackInvoked() {
                    handleTvBack();
                }
            };
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    backInvokedCallback
            );
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        handleTvBack();
    }

    private void handleTvBack() {
        if (customView != null) {
            exitCustomFullscreen();
            return;
        }
        if (errorOverlay.getVisibility() == View.VISIBLE) {
            if (webView.canGoBack()) {
                errorOverlay.setVisibility(View.GONE);
                webView.goBack();
            } else {
                triggerDoubleBackExit();
            }
            return;
        }

        // Let active web overlays/popovers/player handle Smart TV Back first (preserves focus restore)
        String js = "(function(){"
                + "if(document.fullscreenElement||document.webkitFullscreenElement){"
                + "if(document.exitFullscreen){document.exitFullscreen();}else if(document.webkitExitFullscreen){document.webkitExitFullscreen();}"
                + "return 'handled';"
                + "}"
                + "var hasOverlay=!!(document.querySelector('.modal-backdrop')||"
                + "document.querySelector('.episodes-popover')||"
                + "document.querySelector('.now-playing-popover:not([hidden])')||"
                + "document.querySelector('.pctrl-menu:not([hidden])'));"
                + "var onPlayer=location.pathname.indexOf('/player/')===0;"
                + "if(hasOverlay||onPlayer){"
                + "var ev=new KeyboardEvent('keydown',{key:'XF86Back',code:'XF86Back',bubbles:true,cancelable:true});"
                + "try{Object.defineProperty(ev,'keyCode',{value:10009});Object.defineProperty(ev,'which',{value:10009});}catch(e){}"
                + "window.dispatchEvent(ev);"
                + "return 'handled';"
                + "}"
                + "return location.pathname==='/'&&!location.search?'root':'sub';"
                + "})()";

        webView.evaluateJavascript(js, new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String value) {
                if ("\"handled\"".equals(value)) {
                    return;
                }
                if ("\"sub\"".equals(value) && webView.canGoBack()) {
                    webView.goBack();
                    return;
                }
                triggerDoubleBackExit();
            }
        });
    }

    private void triggerDoubleBackExit() {
        long now = System.currentTimeMillis();
        if (now - lastBackPressMs <= DOUBLE_BACK_EXIT_WINDOW_MS) {
            finish();
            return;
        }
        lastBackPressMs = now;
        String msg = isZhLocale() ? "再按一次返回退出应用" : "Press Back again to exit";
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event != null && event.getAction() == KeyEvent.ACTION_DOWN) {
            int keyCode = event.getKeyCode();
            if (keyCode == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE) {
                dispatchMediaKeyToWeb("MediaPlayPause", 10252);
                return true;
            }
            if (keyCode == KeyEvent.KEYCODE_MEDIA_PLAY) {
                dispatchMediaKeyToWeb("MediaPlay", 415);
                return true;
            }
            if (keyCode == KeyEvent.KEYCODE_MEDIA_PAUSE) {
                dispatchMediaKeyToWeb("MediaPause", 19);
                return true;
            }
            if (keyCode == KeyEvent.KEYCODE_MEDIA_FAST_FORWARD) {
                dispatchMediaKeyToWeb("MediaFastForward", 417);
                return true;
            }
            if (keyCode == KeyEvent.KEYCODE_MEDIA_REWIND) {
                dispatchMediaKeyToWeb("MediaRewind", 412);
                return true;
            }
            if (keyCode == KeyEvent.KEYCODE_CHANNEL_UP || keyCode == KeyEvent.KEYCODE_PAGE_DOWN) {
                triggerBrowsePageStep(true);
                return true;
            }
            if (keyCode == KeyEvent.KEYCODE_CHANNEL_DOWN || keyCode == KeyEvent.KEYCODE_PAGE_UP) {
                triggerBrowsePageStep(false);
                return true;
            }
        }
        return super.dispatchKeyEvent(event);
    }

    private void applyTvViewportScale() {
        if (webView == null) return;
        DisplayMetrics dm = getResources().getDisplayMetrics();
        float dipWidth = Math.max(dm.widthPixels, dm.heightPixels) / Math.max(1f, dm.density);
        if (dipWidth >= TARGET_TV_CSS_WIDTH - 4f) return;
        float scale = dipWidth / TARGET_TV_CSS_WIDTH;
        String scaleStr = String.format(Locale.US, "%.4f", scale);
        String js = "(function(){"
                + "var m=document.querySelector('meta[name=\"viewport\"]');"
                + "if(!m){m=document.createElement('meta');m.name='viewport';document.head.appendChild(m);}"
                + "if(m.getAttribute('data-tv-scaled')==='1')return;"
                + "m.setAttribute('data-tv-scaled','1');"
                + "m.setAttribute('content','width=" + TARGET_TV_CSS_WIDTH
                + ", initial-scale=" + scaleStr
                + ", minimum-scale=" + scaleStr
                + ", maximum-scale=" + scaleStr
                + ", user-scalable=no, viewport-fit=cover');"
                + "window.dispatchEvent(new Event('resize'));"
                + "})()";
        webView.evaluateJavascript(js, null);
    }

    private void triggerBrowsePageStep(boolean next) {
        if (webView == null || errorOverlay.getVisibility() == View.VISIBLE || customView != null) {
            return;
        }
        String selector = next
                ? ".page-nav-btn:last-of-type:not(:disabled)"
                : ".page-nav-btn:first-of-type:not(:disabled)";
        String js = "(function(){"
                + "if(location.pathname.indexOf('/player/')===0||document.querySelector('.modal-backdrop'))return;"
                + "var b=document.querySelector('" + selector + "');"
                + "if(b)b.click();"
                + "})()";
        webView.evaluateJavascript(js, null);
    }

    private void dispatchMediaKeyToWeb(String code, int legacyKeyCode) {
        String js = "(function(){"
                + "var ev=new KeyboardEvent('keydown',{key:'" + code + "',code:'" + code + "',bubbles:true,cancelable:true});"
                + "try{Object.defineProperty(ev,'keyCode',{value:" + legacyKeyCode + "});Object.defineProperty(ev,'which',{value:" + legacyKeyCode + "});}catch(e){}"
                + "window.dispatchEvent(ev);"
                + "})()";
        webView.evaluateJavascript(js, null);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveMode();
        }
    }

    @SuppressWarnings("deprecation")
    private void applyImmersiveMode() {
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false);
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
            }
        } else {
            View decor = window.getDecorView();
            decor.setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
            );
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            try {
                webView.evaluateJavascript(
                        "var vs=document.querySelectorAll('video');for(var i=0;i<vs.length;i++){try{vs[i].pause();}catch(e){}}",
                        null
                );
            } catch (Exception ignored) {}
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && backInvokedCallback != null) {
            try {
                getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backInvokedCallback);
            } catch (Exception ignored) {}
        }
        if (webView != null) {
            ViewGroup parent = (ViewGroup) webView.getParent();
            if (parent != null) {
                parent.removeView(webView);
            }
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private boolean isZhLocale() {
        return Locale.getDefault().getLanguage().startsWith("zh");
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                getResources().getDisplayMetrics()
        ));
    }

    private SSLSocketFactory createLegacySslSocketFactory() {
        try {
            TrustManagerFactory sysTmf = TrustManagerFactory.getInstance(
                    TrustManagerFactory.getDefaultAlgorithm()
            );
            sysTmf.init((KeyStore) null);
            final X509TrustManager sysTm = findX509TrustManager(sysTmf.getTrustManagers());

            KeyStore extraStore = KeyStore.getInstance(KeyStore.getDefaultType());
            extraStore.load(null, null);
            CertificateFactory cf = CertificateFactory.getInstance("X.509");
            int[] rawResIds = new int[]{
                    R.raw.isrg_root_x1,
                    R.raw.certum_trusted_network_ca,
                    R.raw.certum_trusted_root_ca
            };
            String[] aliases = new String[]{
                    "isrg_root_x1",
                    "certum_trusted_network_ca",
                    "certum_trusted_root_ca"
            };
            for (int i = 0; i < rawResIds.length; i++) {
                InputStream in = getResources().openRawResource(rawResIds[i]);
                try {
                    Certificate cert = cf.generateCertificate(in);
                    extraStore.setCertificateEntry(aliases[i], cert);
                } finally {
                    try {
                        in.close();
                    } catch (IOException ignored) {}
                }
            }

            TrustManagerFactory extraTmf = TrustManagerFactory.getInstance(
                    TrustManagerFactory.getDefaultAlgorithm()
            );
            extraTmf.init(extraStore);
            final X509TrustManager extraTm = findX509TrustManager(extraTmf.getTrustManagers());
            if (extraTm == null) {
                return null;
            }

            X509TrustManager compositeTm = new X509TrustManager() {
                @Override
                public void checkClientTrusted(X509Certificate[] chain, String authType) throws CertificateException {
                    if (sysTm != null) {
                        sysTm.checkClientTrusted(chain, authType);
                    } else {
                        extraTm.checkClientTrusted(chain, authType);
                    }
                }

                @Override
                public void checkServerTrusted(X509Certificate[] chain, String authType) throws CertificateException {
                    CertificateException firstErr = null;
                    if (sysTm != null) {
                        try {
                            sysTm.checkServerTrusted(chain, authType);
                            return;
                        } catch (CertificateException e) {
                            firstErr = e;
                        }
                    }
                    try {
                        extraTm.checkServerTrusted(chain, authType);
                    } catch (CertificateException e) {
                        if (firstErr != null) {
                            throw firstErr;
                        }
                        throw e;
                    }
                }

                @Override
                public X509Certificate[] getAcceptedIssuers() {
                    List<X509Certificate> merged = new ArrayList<>();
                    if (sysTm != null) {
                        X509Certificate[] sysIssuers = sysTm.getAcceptedIssuers();
                        if (sysIssuers != null) {
                            merged.addAll(Arrays.asList(sysIssuers));
                        }
                    }
                    X509Certificate[] extraIssuers = extraTm.getAcceptedIssuers();
                    if (extraIssuers != null) {
                        merged.addAll(Arrays.asList(extraIssuers));
                    }
                    return merged.toArray(new X509Certificate[0]);
                }
            };

            SSLContext ctx;
            try {
                ctx = SSLContext.getInstance("TLSv1.2");
            } catch (Exception ignored) {
                ctx = SSLContext.getInstance("TLS");
            }
            ctx.init(null, new TrustManager[]{compositeTm}, null);
            return ctx.getSocketFactory();
        } catch (Exception ignored) {
            return null;
        }
    }

    private X509TrustManager findX509TrustManager(TrustManager[] managers) {
        if (managers == null) return null;
        for (TrustManager tm : managers) {
            if (tm instanceof X509TrustManager) {
                return (X509TrustManager) tm;
            }
        }
        return null;
    }

    private WebResourceResponse fetchWithLegacyTrust(String initialUrl, Map<String, String> reqHeaders) {
        HttpURLConnection conn = null;
        try {
            URL currentUrl = new URL(initialUrl);
            int statusCode = -1;
            for (int hop = 0; hop <= 5; hop++) {
                HttpURLConnection nextConn = (HttpURLConnection) currentUrl.openConnection();
                if (nextConn instanceof HttpsURLConnection) {
                    ((HttpsURLConnection) nextConn).setSSLSocketFactory(legacySslSocketFactory);
                }
                nextConn.setRequestMethod("GET");
                nextConn.setInstanceFollowRedirects(false);
                nextConn.setConnectTimeout(10000);
                nextConn.setReadTimeout(15000);

                if (reqHeaders != null) {
                    for (Map.Entry<String, String> entry : reqHeaders.entrySet()) {
                        String key = entry.getKey();
                        String val = entry.getValue();
                        if (key == null || val == null) continue;
                        if (isSafeForwardedHeader(key)) {
                            nextConn.setRequestProperty(key, val);
                        }
                    }
                }

                statusCode = nextConn.getResponseCode();
                if (statusCode == HttpURLConnection.HTTP_MOVED_PERM
                        || statusCode == HttpURLConnection.HTTP_MOVED_TEMP
                        || statusCode == HttpURLConnection.HTTP_SEE_OTHER
                        || statusCode == 307
                        || statusCode == 308) {
                    String location = nextConn.getHeaderField("Location");
                    nextConn.disconnect();
                    if (location == null || location.trim().isEmpty() || hop == 5) {
                        return null;
                    }
                    URL resolved = new URL(currentUrl, location.trim());
                    String proto = resolved.getProtocol();
                    if (!"https".equalsIgnoreCase(proto) && !"http".equalsIgnoreCase(proto)) {
                        return null;
                    }
                    currentUrl = resolved;
                    continue;
                }

                conn = nextConn;
                break;
            }

            if (conn == null || statusCode <= 0) {
                return null;
            }

            String contentType = conn.getContentType();
            String mimeType = "application/octet-stream";
            String charset = null;
            if (contentType != null && !contentType.trim().isEmpty()) {
                String[] parts = contentType.split(";");
                if (parts.length > 0 && !parts[0].trim().isEmpty()) {
                    mimeType = parts[0].trim();
                }
                for (int i = 1; i < parts.length; i++) {
                    String p = parts[i].trim();
                    if (p.toLowerCase(Locale.ROOT).startsWith("charset=")) {
                        String cs = p.substring(8).trim();
                        if (cs.startsWith("\"") && cs.endsWith("\"") && cs.length() >= 2) {
                            cs = cs.substring(1, cs.length() - 1).trim();
                        }
                        if (!cs.isEmpty()) {
                            charset = cs;
                        }
                        break;
                    }
                }
            }

            String reasonPhrase = conn.getResponseMessage();
            if (reasonPhrase == null || reasonPhrase.trim().isEmpty()) {
                reasonPhrase = statusCode >= 400 ? "Error" : "OK";
            }

            boolean wasGzip = false;
            Map<String, List<String>> rawHeaders = conn.getHeaderFields();
            if (rawHeaders != null) {
                for (Map.Entry<String, List<String>> e : rawHeaders.entrySet()) {
                    if (e.getKey() != null && "content-encoding".equalsIgnoreCase(e.getKey()) && e.getValue() != null) {
                        for (String v : e.getValue()) {
                            if (v != null && v.toLowerCase(Locale.ROOT).contains("gzip")) {
                                wasGzip = true;
                                break;
                            }
                        }
                    }
                }
            }

            Map<String, String> responseHeaders = new HashMap<>();
            if (rawHeaders != null) {
                for (Map.Entry<String, List<String>> entry : rawHeaders.entrySet()) {
                    String key = entry.getKey();
                    List<String> values = entry.getValue();
                    if (key == null || values == null || values.isEmpty()) continue;
                    if ("transfer-encoding".equalsIgnoreCase(key)
                            || "connection".equalsIgnoreCase(key)
                            || "content-encoding".equalsIgnoreCase(key)) {
                        continue;
                    }
                    if (wasGzip && "content-length".equalsIgnoreCase(key)) {
                        continue;
                    }
                    StringBuilder joined = new StringBuilder();
                    for (int i = 0; i < values.size(); i++) {
                        String v = values.get(i);
                        if (v == null) continue;
                        if (joined.length() > 0) joined.append(", ");
                        joined.append(v);
                    }
                    if (joined.length() > 0) {
                        responseHeaders.put(key, joined.toString());
                    }
                }
            }

            InputStream rawStream = statusCode >= 400 ? conn.getErrorStream() : conn.getInputStream();
            final HttpURLConnection activeConn = conn;
            InputStream wrappedStream;
            if (rawStream != null) {
                wrappedStream = new FilterInputStream(rawStream) {
                    @Override
                    public void close() throws IOException {
                        try {
                            super.close();
                        } finally {
                            activeConn.disconnect();
                        }
                    }
                };
            } else {
                activeConn.disconnect();
                wrappedStream = new ByteArrayInputStream(new byte[0]);
            }

            return new WebResourceResponse(mimeType, charset, statusCode, reasonPhrase, responseHeaders, wrappedStream);
        } catch (Exception ignored) {
            if (conn != null) {
                try {
                    conn.disconnect();
                } catch (Exception ignore2) {}
            }
            return null;
        }
    }

    private boolean isSafeForwardedHeader(String name) {
        return "origin".equalsIgnoreCase(name)
                || "referer".equalsIgnoreCase(name)
                || "range".equalsIgnoreCase(name)
                || "accept".equalsIgnoreCase(name)
                || "user-agent".equalsIgnoreCase(name)
                || "if-none-match".equalsIgnoreCase(name)
                || "if-modified-since".equalsIgnoreCase(name);
    }
}
