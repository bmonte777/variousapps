package pt.brunomonte.framegrab;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.ComponentCallbacks;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaMetadataRetriever;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.service.quicksettings.TileService;
import android.content.ComponentName;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.io.File;
import java.nio.ByteBuffer;
import java.util.Locale;

/**
 * Holds the screen-capture session (MediaProjection) while the user works in other apps, the
 * floating button, and the notification with Capture actions. Frames from the virtual display
 * are kept one at a time (the newest), so a capture just converts that frame - no extra wait.
 */
public class CaptureService extends Service {

    static final String ACTION_START = "pt.brunomonte.framegrab.START";
    static final String ACTION_CAPTURE = "pt.brunomonte.framegrab.CAPTURE";
    static final String ACTION_STOP = "pt.brunomonte.framegrab.STOP";
    static final String ACTION_PREFS = "pt.brunomonte.framegrab.PREFS";
    static final String ACTION_REC_PAUSE = "pt.brunomonte.framegrab.REC_PAUSE";
    static final String ACTION_REC_RESUME = "pt.brunomonte.framegrab.REC_RESUME";
    static final String ACTION_REC_STOP = "pt.brunomonte.framegrab.REC_STOP";
    static final String EXTRA_RECORD = "record";
    static final int REC_IDLE = 0, REC_COUNTDOWN = 1, REC_RECORDING = 2, REC_PAUSED = 3, REC_FINISHING = 4;
    static final String EXTRA_CODE = "resultCode";
    static final String EXTRA_DATA = "resultData";
    static final String EXTRA_DELAY = "delayMs";

    static final String CH_SESSION = "session";
    static final String CH_DONE = "done";
    static final int NOTIF_SESSION = 71;
    static final int NOTIF_DONE = 72;

    static volatile CaptureService running;

    private final Object frameLock = new Object();
    private MediaProjection projection;
    private VirtualDisplay display;
    private ImageReader reader;
    private Image held;
    private long heldAt;
    private HandlerThread thread;
    private Handler bg;
    private final Handler main = new Handler(Looper.getMainLooper());
    private int width, height, dpi;

    private WindowManager wm;
    private BubbleView bubble;
    private WindowManager.LayoutParams bubbleLp;
    private boolean capturing;
    private boolean pickForRecord;
    private long hiddenAt;
    private String lastId;

    // recording
    private ScreenRecorder recorder;
    private int recPhase = REC_IDLE;
    private int recCount;
    private boolean recCancel;
    private long recAccumMs, recSegStart;
    private int[] recCrop;
    private int recW, recH, recScreenW, recScreenH;
    private String recId;
    private boolean recSound;
    private View menuView;
    private final Runnable menuTimeout = this::hideMenu;
    private final Runnable recTick = new Runnable() {
        @Override public void run() {
            if (bubble != null) bubble.setRec(recPhase == REC_RECORDING ? 1 : recPhase == REC_PAUSED ? 2 : 0, recElapsedText());
            if (recPhase == REC_RECORDING || recPhase == REC_PAUSED) main.postDelayed(this, 500);
        }
    };

    private final ComponentCallbacks configWatcher = new ComponentCallbacks() {
        @Override public void onConfigurationChanged(Configuration c) {
            main.postDelayed(CaptureService.this::resizeIfNeeded, 350);
            main.postDelayed(CaptureService.this::keepBubbleOnScreen, 400);
        }
        @Override public void onLowMemory() {}
    };

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences("framegrab", Context.MODE_PRIVATE);
    }

    static boolean isRunning() {
        return running != null && running.projection != null;
    }

    // ------------------------------------------------------------------ lifecycle
    @Override public IBinder onBind(Intent intent) { return null; }

    @Override
    public void onCreate() {
        super.onCreate();
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        thread = new HandlerThread("framegrab-frames");
        thread.start();
        bg = new Handler(thread.getLooper());
        createChannels(this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_START.equals(action)) {
            startForegroundCompat();
            if (projection == null) {
                int code = intent.getIntExtra(EXTRA_CODE, Activity.RESULT_CANCELED);
                Intent data = Build.VERSION.SDK_INT >= 33
                        ? intent.getParcelableExtra(EXTRA_DATA, Intent.class)
                        : intent.getParcelableExtra(EXTRA_DATA);
                try {
                    MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
                    projection = data == null ? null : mpm.getMediaProjection(code, data);
                } catch (Exception e) {
                    projection = null;
                }
                if (projection == null) {
                    stopEverything();
                    return START_NOT_STICKY;
                }
                projection.registerCallback(new MediaProjection.Callback() {
                    @Override public void onStop() { main.post(CaptureService.this::stopEverything); }
                }, main);
                setupDisplay();
                registerComponentCallbacks(configWatcher);
            }
            running = this;
            applyPrefs();
            FramegrabPlugin.sessionChanged(true);
            refreshTile();
        } else if (ACTION_CAPTURE.equals(action)) {
            if (projection == null) {
                stopEverything();
                return START_NOT_STICKY;
            }
            requestCapture(intent.getLongExtra(EXTRA_DELAY, 0));
        } else if (ACTION_PREFS.equals(action)) {
            if (projection != null) applyPrefs();
        } else if (ACTION_REC_PAUSE.equals(action)) {
            pauseRecording();
        } else if (ACTION_REC_RESUME.equals(action)) {
            resumeRecording();
        } else if (ACTION_REC_STOP.equals(action)) {
            stopRecording();
        } else if (ACTION_STOP.equals(action)) {
            stopEverything();
        } else if (projection == null) {
            // Restarted by the system without a session: nothing to resume.
            stopEverything();
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        teardown();
        if (thread != null) thread.quitSafely();
        super.onDestroy();
    }

    private void stopEverything() {
        teardown();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private void teardown() {
        if (running == this) running = null;
        if (recorder != null && (recPhase == REC_RECORDING || recPhase == REC_PAUSED)) {
            recPhase = REC_FINISHING;
            recorder.stop();
        }
        hideMenu();
        removeBubble();
        try { unregisterComponentCallbacks(configWatcher); } catch (Exception ignored) {}
        synchronized (frameLock) {
            if (held != null) { held.close(); held = null; }
        }
        if (display != null) { display.release(); display = null; }
        if (reader != null) { reader.close(); reader = null; }
        if (projection != null) {
            MediaProjection p = projection;
            projection = null;
            try { p.stop(); } catch (Exception ignored) {}
        }
        FramegrabPlugin.sessionChanged(false);
        refreshTile();
    }

    private void refreshTile() {
        try {
            TileService.requestListeningState(this, new ComponentName(this, CaptureTileService.class));
            TileService.requestListeningState(this, new ComponentName(this, RecordTileService.class));
        } catch (Exception ignored) {}
    }

    // ------------------------------------------------------------------ notification
    static void createChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        NotificationChannel s = new NotificationChannel(CH_SESSION, "Capture ready", NotificationManager.IMPORTANCE_LOW);
        s.setDescription("Shown while Framegrab is ready to capture, with Capture buttons");
        s.setShowBadge(false);
        nm.createNotificationChannel(s);
        NotificationChannel d = new NotificationChannel(CH_DONE, "Screenshot or video ready", NotificationManager.IMPORTANCE_HIGH);
        d.setDescription("Tap to edit a capture when Framegrab cannot open by itself");
        nm.createNotificationChannel(d);
    }

    private PendingIntent trampoline(int req, long delay) {
        Intent t = new Intent(this, TrampolineActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS)
                .putExtra(EXTRA_DELAY, delay);
        return PendingIntent.getActivity(this, req, t, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private PendingIntent recordTrampoline(int req) {
        Intent t = new Intent(this, TrampolineActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS)
                .putExtra(EXTRA_RECORD, true);
        return PendingIntent.getActivity(this, req, t, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private PendingIntent serviceAction(int req, String action) {
        Intent i = new Intent(this, CaptureService.class).setAction(action);
        return PendingIntent.getService(this, req, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private PendingIntent openApp(int req, String captureId) {
        Intent i = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (captureId != null) i.putExtra("captureId", captureId).putExtra("pick", false);
        return PendingIntent.getActivity(this, req, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification buildNotification(String text) {
        if (recPhase == REC_RECORDING || recPhase == REC_PAUSED || recPhase == REC_FINISHING) return buildRecNotification();
        Intent stop = new Intent(this, CaptureService.class).setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(this, 3, stop, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(this, CH_SESSION)
                .setSmallIcon(R.drawable.ic_stat_framegrab)
                .setContentTitle("Framegrab is ready")
                .setContentText(text)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .setContentIntent(openApp(4, lastId))
                .addAction(0, "Capture", trampoline(1, 650))
                .addAction(0, "Record", recordTrampoline(2))
                .addAction(0, "Stop", stopPi)
                .build();
    }

    private Notification buildRecNotification() {
        boolean paused = recPhase == REC_PAUSED;
        boolean finishing = recPhase == REC_FINISHING;
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CH_SESSION)
                .setSmallIcon(R.drawable.ic_stat_framegrab)
                .setContentTitle(finishing ? "Saving the video" : paused ? "Recording paused" : "Recording the screen")
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .setContentIntent(openApp(4, null));
        if (recPhase == REC_RECORDING) {
            b.setUsesChronometer(true).setShowWhen(true).setWhen(recSegStart - recAccumMs).setContentText("Tap Stop when you are done");
        } else if (paused) {
            b.setShowWhen(false).setContentText("Paused at " + recElapsedText());
        } else {
            b.setShowWhen(false).setContentText("Putting the video together");
        }
        if (!finishing) {
            b.addAction(0, paused ? "Resume" : "Pause", serviceAction(paused ? 6 : 5, paused ? ACTION_REC_RESUME : ACTION_REC_PAUSE));
            b.addAction(0, "Stop", serviceAction(7, ACTION_REC_STOP));
        }
        return b.build();
    }

    private boolean hasMicPermission() {
        return ContextCompat.checkSelfPermission(this, android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private void startForegroundCompat() {
        Notification n = buildNotification("Tap Capture here, the floating button or the Quick Settings tile");
        int type = Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION : 0;
        // With the microphone allowed, sound can be recorded while Framegrab is in the background.
        if (Build.VERSION.SDK_INT >= 30 && hasMicPermission()) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
        try {
            ServiceCompat.startForeground(this, NOTIF_SESSION, n, type);
        } catch (Exception e) {
            ServiceCompat.startForeground(this, NOTIF_SESSION, n, Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION : 0);
        }
    }

    /** Called while Framegrab is open, e.g. right after the microphone was allowed. */
    void refreshForeground() {
        main.post(() -> { if (projection != null) startForegroundCompat(); });
    }

    private void updateNotification(String text) {
        if (text == null) text = "Tap Capture here, the floating button or the Quick Settings tile";
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        try { nm.notify(NOTIF_SESSION, buildNotification(text)); } catch (Exception ignored) {}
    }

    // ------------------------------------------------------------------ frames
    private int[] screenSize() {
        if (Build.VERSION.SDK_INT >= 30) {
            Rect b = wm.getMaximumWindowMetrics().getBounds();
            return new int[] { b.width(), b.height() };
        }
        DisplayMetrics m = new DisplayMetrics();
        //noinspection deprecation
        wm.getDefaultDisplay().getRealMetrics(m);
        return new int[] { m.widthPixels, m.heightPixels };
    }

    @SuppressLint("WrongConstant")
    private void setupDisplay() {
        int[] s = screenSize();
        width = s[0];
        height = s[1];
        dpi = getResources().getDisplayMetrics().densityDpi;
        reader = newReader(width, height);
        display = projection.createVirtualDisplay("Framegrab", width, height, dpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, reader.getSurface(), null, bg);
    }

    @SuppressLint("WrongConstant")
    private ImageReader newReader(int w, int h) {
        ImageReader r = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 3);
        r.setOnImageAvailableListener(ir -> {
            Image img;
            try {
                img = ir.acquireLatestImage();
            } catch (Exception e) {
                return;
            }
            if (img == null) return;
            synchronized (frameLock) {
                if (ir != reader) { img.close(); return; }
                if (held != null) held.close();
                held = img;
                heldAt = SystemClock.uptimeMillis();
            }
        }, bg);
        return r;
    }

    private void resizeIfNeeded() {
        if (projection == null || display == null || recPhase != REC_IDLE) return;
        int[] s = screenSize();
        if (s[0] == width && s[1] == height) return;
        bg.post(() -> {
            if (projection == null || display == null) return;
            ImageReader old = reader;
            width = s[0];
            height = s[1];
            ImageReader fresh = newReader(width, height);
            synchronized (frameLock) {
                if (held != null) { held.close(); held = null; }
                reader = fresh;
            }
            display.resize(width, height, dpi);
            display.setSurface(fresh.getSurface());
            if (old != null) old.close();
        });
    }

    private Bitmap frameToBitmap() {
        synchronized (frameLock) {
            if (held == null) return null;
            Image.Plane p = held.getPlanes()[0];
            ByteBuffer buf = p.getBuffer();
            buf.rewind();
            int ps = p.getPixelStride();
            int rs = p.getRowStride();
            int w = held.getWidth();
            int h = held.getHeight();
            int padded = rs / ps;
            Bitmap raw = Bitmap.createBitmap(padded, h, Bitmap.Config.ARGB_8888);
            raw.copyPixelsFromBuffer(buf);
            if (padded == w) return raw;
            Bitmap out = Bitmap.createBitmap(raw, 0, 0, w, h);
            raw.recycle();
            return out;
        }
    }

    // ------------------------------------------------------------------ capture
    void requestCapture(long delayMs) {
        main.post(() -> {
            if (recPhase != REC_IDLE) {
                Toast.makeText(this, "Stop the recording first", Toast.LENGTH_SHORT).show();
                return;
            }
            if (capturing || projection == null) return;
            capturing = true;
            long secs = delayMs >= 1500 ? (delayMs + 999) / 1000 : 0;
            if (secs > 0) {
                countdown((int) secs, () -> hideAndGrab());
            } else {
                main.postDelayed(this::hideAndGrab, delayMs);
            }
        });
    }

    private void countdown(int n, Runnable then) {
        if (n <= 0) { then.run(); return; }
        if (bubble != null) bubble.setCount(n);
        updateNotification("Capturing in " + n + " s");
        main.postDelayed(() -> countdown(n - 1, then), 1000);
    }

    private void hideAndGrab() {
        if (bubble != null) {
            bubble.setCount(0);
            bubble.setVisibility(View.INVISIBLE);
        }
        hiddenAt = SystemClock.uptimeMillis();
        main.postDelayed(() -> grab(0), 260);
    }

    private void grab(int attempt) {
        long at;
        synchronized (frameLock) { at = heldAt; }
        // If the button was on screen, wait for a frame drawn after it disappeared.
        if (bubble != null && at < hiddenAt + 16 && attempt < 4) {
            main.postDelayed(() -> grab(attempt + 1), 120);
            return;
        }
        bg.post(() -> {
            Bitmap bmp = null;
            String id = null;
            String err = null;
            try {
                bmp = frameToBitmap();
                if (bmp == null) err = "No picture from the screen yet - try again";
                else id = CaptureStore.save(this, bmp);
            } catch (Throwable t) {
                err = "Capture failed: " + t.getMessage();
            }
            final String fid = id;
            final String ferr = err;
            final Bitmap fbmp = bmp;
            main.post(() -> afterGrab(fid, ferr, fbmp));
        });
    }

    private void afterGrab(String id, String err, Bitmap bmp) {
        capturing = false;
        if (bubble != null) bubble.setVisibility(View.VISIBLE);
        if (err != null || id == null) {
            Toast.makeText(this, err == null ? "Capture failed" : err, Toast.LENGTH_LONG).show();
            updateNotification("Tap Capture here, the floating button or the Quick Settings tile");
            if (bmp != null) bmp.recycle();
            return;
        }
        lastId = id;
        if (pickForRecord) {
            // A frozen screen to choose the recording area on; it is deleted once the area is chosen.
            pickForRecord = false;
            updateNotification("Tap Capture here, the floating button or the Quick Settings tile");
            if (bmp != null) bmp.recycle();
            openEditor(id, "record");
            return;
        }
        String after = prefs(this).getString("afterCapture", "edit");
        if ("save".equals(after)) {
            String where;
            try {
                byte[] bytes = CaptureStore.readAll(CaptureStore.png(this, id));
                where = CaptureStore.saveShared(this, bytes, CaptureStore.defaultName(), "image/png");
                Toast.makeText(this, "Saved to " + where.substring(0, where.lastIndexOf('/')), Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Saved in Framegrab (gallery copy failed)", Toast.LENGTH_LONG).show();
            }
            updateNotification("Last screenshot saved - tap to open it");
            FramegrabPlugin.captured(id, true, "image");
        } else {
            updateNotification("Last screenshot ready - tap to open it");
            FramegrabPlugin.captured(id, false, "image");
            openEditor(id, "pick");
        }
        if (bmp != null) bmp.recycle();
    }

    /** purpose: "pick" (choose the area, then edit), "record" (choose an area to record) or "edit". */
    private void openEditor(String id, String purpose) {
        Intent i = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("captureId", id)
                .putExtra("pick", !"edit".equals(purpose))
                .putExtra("purpose", purpose);
        boolean canOpen = Build.VERSION.SDK_INT < 29 || Settings.canDrawOverlays(this);
        try {
            if (canOpen) startActivity(i);
        } catch (Exception e) {
            canOpen = false;
        }
        if (!canOpen) {
            // Android blocks opening from the background without the overlay permission:
            // a heads-up notification takes the user there instead.
            PendingIntent pi = PendingIntent.getActivity(this, 9, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            Notification n = new NotificationCompat.Builder(this, CH_DONE)
                    .setSmallIcon(R.drawable.ic_stat_framegrab)
                    .setContentTitle("record".equals(purpose) ? "Choose the area to record" : "edit".equals(purpose) ? "Video ready" : "Screenshot taken")
                    .setContentText("record".equals(purpose) ? "Tap to choose the area" : "edit".equals(purpose) ? "Tap to trim, crop and export it" : "Tap to choose the area and edit")
                    .setAutoCancel(true)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setContentIntent(pi)
                    .build();
            try {
                ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(NOTIF_DONE, n);
            } catch (Exception ignored) {}
        }
    }


    // ------------------------------------------------------------------ recording
    int recPhase() { return recPhase; }

    JSObjectLike recStatus() {
        JSObjectLike o = new JSObjectLike();
        o.put("phase", recPhase == REC_COUNTDOWN ? "countdown" : recPhase == REC_RECORDING ? "recording" : recPhase == REC_PAUSED ? "paused" : recPhase == REC_FINISHING ? "finishing" : "idle");
        o.put("count", recCount);
        o.put("elapsedMs", recAccumMs);
        o.put("segmentStart", recPhase == REC_RECORDING ? recSegStart : 0);
        o.put("sound", recSound);
        return o;
    }

    private void recChanged() {
        FramegrabPlugin.recState(recStatus().json);
        refreshTile();
    }

    private long recElapsedMs() {
        return recAccumMs + (recPhase == REC_RECORDING ? System.currentTimeMillis() - recSegStart : 0);
    }

    private String recElapsedText() {
        long t = recElapsedMs() / 1000;
        return t >= 3600 ? String.format(Locale.US, "%d:%02d:%02d", t / 3600, (t / 60) % 60, t % 60) : String.format(Locale.US, "%d:%02d", t / 60, t % 60);
    }

    /** Takes a frozen screenshot and opens Framegrab to choose the area to record. */
    void requestAreaForRecording() {
        main.post(() -> {
            if (recPhase != REC_IDLE || capturing || projection == null) return;
            pickForRecord = true;
            requestCapture(450);
        });
    }

    /** crop: area in screen pixels, or null for the whole screen. */
    void startRecording(int[] crop) {
        main.post(() -> {
            if (projection == null || recPhase != REC_IDLE || capturing) return;
            hideMenu();
            recCrop = crop;
            recCancel = false;
            recPhase = REC_COUNTDOWN;
            int cd = Math.max(0, Math.min(10, prefs(this).getInt("recCountdown", 3)));
            recCountdown(cd);
        });
    }

    private void recCountdown(int n) {
        if (recCancel) {
            recPhase = REC_IDLE;
            recCount = 0;
            if (bubble != null) bubble.setCount(0);
            updateNotification("Tap Capture here, the floating button or the Quick Settings tile");
            recChanged();
            return;
        }
        if (n <= 0) {
            recCount = 0;
            if (bubble != null) bubble.setCount(0);
            beginRecording();
            return;
        }
        recCount = n;
        if (bubble != null) bubble.setCount(n);
        updateNotification("Recording starts in " + n + " s");
        recChanged();
        main.postDelayed(() -> recCountdown(n - 1), 1000);
    }

    private void beginRecording() {
        SharedPreferences p = prefs(this);
        int fps = p.getInt("recFps", 30) >= 50 ? 60 : 30;
        int maxShort = p.getInt("recMaxShort", 1080);
        String sound = p.getString("recSound", "none");
        boolean mic = hasMicPermission();
        boolean wantSys = mic && !"none".equals(sound);
        boolean wantMic = mic && "both".equals(sound);
        int sw = width, sh = height;
        int tw = sw, th = sh;
        int shortSide = Math.min(sw, sh);
        if (maxShort > 0 && shortSide > maxShort) {
            double k = (double) maxShort / shortSide;
            tw = (int) Math.round(sw * k);
            th = (int) Math.round(sh * k);
        }
        int[] size = ScreenRecorder.supportedSize(tw, th, fps);
        recW = size[0];
        recH = size[1];
        recScreenW = sw;
        recScreenH = sh;
        recId = CaptureStore.newId(this);
        File part = new File(CaptureStore.dir(this), recId + ".mp4.part");
        recorder = new ScreenRecorder(part, recW, recH, fps, projection, wantSys, wantMic, this::onRecorderFinished);
        try {
            recorder.prepare();
        } catch (Exception e) {
            recorder = null;
            recPhase = REC_IDLE;
            Toast.makeText(this, "Recording could not start: " + e.getMessage(), Toast.LENGTH_LONG).show();
            updateNotification("Tap Capture here, the floating button or the Quick Settings tile");
            recChanged();
            return;
        }
        recSound = recorder.hasAudio();
        if (bubble != null && p.getBoolean("recHideBubble", false)) bubble.setVisibility(View.GONE);
        try {
            display.setSurface(recorder.surface());
            display.resize(recW, recH, dpi);
            recorder.start();
        } catch (Exception e) {
            restoreDisplay();
            recorder = null;
            recPhase = REC_IDLE;
            if (bubble != null) bubble.setVisibility(View.VISIBLE);
            Toast.makeText(this, "Recording could not start: " + e.getMessage(), Toast.LENGTH_LONG).show();
            recChanged();
            return;
        }
        recPhase = REC_RECORDING;
        recAccumMs = 0;
        recSegStart = System.currentTimeMillis();
        updateNotification(null);
        main.removeCallbacks(recTick);
        main.post(recTick);
        recChanged();
    }

    void pauseRecording() {
        main.post(() -> {
            if (recPhase != REC_RECORDING || recorder == null) return;
            recorder.pause();
            recAccumMs += System.currentTimeMillis() - recSegStart;
            recPhase = REC_PAUSED;
            updateNotification(null);
            recTick.run();
            recChanged();
        });
    }

    void resumeRecording() {
        main.post(() -> {
            if (recPhase != REC_PAUSED || recorder == null) return;
            recorder.resume();
            recSegStart = System.currentTimeMillis();
            recPhase = REC_RECORDING;
            updateNotification(null);
            main.removeCallbacks(recTick);
            main.post(recTick);
            recChanged();
        });
    }

    /** Stops the recording, or cancels it during the countdown. */
    void stopRecording() {
        main.post(() -> {
            if (recPhase == REC_COUNTDOWN) {
                recCancel = true;
                return;
            }
            if ((recPhase != REC_RECORDING && recPhase != REC_PAUSED) || recorder == null) return;
            if (recPhase == REC_RECORDING) recAccumMs += System.currentTimeMillis() - recSegStart;
            recPhase = REC_FINISHING;
            main.removeCallbacks(recTick);
            if (bubble != null) {
                bubble.setRec(0, "");
                bubble.setVisibility(View.VISIBLE);
            }
            updateNotification(null);
            recChanged();
            recorder.stop();
        });
    }

    private void restoreDisplay() {
        if (display == null || reader == null) return;
        try {
            display.resize(width, height, dpi);
            display.setSurface(reader.getSurface());
        } catch (Exception ignored) {}
    }

    private void onRecorderFinished(File part, String error) {
        main.post(() -> {
            restoreDisplay();
            recorder = null;
            main.postDelayed(this::resizeIfNeeded, 300);
            if (error != null) {
                //noinspection ResultOfMethodCallIgnored
                part.delete();
                recPhase = REC_IDLE;
                updateNotification("Tap Capture here, the floating button or the Quick Settings tile");
                Toast.makeText(this, error, Toast.LENGTH_LONG).show();
                recChanged();
                return;
            }
            final String id = recId;
            final int[] crop = recCrop;
            final int rw = recW, rh = recH, sw = recScreenW, sh = recScreenH;
            bg.post(() -> {
                String err = null;
                try {
                    File mp4 = CaptureStore.mp4(this, id);
                    if (!part.renameTo(mp4)) throw new Exception("Could not file the video");
                    describeVideo(mp4, id, crop, rw, rh, sw, sh);
                } catch (Exception e) {
                    err = e.getMessage();
                }
                final String ferr = err;
                main.post(() -> afterRecording(id, ferr));
            });
        });
    }

    /** Writes the length/size file, the thumbnail and (for an area) the starting crop. */
    private void describeVideo(File mp4, String id, int[] crop, int rw, int rh, int sw, int sh) throws Exception {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(mp4.getAbsolutePath());
            long durMs = parseLong(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
            int vw = (int) parseLong(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
            int vh = (int) parseLong(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
            if (vw <= 0) vw = rw;
            if (vh <= 0) vh = rh;
            JSONObject meta = new JSONObject();
            meta.put("duration", durMs / 1000.0);
            meta.put("width", vw);
            meta.put("height", vh);
            CaptureStore.writeBytes(CaptureStore.vmeta(this, id), meta.toString().getBytes("UTF-8"));
            int[] c = null;
            if (crop != null && sw > 0 && sh > 0) {
                // The screen is fitted into the recording (same shape, maybe thin bars).
                double k = Math.min((double) vw / sw, (double) vh / sh);
                double ox = (vw - sw * k) / 2, oy = (vh - sh * k) / 2;
                int cx = (int) Math.max(0, Math.round(crop[0] * k + ox));
                int cy = (int) Math.max(0, Math.round(crop[1] * k + oy));
                int cw = (int) Math.min(vw - cx, Math.round(crop[2] * k));
                int ch = (int) Math.min(vh - cy, Math.round(crop[3] * k));
                if (cw > 8 && ch > 8 && (cw < vw || ch < vh)) {
                    c = new int[] { cx, cy, cw, ch };
                    JSONObject doc = new JSONObject();
                    doc.put("v", 1);
                    doc.put("kind", "video");
                    doc.put("trim", JSONObject.NULL);
                    JSONObject cr = new JSONObject();
                    cr.put("x", cx);
                    cr.put("y", cy);
                    cr.put("w", cw);
                    cr.put("h", ch);
                    doc.put("crop", cr);
                    doc.put("mute", false);
                    CaptureStore.writeBytes(CaptureStore.doc(this, id), doc.toString().getBytes("UTF-8"));
                }
            }
            Bitmap frame = r.getFrameAtTime(Math.min(600, durMs / 2) * 1000L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
            if (frame != null) {
                Bitmap t = frame;
                if (c != null && c[0] + c[2] <= frame.getWidth() && c[1] + c[3] <= frame.getHeight()) t = Bitmap.createBitmap(frame, c[0], c[1], c[2], c[3]);
                CaptureStore.writeThumb(t, CaptureStore.thumb(this, id));
                if (t != frame) t.recycle();
                frame.recycle();
            }
        } finally {
            try { r.release(); } catch (Exception ignored) {}
        }
    }

    private static long parseLong(String v) {
        try { return v == null ? 0 : Long.parseLong(v.trim()); } catch (Exception e) { return 0; }
    }

    private void afterRecording(String id, String err) {
        recPhase = REC_IDLE;
        recChanged();
        if (err != null) {
            updateNotification("Tap Capture here, the floating button or the Quick Settings tile");
            Toast.makeText(this, "The video could not be saved: " + err, Toast.LENGTH_LONG).show();
            return;
        }
        lastId = id;
        if ("save".equals(prefs(this).getString("afterCapture", "edit"))) {
            try {
                String where = CaptureStore.saveVideo(this, CaptureStore.mp4(this, id), CaptureStore.defaultVideoName());
                Toast.makeText(this, "Video saved to " + where.substring(0, where.lastIndexOf('/')), Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Video kept in Framegrab (gallery copy failed)", Toast.LENGTH_LONG).show();
            }
            updateNotification("Last video saved - tap to open it");
            FramegrabPlugin.captured(id, true, "video");
        } else {
            updateNotification("Last video ready - tap to open it");
            FramegrabPlugin.captured(id, false, "video");
            openEditor(id, "edit");
        }
    }

    // ------------------------------------------------------------------ floating button menu
    private void showMenu() {
        hideMenu();
        if (bubble == null) return;
        SharedPreferences p = prefs(this);
        int bg = p.getInt("bubbleBg", 0xFF15171C), fg = p.getInt("bubbleFg", 0xFFF0ECE2), accent = p.getInt("bubbleAccent", 0xFFFFB020);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(bg);
        shape.setCornerRadius(dp(14));
        shape.setStroke(dp(1), (fg & 0x00FFFFFF) | 0x33000000);
        box.setBackground(shape);
        box.setPadding(dp(4), dp(4), dp(4), dp(4));
        boolean recording = recPhase == REC_RECORDING || recPhase == REC_PAUSED;
        if (recording) {
            addMenuItem(box, recPhase == REC_PAUSED ? "Resume recording" : "Pause recording", fg, recPhase == REC_PAUSED ? this::resumeRecording : this::pauseRecording);
            addMenuItem(box, "Stop recording", accent, this::stopRecording);
        } else {
            addMenuItem(box, "Record screen", fg, () -> startRecording(null));
            addMenuItem(box, "Record an area", fg, this::requestAreaForRecording);
            addMenuItem(box, "Take a screenshot", fg, () -> requestCapture(p.getInt("bubbleDelay", 0) * 1000L));
        }
        addMenuItem(box, "Open Framegrab", fg, () -> {
            try {
                startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
            } catch (Exception ignored) {}
        });
        int type = Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE;
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH, PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        box.measure(View.MeasureSpec.UNSPECIFIED, View.MeasureSpec.UNSPECIFIED);
        int mw = box.getMeasuredWidth(), mh = box.getMeasuredHeight();
        int[] sc = screenSize();
        boolean right = bubbleLp.x + bubbleLp.width / 2 > sc[0] / 2;
        lp.x = right ? bubbleLp.x - mw - dp(8) : bubbleLp.x + bubbleLp.width + dp(8);
        lp.x = Math.max(dp(4), Math.min(sc[0] - mw - dp(4), lp.x));
        lp.y = Math.max(dp(24), Math.min(sc[1] - mh - dp(24), bubbleLp.y + bubbleLp.height / 2 - mh / 2));
        box.setOnTouchListener((v, e) -> {
            if (e.getActionMasked() == MotionEvent.ACTION_OUTSIDE) {
                hideMenu();
                return true;
            }
            return false;
        });
        try {
            wm.addView(box, lp);
            menuView = box;
            main.postDelayed(menuTimeout, 8000);
        } catch (Exception ignored) {}
    }

    private void addMenuItem(LinearLayout box, String label, int color, Runnable action) {
        TextView tv = new TextView(this);
        tv.setText(label);
        tv.setTextColor(color);
        tv.setTextSize(15);
        tv.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        tv.setPadding(dp(16), dp(12), dp(20), dp(12));
        GradientDrawable press = new GradientDrawable();
        press.setCornerRadius(dp(10));
        press.setColor(0x00000000);
        tv.setBackground(press);
        tv.setOnClickListener(v -> {
            hideMenu();
            action.run();
        });
        box.addView(tv);
    }

    private void hideMenu() {
        main.removeCallbacks(menuTimeout);
        if (menuView != null) {
            try { wm.removeView(menuView); } catch (Exception ignored) {}
            menuView = null;
        }
    }

    /** A tiny JSON holder so the service does not depend on Capacitor types. */
    static final class JSObjectLike {
        final JSONObject json = new JSONObject();
        void put(String k, Object v) {
            try { json.put(k, v); } catch (Exception ignored) {}
        }
    }

    // ------------------------------------------------------------------ floating button
    void reloadPrefs() {
        main.post(() -> { if (projection != null) applyPrefs(); });
    }

    private void applyPrefs() {
        SharedPreferences p = prefs(this);
        boolean want = p.getBoolean("bubble", true);
        boolean allowed = Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this);
        if (want && allowed) {
            if (bubble == null) addBubble();
            else styleBubble();
        } else {
            removeBubble();
        }
    }

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private void styleBubble() {
        SharedPreferences p = prefs(this);
        int size = dp(Math.max(36, Math.min(80, p.getInt("bubbleSize", 52))));
        bubble.setAlpha(Math.max(0.3f, Math.min(1f, p.getFloat("bubbleOpacity", 0.9f))));
        bubble.setColors(p.getInt("bubbleBg", 0xFF15171C), p.getInt("bubbleFg", 0xFFF0ECE2), p.getInt("bubbleAccent", 0xFFFFB020));
        if (bubbleLp.width != size) {
            bubbleLp.width = size;
            bubbleLp.height = size;
            try { wm.updateViewLayout(bubble, bubbleLp); } catch (Exception ignored) {}
        }
        bubble.invalidate();
    }

    @SuppressLint("ClickableViewAccessibility")
    private void addBubble() {
        SharedPreferences p = prefs(this);
        int size = dp(Math.max(36, Math.min(80, p.getInt("bubbleSize", 52))));
        int type = Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE;
        bubbleLp = new WindowManager.LayoutParams(size, size, type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        bubbleLp.gravity = Gravity.TOP | Gravity.START;
        int[] s = screenSize();
        bubbleLp.x = p.getInt("bubbleX", s[0] - size - dp(8));
        bubbleLp.y = p.getInt("bubbleY", s[1] / 3);
        bubble = new BubbleView(this);
        styleBubble();
        bubble.setOnTouchListener(new View.OnTouchListener() {
            float downX, downY;
            int startX, startY;
            boolean moved, longFired;
            final int slop = ViewConfiguration.get(CaptureService.this).getScaledTouchSlop();
            final Runnable longPress = () -> {
                longFired = true;
                bubble.performHapticFeedback(android.view.HapticFeedbackConstants.LONG_PRESS);
                showMenu();
            };

            @Override
            public boolean onTouch(View v, MotionEvent e) {
                switch (e.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        downX = e.getRawX(); downY = e.getRawY();
                        startX = bubbleLp.x; startY = bubbleLp.y;
                        moved = false; longFired = false;
                        bubble.setPressed(true);
                        main.postDelayed(longPress, 600);
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx = e.getRawX() - downX, dy = e.getRawY() - downY;
                        if (!moved && Math.hypot(dx, dy) > slop) { moved = true; main.removeCallbacks(longPress); hideMenu(); }
                        if (moved) {
                            bubbleLp.x = Math.round(startX + dx);
                            bubbleLp.y = Math.round(startY + dy);
                            try { wm.updateViewLayout(bubble, bubbleLp); } catch (Exception ignored) {}
                        }
                        return true;
                    case MotionEvent.ACTION_UP:
                        main.removeCallbacks(longPress);
                        bubble.setPressed(false);
                        if (moved) snapToEdge();
                        else if (!longFired) {
                            if (menuView != null) hideMenu();
                            else if (recPhase == REC_RECORDING || recPhase == REC_PAUSED || recPhase == REC_COUNTDOWN) stopRecording();
                            else if (recPhase == REC_IDLE) {
                                int d = prefs(CaptureService.this).getInt("bubbleDelay", 0);
                                requestCapture(d * 1000L);
                            }
                        }
                        return true;
                    case MotionEvent.ACTION_CANCEL:
                        main.removeCallbacks(longPress);
                        bubble.setPressed(false);
                        if (moved) snapToEdge();
                        return true;
                }
                return false;
            }
        });
        try {
            wm.addView(bubble, bubbleLp);
        } catch (Exception e) {
            bubble = null;
        }
    }

    private void snapToEdge() {
        if (bubble == null) return;
        int[] s = screenSize();
        int w = bubbleLp.width;
        bubbleLp.x = (bubbleLp.x + w / 2 < s[0] / 2) ? dp(4) : s[0] - w - dp(4);
        bubbleLp.y = Math.max(dp(24), Math.min(s[1] - w - dp(24), bubbleLp.y));
        try { wm.updateViewLayout(bubble, bubbleLp); } catch (Exception ignored) {}
        prefs(this).edit().putInt("bubbleX", bubbleLp.x).putInt("bubbleY", bubbleLp.y).apply();
    }

    private void keepBubbleOnScreen() {
        if (bubble != null) snapToEdge();
    }

    private void removeBubble() {
        if (bubble != null) {
            try { wm.removeView(bubble); } catch (Exception ignored) {}
            bubble = null;
        }
    }

    /** The round floating button: viewfinder corners and a dot, or a countdown number. */
    static class BubbleView extends View {
        private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint ink = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint acc = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
        private int count;
        private int rec; // 0 none, 1 recording, 2 paused
        private String recText = "";
        private final Paint white = new Paint(Paint.ANTI_ALIAS_FLAG);

        BubbleView(Context c) {
            super(c);
            ink.setStyle(Paint.Style.STROKE);
            ink.setStrokeCap(Paint.Cap.ROUND);
            ink.setStrokeJoin(Paint.Join.ROUND);
            text.setTextAlign(Paint.Align.CENTER);
            text.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
            setLayerType(LAYER_TYPE_SOFTWARE, null); // needed for the soft shadow
            setColors(0xFF15171C, 0xFFF0ECE2, 0xFFFFB020);
            setContentDescription("Take a screenshot");
        }

        void setColors(int bg, int fg, int accent) {
            fill.setColor(bg);
            ink.setColor(fg);
            acc.setColor(accent);
            text.setColor(accent);
            invalidate();
        }

        void setCount(int n) {
            count = n;
            invalidate();
        }

        void setRec(int mode, String text) {
            rec = mode;
            recText = text == null ? "" : text;
            setContentDescription(mode == 0 ? "Take a screenshot" : "Stop recording, " + recText);
            invalidate();
        }

        @Override
        protected void onDraw(Canvas c) {
            float s = Math.min(getWidth(), getHeight());
            float r = s / 2f;
            fill.setShadowLayer(s * 0.06f, 0, s * 0.02f, 0x55000000);
            if (rec != 0) {
                Paint rf = new Paint(Paint.ANTI_ALIAS_FLAG);
                rf.setColor(rec == 1 ? 0xFFE5322D : 0xFFB7791F);
                rf.setShadowLayer(s * 0.06f, 0, s * 0.02f, 0x55000000);
                c.drawCircle(r, r, r * 0.9f, rf);
                white.setColor(0xFFFFFFFF);
                float q = s * 0.11f, cy = r - s * 0.09f;
                if (rec == 1) {
                    c.drawRoundRect(new RectF(r - q, cy - q, r + q, cy + q), q * 0.3f, q * 0.3f, white);
                } else {
                    float bw = q * 0.6f;
                    c.drawRect(r - q, cy - q, r - q + bw, cy + q, white);
                    c.drawRect(r + q - bw, cy - q, r + q, cy + q, white);
                }
                white.setTextAlign(Paint.Align.CENTER);
                white.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
                white.setTextSize(s * (recText.length() > 5 ? 0.15f : 0.19f));
                c.drawText(recText, r, r + s * 0.27f, white);
                return;
            }
            c.drawCircle(r, r, r * 0.9f, fill);
            if (isPressed()) {
                Paint pr = new Paint(Paint.ANTI_ALIAS_FLAG);
                pr.setColor(0x33FFFFFF);
                c.drawCircle(r, r, r * 0.9f, pr);
            }
            if (count > 0) {
                text.setTextSize(s * 0.42f);
                Paint.FontMetrics fm = text.getFontMetrics();
                c.drawText(String.valueOf(count), r, r - (fm.ascent + fm.descent) / 2f, text);
                return;
            }
            ink.setStrokeWidth(s * 0.055f);
            float m = s * 0.30f, L = s * 0.12f, e = s - m;
            c.drawLines(new float[] {
                    m, m + L, m, m, m, m, m + L, m,
                    e - L, m, e, m, e, m, e, m + L,
                    m, e - L, m, e, m, e, m + L, e,
                    e - L, e, e, e, e, e, e, e - L,
            }, ink);
            c.drawCircle(r, r, s * 0.065f, acc);
        }

        @Override
        public void setPressed(boolean p) {
            super.setPressed(p);
            invalidate();
        }

        @SuppressWarnings("unused")
        RectF bounds() { return new RectF(0, 0, getWidth(), getHeight()); }
    }

    static int parseColor(String s, int fallback) {
        try { return Color.parseColor(s); } catch (Exception e) { return fallback; }
    }
}
