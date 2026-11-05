package pt.brunomonte.hangar;

import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Iterator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Hangar's bridge to Android: installed versions, the encrypted token store, APK download and
 * install, the background build check and the Xiaomi / HyperOS settings pages.
 */
@CapacitorPlugin(name = "HangarNative")
public class HangarNativePlugin extends Plugin {

    private final ExecutorService io = Executors.newFixedThreadPool(2);

    // ---------------------------------------------------------------- installed apps
    @PluginMethod
    public void getInstalled(PluginCall call) {
        JSArray ids = call.getArray("ids");
        JSArray out = new JSArray();
        PackageManager pm = getContext().getPackageManager();
        try {
            for (int i = 0; i < ids.length(); i++) {
                String id = ids.getString(i);
                JSObject o = new JSObject();
                o.put("id", id);
                PackageInfo pi = packageInfo(pm, id);
                if (pi == null) {
                    o.put("installed", false);
                } else {
                    o.put("installed", true);
                    o.put("versionName", pi.versionName);
                    o.put("versionCode", PackageInfoCompat.getLongVersionCode(pi));
                    o.put("firstInstallTime", pi.firstInstallTime);
                    o.put("lastUpdateTime", pi.lastUpdateTime);
                }
                out.put(o);
            }
        } catch (Exception e) {
            call.reject("Could not read installed apps: " + e.getMessage());
            return;
        }
        JSObject r = new JSObject();
        r.put("apps", out);
        call.resolve(r);
    }

    static PackageInfo packageInfo(PackageManager pm, String id) {
        try {
            if (Build.VERSION.SDK_INT >= 33) return pm.getPackageInfo(id, PackageManager.PackageInfoFlags.of(0));
            return pm.getPackageInfo(id, 0);
        } catch (PackageManager.NameNotFoundException e) {
            return null;
        }
    }

    @PluginMethod
    public void launch(PluginCall call) {
        String id = call.getString("id", "");
        Intent i = getContext().getPackageManager().getLaunchIntentForPackage(id);
        if (i == null) {
            call.reject("That app is not installed");
            return;
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    // ---------------------------------------------------------------- secure storage
    @PluginMethod
    public void secureSet(PluginCall call) {
        try {
            SecureStore.put(getContext(), call.getString("key", ""), call.getString("value", ""));
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not save securely: " + e.getMessage());
        }
    }

    @PluginMethod
    public void secureGet(PluginCall call) {
        JSObject r = new JSObject();
        r.put("value", SecureStore.get(getContext(), call.getString("key", "")));
        call.resolve(r);
    }

    // ---------------------------------------------------------------- download + install
    @PluginMethod
    public void download(PluginCall call) {
        final String url = call.getString("url");
        final String name = call.getString("fileName", "update.apk").replaceAll("[\\\\/:*?\"<>|]", "_");
        final JSObject headers = call.getObject("headers", new JSObject());
        if (url == null) {
            call.reject("No download address");
            return;
        }
        call.setKeepAlive(true);
        io.execute(() -> {
            try {
                File dir = new File(getContext().getCacheDir(), "updates");
                if (!dir.exists()) dir.mkdirs();
                File[] old = dir.listFiles();
                if (old != null) for (File f : old) if (!f.getName().equals(name)) f.delete();
                File target = new File(dir, name);
                long size = fetchToFile(url, headers, target, name);
                JSObject r = new JSObject();
                r.put("path", target.getAbsolutePath());
                r.put("size", size);
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Download failed: " + e.getMessage());
            } finally {
                call.setKeepAlive(false);
            }
        });
    }

    private long fetchToFile(String start, JSObject headers, File target, String label) throws Exception {
        String url = start;
        String firstHost = new URL(start).getHost();
        for (int hop = 0; hop < 6; hop++) {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(30000);
            c.setReadTimeout(120000);
            boolean sameHost = new URL(url).getHost().equalsIgnoreCase(firstHost);
            Iterator<String> it = headers.keys();
            while (it.hasNext()) {
                String k = it.next();
                // The token goes only to GitHub's API; the signed storage link must not get it.
                if (!sameHost && (k.equalsIgnoreCase("Authorization") || k.equalsIgnoreCase("Accept"))) continue;
                c.setRequestProperty(k, headers.getString(k));
            }
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null) throw new Exception("redirect without a target");
                url = new URL(new URL(url), loc).toString();
                continue;
            }
            if (code < 200 || code >= 300) {
                c.disconnect();
                throw new Exception("HTTP " + code);
            }
            long total = c.getContentLengthLong();
            long got = 0;
            long lastEmit = 0;
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(target)) {
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    got += n;
                    long now = System.currentTimeMillis();
                    if (now - lastEmit > 250) {
                        lastEmit = now;
                        JSObject p = new JSObject();
                        p.put("fileName", label);
                        p.put("received", got);
                        p.put("total", total);
                        notifyListeners("downloadProgress", p);
                    }
                }
            } finally {
                c.disconnect();
            }
            JSObject p = new JSObject();
            p.put("fileName", label);
            p.put("received", got);
            p.put("total", got);
            notifyListeners("downloadProgress", p);
            return got;
        }
        throw new Exception("too many redirects");
    }

    @PluginMethod
    public void canInstall(PluginCall call) {
        JSObject r = new JSObject();
        r.put("allowed", canRequestInstalls());
        call.resolve(r);
    }

    private boolean canRequestInstalls() {
        return Build.VERSION.SDK_INT < 26 || getContext().getPackageManager().canRequestPackageInstalls();
    }

    @PluginMethod
    public void openInstallPermission(PluginCall call) {
        JSObject r = new JSObject();
        r.put("opened", openInstallSettings());
        call.resolve(r);
    }

    private boolean openInstallSettings() {
        if (Build.VERSION.SDK_INT < 26) return false;
        return start(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName())));
    }

    @PluginMethod
    public void install(PluginCall call) {
        String path = call.getString("path", "");
        File f = new File(path);
        JSObject r = new JSObject();
        if (!f.exists()) {
            call.reject("The downloaded file is gone — tap Update again");
            return;
        }
        if (!canRequestInstalls()) {
            r.put("started", false);
            r.put("needsPermission", true);
            r.put("opened", openInstallSettings());
            call.resolve(r);
            return;
        }
        Context ctx = getContext();
        Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", f);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        r.put("started", start(i));
        r.put("needsPermission", false);
        call.resolve(r);
    }

    // ---------------------------------------------------------------- device + Xiaomi settings
    @PluginMethod
    public void deviceInfo(PluginCall call) {
        JSObject r = new JSObject();
        String maker = Build.MANUFACTURER == null ? "" : Build.MANUFACTURER;
        r.put("manufacturer", maker);
        r.put("brand", Build.BRAND);
        r.put("model", Build.MODEL);
        r.put("sdk", Build.VERSION.SDK_INT);
        String m = (maker + " " + Build.BRAND).toLowerCase();
        r.put("isXiaomi", m.contains("xiaomi") || m.contains("redmi") || m.contains("poco"));
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        r.put("ignoringBatteryOptimizations", pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName()));
        r.put("canInstall", canRequestInstalls());
        call.resolve(r);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        String kind = call.getString("kind", "app");
        String pkg = getContext().getPackageName();
        boolean ok = false;
        switch (kind) {
            case "autostart":
                ok = start(component("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"))
                        || start(component("com.miui.securitycenter", "com.miui.appmanager.ApplicationsDetailsActivity").putExtra("package_name", pkg));
                break;
            case "battery":
                ok = start(component("com.miui.powerkeeper", "com.miui.powerkeeper.ui.HiddenAppsConfigActivity")
                        .putExtra("package_name", pkg).putExtra("package_label", "Hangar"))
                        || start(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + pkg)))
                        || start(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
                break;
            case "notifications":
                ok = start(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, pkg));
                break;
            case "install":
                ok = openInstallSettings();
                break;
            default:
                break;
        }
        if (!ok) ok = start(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg)));
        JSObject r = new JSObject();
        r.put("opened", ok);
        call.resolve(r);
    }

    private static Intent component(String pkg, String cls) {
        return new Intent().setComponent(new ComponentName(pkg, cls));
    }

    private boolean start(Intent i) {
        try {
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            return true;
        } catch (ActivityNotFoundException | SecurityException e) {
            return false;
        }
    }

    // ---------------------------------------------------------------- background build check
    @PluginMethod
    public void setWatch(PluginCall call) {
        String json = call.getString("watch", "{\"apps\":[]}");
        int hours = call.getInt("hours", 3);
        boolean enabled = call.getBoolean("enabled", true);
        try {
            // keep "last seen" stamps the worker wrote since the app last pushed the list
            BuildCheckWorker.mergeWatch(getContext(), new org.json.JSONObject(json));
            BuildCheckWorker.schedule(getContext(), enabled, hours);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not set up background checks: " + e.getMessage());
        }
    }

    @PluginMethod
    public void checkNow(PluginCall call) {
        BuildCheckWorker.runOnce(getContext());
        call.resolve();
    }

    @PluginMethod
    public void lastCheck(PluginCall call) {
        JSObject r = new JSObject();
        r.put("at", BuildCheckWorker.lastRun(getContext()));
        r.put("result", BuildCheckWorker.lastResult(getContext()));
        call.resolve(r);
    }

    @Override
    protected void handleOnDestroy() {
        io.shutdown();
        super.handleOnDestroy();
    }
}
