package pt.brunomonte.recomphub;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;

/**
 * JavaScript bridge for Track (Recomp › Track): location permission, start / pause / resume / stop
 * the recording service, read its fixes, and clear the finished recording once the app saved it.
 */
@CapacitorPlugin(
    name = "Tracker",
    permissions = {
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }),
    }
)
public class TrackerPlugin extends Plugin {

    @Override
    public void load() {
        TrackerService.ensureChannel(getContext());
    }

    // ------------------------------------------------------------------ permissions
    private JSObject access() {
        Context c = getContext();
        JSObject r = new JSObject();
        boolean fine = ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean coarse = ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        r.put("location", fine || coarse);
        r.put("precise", fine);
        r.put("gps", TrackerService.gpsOn(c));
        boolean notif = Build.VERSION.SDK_INT < 33
            || ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
        r.put("notifications", notif);
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        r.put("batteryUnrestricted", pm != null && pm.isIgnoringBatteryOptimizations(c.getPackageName()));
        r.put("canAsk", getPermissionState("location") != PermissionState.DENIED);
        return r;
    }

    @PluginMethod
    public void access(PluginCall call) {
        call.resolve(access());
    }

    /** Asks for location (and, on Android 13+, notifications so the recording notification shows). */
    @PluginMethod
    public void requestAccess(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAlias("location", call, "afterLocation");
        } else {
            afterLocation(call);
        }
    }

    @PermissionCallback
    private void afterLocation(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "afterNotifications");
        } else {
            call.resolve(access());
        }
    }

    @PermissionCallback
    private void afterNotifications(PluginCall call) {
        call.resolve(access());
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        String target = call.getString("target", "app");
        Context c = getContext();
        Intent i;
        if ("gps".equals(target)) i = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
        else i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + c.getPackageName()));
        try {
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            c.startActivity(i);
        } catch (Exception e) {
            Intent a = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + c.getPackageName()));
            a.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                c.startActivity(a);
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    // ------------------------------------------------------------------ recording
    @PluginMethod
    public void start(PluginCall call) {
        Context c = getContext();
        if (!TrackerService.hasLocationPermission(c)) {
            call.reject("location", "NO_LOCATION");
            return;
        }
        Intent i = new Intent(c, TrackerService.class).setAction(TrackerService.ACTION_START);
        i.putExtra("type", "ride".equals(call.getString("type")) ? "ride" : "walk");
        JSObject labels = call.getObject("labels", new JSObject());
        java.util.Iterator<String> keys = labels.keys();
        while (keys.hasNext()) {
            String k = keys.next();
            i.putExtra("l_" + k, labels.optString(k));
        }
        try {
            ContextCompat.startForegroundService(c, i);
        } catch (Exception e) {
            call.reject("Could not start: " + e.getMessage(), "START_FAILED");
            return;
        }
        call.resolve(status());
    }

    private void send(String action) {
        Context c = getContext();
        if (TrackerService.instance == null) {
            // the service is not running (Android ended it): restart it, it carries on from the file
            if (!TrackerService.prefs(c).getBoolean("active", false)) return;
            try {
                ContextCompat.startForegroundService(c, new Intent(c, TrackerService.class).setAction(action));
            } catch (Exception ignored) {
            }
            return;
        }
        try {
            c.startService(new Intent(c, TrackerService.class).setAction(action));
        } catch (Exception ignored) {
        }
    }

    @PluginMethod
    public void pause(PluginCall call) {
        send(TrackerService.ACTION_PAUSE);
        call.resolve();
    }

    @PluginMethod
    public void resume(PluginCall call) {
        send(TrackerService.ACTION_RESUME);
        call.resolve();
    }

    /** Ends the recording. The fixes stay in the file until clear(), so a crash before saving loses nothing. */
    @PluginMethod
    public void stop(PluginCall call) {
        Context c = getContext();
        SharedPreferences p = TrackerService.prefs(c);
        if (p.getBoolean("active", false)) {
            // written here at once, so status() right after stop() already says finished
            long now = System.currentTimeMillis();
            long pausedMs = p.getLong("pausedMs", 0);
            if (p.getBoolean("paused", false) && p.getLong("pauseStart", 0) > 0) pausedMs += now - p.getLong("pauseStart", 0);
            p.edit().putBoolean("active", false).putBoolean("finished", true).putBoolean("paused", false).putLong("pausedMs", pausedMs).putLong("pauseStart", 0).putLong("endedAt", now).commit();
        }
        if (TrackerService.instance != null) {
            try {
                c.startService(new Intent(c, TrackerService.class).setAction(TrackerService.ACTION_STOP));
            } catch (Exception e) {
                TrackerService.instance.stopSelf();
            }
        }
        call.resolve();
    }

    /** Forget the finished recording (after the app saved it, or the user discarded it). */
    @PluginMethod
    public void clear(PluginCall call) {
        Context c = getContext();
        SharedPreferences p = TrackerService.prefs(c);
        if (p.getBoolean("active", false)) {
            call.reject("Still recording", "ACTIVE");
            return;
        }
        p.edit().putBoolean("finished", false).putLong("startedAt", 0).putLong("endedAt", 0).putLong("pausedMs", 0).apply();
        TrackerService.trackFile(c).delete();
        call.resolve();
    }

    private JSObject status() {
        Context c = getContext();
        SharedPreferences p = TrackerService.prefs(c);
        TrackerService s = TrackerService.instance;
        JSObject r = new JSObject();
        r.put("active", p.getBoolean("active", false));
        r.put("running", s != null);
        r.put("finished", p.getBoolean("finished", false));
        r.put("paused", p.getBoolean("paused", false));
        r.put("type", p.getString("type", "walk"));
        r.put("startedAt", p.getLong("startedAt", 0));
        r.put("endedAt", p.getLong("endedAt", 0));
        r.put("pausedMs", p.getLong("pausedMs", 0));
        r.put("pauseStart", p.getLong("pauseStart", 0));
        r.put("count", s != null ? s.count() : -1);
        r.put("distance", s != null ? s.distance() : 0);
        r.put("lastFixAt", s != null ? s.lastFixAt() : 0);
        r.put("gps", TrackerService.gpsOn(c));
        return r;
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(status());
    }

    /** Fixes from index `from` on, as one flat list of numbers (7 per fix; NaN sent as null). */
    @PluginMethod
    public void points(PluginCall call) {
        int from = call.getInt("from", 0);
        TrackerService s = TrackerService.instance;
        ArrayList<double[]> list;
        int total;
        if (s != null) {
            list = s.since(from);
            total = from + list.size();
        } else {
            ArrayList<double[]> all = TrackerService.readFile(getContext());
            total = all.size();
            list = from < all.size() ? new ArrayList<>(all.subList(Math.max(0, from), all.size())) : new ArrayList<>();
        }
        JSArray flat = new JSArray();
        for (double[] f : list) {
            for (int i = 0; i < TrackerService.FIELDS; i++) {
                if (Double.isNaN(f[i]) || Double.isInfinite(f[i])) flat.put(JSObject.NULL);
                else {
                    try {
                        flat.put(f[i]);
                    } catch (org.json.JSONException e) {
                        flat.put(JSObject.NULL);
                    }
                }
            }
        }
        JSObject r = new JSObject();
        r.put("from", from);
        r.put("total", total);
        r.put("fixes", flat);
        call.resolve(r);
    }
}
