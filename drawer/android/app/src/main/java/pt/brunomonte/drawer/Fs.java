package pt.brunomonte.drawer;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/** Plain file operations with progress and cancel. Everything here runs off the main thread. */
final class Fs {
    private Fs() {}

    static final int BUF = 256 * 1024;

    /** Total bytes under f; counts[0] gets files and counts[1] folders (not counting f itself). */
    static long sizeOf(File f, long[] counts) {
        if (!f.isDirectory()) {
            if (counts != null) counts[0]++;
            return f.length();
        }
        long sum = 0;
        File[] kids = f.listFiles();
        if (kids == null) return 0;
        for (File k : kids) {
            if (k.isDirectory() && counts != null) counts[1]++;
            sum += sizeOf(k, counts);
        }
        return sum;
    }

    static void copyStream(InputStream in, OutputStream out, Job job) throws IOException {
        byte[] buf = new byte[BUF];
        int n;
        while ((n = in.read(buf)) > 0) {
            out.write(buf, 0, n);
            if (job != null) {
                job.add(n);
                job.check();
            }
        }
    }

    static void copyFile(File src, File dst, boolean overwrite, Job job, List<String> touched) throws IOException {
        if (dst.exists() && !overwrite) return;
        File parent = dst.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IOException("Could not create " + parent.getName());
        if (job != null) {
            job.name = src.getName();
            job.check();
        }
        try (InputStream in = new FileInputStream(src); OutputStream out = new FileOutputStream(dst)) {
            copyStream(in, out, job);
        } catch (IOException e) {
            dst.delete();
            throw e;
        }
        //noinspection ResultOfMethodCallIgnored
        dst.setLastModified(src.lastModified());
        if (job != null) job.files++;
        if (touched != null && touched.size() < 500) touched.add(dst.getAbsolutePath());
    }

    static void copyTree(File src, File dst, boolean overwrite, Job job, List<String> touched) throws IOException {
        if (src.isDirectory()) {
            if (!dst.isDirectory() && !dst.mkdirs()) throw new IOException("Could not create the folder " + dst.getName());
            File[] kids = src.listFiles();
            if (kids == null) throw new IOException("Can’t read " + src.getName());
            for (File k : kids) copyTree(k, new File(dst, k.getName()), overwrite, job, touched);
            //noinspection ResultOfMethodCallIgnored
            dst.setLastModified(src.lastModified());
        } else {
            copyFile(src, dst, overwrite, job, touched);
        }
    }

    static boolean deleteTree(File f, Job job, List<String> touched) throws IOException {
        if (job != null) job.check();
        if (f.isDirectory() && !isSymlink(f)) {
            File[] kids = f.listFiles();
            if (kids != null) for (File k : kids) deleteTree(k, job, touched);
        }
        boolean ok = f.delete();
        if (ok && touched != null && touched.size() < 500) touched.add(f.getAbsolutePath());
        if (ok && job != null && !f.isDirectory()) job.files++;
        return ok;
    }

    static boolean isSymlink(File f) {
        try {
            return java.nio.file.Files.isSymbolicLink(f.toPath());
        } catch (Exception e) {
            return false;
        }
    }

    /** Moves by renaming when both sit on the same storage, otherwise copies and then deletes. */
    static void move(File src, File dst, boolean overwrite, long size, Job job, List<String> touched) throws IOException {
        job.check();
        if (dst.exists()) {
            if (!overwrite) return;
            if (!deleteTree(dst, null, null)) throw new IOException("Could not replace " + dst.getName());
        }
        File parent = dst.getParentFile();
        if (parent != null && !parent.isDirectory()) parent.mkdirs();
        job.name = src.getName();
        if (src.renameTo(dst)) {
            job.add(size);
            job.files++;
            if (touched != null && touched.size() < 500) {
                touched.add(src.getAbsolutePath());
                touched.add(dst.getAbsolutePath());
            }
            return;
        }
        copyTree(src, dst, true, job, touched);
        if (!deleteTree(src, null, touched)) throw new IOException("Copied, but could not remove the original of " + src.getName());
    }

    static List<String> relFiles(File root, String prefix, List<Long> sizes, List<String> dirs) {
        List<String> out = new ArrayList<>();
        File[] kids = root.listFiles();
        if (kids == null) return out;
        for (File k : kids) {
            String rel = prefix.isEmpty() ? k.getName() : prefix + "/" + k.getName();
            if (k.isDirectory()) {
                dirs.add(rel);
                out.addAll(relFiles(k, rel, sizes, dirs));
            } else {
                out.add(rel);
                sizes.add(k.length());
            }
        }
        return out;
    }
}
