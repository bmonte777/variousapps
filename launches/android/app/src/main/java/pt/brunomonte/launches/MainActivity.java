package pt.brunomonte.launches;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

/**
 * Capacitor activity plus the small "LaunchesNative" bridge the web code uses:
 * open links in the browser (as in 2.2) and, from 2.3, hand over the reentry alert list
 * and switch the background reentry check on or off. The back button walks the app's history.
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getBridge().getWebView().addJavascriptInterface(new NativeBridge(), "LaunchesNative");
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = getBridge().getWebView();
                if (wv.canGoBack()) {
                    wv.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    setEnabled(true);
                }
            }
        });
        openFromIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        openFromIntent(intent);
    }

    /** A tap on a reentry notification opens that object's page. */
    private void openFromIntent(Intent intent) {
        if (intent == null) return;
        int norad = intent.getIntExtra(ReentryAlerts.EXTRA_NORAD, 0);
        if (norad <= 0) return;
        intent.removeExtra(ReentryAlerts.EXTRA_NORAD);
        final String js = "location.hash='#/reentry/" + norad + "'";
        getBridge().getWebView().postDelayed(() -> getBridge().getWebView().evaluateJavascript(js, null), 600);
    }

    private void askNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33 &&
                ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            runOnUiThread(() -> ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7101));
        }
    }

    private class NativeBridge {
        @JavascriptInterface
        public void openUrl(final String url) {
            if (url == null || !url.matches("(?i)^https?://.+")) return;
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "No browser found to open the link", Toast.LENGTH_LONG).show();
                }
            });
        }

        /** JSON list of large objects: [{id, at, winH, title, body}]. Empty list = alerts off. */
        @JavascriptInterface
        public void setAlerts(String json) {
            try {
                boolean any = ReentryAlerts.setFromApp(getApplicationContext(), json);
                if (any) askNotificationPermission();
            } catch (Exception ignored) {
            }
        }

        /** Space-Track sign-in session off the main thread; the answer goes back to the page. */
        @JavascriptInterface
        public void spaceTrack(final String id, final String user, final String pass, final String urlsJson) {
            new Thread(() -> {
                final String out = SpaceTrack.run(user, pass, urlsJson);
                runOnUiThread(() -> getBridge().getWebView().evaluateJavascript(
                        "window.__launchesNativeDone(" + JSONObject.quote(id) + "," + JSONObject.quote(out) + ")", null));
            }, "spacetrack").start();
        }

        /** Background check of the Aerospace list every 6 hours, also with the app closed. */
        @JavascriptInterface
        public void setBackground(boolean on) {
            ReentryAlerts.scheduleCheck(getApplicationContext(), on);
            if (on) askNotificationPermission();
        }
    }
}
