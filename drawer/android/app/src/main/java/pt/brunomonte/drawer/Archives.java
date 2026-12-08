package pt.brunomonte.drawer;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.github.junrar.Archive;
import com.github.junrar.rarfile.FileHeader;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import net.lingala.zip4j.ZipFile;
import net.lingala.zip4j.exception.ZipException;
import net.lingala.zip4j.model.ZipParameters;
import net.lingala.zip4j.model.enums.AesKeyStrength;
import net.lingala.zip4j.model.enums.CompressionLevel;
import net.lingala.zip4j.model.enums.CompressionMethod;
import net.lingala.zip4j.model.enums.EncryptionMethod;
import org.apache.commons.compress.archivers.sevenz.SevenZArchiveEntry;
import org.apache.commons.compress.archivers.sevenz.SevenZFile;
import org.apache.commons.compress.archivers.sevenz.SevenZOutputFile;
import org.apache.commons.compress.archivers.tar.TarArchiveEntry;
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream;
import org.apache.commons.compress.archivers.tar.TarArchiveOutputStream;
import org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream;
import org.apache.commons.compress.compressors.gzip.GzipCompressorInputStream;
import org.apache.commons.compress.compressors.gzip.GzipCompressorOutputStream;
import org.apache.commons.compress.compressors.xz.XZCompressorInputStream;

/** Reading, extracting and making zip, 7z, tar(.gz/.bz2/.xz), single .gz/.bz2/.xz and (read-only) rar. */
final class Archives {
    private Archives() {}

    static final String NEED_PASSWORD = "This archive needs a password (or the password is wrong).";

    enum Kind { ZIP, SEVENZ, RAR, TAR, TARGZ, TARBZ2, TARXZ, GZ, BZ2, XZ, NONE }

    static Kind kindOf(String name) {
        String n = name.toLowerCase(Locale.ROOT);
        if (n.endsWith(".zip") || n.endsWith(".cbz") || n.endsWith(".jar")) return Kind.ZIP;
        if (n.endsWith(".7z")) return Kind.SEVENZ;
        if (n.endsWith(".rar") || n.endsWith(".cbr")) return Kind.RAR;
        if (n.endsWith(".tar.gz") || n.endsWith(".tgz")) return Kind.TARGZ;
        if (n.endsWith(".tar.bz2") || n.endsWith(".tbz2")) return Kind.TARBZ2;
        if (n.endsWith(".tar.xz") || n.endsWith(".txz")) return Kind.TARXZ;
        if (n.endsWith(".tar")) return Kind.TAR;
        if (n.endsWith(".gz")) return Kind.GZ;
        if (n.endsWith(".bz2")) return Kind.BZ2;
        if (n.endsWith(".xz")) return Kind.XZ;
        return Kind.NONE;
    }

    static String norm(String p) {
        String s = p.replace('\\', '/');
        while (s.startsWith("./")) s = s.substring(2);
        while (s.startsWith("/")) s = s.substring(1);
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        return s;
    }

    private static char[] pw(String password) {
        return password == null || password.isEmpty() ? null : password.toCharArray();
    }

    private static IOException wrap(Exception e) {
        String m = String.valueOf(e.getMessage()).toLowerCase(Locale.ROOT);
        if (e instanceof ZipException && ((ZipException) e).getType() == ZipException.Type.WRONG_PASSWORD) return new IOException(NEED_PASSWORD);
        if (e instanceof org.apache.commons.compress.PasswordRequiredException || m.contains("password") || m.contains("encrypted")) return new IOException(NEED_PASSWORD);
        if (m.contains("rar5") || m.contains("unsupported") || m.contains("bad rar")) return new IOException("Drawer can’t read this kind of RAR file (newer RAR5 files aren’t supported). ZIP, 7z and older RAR files work.");
        return e instanceof IOException ? (IOException) e : new IOException(e.getMessage() == null ? e.toString() : e.getMessage());
    }

    private static InputStream tarSource(Kind k, File f) throws IOException {
        InputStream in = new BufferedInputStream(new FileInputStream(f), Fs.BUF);
        switch (k) {
            case TARGZ: return new GzipCompressorInputStream(in);
            case TARBZ2: return new BZip2CompressorInputStream(in);
            case TARXZ: return new XZCompressorInputStream(in);
            default: return in;
        }
    }

    private static String strip(String name) {
        int i = name.lastIndexOf('.');
        return i > 0 ? name.substring(0, i) : name + ".out";
    }

    // ------------------------------------------------------------------ list
    static JSObject list(File f, String password) throws IOException {
        Kind k = kindOf(f.getName());
        JSArray arr = new JSArray();
        boolean encrypted = false;
        try {
            switch (k) {
                case ZIP: {
                    ZipFile z = new ZipFile(f);
                    encrypted = z.isEncrypted();
                    for (net.lingala.zip4j.model.FileHeader h : z.getFileHeaders()) {
                        put(arr, h.getFileName(), h.isDirectory(), h.getUncompressedSize(), h.getLastModifiedTimeEpoch());
                    }
                    break;
                }
                case SEVENZ: {
                    SevenZFile.Builder b = SevenZFile.builder().setFile(f);
                    if (pw(password) != null) b.setPassword(pw(password));
                    try (SevenZFile z = b.get()) {
                        for (SevenZArchiveEntry e : z.getEntries()) {
                            put(arr, e.getName(), e.isDirectory(), e.getSize(), e.getHasLastModifiedDate() ? e.getLastModifiedDate().getTime() : 0);
                        }
                    }
                    break;
                }
                case RAR: {
                    try (Archive a = password == null || password.isEmpty() ? new Archive(f) : new Archive(f, password)) {
                        for (FileHeader h : a.getFileHeaders()) {
                            encrypted |= h.isEncrypted();
                            put(arr, h.getFileName(), h.isDirectory(), h.getFullUnpackSize(), h.getMTime() == null ? 0 : h.getMTime().getTime());
                        }
                    }
                    break;
                }
                case TAR:
                case TARGZ:
                case TARBZ2:
                case TARXZ: {
                    try (TarArchiveInputStream t = new TarArchiveInputStream(tarSource(k, f))) {
                        TarArchiveEntry e;
                        while ((e = t.getNextEntry()) != null) {
                            put(arr, e.getName(), e.isDirectory(), e.getSize(), e.getLastModifiedDate().getTime());
                        }
                    }
                    break;
                }
                case GZ:
                case BZ2:
                case XZ:
                    put(arr, strip(f.getName()), false, f.length(), f.lastModified());
                    break;
                default:
                    throw new IOException("That isn’t an archive Drawer can open.");
            }
        } catch (IOException e) {
            throw wrap(e);
        } catch (Exception e) {
            throw wrap(e);
        }
        JSObject o = new JSObject();
        o.put("entries", arr);
        o.put("encrypted", encrypted);
        return o;
    }

    private static void put(JSArray arr, String path, boolean dir, long size, long mtime) {
        String p = norm(path);
        if (p.isEmpty()) return;
        JSObject e = new JSObject();
        e.put("path", p);
        e.put("isDir", dir);
        e.put("size", Math.max(0, size));
        e.put("mtime", mtime);
        arr.put(e);
    }

    // ------------------------------------------------------------------ extract
    /** Maps an archive path to its place under dest, or null when it is not wanted. */
    private static File target(File dest, String name, List<String> entries, String base) throws IOException {
        String n = norm(name);
        if (n.isEmpty()) return null;
        if (!entries.isEmpty()) {
            boolean hit = false;
            for (String e : entries) {
                if (n.equals(e) || n.startsWith(e + "/")) {
                    hit = true;
                    break;
                }
            }
            if (!hit) return null;
        }
        String rel = n;
        if (!base.isEmpty()) {
            if (n.equals(base)) return null;
            if (n.startsWith(base + "/")) rel = n.substring(base.length() + 1);
        }
        File out = new File(dest, rel);
        String canon = out.getCanonicalPath();
        String root = dest.getCanonicalPath();
        if (!canon.equals(root) && !canon.startsWith(root + File.separator)) return null; // never write outside dest
        return out;
    }

    static void extract(File f, File dest, List<String> entriesIn, String baseIn, String password, boolean overwrite, Job job, List<String> touched) throws IOException {
        Kind k = kindOf(f.getName());
        List<String> entries = new ArrayList<>();
        for (String e : entriesIn) entries.add(norm(e));
        String base = norm(baseIn);
        if (!dest.isDirectory() && !dest.mkdirs()) throw new IOException("Could not create " + dest.getName());
        // total size of what will be written, for the progress bar
        JSObject listing = list(f, password);
        try {
            org.json.JSONArray arr = listing.getJSONArray("entries");
            for (int i = 0; i < arr.length(); i++) {
                org.json.JSONObject e = arr.getJSONObject(i);
                if (!e.getBoolean("isDir") && target(dest, e.getString("path"), entries, base) != null) {
                    job.total += e.getLong("size");
                    job.filesTotal++;
                }
            }
        } catch (org.json.JSONException ignored) {
            // progress just stays indeterminate
        }
        job.emit(true);
        try {
            switch (k) {
                case ZIP: {
                    ZipFile z = new ZipFile(f);
                    if (pw(password) != null) z.setPassword(pw(password));
                    for (net.lingala.zip4j.model.FileHeader h : z.getFileHeaders()) {
                        job.check();
                        File out = target(dest, h.getFileName(), entries, base);
                        if (out == null) continue;
                        if (h.isDirectory()) {
                            out.mkdirs();
                            continue;
                        }
                        write(z.getInputStream(h), out, h.getLastModifiedTimeEpoch(), overwrite, job, touched);
                    }
                    break;
                }
                case SEVENZ: {
                    SevenZFile.Builder b = SevenZFile.builder().setFile(f);
                    if (pw(password) != null) b.setPassword(pw(password));
                    try (SevenZFile z = b.get()) {
                        SevenZArchiveEntry e;
                        while ((e = z.getNextEntry()) != null) {
                            job.check();
                            File out = target(dest, e.getName(), entries, base);
                            if (out == null) continue;
                            if (e.isDirectory()) {
                                out.mkdirs();
                                continue;
                            }
                            final SevenZFile zz = z;
                            InputStream in = new InputStream() {
                                @Override public int read() throws IOException { byte[] one = new byte[1]; return zz.read(one, 0, 1) < 0 ? -1 : one[0] & 0xff; }
                                @Override public int read(byte[] b2, int off, int len) throws IOException { return zz.read(b2, off, len); }
                            };
                            write(in, out, e.getHasLastModifiedDate() ? e.getLastModifiedDate().getTime() : 0, overwrite, job, touched);
                        }
                    }
                    break;
                }
                case RAR: {
                    try (Archive a = password == null || password.isEmpty() ? new Archive(f) : new Archive(f, password)) {
                        for (FileHeader h : a.getFileHeaders()) {
                            job.check();
                            File out = target(dest, h.getFileName(), entries, base);
                            if (out == null) continue;
                            if (h.isDirectory()) {
                                out.mkdirs();
                                continue;
                            }
                            out.getParentFile().mkdirs();
                            if (out.exists() && !overwrite) continue;
                            job.name = out.getName();
                            try (OutputStream os = new BufferedOutputStream(new FileOutputStream(out), Fs.BUF) {
                                @Override public synchronized void write(byte[] b2, int off, int len) throws IOException { super.write(b2, off, len); job.add(len); job.check(); }
                            }) {
                                a.extractFile(h, os);
                            } catch (IOException ex) {
                                out.delete();
                                throw ex;
                            }
                            job.files++;
                            if (touched.size() < 500) touched.add(out.getAbsolutePath());
                        }
                    }
                    break;
                }
                case TAR:
                case TARGZ:
                case TARBZ2:
                case TARXZ: {
                    try (TarArchiveInputStream t = new TarArchiveInputStream(tarSource(k, f))) {
                        TarArchiveEntry e;
                        while ((e = t.getNextEntry()) != null) {
                            job.check();
                            File out = target(dest, e.getName(), entries, base);
                            if (out == null) continue;
                            if (e.isDirectory()) {
                                out.mkdirs();
                                continue;
                            }
                            if (!e.isFile()) continue; // links and devices are skipped
                            write(t, out, e.getLastModifiedDate().getTime(), overwrite, job, touched);
                        }
                    }
                    break;
                }
                case GZ:
                case BZ2:
                case XZ: {
                    InputStream raw = new BufferedInputStream(new FileInputStream(f), Fs.BUF);
                    InputStream in = k == Kind.GZ ? new GzipCompressorInputStream(raw) : k == Kind.BZ2 ? new BZip2CompressorInputStream(raw) : new XZCompressorInputStream(raw);
                    try (InputStream i2 = in) {
                        write(i2, new File(dest, strip(f.getName())), f.lastModified(), overwrite, job, touched);
                    }
                    break;
                }
                default:
                    throw new IOException("That isn’t an archive Drawer can open.");
            }
        } catch (Job.Cancelled c) {
            throw c;
        } catch (Exception e) {
            throw wrap(e);
        }
    }

    /** Copies one entry's bytes into a file, without closing the archive stream. */
    private static void write(InputStream in, File out, long mtime, boolean overwrite, Job job, List<String> touched) throws IOException {
        File parent = out.getParentFile();
        if (parent != null && !parent.isDirectory()) parent.mkdirs();
        job.name = out.getName();
        if (out.exists() && !overwrite) {
            // still consume the entry so the stream stays in step
            byte[] buf = new byte[Fs.BUF];
            while (in.read(buf) > 0) job.check();
            return;
        }
        try (OutputStream os = new BufferedOutputStream(new FileOutputStream(out), Fs.BUF)) {
            Fs.copyStream(in, os, job);
        } catch (IOException e) {
            out.delete();
            throw e;
        }
        if (mtime > 0) out.setLastModified(mtime);
        job.files++;
        if (touched.size() < 500) touched.add(out.getAbsolutePath());
    }

    // ------------------------------------------------------------------ create
    static void create(List<File> sources, File dest, String format, String password, Job job) throws IOException {
        // flat list of (file, name inside archive)
        List<File> files = new ArrayList<>();
        List<String> names = new ArrayList<>();
        for (File s : sources) collect(s, s.getName(), files, names);
        for (File f : files) job.total += f.length();
        job.filesTotal = files.size();
        job.emit(true);
        if (dest.exists()) dest.delete();
        try {
            switch (format) {
                case "7z": {
                    try (SevenZOutputFile out = new SevenZOutputFile(dest)) {
                        for (int i = 0; i < files.size(); i++) {
                            job.check();
                            job.name = files.get(i).getName();
                            SevenZArchiveEntry e = out.createArchiveEntry(files.get(i), names.get(i));
                            out.putArchiveEntry(e);
                            try (InputStream in = new FileInputStream(files.get(i))) {
                                byte[] buf = new byte[Fs.BUF];
                                int n;
                                while ((n = in.read(buf)) > 0) {
                                    out.write(buf, 0, n);
                                    job.add(n);
                                    job.check();
                                }
                            }
                            out.closeArchiveEntry();
                            job.files++;
                        }
                        out.finish();
                    }
                    break;
                }
                case "tar.gz": {
                    try (TarArchiveOutputStream out = new TarArchiveOutputStream(new GzipCompressorOutputStream(new BufferedOutputStream(new FileOutputStream(dest), Fs.BUF)))) {
                        out.setLongFileMode(TarArchiveOutputStream.LONGFILE_POSIX);
                        out.setBigNumberMode(TarArchiveOutputStream.BIGNUMBER_POSIX);
                        for (int i = 0; i < files.size(); i++) {
                            job.check();
                            job.name = files.get(i).getName();
                            TarArchiveEntry e = new TarArchiveEntry(files.get(i), names.get(i));
                            out.putArchiveEntry(e);
                            try (InputStream in = new FileInputStream(files.get(i))) {
                                Fs.copyStream(in, out, job);
                            }
                            out.closeArchiveEntry();
                            job.files++;
                        }
                        out.finish();
                    }
                    break;
                }
                default: {
                    ZipFile z = pw(password) != null ? new ZipFile(dest, pw(password)) : new ZipFile(dest);
                    for (int i = 0; i < files.size(); i++) {
                        job.check();
                        job.name = files.get(i).getName();
                        ZipParameters p = new ZipParameters();
                        p.setCompressionMethod(CompressionMethod.DEFLATE);
                        p.setCompressionLevel(CompressionLevel.NORMAL);
                        p.setFileNameInZip(names.get(i));
                        if (pw(password) != null) {
                            p.setEncryptFiles(true);
                            p.setEncryptionMethod(EncryptionMethod.AES);
                            p.setAesKeyStrength(AesKeyStrength.KEY_STRENGTH_256);
                        }
                        z.addFile(files.get(i), p);
                        job.add(files.get(i).length());
                        job.files++;
                    }
                    if (files.isEmpty()) throw new IOException("There is nothing to compress.");
                }
            }
        } catch (Job.Cancelled c) {
            dest.delete();
            throw c;
        } catch (Exception e) {
            dest.delete();
            throw e instanceof IOException ? (IOException) e : new IOException(e.getMessage() == null ? e.toString() : e.getMessage());
        }
    }

    private static void collect(File f, String name, List<File> files, List<String> names) {
        if (f.isDirectory()) {
            File[] kids = f.listFiles();
            if (kids == null) return;
            for (File k : kids) collect(k, name + "/" + k.getName(), files, names);
        } else {
            files.add(f);
            names.add(name);
        }
    }
}
