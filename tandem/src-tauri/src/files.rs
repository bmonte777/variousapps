//! Folder listing, device information and file operations on the device (through adb shell).

use crate::adb::{self, quote};
use serde::Serialize;
use std::time::Duration;

const SHORT: Duration = Duration::from_secs(20);
const LONG: Duration = Duration::from_secs(600);

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub mtime: i64,
}

/// Join a directory and a name the way the device expects.
pub fn join(dir: &str, name: &str) -> String {
    if dir.ends_with('/') {
        format!("{dir}{name}")
    } else {
        format!("{dir}/{name}")
    }
}

pub fn normalize_dir(dir: &str) -> String {
    let t = dir.trim();
    if t.is_empty() || t == "/" {
        return "/".into();
    }
    t.trim_end_matches('/').to_string()
}

/// Parse lines of `stat -c '%f|%s|%Y|%n'`.
pub fn parse_listing(dir: &str, text: &str) -> Vec<Entry> {
    let mut out = Vec::new();
    for line in text.lines() {
        let mut parts = line.splitn(4, '|');
        let (Some(mode), Some(size), Some(mtime), Some(path)) =
            (parts.next(), parts.next(), parts.next(), parts.next())
        else {
            continue;
        };
        let Ok(mode) = u32::from_str_radix(mode.trim(), 16) else { continue };
        let name = path.rsplit('/').next().unwrap_or(path).to_string();
        if name.is_empty() || name == "." || name == ".." {
            continue;
        }
        out.push(Entry {
            path: join(dir, &name),
            name,
            is_dir: mode & 0o170000 == 0o040000,
            size: size.trim().parse().unwrap_or(0),
            mtime: mtime.trim().parse().unwrap_or(0),
        });
    }
    out
}

pub fn list_dir(serial: &str, dir: &str) -> Result<Vec<Entry>, String> {
    let dir = normalize_dir(dir);
    // "<dir>/." makes find follow a symlinked folder such as /sdcard.
    let base = if dir == "/" { "/.".to_string() } else { format!("{dir}/.") };
    let cmd = format!(
        "if [ ! -d {q} ]; then echo __TANDEM_NODIR__; exit 3; fi; \
         find {b} -mindepth 1 -maxdepth 1 -exec stat -L -c '%f|%s|%Y|%n' {{}} +",
        q = quote(&dir),
        b = quote(&base)
    );
    let out = adb::shell(serial, &cmd, Duration::from_secs(60)).map_err(|e| e.to_string())?;
    let text = out.out();
    if text.contains("__TANDEM_NODIR__") {
        return Err("This folder no longer exists on the device.".into());
    }
    let entries = parse_listing(&dir, &text);
    if entries.is_empty() && out.errtext().contains("Permission denied") {
        return Err("Android doesn't allow opening this folder over USB.".into());
    }
    Ok(entries)
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DeviceInfo {
    pub manufacturer: String,
    pub model: String,
    pub marketing_name: String,
    pub android: String,
    pub sdk: u32,
    pub battery: Option<u32>,
    pub charging: bool,
    pub storage_total: u64,
    pub storage_free: u64,
    pub screen: String,
    pub xiaomi: bool,
}

pub fn parse_info(text: &str) -> DeviceInfo {
    let mut info = DeviceInfo::default();
    let mut section = "";
    for raw in text.lines() {
        let line = raw.trim();
        if let Some(name) = line.strip_prefix("@@") {
            section = match name {
                "manufacturer" => "manufacturer",
                "model" => "model",
                "marketing" => "marketing",
                "release" => "release",
                "sdk" => "sdk",
                "battery" => "battery",
                "df" => "df",
                "wm" => "wm",
                _ => "",
            };
            continue;
        }
        if line.is_empty() {
            continue;
        }
        match section {
            "manufacturer" => info.manufacturer = line.to_string(),
            "model" => info.model = line.to_string(),
            "marketing" => {
                if info.marketing_name.is_empty() {
                    info.marketing_name = line.to_string()
                }
            }
            "release" => info.android = line.to_string(),
            "sdk" => info.sdk = line.parse().unwrap_or(0),
            "battery" => {
                if let Some(v) = line.strip_prefix("level:") {
                    info.battery = v.trim().parse().ok();
                } else if let Some(v) = line.strip_prefix("status:") {
                    // BatteryManager.BATTERY_STATUS_CHARGING = 2, FULL = 5
                    let s: u32 = v.trim().parse().unwrap_or(0);
                    info.charging = s == 2 || s == 5;
                }
            }
            "df" => {
                // Filesystem 1K-blocks Used Available Use% Mounted on
                let cols: Vec<&str> = line.split_whitespace().collect();
                if cols.len() >= 4 && cols[1].chars().all(|c| c.is_ascii_digit()) {
                    info.storage_total = cols[1].parse::<u64>().unwrap_or(0) * 1024;
                    info.storage_free = cols[3].parse::<u64>().unwrap_or(0) * 1024;
                }
            }
            "wm" => {
                if let Some(v) = line.strip_prefix("Physical size:") {
                    info.screen = v.trim().to_string();
                } else if let Some(v) = line.strip_prefix("Override size:") {
                    info.screen = v.trim().to_string();
                }
            }
            _ => {}
        }
    }
    let m = info.manufacturer.to_lowercase();
    info.xiaomi = m.contains("xiaomi") || m.contains("redmi") || m.contains("poco");
    info
}

pub fn device_info(serial: &str) -> Result<DeviceInfo, String> {
    let cmd = "echo @@manufacturer; getprop ro.product.manufacturer; \
               echo @@model; getprop ro.product.model; \
               echo @@marketing; getprop ro.product.marketname; getprop ro.config.marketing_name; \
               echo @@release; getprop ro.build.version.release; \
               echo @@sdk; getprop ro.build.version.sdk; \
               echo @@battery; dumpsys battery 2>/dev/null | grep -E '^ *(level|status):' | tr -d ' '; \
               echo @@df; df -k /sdcard/ 2>/dev/null | tail -n 1; \
               echo @@wm; wm size 2>/dev/null";
    let out = adb::shell(serial, cmd, SHORT).map_err(|e| e.to_string())?;
    Ok(parse_info(&out.out()))
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Place {
    pub label: String,
    pub path: String,
    pub kind: String,
}

/// Internal storage, its usual folders, and any SD cards or USB drives.
pub fn places(serial: &str) -> Result<Vec<Place>, String> {
    let cmd = "for d in /storage/*; do case \"$d\" in /storage/emulated|/storage/self) ;; *) [ -d \"$d\" ] && echo \"$d\";; esac; done";
    let out = adb::shell(serial, cmd, SHORT).map_err(|e| e.to_string())?;
    let mut list = vec![Place { label: "Internal storage".into(), path: "/sdcard".into(), kind: "storage".into() }];
    for (label, sub) in [
        ("Camera", "DCIM/Camera"),
        ("Pictures", "Pictures"),
        ("Screenshots", "Pictures/Screenshots"),
        ("Downloads", "Download"),
        ("Documents", "Documents"),
        ("Movies", "Movies"),
        ("Music", "Music"),
    ] {
        list.push(Place { label: label.into(), path: format!("/sdcard/{sub}"), kind: "folder".into() });
    }
    for line in out.out().lines() {
        let p = line.trim();
        if p.is_empty() {
            continue;
        }
        let id = p.rsplit('/').next().unwrap_or(p);
        list.push(Place { label: format!("SD card · {id}"), path: p.to_string(), kind: "card".into() });
    }
    Ok(list)
}

fn run(serial: &str, cmd: &str, timeout: Duration) -> Result<String, String> {
    let out = adb::shell(serial, cmd, timeout).map_err(|e| e.to_string())?;
    if out.ok() {
        Ok(out.out())
    } else {
        let msg = out.errtext();
        let msg = msg.trim();
        Err(if msg.is_empty() { "The device couldn't finish that.".into() } else { tidy_error(msg) })
    }
}

fn tidy_error(msg: &str) -> String {
    let first = msg.lines().next().unwrap_or(msg);
    if first.contains("Permission denied") || first.contains("Read-only file system") {
        "Android doesn't allow changes in this folder.".into()
    } else if first.contains("No space left") {
        "The device is out of storage space.".into()
    } else {
        // "mv: /sdcard/x: No such file or directory" → "No such file or directory"
        first.rsplit(": ").next().unwrap_or(first).to_string()
    }
}

pub fn exists(serial: &str, path: &str) -> Result<bool, String> {
    let out = adb::shell(serial, &format!("[ -e {} ] && echo yes || echo no", quote(path)), SHORT)
        .map_err(|e| e.to_string())?;
    Ok(out.out().trim() == "yes")
}

pub fn make_dir(serial: &str, path: &str) -> Result<(), String> {
    if exists(serial, path)? {
        return Err("Something with that name is already there.".into());
    }
    run(serial, &format!("mkdir -p {}", quote(path)), SHORT).map(|_| ())
}

pub fn rename(serial: &str, from: &str, to: &str) -> Result<(), String> {
    if from == to {
        return Ok(());
    }
    if exists(serial, to)? {
        return Err("Something with that name is already there.".into());
    }
    run(serial, &format!("mv {} {}", quote(from), quote(to)), LONG).map(|_| ())
}

/// Pick a free name in `dir` ("Photo.jpg" → "Photo (2).jpg"). `taken` are names already in it.
pub fn free_name(name: &str, taken: &dyn Fn(&str) -> bool) -> String {
    if !taken(name) {
        return name.to_string();
    }
    let (stem, ext) = match name.rfind('.') {
        Some(i) if i > 0 => (&name[..i], &name[i..]),
        _ => (name, ""),
    };
    for n in 2..10_000 {
        let candidate = format!("{stem} ({n}){ext}");
        if !taken(&candidate) {
            return candidate;
        }
    }
    format!("{stem} ({}){ext}", fastrand::u32(10_000..99_999))
}

/// Move or copy entries into `dest_dir`; clashing names get " (2)" etc.
pub fn transfer_within(serial: &str, paths: &[String], dest_dir: &str, copy: bool) -> Result<u32, String> {
    let dest_dir = normalize_dir(dest_dir);
    let existing: Vec<String> = list_dir(serial, &dest_dir)?.into_iter().map(|e| e.name).collect();
    let mut taken = existing.clone();
    let mut script: Vec<String> = Vec::new();
    let mut count = 0;
    for p in paths {
        let name = p.trim_end_matches('/').rsplit('/').next().unwrap_or(p).to_string();
        let parent = p.trim_end_matches('/').rsplit_once('/').map(|(a, _)| if a.is_empty() { "/" } else { a });
        if !copy && parent.map(normalize_dir).as_deref() == Some(dest_dir.as_str()) {
            continue; // already there
        }
        if dest_dir == *p || dest_dir.starts_with(&format!("{}/", p.trim_end_matches('/'))) {
            return Err("A folder can't go inside itself.".into());
        }
        let target_name = free_name(&name, &|n| taken.iter().any(|t| t == n));
        taken.push(target_name.clone());
        let target = join(&dest_dir, &target_name);
        let verb = if copy { "cp -r" } else { "mv" };
        script.push(format!("{verb} {} {} || exit 1", quote(p), quote(&target)));
        count += 1;
    }
    if script.is_empty() {
        return Ok(0);
    }
    for chunk in chunk_commands(&script) {
        run(serial, &chunk, LONG)?;
    }
    Ok(count)
}

pub fn delete(serial: &str, paths: &[String]) -> Result<(), String> {
    let mut script: Vec<String> = Vec::new();
    for p in paths {
        let n = normalize_dir(p);
        // Never let a slip delete a storage root.
        let depth = n.matches('/').count();
        if matches!(n.as_str(), "/" | "/sdcard" | "/storage" | "/storage/emulated" | "/storage/emulated/0" | "/data")
            || depth < 2
            || (n.starts_with("/storage/") && depth == 2)
        {
            return Err(format!("Tandem won't delete {n}."));
        }
        script.push(format!("rm -rf {} || exit 1", quote(&n)));
    }
    for chunk in chunk_commands(&script) {
        run(serial, &chunk, LONG)?;
    }
    Ok(())
}

/// Join shell commands with "; " into requests that fit adb's 64 KB request limit. Commands are
/// never split, so quoted names containing "; " stay intact.
pub fn chunk_commands(cmds: &[String]) -> Vec<String> {
    const MAX: usize = 48 * 1024;
    let mut out = Vec::new();
    let mut cur = String::new();
    for c in cmds {
        if cur.len() + c.len() + 2 > MAX && !cur.is_empty() {
            out.push(std::mem::take(&mut cur));
        }
        cur.push_str(c);
        cur.push_str("; ");
    }
    if !cur.is_empty() {
        out.push(cur);
    }
    out
}

/// Ask Android to index new photos and videos so they show up in the Gallery.
pub fn media_scan(serial: &str, paths: &[String]) {
    let script: Vec<String> = paths
        .iter()
        .map(|p| {
            format!(
                "am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d {} >/dev/null 2>&1",
                quote(&format!("file://{p}"))
            )
        })
        .collect();
    for chunk in chunk_commands(&script) {
        let _ = adb::shell(serial, &chunk, LONG);
    }
}

pub fn is_media(name: &str) -> bool {
    let lower = name.to_lowercase();
    [
        ".jpg", ".jpeg", ".png", ".gif", ".webp", ".heic", ".heif", ".dng", ".mp4", ".mov", ".mkv", ".webm", ".3gp",
        ".mp3", ".m4a", ".flac", ".wav", ".ogg", ".opus", ".aac",
    ]
    .iter()
    .any(|e| lower.ends_with(e))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_stat_lines() {
        let text = "41f9|3452|1730800000|/sdcard/./DCIM\n\
                    81b0|123456789012|1730811111|/sdcard/./a|b.jpg\n\
                    garbage\n\
                    41f9|0|1|/sdcard/./.\n";
        let e = parse_listing("/sdcard", text);
        assert_eq!(e.len(), 2);
        assert!(e[0].is_dir);
        assert_eq!(e[0].path, "/sdcard/DCIM");
        assert!(!e[1].is_dir);
        assert_eq!(e[1].name, "a|b.jpg");
        assert_eq!(e[1].size, 123456789012);
    }

    #[test]
    fn root_listing_paths() {
        let e = parse_listing("/", "41ed|0|0|/./sdcard\n");
        assert_eq!(e[0].path, "/sdcard");
    }

    #[test]
    fn picks_free_names() {
        let taken = ["Photo.jpg", "Photo (2).jpg", "Folder"];
        let t = |n: &str| taken.contains(&n);
        assert_eq!(free_name("Photo.jpg", &t), "Photo (3).jpg");
        assert_eq!(free_name("Folder", &t), "Folder (2)");
        assert_eq!(free_name("New.txt", &t), "New.txt");
        assert_eq!(free_name(".nomedia", &|n| n == ".nomedia"), ".nomedia (2)");
    }

    #[test]
    fn parses_device_info() {
        let text = "@@manufacturer\nXiaomi\n@@model\n2410CRP4CG\n@@marketing\nXiaomi Pad 7\n\n@@release\n15\n@@sdk\n35\n\
                    @@battery\nstatus:2\nlevel:81\n@@df\n/dev/fuse 245798732 98765432 147033300 41% /storage/emulated\n\
                    @@wm\nPhysical size: 2136x3200\n";
        let i = parse_info(text);
        assert_eq!(i.manufacturer, "Xiaomi");
        assert_eq!(i.marketing_name, "Xiaomi Pad 7");
        assert_eq!(i.sdk, 35);
        assert_eq!(i.battery, Some(81));
        assert!(i.charging);
        assert_eq!(i.storage_total, 245798732 * 1024);
        assert_eq!(i.storage_free, 147033300 * 1024);
        assert_eq!(i.screen, "2136x3200");
        assert!(i.xiaomi);
    }

    #[test]
    fn splits_long_scripts() {
        let cmds: Vec<String> = (0..10_000).map(|i| format!("rm -rf '/sdcard/a; b {i}'")).collect();
        let parts = chunk_commands(&cmds);
        assert!(parts.len() > 1);
        assert!(parts.iter().all(|p| p.len() <= 48 * 1024));
        assert_eq!(parts.concat(), cmds.iter().map(|c| format!("{c}; ")).collect::<String>());
    }
}
