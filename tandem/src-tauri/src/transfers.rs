//! Copying between the PC and the device, with progress and cancel.

use crate::adb::{self, quote};
use crate::files;
use crate::sync::{SyncConn, CANCELLED};
use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferStatus {
    pub id: u64,
    pub serial: String,
    pub kind: String,
    pub label: String,
    pub done_bytes: u64,
    pub total_bytes: u64,
    pub files_done: u32,
    pub files_total: u32,
    pub current: String,
    /// running | done | error | cancelled
    pub state: String,
    pub error: Option<String>,
    pub remote_dir: Option<String>,
    pub local_dir: Option<String>,
    /// Device paths of uploaded photos/videos/audio (for the Gallery index).
    pub media: Vec<String>,
    /// Local paths written by a download.
    pub saved: Vec<String>,
}

pub type Emit = Arc<dyn Fn(&TransferStatus) + Send + Sync>;

static NEXT_ID: AtomicU64 = AtomicU64::new(1);

fn cancels() -> &'static Mutex<HashMap<u64, Arc<AtomicBool>>> {
    static C: OnceLock<Mutex<HashMap<u64, Arc<AtomicBool>>>> = OnceLock::new();
    C.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn cancel(id: u64) {
    if let Some(flag) = cancels().lock().unwrap().get(&id) {
        flag.store(true, Ordering::SeqCst);
    }
}

/// Characters Windows can't use in file names.
pub fn windows_safe(name: &str) -> String {
    let mut s: String = name
        .chars()
        .map(|c| if matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || (c as u32) < 32 { '_' } else { c })
        .collect();
    while s.ends_with('.') || s.ends_with(' ') {
        s.pop();
    }
    let upper = s.split('.').next().unwrap_or("").to_uppercase();
    let reserved = ["CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "LPT1", "LPT2", "LPT3"];
    if reserved.contains(&upper.as_str()) {
        s.insert(0, '_');
    }
    if s.is_empty() {
        "_".into()
    } else {
        s
    }
}

fn free_local(dir: &Path, name: &str) -> PathBuf {
    let safe = windows_safe(name);
    let chosen = files::free_name(&safe, &|n| dir.join(n).exists());
    dir.join(chosen)
}

struct Job {
    status: TransferStatus,
    emit: Emit,
    cancel: Arc<AtomicBool>,
    last_emit: Instant,
}

impl Job {
    fn new(serial: &str, kind: &str, label: String, emit: Emit) -> Self {
        let id = NEXT_ID.fetch_add(1, Ordering::SeqCst);
        let cancel = Arc::new(AtomicBool::new(false));
        cancels().lock().unwrap().insert(id, cancel.clone());
        Job {
            status: TransferStatus {
                id,
                serial: serial.into(),
                kind: kind.into(),
                label,
                done_bytes: 0,
                total_bytes: 0,
                files_done: 0,
                files_total: 0,
                current: String::new(),
                state: "running".into(),
                error: None,
                remote_dir: None,
                local_dir: None,
                media: Vec::new(),
                saved: Vec::new(),
            },
            emit,
            cancel,
            last_emit: Instant::now() - Duration::from_secs(1),
        }
    }

    fn tick(&mut self, force: bool) {
        if force || self.last_emit.elapsed() >= Duration::from_millis(120) {
            (self.emit)(&self.status);
            self.last_emit = Instant::now();
        }
    }

    fn cancelled(&self) -> bool {
        self.cancel.load(Ordering::SeqCst)
    }

    fn finish(mut self, result: Result<(), String>) {
        match result {
            Ok(()) => self.status.state = "done".into(),
            Err(e) if e == CANCELLED || self.cancelled() => self.status.state = "cancelled".into(),
            Err(e) => {
                self.status.state = "error".into();
                self.status.error = Some(e);
            }
        }
        self.status.current.clear();
        self.tick(true);
        cancels().lock().unwrap().remove(&self.status.id);
    }
}

// ------------------------------------------------------------------ download

struct RemoteFile {
    remote: String,
    local: PathBuf,
    size: u64,
}

/// Files under each selected path, mapped to local paths in `local_dir`.
fn plan_download(serial: &str, remotes: &[String], local_dir: &Path) -> Result<(Vec<RemoteFile>, Vec<PathBuf>), String> {
    let mut files_out = Vec::new();
    let mut dirs_out = Vec::new();
    for remote in remotes {
        let remote = files::normalize_dir(remote);
        let name = remote.rsplit('/').next().unwrap_or(&remote).to_string();
        let cmd = format!(
            "if [ -d {q} ]; then echo D; cd {q} && find . -mindepth 1 -exec stat -L -c '%f|%s|%n' {{}} +; \
             else echo F; stat -L -c '%f|%s|%n' {q}; fi",
            q = quote(&remote)
        );
        let out = adb::shell(serial, &cmd, Duration::from_secs(120)).map_err(|e| e.to_string())?;
        let text = out.out();
        let mut lines = text.lines();
        let kind = lines.next().unwrap_or("").trim().to_string();
        let target = free_local(local_dir, &name);
        if kind == "D" {
            dirs_out.push(target.clone());
            for line in lines {
                let mut p = line.splitn(3, '|');
                let (Some(mode), Some(size), Some(rel)) = (p.next(), p.next(), p.next()) else { continue };
                let Ok(mode) = u32::from_str_radix(mode, 16) else { continue };
                let rel = rel.trim_start_matches("./");
                let mut local = target.clone();
                for comp in rel.split('/') {
                    local.push(windows_safe(comp));
                }
                if mode & 0o170000 == 0o040000 {
                    dirs_out.push(local);
                } else {
                    files_out.push(RemoteFile {
                        remote: files::join(&remote, rel),
                        local,
                        size: size.parse().unwrap_or(0),
                    });
                }
            }
        } else if let Some(line) = lines.next() {
            let size = line.split('|').nth(1).and_then(|s| s.parse().ok()).unwrap_or(0);
            files_out.push(RemoteFile { remote: remote.clone(), local: target, size });
        } else {
            return Err(format!("{name} is no longer on the device."));
        }
    }
    Ok((files_out, dirs_out))
}

pub fn start_download(serial: String, remotes: Vec<String>, local_dir: PathBuf, emit: Emit) -> u64 {
    let label = if remotes.len() == 1 {
        remotes[0].rsplit('/').next().unwrap_or("file").to_string()
    } else {
        format!("{} items", remotes.len())
    };
    let mut job = Job::new(&serial, "download", label, emit);
    job.status.local_dir = Some(local_dir.to_string_lossy().into_owned());
    let id = job.status.id;
    job.tick(true);
    std::thread::spawn(move || {
        let result = run_download(&mut job, &serial, &remotes, &local_dir);
        job.finish(result);
    });
    id
}

fn run_download(job: &mut Job, serial: &str, remotes: &[String], local_dir: &Path) -> Result<(), String> {
    job.status.current = "Preparing…".into();
    job.tick(true);
    std::fs::create_dir_all(local_dir).map_err(|e| e.to_string())?;
    let (files, dirs) = plan_download(serial, remotes, local_dir)?;
    job.status.files_total = files.len() as u32;
    job.status.total_bytes = files.iter().map(|f| f.size).sum();
    for d in &dirs {
        std::fs::create_dir_all(d).map_err(|e| e.to_string())?;
    }
    let mut conn = SyncConn::open(serial).map_err(|e| e.to_string())?;
    for f in &files {
        if job.cancelled() {
            return Err(CANCELLED.into());
        }
        job.status.current = f.remote.rsplit('/').next().unwrap_or("").to_string();
        job.tick(true);
        let cancel = job.cancel.clone();
        let mut done = job.status.done_bytes;
        let mut progress = |n: u64| {
            done += n;
            job.status.done_bytes = done;
            job.tick(false);
            !cancel.load(Ordering::SeqCst)
        };
        if !conn.is_open() {
            conn = SyncConn::open(serial).map_err(|e| e.to_string())?;
        }
        conn.pull(&f.remote, &f.local, &mut progress).map_err(|e| e.to_string())?;
        job.status.files_done += 1;
        job.status.saved.push(f.local.to_string_lossy().into_owned());
    }
    // Remember the top-level items for "Show in folder".
    Ok(())
}

// ------------------------------------------------------------------ upload

struct LocalFile {
    local: PathBuf,
    remote: String,
    size: u64,
}

fn walk(dir: &Path, remote: &str, files: &mut Vec<LocalFile>, dirs: &mut Vec<String>) -> std::io::Result<()> {
    dirs.push(remote.to_string());
    let mut entries: Vec<_> = std::fs::read_dir(dir)?.flatten().collect();
    entries.sort_by_key(|e| e.file_name());
    for e in entries {
        let name = e.file_name().to_string_lossy().into_owned();
        let path = e.path();
        let meta = std::fs::metadata(&path)?;
        let r = files::join(remote, &name);
        if meta.is_dir() {
            walk(&path, &r, files, dirs)?;
        } else if meta.is_file() {
            files.push(LocalFile { local: path, remote: r, size: meta.len() });
        }
    }
    Ok(())
}

pub fn start_upload(serial: String, locals: Vec<PathBuf>, remote_dir: String, emit: Emit) -> u64 {
    let label = if locals.len() == 1 {
        locals[0].file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "file".into())
    } else {
        format!("{} items", locals.len())
    };
    let mut job = Job::new(&serial, "upload", label, emit);
    job.status.remote_dir = Some(remote_dir.clone());
    let id = job.status.id;
    job.tick(true);
    std::thread::spawn(move || {
        let result = run_upload(&mut job, &serial, &locals, &remote_dir);
        if !job.status.media.is_empty() && result.is_ok() {
            files::media_scan(&serial, &job.status.media);
        }
        job.finish(result);
    });
    id
}

fn run_upload(job: &mut Job, serial: &str, locals: &[PathBuf], remote_dir: &str) -> Result<(), String> {
    job.status.current = "Preparing…".into();
    job.tick(true);
    let remote_dir = files::normalize_dir(remote_dir);
    let existing: Vec<String> = files::list_dir(serial, &remote_dir)?.into_iter().map(|e| e.name).collect();
    let mut taken = existing;
    let mut planned = Vec::new();
    let mut dirs = Vec::new();
    for local in locals {
        let name = local.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        if name.is_empty() {
            continue;
        }
        let target_name = files::free_name(&name, &|n| taken.iter().any(|t| t == n));
        taken.push(target_name.clone());
        let target = files::join(&remote_dir, &target_name);
        let meta = std::fs::metadata(local).map_err(|e| format!("{name}: {e}"))?;
        if meta.is_dir() {
            walk(local, &target, &mut planned, &mut dirs).map_err(|e| e.to_string())?;
        } else {
            planned.push(LocalFile { local: local.clone(), remote: target, size: meta.len() });
        }
    }
    job.status.files_total = planned.len() as u32;
    job.status.total_bytes = planned.iter().map(|f| f.size).sum();
    if !dirs.is_empty() {
        let script: Vec<String> = dirs.iter().map(|d| format!("mkdir -p {}", quote(d))).collect();
        for chunk in files::chunk_commands(&script) {
            let out = adb::shell(serial, &chunk, Duration::from_secs(60)).map_err(|e| e.to_string())?;
            if !out.ok() {
                return Err("Couldn't create the folders on the device.".into());
            }
        }
    }
    let mut conn = SyncConn::open(serial).map_err(|e| e.to_string())?;
    for f in &planned {
        if job.cancelled() {
            return Err(CANCELLED.into());
        }
        job.status.current = f.remote.rsplit('/').next().unwrap_or("").to_string();
        job.tick(true);
        let cancel = job.cancel.clone();
        let mut done = job.status.done_bytes;
        let mut progress = |n: u64| {
            done += n;
            job.status.done_bytes = done;
            job.tick(false);
            !cancel.load(Ordering::SeqCst)
        };
        if !conn.is_open() {
            conn = SyncConn::open(serial).map_err(|e| e.to_string())?;
        }
        match conn.push(&f.local, &f.remote, &mut progress) {
            Ok(_) => {}
            Err(e) => {
                if e.to_string() == CANCELLED {
                    let _ = adb::shell(serial, &format!("rm -f {}", quote(&f.remote)), Duration::from_secs(20));
                }
                return Err(e.to_string());
            }
        }
        job.status.files_done += 1;
        if files::is_media(&f.remote) {
            job.status.media.push(f.remote.clone());
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn windows_safe_names() {
        assert_eq!(windows_safe("12:30 notes?.txt"), "12_30 notes_.txt");
        assert_eq!(windows_safe("CON.txt"), "_CON.txt");
        assert_eq!(windows_safe("trailing. "), "trailing");
        assert_eq!(windows_safe("ok.jpg"), "ok.jpg");
    }
}
