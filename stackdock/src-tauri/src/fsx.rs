//! Folder listing and file facts for the stack popups.

use serde::Serialize;
use std::path::Path;
use std::time::UNIX_EPOCH;

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub modified: u64,
    pub size: u64,
    pub ext: String,
}

#[cfg(windows)]
fn is_hidden(meta: &std::fs::Metadata, _name: &str) -> bool {
    use std::os::windows::fs::MetadataExt;
    const HIDDEN: u32 = 0x2;
    const SYSTEM: u32 = 0x4;
    meta.file_attributes() & (HIDDEN | SYSTEM) != 0
}

#[cfg(not(windows))]
fn is_hidden(_meta: &std::fs::Metadata, name: &str) -> bool {
    name.starts_with('.')
}

fn entry_for(path: &Path, meta: &std::fs::Metadata) -> Entry {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.to_string_lossy().into_owned());
    let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let modified = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    Entry {
        name,
        path: path.to_string_lossy().into_owned(),
        is_dir: meta.is_dir(),
        modified,
        size: if meta.is_dir() { 0 } else { meta.len() },
        ext,
    }
}

pub fn list_dir(path: &str, show_hidden: bool) -> Result<Vec<Entry>, String> {
    let rd = std::fs::read_dir(path).map_err(|e| format!("{path}: {e}"))?;
    let mut out = Vec::new();
    for item in rd.flatten() {
        let Ok(meta) = item.metadata() else { continue };
        let name = item.file_name().to_string_lossy().into_owned();
        if !show_hidden && is_hidden(&meta, &name) {
            continue;
        }
        out.push(entry_for(&item.path(), &meta));
    }
    Ok(out)
}

/// Facts about individual items; items that no longer exist are skipped.
pub fn stat_paths(paths: &[String]) -> Vec<Entry> {
    paths
        .iter()
        .filter_map(|p| {
            let path = Path::new(p);
            std::fs::metadata(path).ok().map(|m| entry_for(path, &m))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_files_and_folders() {
        let dir = std::env::temp_dir().join(format!("stackdock-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("sub")).unwrap();
        std::fs::write(dir.join("a.TXT"), b"hello").unwrap();
        let list = list_dir(dir.to_str().unwrap(), false).unwrap();
        assert_eq!(list.len(), 2);
        let file = list.iter().find(|e| !e.is_dir).unwrap();
        assert_eq!(file.ext, "txt");
        assert_eq!(file.size, 5);
        assert!(list.iter().any(|e| e.is_dir && e.name == "sub"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn stat_skips_missing() {
        let got = stat_paths(&["/definitely/not/here".to_string()]);
        assert!(got.is_empty());
    }
}
