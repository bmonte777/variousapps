package pt.brunomonte.recomphub;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;

/** Fires when an alarm is due: a notification, or a full-screen alarm that rings until dismissed. */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        int id = intent.getIntExtra("id", 0);
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        boolean full = intent.getBooleanExtra("full", false);
        AlarmScheduler.forget(ctx, id);
        show(ctx, id, title == null ? "Recomp Hub" : title, body == null ? "" : body, full);
    }

    static void show(Context ctx, int id, String title, String body, boolean full) {
        AlarmScheduler.ensureChannels(ctx);
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "RecompHub:alarm");
        wl.acquire(10_000);

        Intent open = new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPI = PendingIntent.getActivity(ctx, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, full ? AlarmScheduler.CH_ALARM : AlarmScheduler.CH_REMIND)
            .setSmallIcon(R.drawable.ic_stat_recomphub)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(openPI);

        if (full) {
            Intent ring = new Intent(ctx, AlarmActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION)
                .putExtra("id", id).putExtra("title", title).putExtra("body", body);
            PendingIntent ringPI = PendingIntent.getActivity(ctx, id + 7, ring, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            b.setCategory(NotificationCompat.CATEGORY_ALARM)
                .setFullScreenIntent(ringPI, true)
                .setContentIntent(ringPI)
                .setOngoing(true)
                .setAutoCancel(false)
                .addAction(0, AlarmScheduler.label(ctx, "snooze", "Snooze 5 min"), actionPI(ctx, id, "snooze", title, body))
                .addAction(0, AlarmScheduler.label(ctx, "dismiss", "Dismiss"), actionPI(ctx, id, "dismiss", title, body));
        } else {
            b.setCategory(NotificationCompat.CATEGORY_REMINDER).setDefaults(Notification.DEFAULT_ALL);
        }
        Notification n = b.build();
        if (full) n.flags |= Notification.FLAG_INSISTENT; // keep ringing until dismissed
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        try {
            nm.notify(id, n);
        } catch (SecurityException ignored) {
            // notifications not allowed
        }
    }

    static PendingIntent actionPI(Context ctx, int id, String action, String title, String body) {
        Intent i = new Intent(ctx, AlarmActionReceiver.class).setAction("pt.brunomonte.recomphub." + action)
            .putExtra("id", id).putExtra("title", title).putExtra("body", body);
        return PendingIntent.getBroadcast(ctx, id * 2 + ("snooze".equals(action) ? 1 : 0), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
