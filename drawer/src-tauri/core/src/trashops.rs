//! The Windows Recycle Bin: list what is in it, put things back, empty it.

use crate::{err, TrashEntry, R};
use trash::os_limited;
use trash::{TrashItem, TrashItemSize};

fn id_of(i: &TrashItem) -> String {
    i.id.to_string_lossy().to_string()
}

pub fn list() -> R<Vec<TrashEntry>> {
    let items = os_limited::list().map_err(|e| format!("Could not read the Recycle Bin: {e}"))?;
    let mut out = Vec::with_capacity(items.len());
    for i in items {
        let (is_dir, size) = match os_limited::metadata(&i) {
            Ok(m) => match m.size {
                TrashItemSize::Bytes(b) => (false, b),
                TrashItemSize::Entries(_) => (true, 0),
            },
            Err(_) => (false, 0),
        };
        out.push(TrashEntry {
            id: id_of(&i),
            name: i.name.to_string_lossy().to_string(),
            origin: i.original_parent.join(&i.name).to_string_lossy().to_string(),
            is_dir,
            size,
            deleted: i.time_deleted * 1000,
        });
    }
    Ok(out)
}

fn pick(ids: &[String]) -> R<Vec<TrashItem>> {
    let all = os_limited::list().map_err(err)?;
    Ok(if ids.is_empty() { all } else { all.into_iter().filter(|i| ids.contains(&id_of(i))).collect() })
}

/// Returns how many items went back.
pub fn restore(ids: &[String]) -> R<u32> {
    let items = pick(ids)?;
    let mut n = 0;
    let mut last_err = None;
    for i in items {
        match os_limited::restore_all([i]) {
            Ok(()) => n += 1,
            Err(e) => last_err = Some(format!("Could not restore: {e}")),
        }
    }
    match (n, last_err) {
        (0, Some(e)) => Err(e),
        _ => Ok(n),
    }
}

/// Empty the given items (or everything when `ids` is empty).
pub fn empty(ids: &[String]) -> R<()> {
    let items = pick(ids)?;
    os_limited::purge_all(items).map_err(|e| format!("Could not empty the Recycle Bin: {e}"))
}
