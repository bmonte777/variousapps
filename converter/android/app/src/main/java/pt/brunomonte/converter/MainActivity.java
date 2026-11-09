package pt.brunomonte.converter;

import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

/**
 * Besides hosting the web app, it passes text from other apps (the "Convert" entry in the
 * selection menu, or Share) to the page's quick line.
 */
public class MainActivity extends BridgeActivity {
    private final Handler handler = new Handler(Looper.getMainLooper());

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        deliver(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        deliver(intent);
    }

    private void deliver(Intent intent) {
        if (intent == null) return;
        CharSequence text = null;
        if (Intent.ACTION_PROCESS_TEXT.equals(intent.getAction())) {
            text = intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT);
        } else if (Intent.ACTION_SEND.equals(intent.getAction())) {
            text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        }
        if (text == null || text.toString().trim().isEmpty()) return;
        String first = text.toString().trim().split("\\r?\\n")[0];
        if (first.length() > 300) first = first.substring(0, 300);
        send(first, 0);
    }

    /** The page may still be loading on a cold start, so try a few times. */
    private void send(final String text, final int attempt) {
        handler.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (getBridge() == null || getBridge().getWebView() == null) {
                    if (attempt < 20) send(text, attempt + 1);
                    return;
                }
                WebView web = getBridge().getWebView();
                String js = "(function(){if(window.converterReceive){window.converterReceive(" + JSONObject.quote(text) + ");return 'ok';}return 'wait';})()";
                web.evaluateJavascript(js, value -> {
                    if (value != null && value.contains("wait") && attempt < 20) send(text, attempt + 1);
                });
            }
        }, attempt == 0 ? 300 : 400);
    }
}
