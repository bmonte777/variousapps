package pt.brunomonte.drawer;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import androidx.core.content.ContextCompat;

/**
 * Keeps the app alive while a long copy, extract or transfer runs with the screen off.
 * It only starts for work that lasts more than a moment, and stops when the last job ends.
 */
public class OpsService extends Service {
    private static final String CHANNEL = "drawer_ops";
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static int active;
    private static boolean started;

    static synchronized void begin(Context c) {
        active++;
        if (active == 1) {
            final Context app = c.getApplicationContext();
            MAIN.postDelayed(() -> startIfNeeded(app), 1500);
        }
    }

    private static synchronized void startIfNeeded(Context c) {
        if (active > 0 && !started) {
            try {
                ContextCompat.startForegroundService(c, new Intent(c, OpsService.class));
                started = true;
            } catch (Throwable ignored) {
                // app is in the background: the job still runs, just without the notification
            }
        }
    }

    static synchronized void end(Context c) {
        if (active > 0) active--;
        if (active == 0 && started) {
            started = false;
            try {
                c.stopService(new Intent(c, OpsService.class));
            } catch (Throwable ignored) {
                // already stopped
            }
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "File jobs", NotificationManager.IMPORTANCE_LOW));
        Notification n = new Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_drawer)
            .setContentTitle("Drawer")
            .setContentText("Working on your files…")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .build();
        try {
            startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } catch (Throwable t) {
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
