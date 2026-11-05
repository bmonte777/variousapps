package pt.brunomonte.hangar;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.pm.PackageInfoCompat;
import androidx.work.Constraints;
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
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Runs about every three hours in the background (WorkManager). For each app Hangar watches it
 * looks at the newest APK on that app's releases; if it is newer than what was last seen and newer
 * than what is installed, it posts "New build: <app> <version>".
 * The app list comes from Hangar itself (setWatch); the token is read from the Keystore store.
 */
public class BuildCheckWorker extends Worker {
    static final String PREFS = "hangar_watch";
    static final String WORK = "hangar-build-check";
    static final String CHANNEL = "builds";
    private static final String API = "https://api.github.com";

    public BuildCheckWorker(@NonNull Context ctx, @NonNull WorkerParameters params) {
        super(ctx, params);
    }

    // ------------------------------------------------------------ scheduling
    static void schedule(Context ctx, boolean enabled, int hours) {
        WorkManager wm = WorkManager.getInstance(ctx);
        if (!enabled) {
            wm.cancelUniqueWork(WORK);
            return;
        }
        Constraints c = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
        PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(BuildCheckWorker.class, Math.max(1, hours), TimeUnit.HOURS)
                .setConstraints(c)
                .build();
        wm.enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.UPDATE, req);
    }

    static void runOnce(Context ctx) {
        Constraints c = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
        OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(BuildCheckWorker.class).setConstraints(c).build();
        WorkManager.getInstance(ctx).enqueueUniqueWork(WORK + "-now", ExistingWorkPolicy.REPLACE, req);
    }

    static synchronized void mergeWatch(Context ctx, JSONObject incoming) throws Exception {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONObject old = new JSONObject(sp.getString("watch", "{\"apps\":[]}"));
        JSONArray oldApps = old.optJSONArray("apps");
        JSONArray apps = incoming.optJSONArray("apps");
        if (apps == null) apps = new JSONArray();
        for (int i = 0; i < apps.length(); i++) {
            JSONObject a = apps.getJSONObject(i);
            if (oldApps == null) continue;
            for (int k = 0; k < oldApps.length(); k++) {
                JSONObject o = oldApps.getJSONObject(k);
                if (o.optString("key").equals(a.optString("key"))) {
                    String seenOld = o.optString("lastSeen", "");
                    if (seenOld.compareTo(a.optString("lastSeen", "")) > 0) a.put("lastSeen", seenOld);
                }
            }
        }
        sp.edit().putString("watch", incoming.toString()).apply();
    }

    static long lastRun(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong("lastRun", 0);
    }

    static String lastResult(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("lastResult", "");
    }

    // ------------------------------------------------------------ the check
    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String token = SecureStore.get(ctx, "github_token");
        if (token == null || token.isEmpty()) {
            sp.edit().putLong("lastRun", System.currentTimeMillis()).putString("lastResult", "No token on this device").apply();
            return Result.success();
        }
        int found = 0;
        List<String> errors = new ArrayList<>();
        try {
            JSONObject watch;
            synchronized (BuildCheckWorker.class) {
                watch = new JSONObject(sp.getString("watch", "{\"apps\":[]}"));
            }
            JSONArray apps = watch.optJSONArray("apps");
            if (apps == null) apps = new JSONArray();
            for (int i = 0; i < apps.length(); i++) {
                JSONObject app = apps.getJSONObject(i);
                try {
                    if (checkApp(ctx, token, app)) found++;
                } catch (Exception e) {
                    errors.add(app.optString("name") + ": " + e.getMessage());
                }
            }
            synchronized (BuildCheckWorker.class) {
                // write back lastSeen stamps without losing a list the app pushed meanwhile
                JSONObject now = new JSONObject(sp.getString("watch", "{\"apps\":[]}"));
                JSONArray cur = now.optJSONArray("apps");
                if (cur != null) {
                    for (int k = 0; k < cur.length(); k++) {
                        JSONObject c = cur.getJSONObject(k);
                        for (int i = 0; i < apps.length(); i++) {
                            JSONObject a = apps.getJSONObject(i);
                            if (a.optString("key").equals(c.optString("key")) && a.optString("lastSeen").compareTo(c.optString("lastSeen")) > 0) {
                                c.put("lastSeen", a.optString("lastSeen"));
                            }
                        }
                    }
                }
                sp.edit().putString("watch", now.toString()).apply();
            }
        } catch (Exception e) {
            errors.add(e.getMessage());
        }
        String res = (found == 0 ? "No new builds" : found + " new build" + (found == 1 ? "" : "s"))
                + (errors.isEmpty() ? "" : " · " + errors.size() + " problem" + (errors.size() == 1 ? "" : "s") + ": " + errors.get(0));
        sp.edit().putLong("lastRun", System.currentTimeMillis()).putString("lastResult", res).apply();
        return Result.success();
    }

    private boolean checkApp(Context ctx, String token, JSONObject app) throws Exception {
        String repo = app.getString("repo");
        Pattern tagRe = Pattern.compile(app.optString("tagRegex", ".*"));
        Pattern assetRe = Pattern.compile(app.optString("assetRegex", "\\.apk$"), Pattern.CASE_INSENSITIVE);
        JSONArray releases = new JSONArray(get(API + "/repos/" + repo + "/releases?per_page=15", token));
        String newest = "";
        JSONObject newestAsset = null;
        JSONObject newestRelease = null;
        for (int i = 0; i < releases.length(); i++) {
            JSONObject r = releases.getJSONObject(i);
            if (r.optBoolean("draft")) continue;
            if (!tagRe.matcher(r.optString("tag_name")).find()) continue;
            JSONArray assets = r.optJSONArray("assets");
            if (assets == null) continue;
            for (int k = 0; k < assets.length(); k++) {
                JSONObject a = assets.getJSONObject(k);
                if (!assetRe.matcher(a.optString("name")).find()) continue;
                String up = a.optString("updated_at", "");
                if (up.compareTo(newest) > 0) {
                    newest = up;
                    newestAsset = a;
                    newestRelease = r;
                }
            }
        }
        if (newestAsset == null) return false;
        String lastSeen = app.optString("lastSeen", "");
        if (newest.compareTo(lastSeen) <= 0) return false;
        app.put("lastSeen", newest);

        // Which build is it? A version in the file name / tag / release name, else the Actions run.
        String version = firstVersion(newestAsset.optString("name"), newestRelease.optString("tag_name"), newestRelease.optString("name"));
        long build = -1;
        if (version != null) {
            build = lastNumber(version);
        } else {
            long run = runFor(repo, token, app.optLong("workflowId", 0), newest);
            if (run > 0) {
                build = run;
                String tpl = app.optString("versionTemplate", "");
                version = tpl.contains("{run}") ? tpl.replace("{run}", String.valueOf(run)) : "build " + run;
            }
        }

        String id = app.optString("androidId", "");
        PackageInfo pi = id.isEmpty() ? null : HangarNativePlugin.packageInfo(ctx.getPackageManager(), id);
        if (pi == null && !app.optBoolean("pinned")) return false;
        if (pi != null && build > 0 && PackageInfoCompat.getLongVersionCode(pi) >= build) return false;

        String title = "New build: " + app.optString("name") + (version != null ? " " + version : "");
        notify(ctx, app.optString("key").hashCode(), title, pi == null ? "Not installed on this device yet — open Hangar to install" : "Open Hangar to update");
        return true;
    }

    private long runFor(String repo, String token, long workflowId, String assetUpdated) {
        try {
            String path = workflowId > 0 ? "/repos/" + repo + "/actions/workflows/" + workflowId + "/runs?per_page=30" : "/repos/" + repo + "/actions/runs?per_page=50";
            JSONArray runs = new JSONObject(get(API + path, token)).optJSONArray("workflow_runs");
            if (runs == null) return -1;
            long at = parse(assetUpdated);
            for (int i = 0; i < runs.length(); i++) {
                JSONObject r = runs.getJSONObject(i);
                long s = parse(r.optString("run_started_at", r.optString("created_at")));
                long e = parse(r.optString("updated_at"));
                if (s > 0 && s <= at && at <= e + 15 * 60 * 1000L) return r.optLong("run_number", -1);
            }
        } catch (Exception ignored) {
            // the notification still goes out, just without a number
        }
        return -1;
    }

    private static String firstVersion(String... texts) {
        Pattern v = Pattern.compile("(\\d+\\.\\d+(?:\\.\\d+)?)");
        Pattern b = Pattern.compile("build\\s*#?(\\d+)", Pattern.CASE_INSENSITIVE);
        for (String t : texts) {
            if (t == null) continue;
            Matcher m = v.matcher(t);
            if (m.find()) return m.group(1);
        }
        for (String t : texts) {
            if (t == null) continue;
            Matcher m = b.matcher(t);
            if (m.find()) return "build " + m.group(1);
        }
        return null;
    }

    private static long lastNumber(String version) {
        Matcher m = Pattern.compile("(\\d+)(?!.*\\d)").matcher(version);
        return m.find() ? Long.parseLong(m.group(1)) : -1;
    }

    private static long parse(String iso) {
        if (iso == null || iso.isEmpty()) return -1;
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
            f.setTimeZone(TimeZone.getTimeZone("UTC"));
            Date d = f.parse(iso);
            return d == null ? -1 : d.getTime();
        } catch (Exception e) {
            return -1;
        }
    }

    private static String get(String url, String token) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(30000);
        c.setRequestProperty("Accept", "application/vnd.github+json");
        c.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
        c.setRequestProperty("User-Agent", "Hangar");
        c.setRequestProperty("Authorization", "Bearer " + token);
        try {
            int code = c.getResponseCode();
            if (code < 200 || code >= 300) throw new Exception("GitHub answered " + code);
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[16 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                return out.toString("UTF-8");
            }
        } finally {
            c.disconnect();
        }
    }

    private static void notify(Context ctx, int id, String title, String text) {
        NotificationManagerCompat nm = NotificationManagerCompat.from(ctx);
        if (!nm.areNotificationsEnabled()) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager sys = ctx.getSystemService(NotificationManager.class);
            if (sys != null && sys.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "New builds", NotificationManager.IMPORTANCE_DEFAULT);
                ch.setDescription("A new build of one of your apps is ready");
                sys.createNotificationChannel(ch);
            }
        }
        Intent open = new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_hangar)
                .setColor(0xFFF2C200)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT);
        try {
            nm.notify(id, b.build());
        } catch (SecurityException ignored) {
            // notifications switched off for Hangar
        }
    }
}
