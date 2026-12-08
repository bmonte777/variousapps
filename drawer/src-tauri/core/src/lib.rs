//! Drawer's file engine. Plain Rust with no window code, so the same functions run inside the
//! Windows app and under `cargo test` on any machine. Every error is a short, readable string.

pub mod archive;
pub mod fsops;
pub mod net;
pub mod roots;
pub mod thumb;
pub mod trashops;

use serde::Serialize;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub type R<T> = Result<T, String>;

/// The error text a cancelled job stops with.
pub const CANCELLED: &str = "Cancelled";

pub fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

// ------------------------------------------------------------------ shapes shared with the web UI
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub mtime: i64,
    pub hidden: bool,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Root {
    pub id: String,
    pub label: String,
    pub path: String,
    pub kind: String,
    pub total: u64,
    pub free: u64,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TrashEntry {
    pub id: String,
    pub name: String,
    pub origin: String,
    pub is_dir: bool,
    pub size: u64,
    pub deleted: i64,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ArchiveEntry {
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub mtime: i64,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Progress {
    pub job: String,
    pub kind: String,
    pub name: String,
    pub done: u64,
    pub total: u64,
    pub files: u64,
    pub files_total: u64,
    pub state: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

// ------------------------------------------------------------------ jobs
pub type Sink = Arc<dyn Fn(&Progress) + Send + Sync>;

/// A cancel switch per running job id.
#[derive(Default, Clone)]
pub struct Jobs(Arc<Mutex<HashMap<String, Arc<AtomicBool>>>>);

impl Jobs {
    pub fn new() -> Self {
        Self::default()
    }
    pub fn cancel(&self, id: &str) {
        if let Some(f) = self.0.lock().unwrap().get(id) {
            f.store(true, Ordering::SeqCst);
        }
    }
    fn register(&self, id: &str) -> Arc<AtomicBool> {
        let f = Arc::new(AtomicBool::new(false));
        self.0.lock().unwrap().insert(id.to_string(), f.clone());
        f
    }
    fn remove(&self, id: &str) {
        self.0.lock().unwrap().remove(id);
    }
}

struct Counts {
    name: String,
    done: u64,
    total: u64,
    files: u64,
    files_total: u64,
    last: Instant,
}

/// One running operation: counts, throttled progress events and the cancel check.
pub struct Job {
    id: String,
    kind: String,
    sink: Sink,
    cancelled: Arc<AtomicBool>,
    c: Mutex<Counts>,
}

impl Job {
    pub fn check(&self) -> R<()> {
        if self.cancelled.load(Ordering::SeqCst) {
            Err(CANCELLED.to_string())
        } else {
            Ok(())
        }
    }
    pub fn name(&self, n: &str) {
        self.c.lock().unwrap().name = n.to_string();
    }
    pub fn add(&self, n: u64) {
        let mut c = self.c.lock().unwrap();
        c.done += n;
        if c.last.elapsed() >= Duration::from_millis(120) {
            c.last = Instant::now();
            let p = self.snapshot(&c, "running", None);
            drop(c);
            (self.sink)(&p);
        }
    }
    pub fn add_total(&self, bytes: u64, files: u64) {
        let mut c = self.c.lock().unwrap();
        c.total += bytes;
        c.files_total += files;
    }
    pub fn set_total(&self, bytes: u64) {
        self.c.lock().unwrap().total = bytes;
    }
    pub fn file_done(&self) {
        self.c.lock().unwrap().files += 1;
    }
    pub fn emit(&self) {
        let p = {
            let c = self.c.lock().unwrap();
            self.snapshot(&c, "running", None)
        };
        (self.sink)(&p);
    }
    fn snapshot(&self, c: &Counts, state: &str, error: Option<String>) -> Progress {
        Progress {
            job: self.id.clone(),
            kind: self.kind.clone(),
            name: c.name.clone(),
            done: c.done,
            total: c.total,
            files: c.files,
            files_total: c.files_total,
            state: state.to_string(),
            error,
        }
    }
    fn finish(&self, state: &str, error: Option<String>) {
        let p = {
            let c = self.c.lock().unwrap();
            self.snapshot(&c, state, error)
        };
        (self.sink)(&p);
    }
}

/// Runs `f` as job `id`. Cancelling counts as success (the web UI already knows it cancelled);
/// a real failure is reported both as a "error" event and as the returned error.
pub fn run_job<T>(jobs: &Jobs, sink: &Sink, id: &str, kind: &str, f: impl FnOnce(&Job) -> R<T>) -> R<Option<T>> {
    let flag = jobs.register(id);
    let job = Job {
        id: id.to_string(),
        kind: kind.to_string(),
        sink: sink.clone(),
        cancelled: flag,
        c: Mutex::new(Counts { name: String::new(), done: 0, total: 0, files: 0, files_total: 0, last: Instant::now() - Duration::from_secs(1) }),
    };
    let out = f(&job);
    jobs.remove(id);
    match out {
        Ok(v) => {
            job.emit();
            job.finish("done", None);
            Ok(Some(v))
        }
        Err(e) if e == CANCELLED => {
            job.finish("cancelled", None);
            Ok(None)
        }
        Err(e) => {
            job.finish("error", Some(e.clone()));
            Err(e)
        }
    }
}

/// A job for work that needs no progress events (search), but still can be cancelled.
pub fn quiet_job<T>(jobs: &Jobs, id: &str, f: impl FnOnce(&Job) -> R<T>) -> R<Option<T>> {
    let sink: Sink = Arc::new(|_| {});
    run_job(jobs, &sink, id, "search", f)
}
