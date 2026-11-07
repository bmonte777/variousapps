//! Tandem's log file: every connection step, device change, engine message and error, with
//! timestamps. Kept in %LOCALAPPDATA%\pt.brunomonte.tandem\logs\tandem.log (the previous one is
//! renamed tandem.old.log when it passes 2 MB). The last lines are also kept in memory for the
//! connection report.

use std::collections::VecDeque;
use std::fs::{File, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_BYTES: u64 = 2 * 1024 * 1024;
const KEEP_LINES: usize = 400;

struct Logger {
    path: PathBuf,
    file: Option<File>,
    written: u64,
    recent: VecDeque<String>,
}

static LOGGER: Mutex<Option<Logger>> = Mutex::new(None);
static DIR: OnceLock<PathBuf> = OnceLock::new();

pub fn init(dir: &Path) {
    let _ = std::fs::create_dir_all(dir);
    let _ = DIR.set(dir.to_path_buf());
    let path = dir.join("tandem.log");
    let written = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
    let file = OpenOptions::new().create(true).append(true).open(&path).ok();
    *LOGGER.lock().unwrap_or_else(|e| e.into_inner()) = Some(Logger { path, file, written, recent: VecDeque::new() });
}

pub fn dir() -> Option<&'static PathBuf> {
    DIR.get()
}

/// "2026-11-07 14:03:12.481" in UTC (the report says so).
pub fn timestamp() -> String {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default();
    let secs = now.as_secs() as i64;
    let ms = now.subsec_millis();
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    let (y, m, d) = civil_from_days(days);
    format!("{y:04}-{m:02}-{d:02} {:02}:{:02}:{:02}.{ms:03}", rem / 3600, rem % 3600 / 60, rem % 60)
}

// Howard Hinnant's days → civil date.
fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (if m <= 2 { y + 1 } else { y }, m, d)
}

/// Write one line: `area` is a short tag such as "adb", "mirror", "server", "window".
pub fn line(area: &str, text: &str) {
    let entry = format!("{} [{area}] {}", timestamp(), text.trim_end());
    #[cfg(debug_assertions)]
    eprintln!("{entry}");
    let mut guard = LOGGER.lock().unwrap_or_else(|e| e.into_inner());
    let Some(l) = guard.as_mut() else { return };
    l.recent.push_back(entry.clone());
    while l.recent.len() > KEEP_LINES {
        l.recent.pop_front();
    }
    if l.written > MAX_BYTES {
        l.file = None;
        let old = l.path.with_file_name("tandem.old.log");
        let _ = std::fs::remove_file(&old);
        let _ = std::fs::rename(&l.path, &old);
        l.file = OpenOptions::new().create(true).append(true).open(&l.path).ok();
        l.written = 0;
    }
    if let Some(f) = l.file.as_mut() {
        let bytes = format!("{entry}\r\n");
        if f.write_all(bytes.as_bytes()).is_ok() {
            l.written += bytes.len() as u64;
        }
    }
}

pub fn recent(n: usize) -> Vec<String> {
    let guard = LOGGER.lock().unwrap_or_else(|e| e.into_inner());
    guard
        .as_ref()
        .map(|l| l.recent.iter().rev().take(n).rev().cloned().collect())
        .unwrap_or_default()
}

#[macro_export]
macro_rules! tlog {
    ($area:expr, $($arg:tt)*) => {
        $crate::log::line($area, &format!($($arg)*))
    };
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dates() {
        assert_eq!(civil_from_days(0), (1970, 1, 1));
        assert_eq!(civil_from_days(20_399), (2025, 11, 7));
        assert_eq!(civil_from_days(11_016), (2000, 2, 29));
    }

    #[test]
    fn writes_and_keeps_recent_lines() {
        let dir = std::env::temp_dir().join(format!("tandem-log-test-{}", fastrand::u32(..)));
        init(&dir);
        line("test", "hello");
        tlog!("test", "value {}", 42);
        let r = recent(10);
        assert!(r.iter().any(|l| l.ends_with("[test] value 42")));
        let text = std::fs::read_to_string(dir.join("tandem.log")).unwrap();
        assert!(text.contains("[test] hello"));
        let _ = std::fs::remove_dir_all(dir);
    }
}
