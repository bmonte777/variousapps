//! Drives and the usual user folders.

use crate::Root;
use std::path::Path;

fn place(out: &mut Vec<Root>, id: &str, label: &str, p: Option<std::path::PathBuf>) {
    if let Some(p) = p {
        if p.is_dir() {
            out.push(Root { id: format!("place:{id}"), label: label.into(), path: p.to_string_lossy().to_string(), kind: "place".into(), total: 0, free: 0 });
        }
    }
}

pub fn roots() -> Vec<Root> {
    let mut out = drives();
    place(&mut out, "desktop", "Desktop", dirs::desktop_dir());
    place(&mut out, "documents", "Documents", dirs::document_dir());
    place(&mut out, "downloads", "Downloads", dirs::download_dir());
    place(&mut out, "pictures", "Pictures", dirs::picture_dir());
    place(&mut out, "music", "Music", dirs::audio_dir());
    place(&mut out, "videos", "Videos", dirs::video_dir());
    out
}

#[cfg(windows)]
fn drives() -> Vec<Root> {
    use windows_sys::Win32::Storage::FileSystem::{GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDrives, GetVolumeInformationW};
    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }
    let mut out = Vec::new();
    let mask = unsafe { GetLogicalDrives() };
    for i in 0..26u32 {
        if mask & (1 << i) == 0 {
            continue;
        }
        let letter = (b'A' + i as u8) as char;
        let root = format!("{letter}:\\");
        let w = wide(&root);
        let kind = match unsafe { GetDriveTypeW(w.as_ptr()) } {
            2 => "usb",   // removable
            3 => "drive", // fixed
            4 => "drive", // network
            5 => "usb",   // optical
            _ => continue,
        };
        let mut label = [0u16; 261];
        let ok = unsafe { GetVolumeInformationW(w.as_ptr(), label.as_mut_ptr(), 261, std::ptr::null_mut(), std::ptr::null_mut(), std::ptr::null_mut(), std::ptr::null_mut(), 0) };
        let name = if ok != 0 { String::from_utf16_lossy(&label[..label.iter().position(|&c| c == 0).unwrap_or(0)]) } else { String::new() };
        // an empty card reader or optical drive has no volume: leave it out
        if ok == 0 && kind == "usb" {
            continue;
        }
        let (mut free, mut total, mut total_free) = (0u64, 0u64, 0u64);
        unsafe { GetDiskFreeSpaceExW(w.as_ptr(), &mut free, &mut total, &mut total_free) };
        let label = if name.is_empty() { format!("{} ({letter}:)", if kind == "usb" { "Removable disk" } else { "Local disk" }) } else { format!("{name} ({letter}:)") };
        out.push(Root { id: format!("drive:{letter}"), label, path: root, kind: kind.into(), total, free });
    }
    out
}

#[cfg(not(windows))]
fn drives() -> Vec<Root> {
    // Only so the engine can be exercised on a development machine.
    let p = Path::new("/");
    vec![Root { id: "drive:/".into(), label: "Root (/)".into(), path: p.to_string_lossy().to_string(), kind: "drive".into(), total: 0, free: 0 }]
}
