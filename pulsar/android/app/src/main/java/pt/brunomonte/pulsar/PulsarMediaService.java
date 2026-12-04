package pt.brunomonte.pulsar;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * Keeps Pulsar playing with the screen off or the app in the background: a "media playback"
 * foreground service with a partial wake lock (so MIUI/HyperOS does not freeze the music
 * engine), a media session for the lock screen and headphone buttons, and a notification
 * with Play/Pause, Next track and Close. Unplugging headphones pauses the music.
 */
public class PulsarMediaService extends Service {

    static final String ACTION_UPDATE = "pt.brunomonte.pulsar.UPDATE";
    static final String ACTION_STOP = "pt.brunomonte.pulsar.STOP";
    static final String ACTION_PLAY = "pt.brunomonte.pulsar.PLAY";
    static final String ACTION_PAUSE = "pt.brunomonte.pulsar.PAUSE";
    static final String ACTION_NEXT = "pt.brunomonte.pulsar.NEXT";
    static final String ACTION_CLOSE = "pt.brunomonte.pulsar.CLOSE";
    static final String CHANNEL = "playback";
    static final int NOTIF_ID = 5150;

    static volatile boolean running = false;

    private MediaSessionCompat session;
    private PowerManager.WakeLock wake;
    private boolean noisyRegistered = false;
    private boolean foreground = false;
    private String title = "Pulsar";
    private String text = "";
    private boolean playing = false;

    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(i.getAction())) PulsarMediaPlugin.emit("noisy");
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        ensureChannel();
        session = new MediaSessionCompat(this, "Pulsar");
        session.setCallback(new MediaSessionCompat.Callback() {
            @Override public void onPlay() { PulsarMediaPlugin.emit("play"); }
            @Override public void onPause() { PulsarMediaPlugin.emit("pause"); }
            @Override public void onSkipToNext() { PulsarMediaPlugin.emit("next"); }
            @Override public void onStop() { PulsarMediaPlugin.emit("stop"); }
        });
        session.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        if (action == null) action = ACTION_UPDATE;
        switch (action) {
            case ACTION_PLAY: PulsarMediaPlugin.emit("play"); break;
            case ACTION_PAUSE: PulsarMediaPlugin.emit("pause"); break;
            case ACTION_NEXT: PulsarMediaPlugin.emit("next"); break;
            case ACTION_CLOSE:
                PulsarMediaPlugin.emit("stop");
                shutdown();
                return START_NOT_STICKY;
            case ACTION_STOP:
                shutdown();
                return START_NOT_STICKY;
            default:
                if (intent != null) {
                    title = orDefault(intent.getStringExtra("title"), "Pulsar");
                    text = orDefault(intent.getStringExtra("text"), "");
                    playing = intent.getBooleanExtra("playing", false);
                }
                apply();
        }
        return START_NOT_STICKY;
    }

    private static String orDefault(String s, String d) {
        return s == null ? d : s;
    }

    private void apply() {
        session.setMetadata(new MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, "Pulsar")
            .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, text)
            .build());
        session.setPlaybackState(new PlaybackStateCompat.Builder()
            .setActions(PlaybackStateCompat.ACTION_PLAY | PlaybackStateCompat.ACTION_PAUSE | PlaybackStateCompat.ACTION_PLAY_PAUSE
                | PlaybackStateCompat.ACTION_SKIP_TO_NEXT | PlaybackStateCompat.ACTION_STOP)
            .setState(playing ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED, PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN, 1f)
            .build());
        Notification n = buildNotification();
        if (playing) {
            int type = Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : 0;
            ServiceCompat.startForeground(this, NOTIF_ID, n, type);
            foreground = true;
            holdWake(true);
            registerNoisy(true);
        } else {
            if (foreground) {
                ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_DETACH);
                foreground = false;
            }
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            try { nm.notify(NOTIF_ID, n); } catch (SecurityException ignored) { }
            holdWake(false);
            registerNoisy(false);
        }
    }

    private PendingIntent pi(String action, int code) {
        Intent i = new Intent(this, PulsarMediaService.class).setAction(action);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent content = PendingIntent.getActivity(this, 1, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_pulsar)
            .setContentTitle(title)
            .setContentText(text)
            .setContentIntent(content)
            .setDeleteIntent(pi(ACTION_CLOSE, 9))
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setOngoing(playing)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .setColor(0xFFFF3EA5);
        if (playing) b.addAction(android.R.drawable.ic_media_pause, "Pause", pi(ACTION_PAUSE, 2));
        else b.addAction(android.R.drawable.ic_media_play, "Play", pi(ACTION_PLAY, 3));
        b.addAction(android.R.drawable.ic_media_next, "New track", pi(ACTION_NEXT, 4));
        b.addAction(android.R.drawable.ic_menu_close_clear_cancel, "Close", pi(ACTION_CLOSE, 5));
        b.setStyle(new androidx.media.app.NotificationCompat.MediaStyle()
            .setMediaSession(session.getSessionToken())
            .setShowActionsInCompactView(0, 1));
        return b.build();
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Music playback", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("Shows what Pulsar is playing, with Play/Pause and New track");
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
    }

    private void holdWake(boolean on) {
        if (on) {
            if (wake == null) {
                PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Pulsar:playback");
                wake.setReferenceCounted(false);
            }
            if (!wake.isHeld()) wake.acquire(6 * 60 * 60 * 1000L);
        } else if (wake != null && wake.isHeld()) {
            wake.release();
        }
    }

    private void registerNoisy(boolean on) {
        if (on && !noisyRegistered) {
            ContextCompat.registerReceiver(this, noisy, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY), ContextCompat.RECEIVER_NOT_EXPORTED);
            noisyRegistered = true;
        } else if (!on && noisyRegistered) {
            try { unregisterReceiver(noisy); } catch (Exception ignored) { }
            noisyRegistered = false;
        }
    }

    private void shutdown() {
        holdWake(false);
        registerNoisy(false);
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        foreground = false;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        nm.cancel(NOTIF_ID);
        stopSelf();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // Swiping the app away stops the music.
        PulsarMediaPlugin.emit("stop");
        shutdown();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        running = false;
        holdWake(false);
        registerNoisy(false);
        if (session != null) {
            session.setActive(false);
            session.release();
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
