package pt.brunomonte.launches;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Reentry alerts on Android.
 *
 * The app hands over its list of large objects (setFromApp). For each one a one-time job is
 * scheduled for 48 h before the predicted time (or now, if it is already closer), and re-timed
 * whenever a newer prediction arrives. A periodic job (every 6 h, also with the app closed)
 * reads the Aerospace list and does the same for rocket bodies, so alerts still come if the app
 * is not opened for days. Each reentry is announced once.
 */
public final class ReentryAlerts {
    static final String PREFS = "reentry_alerts";
    static final String CHANNEL = "reentries";
    static final String EXTRA_NORAD = "reentry_norad";
    static final String CHECK_WORK = "reentry-check";
    static final long H = 3600_000L;
    static final long ALERT_H = 48;

    private ReentryAlerts() {
    }

    // ------------------------------------------------------------ planning

    /** From the app. Returns true when at least one alert is planned. */
    static synchronized boolean setFromApp(Context ctx, String json) throws Exception {
        JSONArray list = new JSONArray(json == null ? "[]" : json);
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONObject planned = new JSONObject(sp.getString("planned", "{}"));
        Set<String> keep = new HashSet<>();
        int n = 0;
        for (int i = 0; i < list.length(); i++) {
            JSONObject o = list.getJSONObject(i);
            if (plan(ctx, planned, o.getInt("id"), o.getLong("at"), o.optDouble("winH", 2), o.optString("title"), o.optString("body"))) n++;
            keep.add(String.valueOf(o.getInt("id")));
        }
        // objects the app no longer lists (prediction withdrawn, or alerts switched off)
        Iterator<String> it = planned.keys();
        Set<String> drop = new HashSet<>();
        while (it.hasNext()) {
            String k = it.next();
            if (!keep.contains(k) && !planned.getJSONObject(k).optBoolean("bg")) drop.add(k);
        }
        for (String k : drop) {
            WorkManager.getInstance(ctx).cancelUniqueWork("reentry-" + k);
            planned.remove(k);
        }
        sp.edit().putString("planned", planned.toString()).putBoolean("enabled", list.length() > 0 || n > 0).apply();
        if (list.length() == 0) sp.edit().putBoolean("enabled", false).apply();
        return n > 0;
    }

    /** One object: schedule (or re-time) its alert. */
    private static boolean plan(Context ctx, JSONObject planned, int id, long at, double winH, String title, String body) throws Exception {
        long now = System.currentTimeMillis();
        if (at + (long) (winH * H) < now) return false;                  // window already closed
        if (alreadyNotified(ctx, id, at)) return false;
        String key = String.valueOf(id);
        JSONObject prev = planned.optJSONObject(key);
        if (prev != null && Math.abs(prev.optLong("at") - at) < 10 * 60_000L && body.equals(prev.optString("body"))) return true;
        long delay = Math.max(0, at - ALERT_H * H - now);
        Data data = new Data.Builder()
                .putInt("id", id).putLong("at", at).putDouble("winH", winH)
                .putString("title", title).putString("body", body).build();
        OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(AlertWorker.class)
                .setInitialDelay(delay, TimeUnit.MILLISECONDS).setInputData(data).build();
        WorkManager.getInstance(ctx).enqueueUniqueWork("reentry-" + id, ExistingWorkPolicy.REPLACE, req);
        JSONObject p = new JSONObject().put("at", at).put("body", body);
        if (prev != null && prev.optBoolean("bg")) p.put("bg", true);
        planned.put(key, p);
        return true;
    }

    static boolean alreadyNotified(Context ctx, int id, long at) {
        try {
            JSONObject sent = new JSONObject(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("sent", "{}"));
            long prev = sent.optLong(String.valueOf(id), 0);
            return prev != 0 && Math.abs(prev - at) < 12 * H;
        } catch (Exception e) {
            return false;
        }
    }

    static synchronized void markNotified(Context ctx, int id, long at) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            JSONObject sent = new JSONObject(sp.getString("sent", "{}"));
            sent.put(String.valueOf(id), at);
            long old = System.currentTimeMillis() - 10 * 24 * H;
            Iterator<String> it = sent.keys();
            Set<String> drop = new HashSet<>();
            while (it.hasNext()) { String k = it.next(); if (sent.optLong(k) < old) drop.add(k); }
            for (String k : drop) sent.remove(k);
            sp.edit().putString("sent", sent.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    static void scheduleCheck(Context ctx, boolean on) {
        WorkManager wm = WorkManager.getInstance(ctx);
        if (!on) {
            wm.cancelUniqueWork(CHECK_WORK);
            return;
        }
        Constraints c = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
        PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(CheckWorker.class, 6, TimeUnit.HOURS)
                .setConstraints(c).setInitialDelay(30, TimeUnit.MINUTES).build();
        wm.enqueueUniquePeriodicWork(CHECK_WORK, ExistingPeriodicWorkPolicy.KEEP, req);
    }

    // ------------------------------------------------------------ notification

    static void post(Context ctx, int id, String title, String body) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Reentry alerts", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("A rocket body or other large object is due to reenter within 48 hours");
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra(EXTRA_NORAD, id);
        PendingIntent pi = PendingIntent.getActivity(ctx, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_launches)
                .setColor(0xFFFF6A2B)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setOnlyAlertOnce(true);
        try {
            NotificationManagerCompat.from(ctx).notify(id, b.build());
        } catch (SecurityException ignored) {
            // notifications not allowed on this phone
        }
    }

    /** Fires 48 h before a predicted reentry. */
    public static class AlertWorker extends Worker {
        public AlertWorker(@NonNull Context c, @NonNull WorkerParameters p) {
            super(c, p);
        }

        @NonNull
        @Override
        public Result doWork() {
            Context ctx = getApplicationContext();
            Data d = getInputData();
            int id = d.getInt("id", 0);
            long at = d.getLong("at", 0);
            double winH = d.getDouble("winH", 2);
            if (id == 0 || at + (long) (winH * H) < System.currentTimeMillis()) return Result.success();
            if (alreadyNotified(ctx, id, at)) return Result.success();
            post(ctx, id, d.getString("title"), d.getString("body"));
            markNotified(ctx, id, at);
            return Result.success();
        }
    }

    // ------------------------------------------------------------ background check (Aerospace)

    private static final Pattern ROW = Pattern.compile(
            "(\\S.*?)\\s*\\(ID\\s*(\\d+)\\)\\s*(.*?)\\s*(Rocket Body|Payload|Debris|Unknown)\\s*" +
            "([A-Z][a-z]{2}\\s+\\d{1,2},\\s+\\d{4})\\s*" +
            "([A-Z][a-z]{2}\\s+\\d{1,2},\\s+\\d{4}\\s+\\d{1,2}:\\d{2}(?::\\d{2})?)\\s*±\\s*([\\d.]+)\\s*(min|minute|minutes|hour|hours|day|days)");

    /** Every 6 hours: rocket bodies on the Aerospace list that are due within 48 h. */
    public static class CheckWorker extends Worker {
        public CheckWorker(@NonNull Context c, @NonNull WorkerParameters p) {
            super(c, p);
        }

        @NonNull
        @Override
        public Result doWork() {
            Context ctx = getApplicationContext();
            SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            if (!sp.getBoolean("enabled", true)) return Result.success();
            try {
                String html = get("https://aerospace.org/reentries/grid?page=0");
                String[] rows = html.split("(?i)<tr[\\s>]");
                SimpleDateFormat in = new SimpleDateFormat("MMM d, yyyy HH:mm:ss", Locale.US);
                in.setTimeZone(TimeZone.getTimeZone("UTC"));
                SimpleDateFormat out = new SimpleDateFormat("EEE d MMM HH:mm z", Locale.UK);
                long now = System.currentTimeMillis();
                synchronized (ReentryAlerts.class) {
                    JSONObject planned = new JSONObject(sp.getString("planned", "{}"));
                    for (String row : rows) {
                        String text = row.replaceAll("(?s)<[^>]+>", " ").replace("&plusmn;", "±").replace("&#177;", "±")
                                .replace("&nbsp;", " ").replace("&amp;", "&")
                                .replaceAll("\\b(Object|Mission|Reentry Type|Launched|Predicted Reentry Time)\\b", " ")
                                .replaceAll("\\s+", " ").trim();
                        Matcher m = ROW.matcher(text);
                        if (!m.find() || !"Rocket Body".equals(m.group(4))) continue;
                        String when = m.group(6).replaceAll("\\s+", " ");
                        if (when.length() - when.replace(":", "").length() == 1) when += ":00";
                        Date d = in.parse(when);
                        if (d == null) continue;
                        long at = d.getTime();
                        double v = Double.parseDouble(m.group(7));
                        String u = m.group(8);
                        double winH = u.startsWith("min") ? v / 60 : u.startsWith("d") ? v * 24 : v;
                        if (at - now > ALERT_H * H || at + (long) (winH * H) < now) continue;
                        int id = Integer.parseInt(m.group(2));
                        String key = String.valueOf(id);
                        JSONObject prev = planned.optJSONObject(key);
                        if (prev != null && !prev.optBoolean("bg") && Math.abs(prev.optLong("at") - at) < 12 * H) continue;  // the app planned it
                        String win = winH < 1 ? "± " + Math.round(winH * 60) + " min" : "± " + Math.round(winH) + " h";
                        String body = "Rocket body · " + out.format(new Date(at)) + " " + win + " (Aerospace)";
                        plan(ctx, planned, id, at, winH, "Reentry within 48 h: " + m.group(1).trim(), body);
                        JSONObject p = planned.optJSONObject(key);
                        if (p != null) p.put("bg", true);
                    }
                    sp.edit().putString("planned", planned.toString()).putLong("lastCheck", now).apply();
                }
                return Result.success();
            } catch (Exception e) {
                return Result.retry();
            }
        }

        private static String get(String u) throws Exception {
            HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
            c.setConnectTimeout(20000);
            c.setReadTimeout(40000);
            c.setRequestProperty("User-Agent", "Launches/2.3 (personal app; Android)");
            c.setRequestProperty("Accept", "text/html");
            try (InputStream is = c.getInputStream()) {
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                int r;
                while ((r = is.read(buf)) > 0) bo.write(buf, 0, r);
                return bo.toString("UTF-8");
            } finally {
                c.disconnect();
            }
        }
    }
}
