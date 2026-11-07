package pt.brunomonte.framegrab;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.projection.MediaProjectionConfig;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Base64;
import android.view.Window;

import androidx.activity.result.ActivityResult;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Framegrab's bridge: the capture session, the library files, saving, sharing and the clipboard. */
@CapacitorPlugin(name = "Framegrab")
public class FramegrabPlugin extends Plugin {

    private static volatile FramegrabPlugin instance;
    private static volatile String pendingId;
    private static volatile boolean pendingPick;
    private static volatile String pendingAction;

    private final ExecutorService io = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        instance = this;
        readIntent(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        readIntent(intent);
        if (pendingId != null || pendingAction != null) {
            JSObject o = takePendingObject();
            notifyListeners("open", o, true);
        }
    }

    private static void readIntent(Intent i) {
        if (i == null) return;
        String id = i.getStringExtra("captureId");
        if (id != null) {
            pendingId = id;
            pendingPick = i.getBooleanExtra("pick", false);
            i.removeExtra("captureId");
        }
        String action = i.getStringExtra("action");
        if (action != null) {
            pendingAction = action;
            i.removeExtra("action");
        }
    }

    private static JSObject takePendingObject() {
        JSObject o = new JSObject();
        if (pendingId != null) {
            o.put("id", pendingId);
            o.put("pick", pendingPick);
        }
        if (pendingAction != null) o.put("action", pendingAction);
        pendingId = null;
        pendingAction = null;
        pendingPick = false;
        return o;
    }

    static void captured(String id, boolean instant) {
        FramegrabPlugin p = instance;
        if (p == null) return;
        JSObject o = new JSObject();
        o.put("id", id);
        o.put("instant", instant);
        p.notifyListeners("captured", o);
    }

    static void sessionChanged(boolean running) {
        FramegrabPlugin p = instance;
        if (p == null) return;
        JSObject o = new JSObject();
        o.put("running", running);
        p.notifyListeners("session", o);
    }

    // ---------------------------------------------------------------- status and permissions
    @PluginMethod
    public void status(PluginCall call) {
        Context c = getContext();
        JSObject o = new JSObject();
        o.put("running", CaptureService.isRunning());
        o.put("overlay", Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c));
        o.put("notifications", NotificationManagerCompat.from(c).areNotificationsEnabled());
        o.put("xiaomi", Build.MANUFACTURER != null && Build.MANUFACTURER.toLowerCase().matches(".*(xiaomi|redmi|poco).*"));
        o.put("sdk", Build.VERSION.SDK_INT);
        o.put("pending", takePendingObject());
        call.resolve(o);
    }

    @PluginMethod
    public void takePending(PluginCall call) {
        call.resolve(takePendingObject());
    }

    @PluginMethod
    public void openOverlaySettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(i);
        } catch (ActivityNotFoundException e) {
            openAppDetails();
        }
        call.resolve();
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        openAppDetails();
        call.resolve();
    }

    /** Xiaomi / HyperOS keeps "pop-up windows while running in the background" on its own page. */
    @PluginMethod
    public void openXiaomiPermissions(PluginCall call) {
        Context c = getContext();
        Intent i = new Intent("miui.intent.action.APP_PERM_EDITOR");
        i.setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity");
        i.putExtra("extra_pkgname", c.getPackageName());
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            c.startActivity(i);
        } catch (Exception e) {
            openAppDetails();
        }
        call.resolve();
    }

    private void openAppDetails() {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33
                && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(getActivity(), new String[] { Manifest.permission.POST_NOTIFICATIONS }, 4242);
        }
        call.resolve();
    }

    // ---------------------------------------------------------------- session
    @PluginMethod
    public void configure(PluginCall call) {
        SharedPreferences.Editor e = CaptureService.prefs(getContext()).edit();
        if (call.hasOption("afterCapture")) e.putString("afterCapture", call.getString("afterCapture", "edit"));
        if (call.hasOption("bubble")) e.putBoolean("bubble", Boolean.TRUE.equals(call.getBoolean("bubble", true)));
        if (call.hasOption("bubbleSize")) e.putInt("bubbleSize", call.getInt("bubbleSize", 52));
        if (call.hasOption("bubbleOpacity")) e.putFloat("bubbleOpacity", call.getFloat("bubbleOpacity", 0.9f));
        if (call.hasOption("bubbleDelay")) e.putInt("bubbleDelay", call.getInt("bubbleDelay", 0));
        if (call.hasOption("bubbleBg")) e.putInt("bubbleBg", CaptureService.parseColor(call.getString("bubbleBg"), 0xFF15171C));
        if (call.hasOption("bubbleFg")) e.putInt("bubbleFg", CaptureService.parseColor(call.getString("bubbleFg"), 0xFFF0ECE2));
        if (call.hasOption("bubbleAccent")) e.putInt("bubbleAccent", CaptureService.parseColor(call.getString("bubbleAccent"), 0xFFFFB020));
        e.apply();
        CaptureService svc = CaptureService.running;
        if (svc != null) svc.reloadPrefs();
        call.resolve();
    }

    @PluginMethod
    public void startSession(PluginCall call) {
        if (CaptureService.isRunning()) {
            JSObject o = new JSObject();
            o.put("granted", true);
            call.resolve(o);
            return;
        }
        if (Build.VERSION.SDK_INT >= 33
                && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(getActivity(), new String[] { Manifest.permission.POST_NOTIFICATIONS }, 4243);
        }
        MediaProjectionManager mpm = (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        Intent consent = Build.VERSION.SDK_INT >= 34
                ? mpm.createScreenCaptureIntent(MediaProjectionConfig.createConfigForDefaultDisplay())
                : mpm.createScreenCaptureIntent();
        startActivityForResult(call, consent, "projectionResult");
    }

    @ActivityCallback
    private void projectionResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject o = new JSObject();
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            Intent i = new Intent(getContext(), CaptureService.class)
                    .setAction(CaptureService.ACTION_START)
                    .putExtra(CaptureService.EXTRA_CODE, result.getResultCode())
                    .putExtra(CaptureService.EXTRA_DATA, result.getData());
            try {
                ContextCompat.startForegroundService(getContext(), i);
                o.put("granted", true);
            } catch (Exception e) {
                o.put("granted", false);
                o.put("error", e.getMessage());
            }
        } else {
            o.put("granted", false);
        }
        call.resolve(o);
    }

    @PluginMethod
    public void stopSession(PluginCall call) {
        if (CaptureService.running != null) {
            Intent i = new Intent(getContext(), CaptureService.class).setAction(CaptureService.ACTION_STOP);
            try { getContext().startService(i); } catch (Exception ignored) {}
        }
        call.resolve();
    }

    @PluginMethod
    public void capture(PluginCall call) {
        if (!CaptureService.isRunning()) {
            call.reject("Capture is not switched on", "not-running");
            return;
        }
        long delay = call.getInt("delay", 3) * 1000L;
        CaptureService.running.requestCapture(delay);
        // Leave Framegrab so the screen behind it is what gets captured.
        Activity a = getActivity();
        if (a != null && Boolean.TRUE.equals(call.getBoolean("leave", true))) a.moveTaskToBack(true);
        call.resolve();
    }

    @PluginMethod
    public void setImmersive(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        Activity a = getActivity();
        a.runOnUiThread(() -> {
            Window w = a.getWindow();
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
            if (on) {
                c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsetsCompat.Type.systemBars());
            } else {
                c.show(WindowInsetsCompat.Type.systemBars());
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void moveToBack(PluginCall call) {
        Activity a = getActivity();
        if (a != null) a.moveTaskToBack(true);
        call.resolve();
    }

    // ---------------------------------------------------------------- library
    @PluginMethod
    public void libraryDir(PluginCall call) {
        JSObject o = new JSObject();
        o.put("path", CaptureStore.dir(getContext()).getAbsolutePath());
        call.resolve(o);
    }

    @PluginMethod
    public void list(PluginCall call) {
        io.execute(() -> {
            try {
                JSObject o = new JSObject();
                o.put("items", new JSArray(CaptureStore.list(getContext()).toString()));
                call.resolve(o);
            } catch (Exception e) {
                call.reject("Could not read the library: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void remove(PluginCall call) {
        JSArray ids = call.getArray("ids");
        io.execute(() -> {
            try {
                for (int k = 0; k < ids.length(); k++) CaptureStore.delete(getContext(), ids.getString(k));
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void readDoc(PluginCall call) {
        io.execute(() -> {
            try {
                File f = CaptureStore.doc(getContext(), call.getString("id"));
                JSObject o = new JSObject();
                if (f.exists()) o.put("text", new String(CaptureStore.readAll(f), "UTF-8"));
                call.resolve(o);
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void writeDoc(PluginCall call) {
        io.execute(() -> {
            try {
                File f = CaptureStore.doc(getContext(), call.getString("id"));
                String text = call.getString("text");
                if (text == null) {
                    //noinspection ResultOfMethodCallIgnored
                    f.delete();
                } else {
                    CaptureStore.writeBytes(f, text.getBytes("UTF-8"));
                }
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void writeThumb(PluginCall call) {
        io.execute(() -> {
            try {
                CaptureStore.writeBytes(CaptureStore.thumb(getContext(), call.getString("id")), decode(call.getString("data")));
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    /** Crops a capture's file in place (the area chosen right after capturing). */
    @PluginMethod
    public void cropCapture(PluginCall call) {
        String id = call.getString("id");
        int x = call.getInt("x", 0), y = call.getInt("y", 0), w = call.getInt("w", 0), h = call.getInt("h", 0);
        io.execute(() -> {
            try {
                File f = CaptureStore.png(getContext(), id);
                Bitmap src = BitmapFactory.decodeFile(f.getAbsolutePath());
                if (src == null) throw new Exception("Could not open the capture");
                int cx = Math.max(0, Math.min(src.getWidth() - 1, x));
                int cy = Math.max(0, Math.min(src.getHeight() - 1, y));
                int cw = Math.max(1, Math.min(src.getWidth() - cx, w));
                int ch = Math.max(1, Math.min(src.getHeight() - cy, h));
                Bitmap out = Bitmap.createBitmap(src, cx, cy, cw, ch);
                CaptureStore.writeBitmap(out, f);
                CaptureStore.writeThumb(out, CaptureStore.thumb(getContext(), id));
                if (out != src) out.recycle();
                src.recycle();
                JSObject o = new JSObject();
                o.put("width", cw);
                o.put("height", ch);
                call.resolve(o);
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void replaceCapture(PluginCall call) {
        String id = call.getString("id");
        String data = call.getString("data");
        io.execute(() -> {
            try {
                byte[] bytes = decode(data);
                Bitmap b = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (b == null) throw new Exception("Bad image");
                CaptureStore.writeBitmap(b, CaptureStore.png(getContext(), id));
                CaptureStore.writeThumb(b, CaptureStore.thumb(getContext(), id));
                b.recycle();
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    // ---------------------------------------------------------------- export
    @PluginMethod
    public void saveToGallery(PluginCall call) {
        String data = call.getString("data");
        String name = call.getString("name", CaptureStore.defaultName());
        String mime = call.getString("mime", "image/png");
        io.execute(() -> {
            try {
                String where = CaptureStore.saveShared(getContext(), decode(data), name, mime);
                JSObject o = new JSObject();
                o.put("location", where);
                call.resolve(o);
            } catch (Exception e) {
                call.reject("Could not save: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void saveOriginal(PluginCall call) {
        String id = call.getString("id");
        String name = call.getString("name", CaptureStore.defaultName());
        io.execute(() -> {
            try {
                byte[] bytes = CaptureStore.readAll(CaptureStore.png(getContext(), id));
                String where = CaptureStore.saveShared(getContext(), bytes, name, "image/png");
                JSObject o = new JSObject();
                o.put("location", where);
                call.resolve(o);
            } catch (Exception e) {
                call.reject("Could not save: " + e.getMessage());
            }
        });
    }

    private Uri cacheUri(String folder, String name, byte[] bytes) throws Exception {
        File d = new File(getContext().getCacheDir(), folder);
        //noinspection ResultOfMethodCallIgnored
        d.mkdirs();
        File[] old = d.listFiles();
        if (old != null) for (File f : old) //noinspection ResultOfMethodCallIgnored
            f.delete();
        File f = new File(d, name.replaceAll("[\\\\/:*?\"<>|]", "-"));
        CaptureStore.writeBytes(f, bytes);
        return FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
    }

    @PluginMethod
    public void share(PluginCall call) {
        String data = call.getString("data");
        String name = call.getString("name", "Framegrab.png");
        String mime = call.getString("mime", "image/png");
        io.execute(() -> {
            try {
                Uri uri = cacheUri("share", name, decode(data));
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType(mime);
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.setClipData(ClipData.newRawUri(name, uri));
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                Intent chooser = Intent.createChooser(send, "Share screenshot");
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                getActivity().runOnUiThread(() -> {
                    try {
                        getActivity().startActivity(chooser);
                        call.resolve();
                    } catch (Exception e) {
                        call.reject("Nothing can share this: " + e.getMessage());
                    }
                });
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void copyImage(PluginCall call) {
        String data = call.getString("data");
        io.execute(() -> {
            try {
                Uri uri = cacheUri("clip", "Framegrab.png", decode(data));
                getActivity().runOnUiThread(() -> {
                    try {
                        ClipboardManager cm = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
                        cm.setPrimaryClip(ClipData.newUri(getContext().getContentResolver(), "Screenshot", uri));
                        call.resolve();
                    } catch (Exception e) {
                        call.reject(e.getMessage());
                    }
                });
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    private static byte[] decode(String data) {
        if (data == null) return new byte[0];
        int i = data.indexOf("base64,");
        return Base64.decode(i >= 0 ? data.substring(i + 7) : data, Base64.DEFAULT);
    }
}
