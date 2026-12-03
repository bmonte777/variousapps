package pt.brunomonte.notebook;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.core.content.FileProvider;

import com.getcapacitor.BridgeActivity;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Hosts Notebook and Navios para Fotografar. Adds a small bridge (window.FieldToolsNative)
 * for the browser features Android's WebView leaves out: saving downloads,
 * printing, the clipboard and sharing PDFs. www/shared/native.js is the web side.
 */
public class MainActivity extends BridgeActivity {

    private static final String DOWNLOAD_SUBFOLDER = "Notebook";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView webView = getBridge().getWebView();
        webView.addJavascriptInterface(new NativeBridge(), "FieldToolsNative");

        // Back gesture: step back through pages (a tool -> the home screen)
        // and only leave the app from the home screen.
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
    }

    private void toastOnUi(final String msg) {
        runOnUiThread(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_LONG).show());
    }

    private class NativeBridge {

        /** Saves a file the page tried to download into Downloads/Notebook. */
        @JavascriptInterface
        public void saveFile(String name, String mimeType, String base64) {
            final String fileName = sanitize(name);
            final String type = (mimeType == null || mimeType.isEmpty()) ? "application/octet-stream" : mimeType;
            try {
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, type);
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH,
                            Environment.DIRECTORY_DOWNLOADS + "/" + DOWNLOAD_SUBFOLDER);
                    Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) throw new Exception("no storage available");
                    try (OutputStream out = resolver.openOutputStream(uri)) {
                        if (out == null) throw new Exception("could not open file");
                        out.write(data);
                    }
                    toastOnUi("Saved to Downloads/" + DOWNLOAD_SUBFOLDER + "/" + fileName);
                } else {
                    // Older Android: write to the app cache and hand it to the share sheet.
                    File dir = new File(getCacheDir(), "exports");
                    if (!dir.exists() && !dir.mkdirs()) throw new Exception("could not create folder");
                    File f = new File(dir, fileName);
                    try (FileOutputStream out = new FileOutputStream(f)) { out.write(data); }
                    Uri uri = FileProvider.getUriForFile(MainActivity.this,
                            getPackageName() + ".fileprovider", f);
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType(type);
                    send.putExtra(Intent.EXTRA_STREAM, uri);
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    runOnUiThread(() -> startActivity(Intent.createChooser(send, "Save " + fileName)));
                }
            } catch (Exception e) {
                toastOnUi("Could not save " + fileName + ": " + e.getMessage());
            }
        }

        /** Opens Android's print dialog for the current page (includes Save as PDF). */
        @JavascriptInterface
        public void print(final String title) {
            runOnUiThread(() -> {
                WebView webView = getBridge().getWebView();
                PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                String job = (title == null || title.isEmpty()) ? "Notebook" : title;
                pm.print(job, webView.createPrintDocumentAdapter(job),
                        new PrintAttributes.Builder().build());
            });
        }

        /** Copies text to the Android clipboard. */
        @JavascriptInterface
        public void copyText(final String text) {
            runOnUiThread(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                cm.setPrimaryClip(ClipData.newPlainText("Notebook", text));
            });
        }

        /** "Share as PDF": writes the PDF to the app cache and opens the Android share sheet. */
        @JavascriptInterface
        public void sharePdf(String name, String base64, final String title) {
            final String fileName = sanitize(name);
            try {
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                File dir = new File(getCacheDir(), "shared");
                if (!dir.exists() && !dir.mkdirs()) throw new Exception("could not create folder");
                File[] old = dir.listFiles();
                if (old != null) for (File o : old) { if (!o.getName().equals(fileName)) o.delete(); }
                File f = new File(dir, fileName);
                try (FileOutputStream out = new FileOutputStream(f)) { out.write(data); }
                final Uri uri = FileProvider.getUriForFile(MainActivity.this,
                        getPackageName() + ".fileprovider", f);
                final String subject = (title == null || title.isEmpty()) ? fileName : title;
                runOnUiThread(() -> {
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("application/pdf");
                    send.putExtra(Intent.EXTRA_STREAM, uri);
                    send.putExtra(Intent.EXTRA_SUBJECT, subject);
                    send.putExtra(Intent.EXTRA_TITLE, subject);
                    send.setClipData(ClipData.newRawUri(subject, uri));
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(send, "Share " + subject));
                });
            } catch (Exception e) {
                toastOnUi("Could not share " + fileName + ": " + e.getMessage());
            }
        }

        /** Opens an http(s) link in the default browser. */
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

        @JavascriptInterface
        public void toast(String msg) {
            toastOnUi(msg);
        }

        private String sanitize(String name) {
            String n = (name == null || name.trim().isEmpty()) ? "download" : name.trim();
            return n.replaceAll("[\\\\/:*?\"<>|]", "_");
        }
    }
}
