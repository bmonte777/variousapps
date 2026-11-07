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
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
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
import android.view.WindowManager;
import android.widget.Toast;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

import java.nio.ByteBuffer;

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
    private long hiddenAt;
    private String lastId;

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
        NotificationChannel d = new NotificationChannel(CH_DONE, "Screenshot taken", NotificationManager.IMPORTANCE_HIGH);
        d.setDescription("Tap to edit a screenshot when Framegrab cannot open by itself");
        nm.createNotificationChannel(d);
    }

    private PendingIntent trampoline(int req, long delay) {
        Intent t = new Intent(this, TrampolineActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS)
                .putExtra(EXTRA_DELAY, delay);
        return PendingIntent.getActivity(this, req, t, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private PendingIntent openApp(int req, String captureId) {
        Intent i = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (captureId != null) i.putExtra("captureId", captureId).putExtra("pick", false);
        return PendingIntent.getActivity(this, req, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification buildNotification(String text) {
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
                .addAction(0, "In 5 s", trampoline(2, 5000))
                .addAction(0, "Stop", stopPi)
                .build();
    }

    private void startForegroundCompat() {
        Notification n = buildNotification("Tap Capture here, the floating button or the Quick Settings tile");
        int type = Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION : 0;
        ServiceCompat.startForeground(this, NOTIF_SESSION, n, type);
    }

    private void updateNotification(String text) {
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
        if (projection == null || display == null) return;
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
            FramegrabPlugin.captured(id, true);
        } else {
            updateNotification("Last screenshot ready - tap to open it");
            FramegrabPlugin.captured(id, false);
            openEditor(id);
        }
        if (bmp != null) bmp.recycle();
    }

    private void openEditor(String id) {
        Intent i = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("captureId", id)
                .putExtra("pick", true);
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
                    .setContentTitle("Screenshot taken")
                    .setContentText("Tap to choose the area and edit")
                    .setAutoCancel(true)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setContentIntent(pi)
                    .build();
            try {
                ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(NOTIF_DONE, n);
            } catch (Exception ignored) {}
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
                try {
                    startActivity(new Intent(CaptureService.this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
                } catch (Exception ignored) {}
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
                        if (!moved && Math.hypot(dx, dy) > slop) { moved = true; main.removeCallbacks(longPress); }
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
                            int d = prefs(CaptureService.this).getInt("bubbleDelay", 0);
                            requestCapture(d * 1000L);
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

        @Override
        protected void onDraw(Canvas c) {
            float s = Math.min(getWidth(), getHeight());
            float r = s / 2f;
            fill.setShadowLayer(s * 0.06f, 0, s * 0.02f, 0x55000000);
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
