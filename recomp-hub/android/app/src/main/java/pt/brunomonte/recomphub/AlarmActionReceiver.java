package pt.brunomonte.recomphub;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Snooze / Dismiss buttons on an alarm notification. */
public class AlarmActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        int id = intent.getIntExtra("id", 0);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.cancel(id);
        String a = intent.getAction();
        if (a != null && a.endsWith("snooze")) snooze(ctx, id, intent.getStringExtra("title"), intent.getStringExtra("body"));
        ctx.sendBroadcast(new Intent(AlarmActivity.CLOSE).setPackage(ctx.getPackageName()));
    }

    static void snooze(Context ctx, int id, String title, String body) {
        long at = System.currentTimeMillis() + 5 * 60_000L;
        AlarmScheduler.scheduleOne(ctx, id, at, title == null ? AlarmScheduler.label(ctx, "alarm", "Alarm") : title, body == null ? "" : body, true);
    }
}
