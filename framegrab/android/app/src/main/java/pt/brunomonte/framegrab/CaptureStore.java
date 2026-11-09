package pt.brunomonte.framegrab;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/** The capture library (app storage) and saving into the shared Pictures / Downloads folders. */
final class CaptureStore {

    private CaptureStore() {}

    static File dir(Context ctx) {
        File d = new File(ctx.getFilesDir(), "captures");
        //noinspection ResultOfMethodCallIgnored
        d.mkdirs();
        return d;
    }

    static String safeId(String id) {
        if (id == null || id.isEmpty() || id.length() > 80 || !id.matches("[A-Za-z0-9_-]+")) {
            throw new IllegalArgumentException("Bad capture id");
        }
        return id;
    }

    static File png(Context ctx, String id) { return new File(dir(ctx), safeId(id) + ".png"); }
    static File thumb(Context ctx, String id) { return new File(dir(ctx), safeId(id) + ".thumb.jpg"); }
    static File doc(Context ctx, String id) { return new File(dir(ctx), safeId(id) + ".json"); }
    static File mp4(Context ctx, String id) { return new File(dir(ctx), safeId(id) + ".mp4"); }
    static File vmeta(Context ctx, String id) { return new File(dir(ctx), safeId(id) + ".vmeta.json"); }

    static synchronized String newId(Context ctx) {
        SimpleDateFormat f = new SimpleDateFormat("yyyyMMdd-HHmmss-SSS", Locale.US);
        String id = f.format(new Date());
        while (new File(dir(ctx), id + ".png").exists()) {
            try { Thread.sleep(2); } catch (InterruptedException ignored) {}
            id = f.format(new Date());
        }
        return id;
    }

    /** Saves a new capture and its thumbnail; returns the id. */
    static String save(Context ctx, Bitmap bmp) throws IOException {
        String id = newId(ctx);
        writeBitmap(bmp, png(ctx, id));
        writeThumb(bmp, thumb(ctx, id));
        return id;
    }

    static void writeBitmap(Bitmap bmp, File f) throws IOException {
        File tmp = new File(f.getParentFile(), f.getName() + ".part");
        try (OutputStream os = new FileOutputStream(tmp)) {
            bmp.compress(Bitmap.CompressFormat.PNG, 100, os);
        }
        if (!tmp.renameTo(f)) {
            //noinspection ResultOfMethodCallIgnored
            f.delete();
            if (!tmp.renameTo(f)) throw new IOException("Could not write " + f.getName());
        }
    }

    static void writeThumb(Bitmap bmp, File f) throws IOException {
        float k = Math.min(1f, 420f / Math.max(bmp.getWidth(), bmp.getHeight()));
        Bitmap small = Bitmap.createScaledBitmap(bmp, Math.max(1, Math.round(bmp.getWidth() * k)), Math.max(1, Math.round(bmp.getHeight() * k)), true);
        try (OutputStream os = new FileOutputStream(f)) {
            small.compress(Bitmap.CompressFormat.JPEG, 82, os);
        }
        if (small != bmp) small.recycle();
    }

    static JSONArray list(Context ctx) throws Exception {
        File d = dir(ctx);
        File[] files = d.listFiles();
        List<File> items = new ArrayList<>();
        if (files != null) for (File f : files) {
            String n = f.getName();
            if (n.endsWith(".png") || n.endsWith(".mp4")) items.add(f);
        }
        Collections.sort(items, (a, b) -> b.getName().compareTo(a.getName()));
        JSONArray out = new JSONArray();
        for (File f : items) {
            String n = f.getName();
            boolean video = n.endsWith(".mp4");
            String id = n.substring(0, n.length() - 4);
            int w = 0, h = 0;
            double duration = 0;
            if (video) {
                try {
                    JSONObject m = new JSONObject(new String(readAll(new File(d, id + ".vmeta.json")), "UTF-8"));
                    w = m.optInt("width");
                    h = m.optInt("height");
                    duration = m.optDouble("duration", 0);
                } catch (Exception ignored) {}
            } else {
                BitmapFactory.Options o = new BitmapFactory.Options();
                o.inJustDecodeBounds = true;
                BitmapFactory.decodeFile(f.getAbsolutePath(), o);
                w = o.outWidth;
                h = o.outHeight;
            }
            File t = new File(d, id + ".thumb.jpg");
            File j = new File(d, id + ".json");
            JSONObject e = new JSONObject();
            e.put("id", id);
            e.put("kind", video ? "video" : "image");
            e.put("path", f.getAbsolutePath());
            e.put("thumb", t.exists() ? t.getAbsolutePath() : "");
            e.put("hasEdits", j.exists());
            e.put("mtime", Math.max(f.lastModified(), Math.max(j.lastModified(), t.lastModified())));
            e.put("width", w);
            e.put("height", h);
            e.put("bytes", f.length());
            e.put("duration", duration);
            out.put(e);
        }
        return out;
    }

    static void delete(Context ctx, String id) {
        //noinspection ResultOfMethodCallIgnored
        png(ctx, id).delete();
        //noinspection ResultOfMethodCallIgnored
        thumb(ctx, id).delete();
        //noinspection ResultOfMethodCallIgnored
        doc(ctx, id).delete();
        //noinspection ResultOfMethodCallIgnored
        mp4(ctx, id).delete();
        //noinspection ResultOfMethodCallIgnored
        vmeta(ctx, id).delete();
    }

    /** Copies a video file into Movies/Framegrab (streamed, so large files are fine). */
    static String saveVideo(Context ctx, File src, String name) throws IOException {
        if (Build.VERSION.SDK_INT >= 29) {
            ContentResolver cr = ctx.getContentResolver();
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, "video/mp4");
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Framegrab");
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri uri = cr.insert(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
            if (uri == null) throw new IOException("The gallery refused the video");
            try (OutputStream os = cr.openOutputStream(uri); InputStream in = new FileInputStream(src)) {
                if (os == null) throw new IOException("Could not open the gallery file");
                copy(in, os);
            } catch (IOException e) {
                cr.delete(uri, null, null);
                throw e;
            }
            v.clear();
            v.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(uri, v, null, null);
            return Environment.DIRECTORY_MOVIES + "/Framegrab/" + name;
        }
        File d = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), "Framegrab");
        //noinspection ResultOfMethodCallIgnored
        d.mkdirs();
        File f = new File(d, name);
        int n = 2;
        while (f.exists()) {
            int dot = name.lastIndexOf('.');
            f = new File(d, (dot > 0 ? name.substring(0, dot) : name) + " (" + (n++) + ")" + (dot > 0 ? name.substring(dot) : ""));
        }
        try (InputStream in = new FileInputStream(src); OutputStream os = new FileOutputStream(f)) {
            copy(in, os);
        }
        MediaScannerConnection.scanFile(ctx, new String[] { f.getAbsolutePath() }, new String[] { "video/mp4" }, null);
        return Environment.DIRECTORY_MOVIES + "/Framegrab/" + f.getName();
    }

    static void copy(InputStream in, OutputStream os) throws IOException {
        byte[] buf = new byte[1 << 16];
        int n;
        while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
    }

    static String defaultVideoName() {
        return "Framegrab " + new SimpleDateFormat("yyyy-MM-dd 'at' HH.mm.ss", Locale.US).format(new Date()) + ".mp4";
    }

    static byte[] readAll(File f) throws IOException {
        try (InputStream in = new FileInputStream(f)) {
            byte[] buf = new byte[(int) f.length()];
            int off = 0;
            while (off < buf.length) {
                int n = in.read(buf, off, buf.length - off);
                if (n < 0) break;
                off += n;
            }
            return buf;
        }
    }

    static void writeBytes(File f, byte[] bytes) throws IOException {
        try (OutputStream os = new FileOutputStream(f)) {
            os.write(bytes);
        }
    }

    /**
     * Writes into Pictures/Framegrab (images) or Download/Framegrab (PDF) so it shows in the gallery /
     * file manager. Returns a short human-readable location.
     */
    static String saveShared(Context ctx, byte[] bytes, String name, String mime) throws IOException {
        boolean image = mime.startsWith("image/");
        String folder = image ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS;
        if (Build.VERSION.SDK_INT >= 29) {
            ContentResolver cr = ctx.getContentResolver();
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, folder + "/Framegrab");
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri collection = image
                    ? MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                    : MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            Uri uri = cr.insert(collection, v);
            if (uri == null) throw new IOException("The gallery refused the file");
            try (OutputStream os = cr.openOutputStream(uri)) {
                if (os == null) throw new IOException("Could not open the gallery file");
                os.write(bytes);
            } catch (IOException e) {
                cr.delete(uri, null, null);
                throw e;
            }
            v.clear();
            v.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(uri, v, null, null);
            return folder + "/Framegrab/" + name;
        }
        File d = new File(Environment.getExternalStoragePublicDirectory(folder), "Framegrab");
        //noinspection ResultOfMethodCallIgnored
        d.mkdirs();
        File f = new File(d, name);
        int n = 2;
        while (f.exists()) {
            int dot = name.lastIndexOf('.');
            String stem = dot > 0 ? name.substring(0, dot) : name;
            String ext = dot > 0 ? name.substring(dot) : "";
            f = new File(d, stem + " (" + (n++) + ")" + ext);
        }
        writeBytes(f, bytes);
        MediaScannerConnection.scanFile(ctx, new String[] { f.getAbsolutePath() }, new String[] { mime }, null);
        return folder + "/Framegrab/" + f.getName();
    }

    static String defaultName() {
        return "Framegrab " + new SimpleDateFormat("yyyy-MM-dd 'at' HH.mm.ss", Locale.US).format(new Date()) + ".png";
    }
}
