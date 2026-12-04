package pt.brunomonte.pulsar;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Bridge between the music player (JavaScript) and PulsarMediaService, which keeps the app
 * alive with the screen off and shows the media notification (Play/Pause, Next, Close).
 * Buttons pressed in the notification, on headphones or on the lock screen come back to
 * JavaScript as "action" events.
 */
@CapacitorPlugin(name = "PulsarMedia")
public class PulsarMediaPlugin extends Plugin {

    static volatile PulsarMediaPlugin instance;
    private boolean askedPermission = false;

    @Override
    public void load() {
        instance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) instance = null;
    }

    static void emit(String action) {
        PulsarMediaPlugin p = instance;
        if (p == null) return;
        JSObject o = new JSObject();
        o.put("action", action);
        p.notifyListeners("action", o);
    }

    @PluginMethod
    public void update(PluginCall call) {
        Context ctx = getContext();
        boolean playing = Boolean.TRUE.equals(call.getBoolean("playing", false));
        maybeAskForNotifications();
        Intent i = new Intent(ctx, PulsarMediaService.class)
            .setAction(PulsarMediaService.ACTION_UPDATE)
            .putExtra("title", call.getString("title", "Pulsar"))
            .putExtra("text", call.getString("text", ""))
            .putExtra("playing", playing);
        try {
            if (playing) ContextCompat.startForegroundService(ctx, i);
            else if (PulsarMediaService.running) ctx.startService(i);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not start background playback: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context ctx = getContext();
        if (PulsarMediaService.running) {
            try {
                ctx.startService(new Intent(ctx, PulsarMediaService.class).setAction(PulsarMediaService.ACTION_STOP));
            } catch (Exception ignored) {
                ctx.stopService(new Intent(ctx, PulsarMediaService.class));
            }
        }
        call.resolve();
    }

    private void maybeAskForNotifications() {
        if (askedPermission || Build.VERSION.SDK_INT < 33 || getActivity() == null) return;
        askedPermission = true;
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(getActivity(), new String[] { Manifest.permission.POST_NOTIFICATIONS }, 4711);
        }
    }
}
