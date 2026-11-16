package pt.brunomonte.recomphub;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/** Schedules the Shifts module's alarms with AlarmManager and keeps a copy so they survive a restart.
 *  Ported from ShiftClock (pt.brunomonte.shiftclock) to Recomp Hub. */
public final class AlarmScheduler {
    static final String PREFS = "recomphub_alarms";
    static final String KEY = "alarms";
    static final String CH_ALARM = "sc_alarm_v1";
    static final String CH_REMIND = "sc_remind_v1";

    private AlarmScheduler() {}

    static PendingIntent firePI(Context ctx, int id, String title, String body, boolean full) {
        Intent i = new Intent(ctx, AlarmReceiver.class);
        i.setAction("pt.brunomonte.recomphub.FIRE");
        i.putExtra("id", id);
        i.putExtra("title", title);
        i.putExtra("body", body);
        i.putExtra("full", full);
        return PendingIntent.getBroadcast(ctx, id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static boolean canExact(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
    }

    static void scheduleOne(Context ctx, int id, long at, String title, String body, boolean full) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = firePI(ctx, id, title, body, full);
        if (canExact(ctx)) {
            if (full) {
                Intent show = new Intent(ctx, MainActivity.class);
                PendingIntent showPI = PendingIntent.getActivity(ctx, 1, show, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, showPI), pi);
            } else {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
    }

    static void cancelOne(Context ctx, int id) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        am.cancel(firePI(ctx, id, "", "", false));
    }

    /** Replace every scheduled alarm with this list. */
    static int replaceAll(Context ctx, JSONArray list) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            JSONArray old = new JSONArray(sp.getString(KEY, "[]"));
            for (int i = 0; i < old.length(); i++) cancelOne(ctx, old.getJSONObject(i).getInt("id"));
        } catch (Exception ignored) {
        }
        long now = System.currentTimeMillis();
        JSONArray kept = new JSONArray();
        int n = 0;
        for (int i = 0; i < list.length(); i++) {
            try {
                JSONObject a = list.getJSONObject(i);
                long at = a.getLong("at");
                if (at <= now) continue;
                scheduleOne(ctx, a.getInt("id"), at, a.optString("title"), a.optString("body"), a.optBoolean("fullScreen"));
                kept.put(a);
                n++;
            } catch (Exception ignored) {
            }
        }
        sp.edit().putString(KEY, kept.toString()).apply();
        return n;
    }

    /** After a restart or time change: put the stored future alarms back. */
    static void restore(Context ctx) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            replaceAll(ctx, new JSONArray(sp.getString(KEY, "[]")));
        } catch (Exception ignored) {
        }
    }

    static int count(Context ctx) {
        try {
            return new JSONArray(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]")).length();
        } catch (Exception e) {
            return 0;
        }
    }

    static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CH_ALARM) == null) {
            NotificationChannel c = new NotificationChannel(CH_ALARM, label(ctx, "chAlarm", "Shift alarms"), NotificationManager.IMPORTANCE_HIGH);
            c.setDescription(label(ctx, "chAlarmDesc", "Wake-up and nap alarms (full screen)"));
            Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (sound == null) sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            c.setSound(sound, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            c.enableVibration(true);
            c.setVibrationPattern(new long[] {0, 600, 400, 600, 400, 600});
            c.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(c);
        }
        if (nm.getNotificationChannel(CH_REMIND) == null) {
            NotificationChannel c = new NotificationChannel(CH_REMIND, label(ctx, "chRemind", "Shift reminders"), NotificationManager.IMPORTANCE_HIGH);
            c.setDescription(label(ctx, "chRemindDesc", "Light, caffeine, meal, walk and bedtime reminders"));
            c.enableVibration(true);
            c.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(c);
        }
    }

    /** Button and channel labels in the language chosen in Recomp Hub (set from JavaScript). */
    static String label(Context ctx, String key, String fallback) {
        try {
            JSONObject o = new JSONObject(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("labels", "{}"));
            String v = o.optString(key, "");
            return v.isEmpty() ? fallback : v;
        } catch (Exception e) {
            return fallback;
        }
    }

    static void setLabels(Context ctx, JSONObject labels) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("labels", labels.toString()).apply();
    }

    static void forget(Context ctx, int id) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            JSONArray old = new JSONArray(sp.getString(KEY, "[]"));
            JSONArray kept = new JSONArray();
            for (int i = 0; i < old.length(); i++) if (old.getJSONObject(i).getInt("id") != id) kept.put(old.getJSONObject(i));
            sp.edit().putString(KEY, kept.toString()).apply();
        } catch (Exception ignored) {
        }
    }
}
