//! Browsing, folders, copy and move, delete, search and text reading.

use crate::{err, Entry, Job, R};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

const BUF: usize = 256 * 1024;

fn ms(t: std::io::Result<std::time::SystemTime>) -> i64 {
    t.ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as i64).unwrap_or(0)
}

#[cfg(windows)]
fn is_hidden(name: &str, md: &fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    name.starts_with('.') || md.file_attributes() & 0x2 != 0
}
#[cfg(not(windows))]
fn is_hidden(name: &str, _md: &fs::Metadata) -> bool {
    name.starts_with('.')
}

fn entry_of(path: &Path, md: &fs::Metadata) -> Entry {
    let name = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| path.to_string_lossy().to_string());
    Entry {
        hidden: is_hidden(&name, md),
        name,
        path: path.to_string_lossy().to_string(),
        is_dir: md.is_dir(),
        size: if md.is_dir() { 0 } else { md.len() },
        mtime: ms(md.modified()),
    }
}

pub fn list(path: &str) -> R<Vec<Entry>> {
    let rd = fs::read_dir(path).map_err(|e| nice(e, "read this folder"))?;
    let mut out = Vec::new();
    for e in rd.flatten() {
        let p = e.path();
        // follow links so a shortcut to a folder opens like a folder; fall back to the link itself
        let md = fs::metadata(&p).or_else(|_| e.metadata());
        if let Ok(md) = md {
            out.push(entry_of(&p, &md));
        }
    }
    Ok(out)
}

pub fn stat(path: &str) -> R<Entry> {
    let md = fs::metadata(path).map_err(|e| nice(e, "find this"))?;
    Ok(entry_of(Path::new(path), &md))
}

pub fn mkdir(path: &str) -> R<()> {
    let p = Path::new(path);
    if p.is_dir() {
        return Ok(());
    }
    if p.exists() {
        return Err("A file with that name already exists.".into());
    }
    fs::create_dir_all(p).map_err(|e| nice(e, "create the folder"))
}

/// `to` is the new name (or a full path).
pub fn rename(path: &str, to: &str) -> R<()> {
    if to.trim().is_empty() {
        return Err("Type a name.".into());
    }
    let src = Path::new(path);
    let dst = if to.contains('/') || to.contains('\\') { PathBuf::from(to) } else { src.parent().unwrap_or(Path::new("")).join(to) };
    if !src.exists() {
        return Err("Not found.".into());
    }
    // a case-only change is allowed to hit "the same" file on Windows
    if dst.exists() && !same_file(src, &dst) {
        return Err(format!("Something called “{}” is already here.", dst.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default()));
    }
    fs::rename(src, &dst).map_err(|e| nice(e, "rename this"))
}

fn same_file(a: &Path, b: &Path) -> bool {
    match (a.canonicalize(), b.canonicalize()) {
        (Ok(x), Ok(y)) => x == y,
        _ => false,
    }
}

pub fn exists(paths: &[String]) -> Vec<bool> {
    paths.iter().map(|p| Path::new(p).exists()).collect()
}

/// Friendly wording for the errors people actually meet.
pub fn nice(e: std::io::Error, what: &str) -> String {
    use std::io::ErrorKind::*;
    match e.kind() {
        PermissionDenied => format!("Windows won’t let Drawer {what} (access denied)."),
        NotFound => "That isn’t there any more.".to_string(),
        AlreadyExists => "Something with that name already exists.".to_string(),
        _ => err(e),
    }
}

// ------------------------------------------------------------------ sizes and walking
/// (bytes, files, folders) under the given paths; folders do not count the path itself.
pub fn size_of(paths: &[String]) -> (u64, u64, u64) {
    let (mut b, mut f, mut d) = (0, 0, 0);
    for p in paths {
        tally(Path::new(p), &mut b, &mut f, &mut d, true);
    }
    (b, f, d)
}

fn tally(p: &Path, b: &mut u64, f: &mut u64, d: &mut u64, top: bool) {
    let md = match fs::symlink_metadata(p) {
        Ok(m) => m,
        Err(_) => return,
    };
    if md.is_dir() {
        if !top {
            *d += 1;
        }
        if let Ok(rd) = fs::read_dir(p) {
            for e in rd.flatten() {
                tally(&e.path(), b, f, d, false);
            }
        }
    } else {
        *f += 1;
        *b += md.len();
    }
}

/// Every file and folder below `path`, relative, with forward slashes.
pub fn walk(path: &str) -> (Vec<(String, u64)>, Vec<String>) {
    let mut files = Vec::new();
    let mut dirs = Vec::new();
    let root = Path::new(path);
    if root.is_dir() {
        walk_in(root, "", &mut files, &mut dirs);
    } else if let Ok(md) = fs::metadata(root) {
        files.push((root.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(), md.len()));
    }
    (files, dirs)
}

fn walk_in(dir: &Path, prefix: &str, files: &mut Vec<(String, u64)>, dirs: &mut Vec<String>) {
    if let Ok(rd) = fs::read_dir(dir) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let rel = if prefix.is_empty() { name } else { format!("{prefix}/{name}") };
            let md = match fs::symlink_metadata(e.path()) {
                Ok(m) => m,
                Err(_) => continue,
            };
            if md.is_dir() {
                dirs.push(rel.clone());
                walk_in(&e.path(), &rel, files, dirs);
            } else {
                files.push((rel, md.len()));
            }
        }
    }
}

// ------------------------------------------------------------------ copy and move
pub fn copy_file(src: &Path, dst: &Path, overwrite: bool, job: &Job) -> R<()> {
    if dst.exists() && !overwrite {
        return Ok(());
    }
    if let Some(p) = dst.parent() {
        fs::create_dir_all(p).map_err(|e| nice(e, "create the folder"))?;
    }
    job.check()?;
    job.name(&src.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default());
    let res = (|| -> R<()> {
        let mut input = File::open(src).map_err(|e| nice(e, "read this file"))?;
        let mut output = File::create(dst).map_err(|e| nice(e, "write here"))?;
        let mut buf = vec![0u8; BUF];
        loop {
            let n = input.read(&mut buf).map_err(err)?;
            if n == 0 {
                break;
            }
            output.write_all(&buf[..n]).map_err(err)?;
            job.add(n as u64);
            job.check()?;
        }
        if let Ok(t) = input.metadata().and_then(|m| m.modified()) {
            let _ = output.set_modified(t);
        }
        Ok(())
    })();
    if res.is_err() {
        let _ = fs::remove_file(dst);
    } else {
        job.file_done();
    }
    res
}

pub fn copy_tree(src: &Path, dst: &Path, overwrite: bool, job: &Job) -> R<()> {
    job.check()?;
    if src.is_dir() {
        fs::create_dir_all(dst).map_err(|e| nice(e, "create the folder"))?;
        for e in fs::read_dir(src).map_err(|e| nice(e, "read this folder"))?.flatten() {
            copy_tree(&e.path(), &dst.join(e.file_name()), overwrite, job)?;
        }
        Ok(())
    } else {
        copy_file(src, dst, overwrite, job)
    }
}

fn inside(parent: &Path, child: &Path) -> bool {
    match (parent.canonicalize(), child.canonicalize().or_else(|_| child.parent().map(|p| p.canonicalize()).unwrap_or(Err(std::io::ErrorKind::NotFound.into())))) {
        (Ok(a), Ok(b)) => b.starts_with(&a),
        _ => false,
    }
}

/// Copies or moves every `(from, to)` pair. Moves rename when they can and copy+delete otherwise.
pub fn copy_items(job: &Job, items: &[(String, String)], mv: bool, overwrite: bool) -> R<()> {
    let mut sizes = Vec::new();
    for (from, to) in items {
        let s = Path::new(from);
        if !s.exists() {
            return Err(format!("{} isn’t there any more.", s.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default()));
        }
        if s.is_dir() && inside(s, Path::new(to)) {
            return Err("A folder can’t be put inside itself.".into());
        }
        let (b, f, _) = size_of(std::slice::from_ref(from));
        sizes.push(b);
        job.add_total(b, f);
    }
    job.emit();
    for (i, (from, to)) in items.iter().enumerate() {
        job.check()?;
        let (s, d) = (Path::new(from), Path::new(to));
        if mv {
            if d.exists() {
                if !overwrite {
                    continue;
                }
                remove_path(d)?;
            }
            if let Some(p) = d.parent() {
                fs::create_dir_all(p).map_err(|e| nice(e, "create the folder"))?;
            }
            job.name(&s.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default());
            if fs::rename(s, d).is_ok() {
                job.add(sizes[i]);
                job.file_done();
            } else {
                copy_tree(s, d, true, job)?;
                remove_path(s).map_err(|e| format!("Copied, but could not remove the original: {e}"))?;
            }
        } else {
            copy_tree(s, d, overwrite, job)?;
        }
    }
    Ok(())
}

// ------------------------------------------------------------------ delete
pub fn remove_path(p: &Path) -> R<()> {
    let md = fs::symlink_metadata(p).map_err(|e| nice(e, "find this"))?;
    let r = if md.is_dir() { fs::remove_dir_all(p) } else { fs::remove_file(p) };
    r.map_err(|e| nice(e, "delete this"))
}

/// Deletes for good, or sends to the Windows Recycle Bin.
pub fn remove(job: &Job, paths: &[String], to_bin: bool) -> R<()> {
    let existing: Vec<&String> = paths.iter().filter(|p| Path::new(p.as_str()).exists()).collect();
    let (b, f, _) = size_of(&existing.iter().map(|s| s.to_string()).collect::<Vec<_>>());
    job.add_total(b, f);
    job.emit();
    for p in existing {
        job.check()?;
        let path = Path::new(p.as_str());
        job.name(&path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default());
        let (sz, nf, _) = size_of(std::slice::from_ref(p));
        if to_bin {
            trash::delete(path).map_err(|e| format!("Could not move to the Recycle Bin: {e}"))?;
        } else {
            remove_path(path)?;
        }
        job.add(sz);
        for _ in 0..nf {
            job.file_done();
        }
    }
    Ok(())
}

// ------------------------------------------------------------------ search and text
/// Case-insensitive name search below `root`, without following links.
pub fn search(job: &Job, root: &str, query: &str, max: usize) -> R<(Vec<Entry>, bool)> {
    let q = query.trim().to_lowercase();
    let mut out = Vec::new();
    if q.is_empty() {
        return Ok((out, false));
    }
    let mut stack = vec![PathBuf::from(root)];
    while let Some(dir) = stack.pop() {
        job.check()?;
        let rd = match fs::read_dir(&dir) {
            Ok(r) => r,
            Err(_) => continue,
        };
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let md = match fs::symlink_metadata(e.path()) {
                Ok(m) => m,
                Err(_) => continue,
            };
            if name.to_lowercase().contains(&q) {
                if out.len() >= max {
                    return Ok((out, true));
                }
                out.push(entry_of(&e.path(), &md));
            }
            if md.is_dir() {
                stack.push(e.path());
            }
        }
    }
    Ok((out, false))
}

pub fn read_text(path: &str, max: usize) -> R<(String, bool)> {
    let mut f = File::open(path).map_err(|e| nice(e, "read this file"))?;
    let mut buf = Vec::new();
    Read::take(&mut f, max as u64 + 1).read_to_end(&mut buf).map_err(err)?;
    let truncated = buf.len() > max;
    buf.truncate(max);
    Ok((String::from_utf8_lossy(&buf).to_string(), truncated))
}
