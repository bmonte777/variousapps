package pt.brunomonte.drawer;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.graphics.pdf.PdfRenderer;
import android.media.MediaScannerConnection;
import android.media.ThumbnailUtils;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.os.StatFs;
import android.os.storage.StorageManager;
import android.os.storage.StorageVolume;
import android.provider.Settings;
import android.util.Size;
import android.webkit.MimeTypeMap;
import androidx.core.content.FileProvider;
import androidx.exifinterface.media.ExifInterface;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.crypto.Cipher;
import javax.crypto.CipherOutputStream;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONObject;

/**
 * Everything the web UI asks the phone to do with files. All heavy work runs on a thread pool;
 * long jobs report through the "progress" event and finish by resolving (or rejecting) their call.
 */
@CapacitorPlugin(name = "Drawer")
public class DrawerPlugin extends Plugin {
    private static final String TRASH = ".DrawerTrash";

    private final ExecutorService pool = Executors.newFixedThreadPool(4);
    private final ExecutorService thumbPool = Executors.newFixedThreadPool(3);
    private final Map<String, Job> jobs = new ConcurrentHashMap<>();
    private BroadcastReceiver volumeReceiver;
    private int trashCounter;

    private interface Work {
        void run(Job job) throws Exception;
    }

    private interface Task {
        JSObject run() throws Exception;
    }

    // ------------------------------------------------------------------ lifecycle
    @Override
    public void load() {
        volumeReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent i) {
                notifyListeners("volumes", new JSObject());
            }
        };
        IntentFilter f = new IntentFilter();
        f.addAction(Intent.ACTION_MEDIA_MOUNTED);
        f.addAction(Intent.ACTION_MEDIA_UNMOUNTED);
        f.addAction(Intent.ACTION_MEDIA_EJECT);
        f.addAction(Intent.ACTION_MEDIA_REMOVED);
        f.addAction(Intent.ACTION_MEDIA_BAD_REMOVAL);
        f.addDataScheme("file");
        getContext().registerReceiver(volumeReceiver, f);
    }

    @Override
    protected void handleOnResume() {
        notifyListeners("volumes", new JSObject());
    }

    @Override
    protected void handleOnDestroy() {
        try {
            if (volumeReceiver != null) getContext().unregisterReceiver(volumeReceiver);
        } catch (Exception ignored) {
            // already gone
        }
        pool.shutdownNow();
        thumbPool.shutdownNow();
    }

    // ------------------------------------------------------------------ helpers
    private static String msg(Throwable t) {
        String m = t.getMessage();
        return m == null || m.isEmpty() ? t.getClass().getSimpleName() : m;
    }

    /** Runs quick work on the pool and settles the call with its result. */
    private void task(PluginCall call, Task t) {
        pool.execute(() -> {
            try {
                JSObject r = t.run();
                if (r == null) call.resolve();
                else call.resolve(r);
            } catch (Throwable e) {
                call.reject(msg(e));
            }
        });
    }

    /** Runs a long job: progress events while it works, then done / cancelled / error. */
    private void runJob(PluginCall call, String kind, Work w) {
        final String id = call.getString("job", "");
        final Job job = new Job(id, kind, o -> notifyListeners("progress", o));
        jobs.put(id, job);
        final Context ctx = getContext().getApplicationContext();
        OpsService.begin(ctx);
        pool.execute(() -> {
            try {
                w.run(job);
                job.emit(true);
                job.send("done", null);
                call.resolve();
            } catch (Job.Cancelled c) {
                job.send("cancelled", null);
                call.resolve();
            } catch (Throwable e) {
                String m = msg(e);
                job.send("error", m);
                call.reject(m);
            } finally {
                jobs.remove(id);
                OpsService.end(ctx);
            }
        });
    }

    private static List<String> strings(JSArray a) {
        List<String> out = new ArrayList<>();
        if (a == null) return out;
        for (int i = 0; i < a.length(); i++) {
            String s = a.optString(i, null);
            if (s != null) out.add(s);
        }
        return out;
    }

    private static List<String> strings(PluginCall call, String key) {
        return strings(call.getArray(key));
    }

    private static JSObject entry(File f) {
        JSObject o = new JSObject();
        o.put("name", f.getName());
        o.put("path", f.getAbsolutePath());
        boolean dir = f.isDirectory();
        o.put("isDir", dir);
        o.put("size", dir ? 0 : f.length());
        o.put("mtime", f.lastModified());
        o.put("hidden", f.getName().startsWith("."));
        return o;
    }

    private void scan(List<String> paths) {
        if (paths == null || paths.isEmpty()) return;
        try {
            MediaScannerConnection.scanFile(getContext(), paths.toArray(new String[0]), null, null);
        } catch (Exception ignored) {
            // the gallery just updates later
        }
    }

    private File need(String path) throws IOException {
        if (path == null || path.isEmpty()) throw new IOException("No path given.");
        return new File(path);
    }

    private List<StorageVolume> volumes() {
        StorageManager sm = (StorageManager) getContext().getSystemService(Context.STORAGE_SERVICE);
        List<StorageVolume> out = new ArrayList<>();
        for (StorageVolume v : sm.getStorageVolumes()) {
            if (v.getDirectory() != null && Environment.MEDIA_MOUNTED.equals(v.getState())) out.add(v);
        }
        return out;
    }

    private Set<String> volumeRoots() {
        Set<String> s = new HashSet<>();
        for (StorageVolume v : volumes()) s.add(v.getDirectory().getAbsolutePath());
        s.add("/");
        return s;
    }

    /** The storage volume a path lives on (its top folder), or the phone's main storage. */
    private File volumeOf(File f) {
        String p = f.getAbsolutePath();
        File best = null;
        for (StorageVolume v : volumes()) {
            File d = v.getDirectory();
            String dp = d.getAbsolutePath();
            if ((p.equals(dp) || p.startsWith(dp + "/")) && (best == null || dp.length() > best.getAbsolutePath().length())) best = d;
        }
        return best != null ? best : Environment.getExternalStorageDirectory();
    }

    private static String mimeOf(String name) {
        String ext = name.contains(".") ? name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT) : "";
        switch (ext) {
            case "mkv": return "video/x-matroska";
            case "7z": return "application/x-7z-compressed";
            case "rar": return "application/vnd.rar";
            case "apk": return "application/vnd.android.package-archive";
            case "md": return "text/markdown";
            case "gpx": return "application/gpx+xml";
            case "kml": return "application/vnd.google-earth.kml+xml";
            case "dng": return "image/x-adobe-dng";
            default: break;
        }
        String m = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
        return m == null ? "*/*" : m;
    }

    private Uri uriFor(File f) {
        return FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
    }

    private static boolean inside(File parent, File child) throws IOException {
        String a = parent.getCanonicalPath();
        String b = child.getCanonicalPath();
        return b.equals(a) || b.startsWith(a + "/");
    }

    // ------------------------------------------------------------------ status and storage
    @PluginMethod
    public void status(PluginCall call) {
        JSObject o = new JSObject();
        o.put("sdk", Build.VERSION.SDK_INT);
        o.put("allFiles", Environment.isExternalStorageManager());
        o.put("cacheDir", getContext().getCacheDir().getAbsolutePath());
        call.resolve(o);
    }

    @PluginMethod
    public void openAllFilesSettings(PluginCall call) {
        Activity a = getActivity();
        try {
            Intent i = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:" + getContext().getPackageName()));
            a.startActivity(i);
        } catch (ActivityNotFoundException e) {
            try {
                a.startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION));
            } catch (Exception e2) {
                call.reject("Could not open the setting. Open Settings > Apps > Drawer > Permissions > Files and media.");
                return;
            }
        }
        call.resolve();
    }

    private static void addRoot(JSArray arr, String id, String label, File dir, String kind, boolean stats) {
        JSObject o = new JSObject();
        o.put("id", id);
        o.put("label", label);
        o.put("path", dir.getAbsolutePath());
        o.put("kind", kind);
        long total = 0, free = 0;
        if (stats) {
            try {
                StatFs s = new StatFs(dir.getAbsolutePath());
                total = s.getTotalBytes();
                free = s.getAvailableBytes();
            } catch (Exception ignored) {
                // no numbers for this one
            }
        }
        o.put("total", total);
        o.put("free", free);
        arr.put(o);
    }

    @PluginMethod
    public void roots(PluginCall call) {
        task(call, () -> {
            JSArray arr = new JSArray();
            File primary = Environment.getExternalStorageDirectory();
            for (StorageVolume v : volumes()) {
                File d = v.getDirectory();
                String desc = v.getDescription(getContext());
                String low = desc == null ? "" : desc.toLowerCase(Locale.ROOT);
                if (v.isPrimary()) {
                    addRoot(arr, "internal", "Internal storage", d, "internal", true);
                } else if (low.contains("usb")) {
                    addRoot(arr, "vol:" + d.getName(), desc, d, "usb", true);
                } else {
                    addRoot(arr, "vol:" + d.getName(), desc == null || desc.isEmpty() ? "SD card" : desc, d, "sd", true);
                }
            }
            String[][] places = {
                {"documents", "Documents", Environment.DIRECTORY_DOCUMENTS},
                {"downloads", "Downloads", Environment.DIRECTORY_DOWNLOADS},
                {"camera", "Camera", "DCIM/Camera"},
                {"pictures", "Pictures", Environment.DIRECTORY_PICTURES},
                {"music", "Music", Environment.DIRECTORY_MUSIC},
                {"movies", "Movies", Environment.DIRECTORY_MOVIES},
            };
            for (String[] p : places) {
                File d = new File(primary, p[2]);
                if (!d.isDirectory()) d.mkdirs();
                if (d.isDirectory()) addRoot(arr, "place:" + p[0], p[1], d, "place", false);
            }
            JSObject o = new JSObject();
            o.put("roots", arr);
            return o;
        });
    }

    // ------------------------------------------------------------------ browsing
    @PluginMethod
    public void list(PluginCall call) {
        final String path = call.getString("path");
        task(call, () -> {
            File dir = need(path);
            if (!dir.isDirectory()) throw new IOException("That folder isn’t there any more.");
            File[] kids = dir.listFiles();
            if (kids == null) throw new IOException("Drawer can’t read this folder.");
            JSArray arr = new JSArray();
            for (File k : kids) {
                if (k.getName().equals(TRASH)) continue;
                arr.put(entry(k));
            }
            JSObject o = new JSObject();
            o.put("entries", arr);
            return o;
        });
    }

    @PluginMethod
    public void stat(PluginCall call) {
        final String path = call.getString("path");
        task(call, () -> {
            File f = need(path);
            if (!f.exists()) throw new IOException("Not found.");
            return entry(f);
        });
    }

    @PluginMethod
    public void mkdir(PluginCall call) {
        final String path = call.getString("path");
        task(call, () -> {
            File f = need(path);
            if (f.exists()) {
                if (f.isDirectory()) return null; // already there is fine
                throw new IOException("A file with that name already exists.");
            }
            if (!f.mkdirs()) throw new IOException("Could not create the folder.");
            scan(Arrays.asList(f.getAbsolutePath()));
            return null;
        });
    }

    @PluginMethod
    public void rename(PluginCall call) {
        final String path = call.getString("path");
        final String to = call.getString("to", "");
        task(call, () -> {
            File f = need(path);
            File dst = to.contains("/") ? new File(to) : new File(f.getParentFile(), to);
            if (to.isEmpty()) throw new IOException("Type a name.");
            if (!f.exists()) throw new IOException("Not found.");
            if (dst.exists()) throw new IOException("Something called “" + dst.getName() + "” is already here.");
            if (!f.renameTo(dst)) throw new IOException("Could not rename.");
            scan(Arrays.asList(f.getAbsolutePath(), dst.getAbsolutePath()));
            return null;
        });
    }

    @PluginMethod
    public void exists(PluginCall call) {
        final List<String> paths = strings(call, "paths");
        task(call, () -> {
            JSArray arr = new JSArray();
            for (String p : paths) arr.put(new File(p).exists());
            JSObject o = new JSObject();
            o.put("exists", arr);
            return o;
        });
    }

    @PluginMethod
    public void size(PluginCall call) {
        final List<String> paths = strings(call, "paths");
        task(call, () -> {
            long[] counts = new long[2];
            long bytes = 0;
            for (String p : paths) bytes += Fs.sizeOf(new File(p), counts);
            JSObject o = new JSObject();
            o.put("bytes", bytes);
            o.put("files", counts[0]);
            o.put("dirs", counts[1]);
            return o;
        });
    }

    @PluginMethod
    public void walk(PluginCall call) {
        final String path = call.getString("path");
        task(call, () -> {
            File root = need(path);
            JSArray files = new JSArray();
            JSArray dirs = new JSArray();
            if (root.isDirectory()) {
                List<String> d = new ArrayList<>();
                List<Long> sizes = new ArrayList<>();
                List<String> rel = Fs.relFiles(root, "", sizes, d);
                for (int i = 0; i < rel.size(); i++) {
                    JSObject f = new JSObject();
                    f.put("rel", rel.get(i));
                    f.put("size", sizes.get(i));
                    files.put(f);
                }
                for (String s : d) dirs.put(s);
            } else if (root.isFile()) {
                JSObject f = new JSObject();
                f.put("rel", root.getName());
                f.put("size", root.length());
                files.put(f);
            }
            JSObject o = new JSObject();
            o.put("files", files);
            o.put("dirs", dirs);
            return o;
        });
    }

    // ------------------------------------------------------------------ delete and bin
    private File trashDir(File volume) {
        File d = new File(volume, TRASH);
        if (!d.isDirectory()) {
            d.mkdirs();
            try {
                new File(d, ".nomedia").createNewFile();
            } catch (IOException ignored) {
                // gallery may index the bin; harmless
            }
        }
        return d;
    }

    private synchronized String newTrashId() {
        return Long.toHexString(System.currentTimeMillis()) + Integer.toHexString(++trashCounter);
    }

    @PluginMethod
    public void remove(PluginCall call) {
        final List<String> paths = strings(call, "paths");
        final boolean toBin = Boolean.TRUE.equals(call.getBoolean("trash", false));
        runJob(call, "delete", job -> {
            Set<String> roots = volumeRoots();
            List<File> files = new ArrayList<>();
            for (String p : paths) {
                File f = need(p);
                if (roots.contains(f.getAbsolutePath())) throw new IOException("A whole storage can’t be deleted from here.");
                if (f.exists()) files.add(f);
            }
            long[] counts = new long[2];
            for (File f : files) job.total += Fs.sizeOf(f, counts);
            job.filesTotal = (int) Math.min(Integer.MAX_VALUE, counts[0]);
            job.emit(true);
            List<String> touched = new ArrayList<>();
            for (File f : files) {
                job.check();
                job.name = f.getName();
                long sz = Fs.sizeOf(f, null);
                if (toBin) {
                    File vol = volumeOf(f);
                    File dir = trashDir(vol);
                    String id = newTrashId();
                    File dst = new File(dir, id);
                    boolean isDir = f.isDirectory();
                    JSONObject meta = new JSONObject();
                    meta.put("name", f.getName());
                    meta.put("origin", f.getAbsolutePath());
                    meta.put("isDir", isDir);
                    meta.put("size", sz);
                    meta.put("deleted", System.currentTimeMillis());
                    if (!f.renameTo(dst)) {
                        Fs.copyTree(f, dst, true, null, null);
                        if (!Fs.deleteTree(f, null, touched)) throw new IOException("Could not remove " + f.getName());
                    } else {
                        touched.add(f.getAbsolutePath());
                    }
                    try (OutputStream os = new FileOutputStream(new File(dir, id + ".json"))) {
                        os.write(meta.toString().getBytes(StandardCharsets.UTF_8));
                    }
                } else if (!Fs.deleteTree(f, job, touched)) {
                    throw new IOException("Could not delete " + f.getName());
                }
                job.add(sz);
                job.files++;
            }
            scan(touched);
        });
    }

    @PluginMethod
    public void trashList(PluginCall call) {
        task(call, () -> {
            JSArray arr = new JSArray();
            for (StorageVolume v : volumes()) {
                File dir = new File(v.getDirectory(), TRASH);
                File[] metas = dir.listFiles((d, n) -> n.endsWith(".json"));
                if (metas == null) continue;
                for (File m : metas) {
                    String id = m.getName().substring(0, m.getName().length() - 5);
                    if (!new File(dir, id).exists()) {
                        m.delete(); // orphan note
                        continue;
                    }
                    try (InputStream in = new FileInputStream(m)) {
                        ByteArrayOutputStream bo = new ByteArrayOutputStream();
                        Fs.copyStream(in, bo, null);
                        JSONObject j = new JSONObject(bo.toString("UTF-8"));
                        JSObject o = new JSObject();
                        o.put("id", v.getDirectory().getName() + "|" + id);
                        o.put("name", j.optString("name"));
                        o.put("origin", j.optString("origin"));
                        o.put("isDir", j.optBoolean("isDir"));
                        o.put("size", j.optLong("size"));
                        o.put("deleted", j.optLong("deleted"));
                        arr.put(o);
                    } catch (Exception ignored) {
                        // unreadable note: leave it be
                    }
                }
            }
            JSObject o = new JSObject();
            o.put("items", arr);
            return o;
        });
    }

    /** Trash ids look like "<volume folder name>|<id>". */
    private File[] trashFiles(String id) {
        int bar = id.indexOf('|');
        if (bar < 0) return null;
        String volName = id.substring(0, bar);
        String raw = id.substring(bar + 1);
        if (raw.contains("/") || raw.contains("..")) return null;
        for (StorageVolume v : volumes()) {
            if (v.getDirectory().getName().equals(volName)) {
                File dir = new File(v.getDirectory(), TRASH);
                return new File[] {new File(dir, raw), new File(dir, raw + ".json")};
            }
        }
        return null;
    }

    @PluginMethod
    public void trashRestore(PluginCall call) {
        final List<String> ids = strings(call, "ids");
        task(call, () -> {
            int restored = 0;
            List<String> touched = new ArrayList<>();
            for (String id : ids) {
                File[] t = trashFiles(id);
                if (t == null || !t[0].exists() || !t[1].exists()) continue;
                JSONObject j;
                try (InputStream in = new FileInputStream(t[1])) {
                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                    Fs.copyStream(in, bo, null);
                    j = new JSONObject(bo.toString("UTF-8"));
                }
                File origin = new File(j.optString("origin"));
                File parent = origin.getParentFile();
                if (parent != null && !parent.isDirectory()) parent.mkdirs();
                File dst = origin;
                int n = 1;
                while (dst.exists()) {
                    String nm = origin.getName();
                    int dot = nm.lastIndexOf('.');
                    String stem = dot > 0 && !origin.isDirectory() && !j.optBoolean("isDir") ? nm.substring(0, dot) : nm;
                    String ext = dot > 0 && !j.optBoolean("isDir") ? nm.substring(dot) : "";
                    dst = new File(parent, stem + " (" + (++n) + ")" + ext);
                }
                if (!t[0].renameTo(dst)) {
                    Fs.copyTree(t[0], dst, true, null, touched);
                    Fs.deleteTree(t[0], null, null);
                } else {
                    touched.add(dst.getAbsolutePath());
                }
                t[1].delete();
                restored++;
            }
            scan(touched);
            JSObject o = new JSObject();
            o.put("restored", restored);
            return o;
        });
    }

    @PluginMethod
    public void trashEmpty(PluginCall call) {
        final List<String> ids = strings(call, "ids");
        task(call, () -> {
            for (String id : ids) {
                File[] t = trashFiles(id);
                if (t == null) continue;
                if (t[0].exists()) Fs.deleteTree(t[0], null, null);
                t[1].delete();
            }
            return null;
        });
    }

    // ------------------------------------------------------------------ copy and move
    @PluginMethod
    public void copy(PluginCall call) {
        final JSArray items = call.getArray("items");
        final boolean move = Boolean.TRUE.equals(call.getBoolean("move", false));
        final boolean overwrite = Boolean.TRUE.equals(call.getBoolean("overwrite", false));
        runJob(call, move ? "move" : "copy", job -> {
            List<File> from = new ArrayList<>();
            List<File> to = new ArrayList<>();
            List<Long> sizes = new ArrayList<>();
            long[] counts = new long[2];
            for (int i = 0; i < items.length(); i++) {
                JSONObject it = items.getJSONObject(i);
                File s = need(it.getString("from"));
                File d = need(it.getString("to"));
                if (!s.exists()) throw new IOException(s.getName() + " isn’t there any more.");
                if (s.isDirectory() && inside(s, d)) throw new IOException("A folder can’t be put inside itself.");
                long sz = Fs.sizeOf(s, counts);
                from.add(s);
                to.add(d);
                sizes.add(sz);
                job.total += sz;
            }
            job.filesTotal = (int) Math.min(Integer.MAX_VALUE, counts[0]);
            job.emit(true);
            List<String> touched = new ArrayList<>();
            for (int i = 0; i < from.size(); i++) {
                job.check();
                if (move) Fs.move(from.get(i), to.get(i), overwrite, sizes.get(i), job, touched);
                else Fs.copyTree(from.get(i), to.get(i), overwrite, job, touched);
            }
            scan(touched);
        });
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        Job j = jobs.get(call.getString("job", ""));
        if (j != null) j.cancelled = true;
        call.resolve();
    }

    // ------------------------------------------------------------------ archives
    @PluginMethod
    public void archiveList(PluginCall call) {
        final String path = call.getString("path");
        final String password = call.getString("password", "");
        task(call, () -> Archives.list(need(path), password));
    }

    @PluginMethod
    public void archiveExtract(PluginCall call) {
        final String path = call.getString("path");
        final String dest = call.getString("dest");
        final List<String> entries = strings(call, "entries");
        final String base = call.getString("base", "");
        final String password = call.getString("password", "");
        final boolean overwrite = Boolean.TRUE.equals(call.getBoolean("overwrite", false));
        runJob(call, "extract", job -> {
            List<String> touched = new ArrayList<>();
            Archives.extract(need(path), need(dest), entries, base, password, overwrite, job, touched);
            scan(touched);
        });
    }

    @PluginMethod
    public void archiveCreate(PluginCall call) {
        final List<String> paths = strings(call, "paths");
        final String dest = call.getString("dest");
        final String format = call.getString("format", "zip");
        final String password = call.getString("password", "");
        runJob(call, "archive", job -> {
            List<File> src = new ArrayList<>();
            for (String p : paths) src.add(need(p));
            File out = need(dest);
            Archives.create(src, out, format, password, job);
            scan(Arrays.asList(out.getAbsolutePath()));
        });
    }

    // ------------------------------------------------------------------ thumbnails
    private static final Set<String> IMG = new HashSet<>(Arrays.asList("jpg", "jpeg", "png", "gif", "webp", "bmp", "heic", "heif", "avif"));
    private static final Set<String> RAW = new HashSet<>(Arrays.asList("dng", "cr2", "cr3", "nef", "arw", "orf", "rw2", "raf", "srw", "pef"));
    private static final Set<String> VIDEO = new HashSet<>(Arrays.asList("mp4", "mkv", "mov", "avi", "webm", "3gp", "m4v", "mts", "m2ts"));
    private static final Set<String> AUDIO = new HashSet<>(Arrays.asList("mp3", "m4a", "flac", "ogg", "opus", "wav", "aac"));

    private static String hex(String s) throws Exception {
        byte[] d = MessageDigest.getInstance("SHA-1").digest(s.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder();
        for (byte b : d) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    @PluginMethod
    public void thumb(PluginCall call) {
        final String path = call.getString("path");
        final int px = Math.max(64, Math.min(512, call.getInt("size", 192)));
        thumbPool.execute(() -> {
            try {
                File f = need(path);
                if (!f.isFile()) throw new IOException("Not a file.");
                String name = f.getName().toLowerCase(Locale.ROOT);
                String ext = name.contains(".") ? name.substring(name.lastIndexOf('.') + 1) : "";
                File dir = new File(getContext().getCacheDir(), "thumbs");
                dir.mkdirs();
                String key = hex(f.getAbsolutePath() + "|" + f.lastModified() + "|" + f.length() + "|" + px);
                File png = new File(dir, key + ".png");
                File jpg = new File(dir, key + ".jpg");
                if (jpg.exists()) {
                    JSObject o = new JSObject();
                    o.put("path", jpg.getAbsolutePath());
                    call.resolve(o);
                    return;
                }
                if (png.exists()) {
                    JSObject o = new JSObject();
                    o.put("path", png.getAbsolutePath());
                    call.resolve(o);
                    return;
                }
                Bitmap bmp = null;
                Size size = new Size(px, px);
                if (IMG.contains(ext) || RAW.contains(ext)) {
                    try {
                        bmp = ThumbnailUtils.createImageThumbnail(f, size, null);
                    } catch (Exception ignored) {
                        // try the embedded preview next
                    }
                    if (bmp == null) {
                        try {
                            ExifInterface ex = new ExifInterface(f.getAbsolutePath());
                            bmp = ex.getThumbnailBitmap();
                        } catch (Exception ignored) {
                            // no embedded preview
                        }
                    }
                } else if (VIDEO.contains(ext)) {
                    bmp = ThumbnailUtils.createVideoThumbnail(f, size, null);
                } else if (AUDIO.contains(ext)) {
                    bmp = ThumbnailUtils.createAudioThumbnail(f, size, null);
                } else if (ext.equals("pdf")) {
                    bmp = pdfThumb(f, px);
                } else if (ext.equals("apk")) {
                    bmp = apkIcon(f, px);
                }
                if (bmp == null) throw new IOException("No preview for this file.");
                File out = bmp.hasAlpha() ? png : jpg;
                try (OutputStream os = new FileOutputStream(out)) {
                    bmp.compress(bmp.hasAlpha() ? Bitmap.CompressFormat.PNG : Bitmap.CompressFormat.JPEG, 85, os);
                }
                JSObject o = new JSObject();
                o.put("path", out.getAbsolutePath());
                call.resolve(o);
            } catch (Throwable e) {
                call.reject(msg(e));
            }
        });
    }

    private Bitmap pdfThumb(File f, int px) throws IOException {
        try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY); PdfRenderer r = new PdfRenderer(fd)) {
            if (r.getPageCount() == 0) return null;
            try (PdfRenderer.Page page = r.openPage(0)) {
                float scale = (float) px / Math.max(page.getWidth(), page.getHeight());
                int w = Math.max(1, Math.round(page.getWidth() * scale));
                int h = Math.max(1, Math.round(page.getHeight() * scale));
                Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                b.eraseColor(Color.WHITE);
                page.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                return b;
            }
        }
    }

    private Bitmap apkIcon(File f, int px) {
        PackageManager pm = getContext().getPackageManager();
        PackageInfo info = pm.getPackageArchiveInfo(f.getAbsolutePath(), 0);
        if (info == null || info.applicationInfo == null) return null;
        ApplicationInfo ai = info.applicationInfo;
        ai.sourceDir = f.getAbsolutePath();
        ai.publicSourceDir = f.getAbsolutePath();
        Drawable d = ai.loadIcon(pm);
        if (d == null) return null;
        Bitmap b = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        d.setBounds(0, 0, px, px);
        d.draw(c);
        return b;
    }

    // ------------------------------------------------------------------ open and share
    @PluginMethod
    public void open(PluginCall call) {
        final String path = call.getString("path");
        try {
            File f = need(path);
            if (!f.isFile()) {
                call.reject("Not a file.");
                return;
            }
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uriFor(f), mimeOf(f.getName()));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(i, "Open with"));
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("No app on this phone can open that kind of file.");
        } catch (Exception e) {
            call.reject(msg(e));
        }
    }

    @PluginMethod
    public void share(PluginCall call) {
        try {
            ArrayList<Uri> uris = new ArrayList<>();
            String mime = null;
            for (String p : strings(call, "paths")) {
                File f = need(p);
                if (!f.isFile()) continue;
                uris.add(uriFor(f));
                String m = mimeOf(f.getName());
                if (mime == null) mime = m;
                else if (!mime.equals(m)) mime = mime.split("/")[0].equals(m.split("/")[0]) ? mime.split("/")[0] + "/*" : "*/*";
            }
            if (uris.isEmpty()) {
                call.reject("Only files can be shared, not folders.");
                return;
            }
            Intent i;
            if (uris.size() == 1) {
                i = new Intent(Intent.ACTION_SEND);
                i.putExtra(Intent.EXTRA_STREAM, uris.get(0));
            } else {
                i = new Intent(Intent.ACTION_SEND_MULTIPLE);
                i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
            }
            i.setType(mime == null ? "*/*" : mime);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(i, "Share"));
            call.resolve();
        } catch (Exception e) {
            call.reject(msg(e));
        }
    }

    // ------------------------------------------------------------------ search
    @PluginMethod
    public void search(PluginCall call) {
        final String path = call.getString("path");
        final String query = call.getString("query", "").toLowerCase(Locale.ROOT).trim();
        final int max = call.getInt("max", 400);
        final String id = call.getString("job", "");
        final Job job = new Job(id, "search", o -> { /* searches don't show progress */ });
        jobs.put(id, job);
        pool.execute(() -> {
            try {
                JSArray arr = new JSArray();
                boolean[] truncated = {false};
                int[] found = {0};
                if (!query.isEmpty()) searchIn(need(path), query, max, job, arr, found, truncated);
                JSObject o = new JSObject();
                o.put("entries", arr);
                o.put("truncated", truncated[0]);
                call.resolve(o);
            } catch (Job.Cancelled c) {
                call.resolve();
            } catch (Throwable e) {
                call.reject(msg(e));
            } finally {
                jobs.remove(id);
            }
        });
    }

    private void searchIn(File dir, String q, int max, Job job, JSArray out, int[] found, boolean[] truncated) throws IOException {
        File[] kids = dir.listFiles();
        if (kids == null) return;
        for (File k : kids) {
            job.check();
            if (found[0] >= max) {
                truncated[0] = true;
                return;
            }
            if (k.getName().equals(TRASH)) continue;
            if (k.getName().toLowerCase(Locale.ROOT).contains(q)) {
                out.put(entry(k));
                found[0]++;
            }
            if (k.isDirectory() && !Fs.isSymlink(k)) searchIn(k, q, max, job, out, found, truncated);
            if (truncated[0]) return;
        }
    }

    // ------------------------------------------------------------------ text and network
    @PluginMethod
    public void readText(PluginCall call) {
        final String path = call.getString("path");
        final int max = call.getInt("max", 400000);
        task(call, () -> {
            File f = need(path);
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            boolean truncated = false;
            try (InputStream in = new FileInputStream(f)) {
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) {
                    if (bo.size() + n > max) {
                        bo.write(buf, 0, max - bo.size());
                        truncated = true;
                        break;
                    }
                    bo.write(buf, 0, n);
                }
            }
            JSObject o = new JSObject();
            o.put("text", bo.toString("UTF-8"));
            o.put("truncated", truncated);
            return o;
        });
    }

    private static HttpURLConnection open(String url, String method) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setRequestMethod(method);
        c.setConnectTimeout(20000);
        c.setReadTimeout(60000);
        c.setRequestProperty("User-Agent", "Drawer");
        return c;
    }

    private static String readAll(InputStream in) throws IOException {
        if (in == null) return "";
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        Fs.copyStream(in, bo, null);
        return bo.toString("UTF-8");
    }

    @PluginMethod
    public void httpGet(PluginCall call) {
        final String url = call.getString("url", "");
        task(call, () -> {
            HttpURLConnection c = open(url, "GET");
            try {
                int code = c.getResponseCode();
                String body = readAll(code >= 400 ? c.getErrorStream() : c.getInputStream());
                JSObject o = new JSObject();
                o.put("body", body);
                return o;
            } finally {
                c.disconnect();
            }
        });
    }

    @PluginMethod
    public void download(PluginCall call) {
        final String url = call.getString("url", "");
        final String dest = call.getString("dest");
        final long expected = call.getData().optLong("size", 0);
        // MEGA: the server sends encrypted bytes; decrypt them (AES-128-CTR) on the way to disk.
        final String aesKey = call.getString("aesKey", null);
        final String aesIv = call.getString("aesIv", null);
        runJob(call, "download", job -> {
            File out = need(dest);
            File part = new File(out.getAbsolutePath() + ".part");
            File parent = out.getParentFile();
            if (parent != null && !parent.isDirectory()) parent.mkdirs();
            HttpURLConnection c = open(url, "GET");
            try {
                int code = c.getResponseCode();
                if (code != 200) throw new IOException("The download failed (error " + code + ").");
                long len = c.getContentLengthLong();
                job.total = len > 0 ? len : expected;
                job.filesTotal = 1;
                job.name = out.getName();
                job.emit(true);
                try (InputStream in = c.getInputStream(); OutputStream os = ctrDecrypt(new FileOutputStream(part), aesKey, aesIv)) {
                    Fs.copyStream(in, os, job);
                } catch (IOException e) {
                    part.delete();
                    throw e;
                }
                if (out.exists()) out.delete();
                if (!part.renameTo(out)) {
                    part.delete();
                    throw new IOException("Could not save " + out.getName());
                }
                job.files = 1;
                scan(Arrays.asList(out.getAbsolutePath()));
            } finally {
                c.disconnect();
            }
        });
    }

    /** Wraps [out] so what is written gets AES-128-CTR decrypted, when a key and iv (hex) are given. */
    static OutputStream ctrDecrypt(OutputStream out, String keyHex, String ivHex) throws IOException {
        if (keyHex == null || keyHex.isEmpty()) return out;
        try {
            Cipher c = Cipher.getInstance("AES/CTR/NoPadding");
            c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(unhex(keyHex), "AES"), new IvParameterSpec(unhex(ivHex)));
            return new CipherOutputStream(out, c);
        } catch (java.security.GeneralSecurityException e) {
            out.close();
            throw new IOException("Could not decrypt this file: " + e.getMessage());
        }
    }

    static byte[] unhex(String s) {
        if (s == null || s.length() % 2 != 0) throw new IllegalArgumentException("Bad key");
        byte[] b = new byte[s.length() / 2];
        for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(s.substring(2 * i, 2 * i + 2), 16);
        return b;
    }

    @PluginMethod
    public void upload(PluginCall call) {
        final String url = call.getString("url", "");
        final String path = call.getString("path");
        final String id = call.getString("job", "");
        final Job job = new Job(id, "upload", o -> notifyListeners("progress", o));
        jobs.put(id, job);
        final Context ctx = getContext().getApplicationContext();
        OpsService.begin(ctx);
        pool.execute(() -> {
            HttpURLConnection c = null;
            try {
                File f = need(path);
                job.total = f.length();
                job.filesTotal = 1;
                job.name = f.getName();
                job.emit(true);
                c = open(url, "PUT");
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(f.length());
                c.setRequestProperty("Content-Type", "application/octet-stream");
                try (InputStream in = new FileInputStream(f); OutputStream os = c.getOutputStream()) {
                    Fs.copyStream(in, os, job);
                }
                int code = c.getResponseCode();
                String body = readAll(code >= 400 ? c.getErrorStream() : c.getInputStream());
                if (code >= 400 && body.isEmpty()) throw new IOException("The upload failed (error " + code + ").");
                job.files = 1;
                job.emit(true);
                job.send("done", null);
                JSObject o = new JSObject();
                o.put("body", body);
                call.resolve(o);
            } catch (Job.Cancelled e) {
                job.send("cancelled", null);
                call.resolve(new JSObject().put("body", ""));
            } catch (Throwable e) {
                String m = msg(e);
                job.send("error", m);
                call.reject(m);
            } finally {
                if (c != null) c.disconnect();
                jobs.remove(id);
                OpsService.end(ctx);
            }
        });
    }
}
