package pt.brunomonte.recomphub;

import android.Manifest;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONObject;

/** JavaScript bridge: schedule exact alarms, read permission status, open the right settings screens.
 *  Ported from ShiftClock. Recomp Hub adds labels in its language and installed(): whether the
 *  standalone ShiftClock / Kettle are on this phone, so only one app rings. */
@CapacitorPlugin(name = "ShiftAlarm", permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) })
public class ShiftAlarmPlugin extends Plugin {

    @Override
    public void load() {
        AlarmScheduler.ensureChannels(getContext());
    }

    @PluginMethod
    public void schedule(PluginCall call) {
        JSArray list = call.getArray("alarms", new JSArray());
        int n = AlarmScheduler.replaceAll(getContext(), list);
        JSObject r = new JSObject();
        r.put("count", n);
        r.put("exact", AlarmScheduler.canExact(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void cancelAll(PluginCall call) {
        AlarmScheduler.replaceAll(getContext(), new JSONArray());
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        Context ctx = getContext();
        JSObject r = new JSObject();
        r.put("notifications", NotificationManagerCompat.from(ctx).areNotificationsEnabled());
        r.put("exactAlarms", AlarmScheduler.canExact(ctx));
        boolean fs = true;
        if (Build.VERSION.SDK_INT >= 34) {
            NotificationManager nm = ctx.getSystemService(NotificationManager.class);
            fs = nm.canUseFullScreenIntent();
        }
        r.put("fullScreen", fs);
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        r.put("batteryUnrestricted", pm.isIgnoringBatteryOptimizations(ctx.getPackageName()));
        String man = Build.MANUFACTURER == null ? "" : Build.MANUFACTURER;
        r.put("manufacturer", man);
        String low = man.toLowerCase();
        r.put("xiaomi", low.contains("xiaomi") || low.contains("redmi") || low.contains("poco"));
        r.put("sdk", Build.VERSION.SDK_INT);
        r.put("scheduled", AlarmScheduler.count(ctx));
        call.resolve(r);
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) {
            JSObject r = new JSObject();
            r.put("granted", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
            call.resolve(r);
            return;
        }
        requestPermissionForAlias("notifications", call, "notifCallback");
    }

    @PermissionCallback
    private void notifCallback(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(r);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        String target = call.getString("target", "app");
        Context ctx = getContext();
        String pkg = ctx.getPackageName();
        String opened = "app";
        Intent i = null;
        switch (target) {
            case "exact":
                if (Build.VERSION.SDK_INT >= 31) {
                    i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + pkg));
                    opened = "exact";
                }
                break;
            case "fullscreen":
                if (Build.VERSION.SDK_INT >= 34) {
                    i = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + pkg));
                    opened = "fullscreen";
                }
                break;
            case "battery":
                // the list of battery-optimised apps (no special permission needed): pick Recomp Hub › Don't optimise
                i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                opened = "battery";
                break;
            case "notifications":
                i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, pkg);
                opened = "notifications";
                break;
            case "autostart":
                i = new Intent().setComponent(new ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"));
                opened = "autostart";
                break;
            case "other":
                i = new Intent("miui.intent.action.APP_PERM_EDITOR")
                    .setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity")
                    .putExtra("extra_pkgname", pkg);
                opened = "other";
                break;
            default:
                break;
        }
        if (i == null || !tryStart(i)) {
            tryStart(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg)));
            opened = "app";
        }
        JSObject r = new JSObject();
        r.put("opened", opened);
        call.resolve(r);
    }

    private boolean tryStart(Intent i) {
        try {
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @PluginMethod
    public void setLabels(PluginCall call) {
        JSObject l = call.getObject("labels", new JSObject());
        AlarmScheduler.setLabels(getContext(), l);
        call.resolve();
    }

    /** Is the standalone ShiftClock / Kettle installed on this device? (declared in <queries>) */
    @PluginMethod
    public void installed(PluginCall call) {
        JSObject r = new JSObject();
        r.put("shiftclock", has("pt.brunomonte.shiftclock"));
        r.put("kettle", has("pt.brunomonte.kettle"));
        call.resolve(r);
    }

    private boolean has(String pkg) {
        try {
            getContext().getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    @PluginMethod
    public void test(PluginCall call) {
        boolean full = Boolean.TRUE.equals(call.getBoolean("fullScreen", false));
        int secs = call.getInt("seconds", 10);
        long at = System.currentTimeMillis() + secs * 1000L;
        // the test's own id (src/lib/notices.ts › ID.test), outside every real alarm's band
        int id = call.getInt("id", 4800001);
        AlarmScheduler.scheduleOne(getContext(), id, at, call.getString("title", full ? "Test alarm" : "Test reminder"), call.getString("body", "This is how Recomp Hub alerts look."), full);
        call.resolve();
    }
}
