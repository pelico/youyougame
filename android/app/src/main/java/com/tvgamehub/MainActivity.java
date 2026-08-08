package com.tvgamehub;

import android.annotation.SuppressLint;
import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;

/**
 * 安卓 TV 游戏浏览器壳。
 * - 首次启动让用户输入网址，存到 SharedPreferences，之后直接加载。
 * - 遥控器返回键：WebView 能回退就回退，否则退出。
 * - 菜单键(KEYCODE_MENU) 或遥控器"设置"按钮：弹出改网址对话框。
 */
public class MainActivity extends AppCompatActivity {

    private static final String PREFS = "tv_game_hub";
    private static final String KEY_URL = "home_url";
    // 预设默认网址，首次打开直接加载，按菜单键可改
    private static final String DEFAULT_URL = "https://yx.111312.xyz";

    private WebView webView;
    private SharedPreferences prefs;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE);

        // 全屏沉浸
        getWindow().setFlags(
                WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        webView = new WebView(this);
        setContentView(webView);
        configureWebView();

        // 首次直接用预设地址，不弹框；用户按菜单键可改
        String url = prefs.getString(KEY_URL, DEFAULT_URL);
        webView.loadUrl(url);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView() {
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // localStorage / sessionStorage
        s.setDatabaseEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setSupportZoom(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient());
        // 透明背景，避免白闪
        webView.setBackgroundColor(Color.parseColor("#1a1a2e"));
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        // 菜单键 / KEYCODE_BUTTON_1（部分遥控器的"设置"键）→ 改网址
        if (keyCode == KeyEvent.KEYCODE_MENU
                || keyCode == KeyEvent.KEYCODE_BUTTON_1) {
            showUrlDialog();
            return true;
        }
        // 返回键交给 onBackPressed 处理
        return super.onKeyDown(keyCode, event);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            setContentView(new View(this));
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    /** 弹出修改网址对话框（按菜单键触发）。取消即关闭，不影响当前页面。 */
    private void showUrlDialog() {
        final EditText input = new EditText(this);
        input.setSingleLine(true);
        input.setImeOptions(EditorInfo.IME_ACTION_DONE);
        input.setHint("https://xxx.your-domain.xyz");
        input.setText(prefs.getString(KEY_URL, DEFAULT_URL));
        input.setSelection(input.getText().length());

        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setPadding(48, 32, 48, 16);
        container.addView(input);

        TextView hint = new TextView(this);
        hint.setText("修改游戏中心网址（按遥控器菜单键可再次打开）");
        hint.setPadding(48, 24, 48, 0);
        hint.setTextColor(Color.LTGRAY);
        container.addView(hint, 0);

        new AlertDialog.Builder(this)
                .setTitle("游戏中心网址")
                .setView(container)
                .setCancelable(true)
                .setPositiveButton("保存并打开", (d, w) -> {
                    String url = input.getText().toString().trim();
                    if (url.isEmpty()) return;
                    if (!url.startsWith("http://") && !url.startsWith("https://")) {
                        url = "https://" + url;
                    }
                    prefs.edit().putString(KEY_URL, url).apply();
                    if (webView != null) webView.loadUrl(url);
                })
                .setNegativeButton("取消", null)
                .show();
    }
}
