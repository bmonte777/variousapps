//! Reading, extracting and making archives: zip (AES passwords), 7z, rar (read), tar (.gz .bz2
//! .xz) and single .gz / .bz2 / .xz files. Paths inside an archive never escape the destination.

use crate::{err, ArchiveEntry, Job, R};
use std::fs::{self, File};
use std::io::{self, BufReader, BufWriter, Read, Write};
use std::path::{Component, Path, PathBuf};

pub const NEED_PASSWORD: &str = "This archive needs a password (or the password is wrong).";

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    Zip,
    SevenZ,
    Rar,
    Tar,
    TarGz,
    TarBz2,
    TarXz,
    Gz,
    Bz2,
    Xz,
}

pub fn kind_of(name: &str) -> Option<Kind> {
    let n = name.to_lowercase();
    let e = |s: &str| n.ends_with(s);
    Some(if e(".zip") || e(".cbz") || e(".jar") {
        Kind::Zip
    } else if e(".7z") {
        Kind::SevenZ
    } else if e(".rar") || e(".cbr") {
        Kind::Rar
    } else if e(".tar.gz") || e(".tgz") {
        Kind::TarGz
    } else if e(".tar.bz2") || e(".tbz2") {
        Kind::TarBz2
    } else if e(".tar.xz") || e(".txz") {
        Kind::TarXz
    } else if e(".tar") {
        Kind::Tar
    } else if e(".gz") {
        Kind::Gz
    } else if e(".bz2") {
        Kind::Bz2
    } else if e(".xz") {
        Kind::Xz
    } else {
        return None;
    })
}

/// Forward slashes, no leading "./" or "/", no trailing "/".
pub fn norm(p: &str) -> String {
    let mut s = p.replace('\\', "/");
    while let Some(r) = s.strip_prefix("./") {
        s = r.to_string();
    }
    s.trim_matches('/').to_string()
}

fn strip_ext(name: &str) -> String {
    match name.rfind('.') {
        Some(i) if i > 0 => name[..i].to_string(),
        _ => format!("{name}.out"),
    }
}

fn file_name(p: &Path) -> String {
    p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default()
}

fn wrap<E: std::fmt::Display>(e: E) -> String {
    let m = e.to_string();
    let l = m.to_lowercase();
    if l.contains("password") || l.contains("encrypted") || l.contains("decrypt") {
        NEED_PASSWORD.to_string()
    } else {
        m
    }
}

/// Where an archive path lands under `dest`, or None when it is not wanted or not safe.
fn target(dest: &Path, name: &str, entries: &[String], base: &str) -> Option<PathBuf> {
    let n = norm(name);
    if n.is_empty() {
        return None;
    }
    if !entries.is_empty() && !entries.iter().any(|e| n == *e || n.starts_with(&format!("{e}/"))) {
        return None;
    }
    let mut rel = n.as_str();
    if !base.is_empty() {
        if n == base {
            return None;
        }
        if let Some(r) = n.strip_prefix(&format!("{base}/")) {
            rel = r;
        }
    }
    let mut out = dest.to_path_buf();
    for c in Path::new(rel).components() {
        match c {
            Component::Normal(p) => out.push(p),
            Component::CurDir => {}
            _ => return None, // "..", drive letters, roots: never write outside dest
        }
    }
    if out == dest {
        None
    } else {
        Some(out)
    }
}

// ------------------------------------------------------------------ list
#[allow(deprecated)]
fn zip_ms(d: Option<zip::DateTime>) -> i64 {
    d.and_then(|d| d.to_time().ok()).map(|t| t.unix_timestamp() * 1000).unwrap_or(0)
}

pub fn list(path: &str, password: &str) -> R<(Vec<ArchiveEntry>, bool)> {
    let p = Path::new(path);
    let kind = kind_of(&file_name(p)).ok_or("That isn’t an archive Drawer can open.")?;
    let mut out = Vec::new();
    let mut encrypted = false;
    let mut push = |path: &str, is_dir: bool, size: u64, mtime: i64| {
        let n = norm(path);
        if !n.is_empty() {
            out.push(ArchiveEntry { path: n, is_dir, size, mtime });
        }
    };
    match kind {
        Kind::Zip => {
            let mut z = zip::ZipArchive::new(BufReader::new(File::open(p).map_err(err)?)).map_err(wrap)?;
            for i in 0..z.len() {
                let f = z.by_index_raw(i).map_err(wrap)?;
                encrypted |= f.encrypted();
                let mtime = zip_ms(f.last_modified());
                push(f.name(), f.is_dir(), f.size(), mtime);
            }
        }
        Kind::SevenZ => {
            let r = sevenz_rust2::ArchiveReader::open(p, pw7(password)).map_err(wrap)?;
            for e in &r.archive().files {
                let mtime = if e.has_last_modified_date { nt_ms(e.last_modified_date()) } else { 0 };
                push(e.name(), e.is_directory(), e.size(), mtime);
            }
        }
        Kind::Rar => {
            let a = if password.is_empty() { unrar::Archive::new(p) } else { unrar::Archive::with_password(p, password) };
            let it = a.open_for_listing().map_err(wrap)?;
            for h in it {
                let h = h.map_err(wrap)?;
                encrypted |= h.is_encrypted();
                push(&h.filename.to_string_lossy(), h.is_directory(), h.unpacked_size, 0);
            }
        }
        Kind::Tar | Kind::TarGz | Kind::TarBz2 | Kind::TarXz => {
            let (r, tmp) = tar_source(kind, p)?;
            let res = (|| -> R<()> {
                let mut t = tar::Archive::new(r);
                for e in t.entries().map_err(err)? {
                    let e = e.map_err(err)?;
                    let name = e.path().map_err(err)?.to_string_lossy().to_string();
                    let h = e.header();
                    push(&name, h.entry_type().is_dir(), h.size().unwrap_or(0), h.mtime().unwrap_or(0) as i64 * 1000);
                }
                Ok(())
            })();
            if let Some(t) = tmp {
                let _ = fs::remove_file(t);
            }
            res?;
        }
        Kind::Gz | Kind::Bz2 | Kind::Xz => {
            let md = fs::metadata(p).map_err(err)?;
            push(&strip_ext(&file_name(p)), false, md.len(), 0);
        }
    }
    Ok((out, encrypted))
}

fn pw7(password: &str) -> sevenz_rust2::Password {
    if password.is_empty() {
        sevenz_rust2::Password::empty()
    } else {
        sevenz_rust2::Password::from(password)
    }
}

fn nt_ms(t: sevenz_rust2::NtTime) -> i64 {
    std::time::SystemTime::try_from(t).ok().and_then(|s| s.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as i64).unwrap_or(0)
}

/// A reader over the uncompressed tar stream. .xz has no streaming decoder here, so it is
/// unpacked to a temporary file first (returned so the caller can remove it).
fn tar_source(kind: Kind, p: &Path) -> R<(Box<dyn Read>, Option<PathBuf>)> {
    let f = BufReader::with_capacity(256 * 1024, File::open(p).map_err(err)?);
    Ok(match kind {
        Kind::TarGz => (Box::new(flate2::read::GzDecoder::new(f)), None),
        Kind::TarBz2 => (Box::new(bzip2::read::BzDecoder::new(f)), None),
        Kind::TarXz => {
            let tmp = std::env::temp_dir().join(format!("drawer-xz-{}-{}.tar", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0)));
            {
                let mut input = f;
                let mut out = BufWriter::new(File::create(&tmp).map_err(err)?);
                lzma_rs::xz_decompress(&mut input, &mut out).map_err(|e| format!("Could not read this .xz file: {e}"))?;
                out.flush().map_err(err)?;
            }
            (Box::new(BufReader::new(File::open(&tmp).map_err(err)?)), Some(tmp))
        }
        _ => (Box::new(f), None),
    })
}

// ------------------------------------------------------------------ extract
/// Copies one entry's bytes to `out`; an existing file is left alone (and the stream drained)
/// unless `overwrite`.
fn write_entry(r: &mut dyn Read, out: &Path, mtime_ms: i64, overwrite: bool, job: &Job) -> R<()> {
    if let Some(p) = out.parent() {
        fs::create_dir_all(p).map_err(|e| crate::fsops::nice(e, "create the folder"))?;
    }
    job.name(&file_name(out));
    if out.exists() && !overwrite {
        io::copy(r, &mut io::sink()).map_err(err)?;
        return Ok(());
    }
    let res = (|| -> R<()> {
        let mut f = BufWriter::with_capacity(256 * 1024, File::create(out).map_err(|e| crate::fsops::nice(e, "write here"))?);
        let mut buf = vec![0u8; 256 * 1024];
        loop {
            let n = r.read(&mut buf).map_err(wrap)?;
            if n == 0 {
                break;
            }
            f.write_all(&buf[..n]).map_err(err)?;
            job.add(n as u64);
            job.check()?;
        }
        f.flush().map_err(err)?;
        Ok(())
    })();
    if res.is_err() {
        let _ = fs::remove_file(out);
        return res;
    }
    if mtime_ms > 0 {
        if let Ok(f) = fs::OpenOptions::new().write(true).open(out) {
            let _ = f.set_modified(std::time::UNIX_EPOCH + std::time::Duration::from_millis(mtime_ms as u64));
        }
    }
    job.file_done();
    Ok(())
}

pub fn extract(job: &Job, path: &str, dest: &str, entries: &[String], base: &str, password: &str, overwrite: bool) -> R<()> {
    let p = Path::new(path);
    let d = Path::new(dest);
    let kind = kind_of(&file_name(p)).ok_or("That isn’t an archive Drawer can open.")?;
    let entries: Vec<String> = entries.iter().map(|e| norm(e)).collect();
    let base = norm(base);
    fs::create_dir_all(d).map_err(|e| crate::fsops::nice(e, "create the folder"))?;
    // the total, so the progress bar means something
    let (all, _) = list(path, password)?;
    for e in &all {
        if !e.is_dir && target(d, &e.path, &entries, &base).is_some() {
            job.add_total(e.size, 1);
        }
    }
    job.emit();
    match kind {
        Kind::Zip => {
            let mut z = zip::ZipArchive::new(BufReader::new(File::open(p).map_err(err)?)).map_err(wrap)?;
            for i in 0..z.len() {
                job.check()?;
                let (name, is_dir, enc, mtime) = {
                    let f = z.by_index_raw(i).map_err(wrap)?;
                    (f.name().to_string(), f.is_dir(), f.encrypted(), zip_ms(f.last_modified()))
                };
                let Some(out) = target(d, &name, &entries, &base) else { continue };
                if is_dir {
                    fs::create_dir_all(&out).map_err(err)?;
                    continue;
                }
                if enc {
                    if password.is_empty() {
                        return Err(NEED_PASSWORD.into());
                    }
                    let mut f = z.by_index_decrypt(i, password.as_bytes()).map_err(wrap)?;
                    write_entry(&mut f, &out, mtime, overwrite, job)?;
                } else {
                    let mut f = z.by_index(i).map_err(wrap)?;
                    write_entry(&mut f, &out, mtime, overwrite, job)?;
                }
            }
        }
        Kind::SevenZ => {
            let mut r = sevenz_rust2::ArchiveReader::open(p, pw7(password)).map_err(wrap)?;
            let mut failure: Option<String> = None;
            let res = r.for_each_entries(|e, rd| {
                if job.check().is_err() {
                    failure = Some(crate::CANCELLED.to_string());
                    return Ok(false);
                }
                let Some(out) = target(d, e.name(), &entries, &base) else {
                    // the stream must still be consumed
                    io::copy(rd, &mut io::sink())?;
                    return Ok(true);
                };
                if e.is_directory() {
                    fs::create_dir_all(&out)?;
                    return Ok(true);
                }
                let mtime = if e.has_last_modified_date { nt_ms(e.last_modified_date()) } else { 0 };
                if let Err(m) = write_entry(rd, &out, mtime, overwrite, job) {
                    failure = Some(m);
                    return Ok(false);
                }
                Ok(true)
            });
            if let Some(f) = failure {
                return Err(f);
            }
            res.map_err(wrap)?;
        }
        Kind::Rar => {
            let a = if password.is_empty() { unrar::Archive::new(p) } else { unrar::Archive::with_password(p, password) };
            let mut cur = a.open_for_processing().map_err(wrap)?;
            while let Some(head) = cur.read_header().map_err(wrap)? {
                job.check()?;
                let name = head.entry().filename.to_string_lossy().to_string();
                let is_dir = head.entry().is_directory();
                match target(d, &name, &entries, &base) {
                    Some(out) if is_dir => {
                        fs::create_dir_all(&out).map_err(err)?;
                        cur = head.skip().map_err(wrap)?;
                    }
                    Some(out) => {
                        if let Some(parent) = out.parent() {
                            fs::create_dir_all(parent).map_err(err)?;
                        }
                        job.name(&file_name(&out));
                        if out.exists() && !overwrite {
                            cur = head.skip().map_err(wrap)?;
                        } else {
                            let size = head.entry().unpacked_size;
                            cur = head.extract_to(&out).map_err(wrap)?;
                            job.add(size);
                            job.file_done();
                        }
                    }
                    None => cur = head.skip().map_err(wrap)?,
                }
            }
        }
        Kind::Tar | Kind::TarGz | Kind::TarBz2 | Kind::TarXz => {
            let (r, tmp) = tar_source(kind, p)?;
            let res = (|| -> R<()> {
                let mut t = tar::Archive::new(r);
                for e in t.entries().map_err(err)? {
                    job.check()?;
                    let mut e = e.map_err(err)?;
                    let name = e.path().map_err(err)?.to_string_lossy().to_string();
                    let Some(out) = target(d, &name, &entries, &base) else { continue };
                    let ty = e.header().entry_type();
                    if ty.is_dir() {
                        fs::create_dir_all(&out).map_err(err)?;
                    } else if ty.is_file() {
                        let mtime = e.header().mtime().unwrap_or(0) as i64 * 1000;
                        write_entry(&mut e, &out, mtime, overwrite, job)?;
                    } // links and devices are skipped
                }
                Ok(())
            })();
            if let Some(t) = tmp {
                let _ = fs::remove_file(t);
            }
            res?;
        }
        Kind::Gz | Kind::Bz2 | Kind::Xz => {
            let out = d.join(strip_ext(&file_name(p)));
            let f = BufReader::with_capacity(256 * 1024, File::open(p).map_err(err)?);
            match kind {
                Kind::Gz => write_entry(&mut flate2::read::GzDecoder::new(f), &out, 0, overwrite, job)?,
                Kind::Bz2 => write_entry(&mut bzip2::read::BzDecoder::new(f), &out, 0, overwrite, job)?,
                _ => {
                    let mut input = f;
                    let mut buf = Vec::new();
                    lzma_rs::xz_decompress(&mut input, &mut buf).map_err(|e| format!("Could not read this .xz file: {e}"))?;
                    write_entry(&mut io::Cursor::new(buf), &out, 0, overwrite, job)?;
                }
            }
        }
    }
    Ok(())
}

// ------------------------------------------------------------------ create
fn collect(p: &Path, name: String, files: &mut Vec<(PathBuf, String)>, dirs: &mut Vec<String>) {
    if p.is_dir() {
        dirs.push(name.clone());
        if let Ok(rd) = fs::read_dir(p) {
            for e in rd.flatten() {
                collect(&e.path(), format!("{name}/{}", e.file_name().to_string_lossy()), files, dirs);
            }
        }
    } else {
        files.push((p.to_path_buf(), name));
    }
}

pub fn create(job: &Job, paths: &[String], dest: &str, format: &str, password: &str) -> R<()> {
    let mut files = Vec::new();
    let mut dirs = Vec::new();
    for p in paths {
        let pp = Path::new(p);
        collect(pp, file_name(pp), &mut files, &mut dirs);
    }
    if files.is_empty() && dirs.is_empty() {
        return Err("There is nothing to compress.".into());
    }
    for (f, _) in &files {
        job.add_total(fs::metadata(f).map(|m| m.len()).unwrap_or(0), 1);
    }
    job.emit();
    let out = Path::new(dest);
    let _ = fs::remove_file(out);
    let res = match format {
        "7z" => create_7z(job, &files, &dirs, out),
        "tar.gz" => create_targz(job, &files, &dirs, out),
        _ => create_zip(job, &files, &dirs, out, password),
    };
    if res.is_err() {
        let _ = fs::remove_file(out);
    }
    res
}

/// A reader that feeds the job's progress as the archive library pulls bytes from it.
struct Feed<'a> {
    f: File,
    job: &'a Job,
}
impl Read for Feed<'_> {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        if self.job.check().is_err() {
            return Err(io::Error::new(io::ErrorKind::Interrupted, crate::CANCELLED));
        }
        let n = self.f.read(buf)?;
        self.job.add(n as u64);
        Ok(n)
    }
}

fn io_or_cancel(e: io::Error) -> String {
    if e.kind() == io::ErrorKind::Interrupted && e.to_string() == crate::CANCELLED {
        crate::CANCELLED.to_string()
    } else {
        err(e)
    }
}

fn create_zip(job: &Job, files: &[(PathBuf, String)], dirs: &[String], out: &Path, password: &str) -> R<()> {
    use zip::write::SimpleFileOptions;
    let mut z = zip::ZipWriter::new(BufWriter::new(File::create(out).map_err(|e| crate::fsops::nice(e, "write here"))?));
    let base = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated).large_file(true);
    let opts = if password.is_empty() { base } else { base.with_aes_encryption(zip::AesMode::Aes256, password) };
    for d in dirs {
        z.add_directory(d.as_str(), SimpleFileOptions::default()).map_err(err)?;
    }
    for (p, name) in files {
        job.check()?;
        job.name(&file_name(p));
        z.start_file(name.as_str(), opts.clone()).map_err(err)?;
        let mut feed = Feed { f: File::open(p).map_err(|e| crate::fsops::nice(e, "read this file"))?, job };
        io::copy(&mut feed, &mut z).map_err(io_or_cancel)?;
        job.file_done();
    }
    z.finish().map_err(err)?.flush().map_err(err)
}

fn create_targz(job: &Job, files: &[(PathBuf, String)], dirs: &[String], out: &Path) -> R<()> {
    let gz = flate2::write::GzEncoder::new(BufWriter::new(File::create(out).map_err(|e| crate::fsops::nice(e, "write here"))?), flate2::Compression::default());
    let mut t = tar::Builder::new(gz);
    for d in dirs {
        let mut h = tar::Header::new_gnu();
        h.set_entry_type(tar::EntryType::Directory);
        h.set_size(0);
        h.set_mode(0o755);
        h.set_cksum();
        t.append_data(&mut h, format!("{d}/"), io::empty()).map_err(err)?;
    }
    for (p, name) in files {
        job.check()?;
        job.name(&file_name(p));
        let md = fs::metadata(p).map_err(err)?;
        let mut h = tar::Header::new_gnu();
        h.set_size(md.len());
        h.set_mode(0o644);
        h.set_mtime(md.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0));
        h.set_cksum();
        let feed = Feed { f: File::open(p).map_err(|e| crate::fsops::nice(e, "read this file"))?, job };
        t.append_data(&mut h, name.as_str(), feed).map_err(io_or_cancel)?;
        job.file_done();
    }
    let gz = t.into_inner().map_err(err)?;
    gz.finish().map_err(err)?.flush().map_err(err)
}

fn create_7z(job: &Job, files: &[(PathBuf, String)], dirs: &[String], out: &Path) -> R<()> {
    let mut w = sevenz_rust2::ArchiveWriter::create(out).map_err(err)?;
    for d in dirs {
        w.push_archive_entry::<io::Empty>(sevenz_rust2::ArchiveEntry::new_directory(d), None).map_err(err)?;
    }
    for (p, name) in files {
        job.check()?;
        job.name(&file_name(p));
        let feed = Feed { f: File::open(p).map_err(|e| crate::fsops::nice(e, "read this file"))?, job };
        w.push_archive_entry(sevenz_rust2::ArchiveEntry::new_file(name), Some(feed)).map_err(|e| {
            let m = e.to_string();
            if m.contains(crate::CANCELLED) {
                crate::CANCELLED.to_string()
            } else {
                m
            }
        })?;
        job.file_done();
    }
    w.finish().map_err(err)?;
    Ok(())
}
