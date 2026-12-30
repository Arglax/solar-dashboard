package com.arglax.solarhome;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;

/** Shows the Solar home site full screen. Only that site ever loads here; every other link opens in the browser. */
public class MainActivity extends Activity {
    private static final int PICK_FILES = 1, SAVE_FILE = 2;
    private static final Pattern TOKEN = Pattern.compile("[A-Za-z0-9-]{1,39}\\.[0-9a-f]{20,40}\\.[A-Za-z0-9_-]{43}");

    private String site;
    private FrameLayout root;
    private WebView web;
    private View offline;
    private ValueCallback<Uri[]> picking;
    private String saving;
    private String wanted;
    private boolean failed;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        site = getString(R.string.site);
        root = new FrameLayout(this);
        root.setOnApplyWindowInsetsListener((v, in) -> pad(v, in));
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        offline = offlineView();
        root.addView(offline, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        edgeToEdge();
        dark((getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(Math.round(100 * Math.min(1.3f, getResources().getConfiguration().fontScale)));
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setVerticalScrollBarEnabled(false);
        web.addJavascriptInterface(new Bridge(), "SolarApp");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        if (state == null || web.restoreState(state) == null) open(getIntent());
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i.getData() != null) open(i);
    }

    /** Opens the dashboard, or a family link that came in as solarhome://join/... */
    private void open(Intent i) {
        Uri u = i.getData();
        String token = u != null && "solarhome".equals(u.getScheme()) && "join".equals(u.getHost()) ? u.getLastPathSegment() : null;
        if (token != null && TOKEN.matcher(token).matches()) {
            load(site + "#/join/" + token);
        } else if (web.getUrl() == null || token != null) {
            load(site);
            if (token != null) toast(R.string.bad_link);
        }
    }

    private void load(String url) {
        wanted = url;
        failed = false;
        web.loadUrl(url);
    }

    private boolean ours(Uri u) {
        Uri home = Uri.parse(site);
        return home.getScheme().equals(u.getScheme()) && home.getEncodedAuthority().equals(u.getEncodedAuthority())
                && u.getPath() != null && u.getPath().startsWith(home.getPath());
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (ours(u)) return false;
            if ("https".equals(u.getScheme())) start(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
            return true;
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (!r.isForMainFrame()) return;
            failed = true;
            offline.setVisibility(View.VISIBLE);
            v.loadUrl("about:blank");            // a second failure on Android's own error page is not reported
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            if (failed || !ours(Uri.parse(url)) || offline.getVisibility() != View.VISIBLE) return;
            offline.setVisibility(View.GONE);
            v.clearHistory();
        }

        @Override
        public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) {
            recreate();                          // Android closed the page to free memory: open it again instead of crashing
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
            if (picking != null) picking.onReceiveValue(null);
            picking = done;
            // File managers disagree on the type of a CSV file, so offer every file. The page checks what it gets.
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            try { startActivityForResult(i, PICK_FILES); return true; } catch (ActivityNotFoundException e) { picking = null; return false; }
        }
    }

    /** The only things the page can ask of the app. */
    private class Bridge {
        @JavascriptInterface
        public void dark(boolean on) { runOnUiThread(() -> MainActivity.this.dark(on)); }

        @JavascriptInterface
        public void print() {
            runOnUiThread(() -> getSystemService(PrintManager.class).print(getString(R.string.app_name), web.createPrintDocumentAdapter("solar-home-report"), new PrintAttributes.Builder().build()));
        }

        @JavascriptInterface
        public void save(String name, String text) {
            runOnUiThread(() -> {
                saving = text;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("text/csv").putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(i, SAVE_FILE); } catch (ActivityNotFoundException e) { saving = null; toast(R.string.not_saved); }
            });
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == PICK_FILES && picking != null) {
            Uri[] out = null;
            if (result == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    out = new Uri[data.getClipData().getItemCount()];
                    for (int i = 0; i < out.length; i++) out[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) out = new Uri[]{data.getData()};
            }
            picking.onReceiveValue(out);
            picking = null;
        } else if (code == SAVE_FILE) {
            String text = saving;
            saving = null;
            if (result != RESULT_OK || data == null || data.getData() == null || text == null) return;
            Uri to = data.getData();
            new Thread(() -> {
                int said = R.string.saved;
                try (OutputStream o = getContentResolver().openOutputStream(to, "wt")) { o.write(text.getBytes(StandardCharsets.UTF_8)); } catch (Exception e) { said = R.string.not_saved; }
                int m = said;
                runOnUiThread(() -> toast(m));
            }).start();
        }
    }

    private void start(Intent i) {
        try { startActivity(i); } catch (ActivityNotFoundException e) { toast(R.string.no_browser); }
    }

    private void toast(int text) { Toast.makeText(this, text, Toast.LENGTH_LONG).show(); }

    private View offlineView() {
        LinearLayout box = new LinearLayout(this);
        int p = Math.round(24 * getResources().getDisplayMetrics().density);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(p, p * 2, p, p);
        box.setBackgroundColor(getColor(R.color.bg));
        box.setClickable(true);
        TextView t = new TextView(this);
        t.setText(R.string.offline);
        t.setTextSize(18);
        t.setTextColor(getColor(R.color.ink));
        Button b = new Button(this);
        b.setText(R.string.again);
        b.setAllCaps(false);
        b.setOnClickListener(v -> load(wanted == null ? site : wanted));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
        lp.topMargin = p;
        box.addView(t);
        box.addView(b, lp);
        box.setVisibility(View.GONE);
        return box;
    }

    private void edgeToEdge() {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) w.setDecorFitsSystemWindows(false);
        else w.getDecorView().setSystemUiVisibility(w.getDecorView().getSystemUiVisibility() | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        if (Build.VERSION.SDK_INT >= 29) w.setNavigationBarContrastEnforced(false);
    }

    @SuppressWarnings("deprecation")
    private WindowInsets pad(View v, WindowInsets in) {
        if (Build.VERSION.SDK_INT >= 30) {
            Insets b = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(b.left, b.top, b.right, b.bottom);
            return WindowInsets.CONSUMED;        // otherwise the page would leave the same space again
        }
        v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
        return in.consumeSystemWindowInsets();
    }

    /** Colors the space behind the status and navigation bars to match the page. */
    @SuppressWarnings("deprecation")
    private void dark(boolean on) {
        root.setBackgroundColor(on ? 0xFF12161B : 0xFFF3F4F6);
        View d = getWindow().getDecorView();
        int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        d.setSystemUiVisibility(on ? d.getSystemUiVisibility() & ~light : d.getSystemUiVisibility() | light);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack() && offline.getVisibility() != View.VISIBLE) web.goBack(); else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

    @Override
    protected void onPause() { super.onPause(); web.onPause(); }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); }

    @Override
    protected void onDestroy() {
        ((ViewGroup) web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
