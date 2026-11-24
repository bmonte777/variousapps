package pt.brunomonte.recomphub;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileReader;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Locale;

/**
 * Track (Recomp › Track): records a walk or a bike ride with the phone's GPS while the screen is off
 * or the app is in the background. A foreground service of type "location" keeps running with an
 * ongoing notification (distance, time, Pause / Resume), holds a partial wake lock so MIUI/HyperOS
 * does not freeze the GPS callbacks, and writes every fix to a file as it arrives, so nothing is
 * lost if Android ends the app: the next start (START_STICKY, or opening the app) carries on from
 * the file. The JavaScript side reads the fixes (TrackerPlugin.points) and does all the maths.
 *
 * Fix layout (7 numbers): lat, lon, altitude (m, NaN if none), accuracy (m), time (ms), speed (m/s,
 * NaN if none), segment (0, 1, 2… a new segment starts after every Resume).
 */
public class TrackerService extends Service {

    public static final String ACTION_START = "pt.brunomonte.recomphub.track.START";
    public static final String ACTION_PAUSE = "pt.brunomonte.recomphub.track.PAUSE";
    public static final String ACTION_RESUME = "pt.brunomonte.recomphub.track.RESUME";
    public static final String ACTION_STOP = "pt.brunomonte.recomphub.track.STOP";

    static final String PREFS = "recomphub.track";
    static final String CHANNEL = "track";
    static final int NOTIF_ID = 4710001;
    static final int FIELDS = 7;

    /** The running service, if any (the plugin reads fixes from it directly). */
    static volatile TrackerService instance;

    private final Object lock = new Object();
    private final ArrayList<double[]> fixes = new ArrayList<>();
    private Writer out;
    private LocationManager lm;
    private HandlerThread gpsThread;
    private Handler main;
    private PowerManager.WakeLock wake;
    private long lastNotify;
    private double distance; // metres, for the notification only (the app recomputes it properly)
    private double[] lastGood;
    private long lastFixAt;

    private final LocationListener listener = new LocationListener() {
        @Override
        public void onLocationChanged(Location l) {
            onFix(l);
        }

        @Override
        public void onProviderEnabled(String provider) {
            refreshNotification(true);
        }

        @Override
        public void onProviderDisabled(String provider) {
            refreshNotification(true);
        }

        @Override
        public void onStatusChanged(String provider, int status, Bundle extras) {
        }
    };

    // ------------------------------------------------------------------ state (SharedPreferences)
    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static File trackFile(Context c) {
        File dir = new File(c.getFilesDir(), "track");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, "current.csv");
    }

    static boolean hasLocationPermission(Context c) {
        return ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    // ------------------------------------------------------------------ lifecycle
    @Override
    public void onCreate() {
        super.onCreate();
        main = new Handler(Looper.getMainLooper());
        ensureChannel(this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        SharedPreferences p = prefs(this);
        if (ACTION_STOP.equals(action)) {
            finish();
            return START_NOT_STICKY;
        }
        if (ACTION_START.equals(action)) {
            // a new recording: the previous file was saved (or discarded) by the app
            synchronized (lock) {
                fixes.clear();
                distance = 0;
                lastGood = null;
            }
            closeWriter();
            trackFile(this).delete();
            long now = System.currentTimeMillis();
            p.edit()
                .putBoolean("active", true)
                .putBoolean("finished", false)
                .putBoolean("paused", false)
                .putString("type", intent.getStringExtra("type") == null ? "walk" : intent.getStringExtra("type"))
                .putLong("startedAt", now)
                .putLong("endedAt", 0)
                .putLong("pausedMs", 0)
                .putLong("pauseStart", 0)
                .putInt("segment", 0)
                .apply();
            saveLabels(intent);
        } else if (!p.getBoolean("active", false)) {
            // restarted by Android with nothing to record
            stopSelf();
            return START_NOT_STICKY;
        } else if (ACTION_PAUSE.equals(action)) {
            if (!p.getBoolean("paused", false)) p.edit().putBoolean("paused", true).putLong("pauseStart", System.currentTimeMillis()).apply();
        } else if (ACTION_RESUME.equals(action)) {
            if (p.getBoolean("paused", false)) {
                long ps = p.getLong("pauseStart", 0);
                long add = ps > 0 ? System.currentTimeMillis() - ps : 0;
                p.edit()
                    .putBoolean("paused", false)
                    .putLong("pausedMs", p.getLong("pausedMs", 0) + add)
                    .putLong("pauseStart", 0)
                    .putInt("segment", p.getInt("segment", 0) + 1)
                    .apply();
                synchronized (lock) {
                    lastGood = null; // no straight line across the pause
                }
            }
        }
        // (null intent = restarted after Android ended the app: carry on from the file)

        if (!goForeground()) {
            // no location permission any more, or Android refused the foreground service
            p.edit().putBoolean("active", false).putBoolean("finished", true).putLong("endedAt", System.currentTimeMillis()).apply();
            stopSelf();
            return START_NOT_STICKY;
        }
        instance = this;
        if (fixes.isEmpty()) loadFile();
        openWriter();
        acquireWake();
        if (p.getBoolean("paused", false)) stopGps();
        else startGps();
        refreshNotification(true);
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        stopGps();
        releaseWake();
        closeWriter();
        if (instance == this) instance = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // swiping the app away from recents keeps recording (the notification stays)
        super.onTaskRemoved(rootIntent);
    }

    private void finish() {
        SharedPreferences p = prefs(this);
        if (p.getBoolean("active", false)) {
            long now = System.currentTimeMillis();
            long pausedMs = p.getLong("pausedMs", 0);
            if (p.getBoolean("paused", false) && p.getLong("pauseStart", 0) > 0) pausedMs += now - p.getLong("pauseStart", 0);
            p.edit()
                .putBoolean("active", false)
                .putBoolean("finished", true)
                .putBoolean("paused", false)
                .putLong("pausedMs", pausedMs)
                .putLong("pauseStart", 0)
                .putLong("endedAt", now)
                .apply();
        }
        stopGps();
        releaseWake();
        closeWriter();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        if (instance == this) instance = null;
        stopSelf();
    }

    private boolean goForeground() {
        if (!hasLocationPermission(this)) return false;
        try {
            int type = Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION : 0;
            ServiceCompat.startForeground(this, NOTIF_ID, buildNotification(), type);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    // ------------------------------------------------------------------ GPS
    @SuppressWarnings("MissingPermission")
    private void startGps() {
        if (gpsThread != null) return;
        lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) return;
        gpsThread = new HandlerThread("RecompHubTrack");
        gpsThread.start();
        try {
            lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, listener, gpsThread.getLooper());
        } catch (Exception e) {
            // no GPS chip (some tablets): fall back to the network position
            try {
                lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 2000L, 0f, listener, gpsThread.getLooper());
            } catch (Exception ignored) {
            }
        }
    }

    private void stopGps() {
        if (lm != null) {
            try {
                lm.removeUpdates(listener);
            } catch (Exception ignored) {
            }
        }
        if (gpsThread != null) {
            gpsThread.quitSafely();
            gpsThread = null;
        }
    }

    static boolean gpsOn(Context c) {
        LocationManager m = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
        if (m == null) return false;
        try {
            return m.isProviderEnabled(LocationManager.GPS_PROVIDER);
        } catch (Exception e) {
            return false;
        }
    }

    private void onFix(Location l) {
        SharedPreferences p = prefs(this);
        if (!p.getBoolean("active", false) || p.getBoolean("paused", false)) return;
        double[] f = new double[] {
            l.getLatitude(),
            l.getLongitude(),
            l.hasAltitude() ? l.getAltitude() : Double.NaN,
            l.hasAccuracy() ? l.getAccuracy() : 50,
            (double) l.getTime(),
            l.hasSpeed() ? l.getSpeed() : Double.NaN,
            p.getInt("segment", 0),
        };
        synchronized (lock) {
            fixes.add(f);
            lastFixAt = System.currentTimeMillis();
            // a rough running distance for the notification: good fixes only, small jitter ignored
            if (f[3] <= 30) {
                if (lastGood != null && lastGood[6] == f[6]) {
                    double d = haversine(lastGood[0], lastGood[1], f[0], f[1]);
                    double dt = Math.max(1, (f[4] - lastGood[4]) / 1000.0);
                    if (d >= 3 && d / dt < 40) {
                        distance += d;
                        lastGood = f;
                    }
                } else {
                    lastGood = f;
                }
            }
        }
        append(f);
        refreshNotification(false);
    }

    static double haversine(double la1, double lo1, double la2, double lo2) {
        double r = 6371008.8;
        double p1 = Math.toRadians(la1), p2 = Math.toRadians(la2);
        double dp = p2 - p1, dl = Math.toRadians(lo2 - lo1);
        double a = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
        return 2 * r * Math.asin(Math.min(1, Math.sqrt(a)));
    }

    // ------------------------------------------------------------------ file
    private static String fmt(double v) {
        if (Double.isNaN(v)) return "";
        return String.format(Locale.US, "%.7f", v).replaceAll("0+$", "").replaceAll("\\.$", "");
    }

    private void openWriter() {
        if (out != null) return;
        try {
            out = new OutputStreamWriter(new FileOutputStream(trackFile(this), true), StandardCharsets.UTF_8);
        } catch (Exception e) {
            out = null;
        }
    }

    private void closeWriter() {
        if (out == null) return;
        try {
            out.flush();
            out.close();
        } catch (Exception ignored) {
        }
        out = null;
    }

    private void append(double[] f) {
        if (out == null) openWriter();
        if (out == null) return;
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < FIELDS; i++) {
            if (i > 0) sb.append(',');
            sb.append(i == 4 || i == 6 ? String.valueOf((long) f[i]) : fmt(f[i]));
        }
        sb.append('\n');
        try {
            out.write(sb.toString());
            out.flush();
        } catch (Exception ignored) {
        }
    }

    /** Fixes from the file (used after a restart, and by the plugin when the service is not running). */
    static ArrayList<double[]> readFile(Context c) {
        ArrayList<double[]> list = new ArrayList<>();
        File f = trackFile(c);
        if (!f.exists()) return list;
        try (BufferedReader r = new BufferedReader(new FileReader(f))) {
            String line;
            while ((line = r.readLine()) != null) {
                String[] parts = line.split(",", -1);
                if (parts.length < FIELDS) continue; // a half-written last line
                double[] v = new double[FIELDS];
                boolean ok = true;
                for (int i = 0; i < FIELDS; i++) {
                    if (parts[i].isEmpty()) {
                        v[i] = Double.NaN;
                        continue;
                    }
                    try {
                        v[i] = Double.parseDouble(parts[i]);
                    } catch (NumberFormatException e) {
                        ok = false;
                    }
                }
                if (ok) list.add(v);
            }
        } catch (Exception ignored) {
        }
        return list;
    }

    private void loadFile() {
        ArrayList<double[]> list = readFile(this);
        synchronized (lock) {
            fixes.clear();
            fixes.addAll(list);
            distance = 0;
            lastGood = null;
            for (double[] f : list) {
                if (f[3] > 30) continue;
                if (lastGood != null && lastGood[6] == f[6]) {
                    double d = haversine(lastGood[0], lastGood[1], f[0], f[1]);
                    double dt = Math.max(1, (f[4] - lastGood[4]) / 1000.0);
                    if (d >= 3 && d / dt < 40) {
                        distance += d;
                        lastGood = f;
                    }
                } else lastGood = f;
            }
        }
    }

    // ------------------------------------------------------------------ read by the plugin
    int count() {
        synchronized (lock) {
            return fixes.size();
        }
    }

    double distance() {
        synchronized (lock) {
            return distance;
        }
    }

    long lastFixAt() {
        synchronized (lock) {
            return lastFixAt;
        }
    }

    ArrayList<double[]> since(int from) {
        synchronized (lock) {
            if (from < 0) from = 0;
            if (from >= fixes.size()) return new ArrayList<>();
            return new ArrayList<>(fixes.subList(from, fixes.size()));
        }
    }

    // ------------------------------------------------------------------ wake lock
    private void acquireWake() {
        if (wake != null && wake.isHeld()) return;
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm == null) return;
        wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "RecompHub:Track");
        wake.setReferenceCounted(false);
        wake.acquire(12 * 60 * 60 * 1000L); // at most 12 h
    }

    private void releaseWake() {
        if (wake != null && wake.isHeld()) {
            try {
                wake.release();
            } catch (Exception ignored) {
            }
        }
        wake = null;
    }

    // ------------------------------------------------------------------ notification
    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        String name = prefs(c).getString("l_channel", "Walk and ride tracking");
        NotificationChannel ch = new NotificationChannel(CHANNEL, name, NotificationManager.IMPORTANCE_LOW);
        ch.setShowBadge(false);
        ch.setSound(null, null);
        ch.enableVibration(false);
        nm.createNotificationChannel(ch);
    }

    private void saveLabels(Intent i) {
        SharedPreferences.Editor e = prefs(this).edit();
        for (String k : new String[] { "walk", "ride", "paused", "pause", "resume", "waiting", "gpsOff", "channel" }) {
            String v = i.getStringExtra("l_" + k);
            if (v != null) e.putString("l_" + k, v);
        }
        e.apply();
        ensureChannel(this);
    }

    private String label(String k, String fallback) {
        return prefs(this).getString("l_" + k, fallback);
    }

    private void refreshNotification(boolean force) {
        long now = System.currentTimeMillis();
        if (!force && now - lastNotify < 5000) return;
        lastNotify = now;
        main.post(() -> {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null || !prefs(this).getBoolean("active", false)) return;
            try {
                nm.notify(NOTIF_ID, buildNotification());
            } catch (Exception ignored) {
            }
        });
    }

    private Notification buildNotification() {
        SharedPreferences p = prefs(this);
        boolean paused = p.getBoolean("paused", false);
        boolean ride = "ride".equals(p.getString("type", "walk"));
        long startedAt = p.getLong("startedAt", System.currentTimeMillis());
        long pausedMs = p.getLong("pausedMs", 0);
        String title = ride ? label("ride", "Bike ride") : label("walk", "Walk");
        double km = distance() / 1000.0;
        String dist = String.format(Locale.US, "%.2f km", km);
        String text;
        if (paused) text = label("paused", "Paused") + " · " + dist;
        else if (!gpsOn(this)) text = label("gpsOff", "Turn on location (GPS)");
        else if (count() == 0) text = label("waiting", "Waiting for GPS…");
        else text = dist;

        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (open == null) open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int fl = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent openPi = PendingIntent.getActivity(this, 4710, open, fl);
        Intent toggle = new Intent(this, TrackerService.class).setAction(paused ? ACTION_RESUME : ACTION_PAUSE);
        PendingIntent togglePi = PendingIntent.getService(this, paused ? 4712 : 4711, toggle, fl);

        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_recomphub)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(openPi)
            .addAction(0, paused ? label("resume", "Resume") : label("pause", "Pause"), togglePi);
        if (!paused) {
            // the moving clock: started time plus the time spent paused
            b.setUsesChronometer(true).setWhen(startedAt + pausedMs).setShowWhen(true);
        } else {
            b.setShowWhen(false);
        }
        return b.build();
    }
}
