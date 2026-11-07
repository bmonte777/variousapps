//! Tandem's Windows side: the bundled adb, device tracking, mirroring sessions, file
//! operations and transfers. The window talks to it through the commands below.

pub mod adb;
pub mod diag;
pub mod log;
pub mod files;
pub mod mirror;
pub mod sync;
pub mod transfers;

use serde::Serialize;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, RunEvent};
use tauri_plugin_opener::OpenerExt;

static DEVICES: Mutex<Vec<adb::DeviceRow>> = Mutex::new(Vec::new());
static SERVER_JAR: OnceLock<PathBuf> = OnceLock::new();
static CACHE_DIR: OnceLock<PathBuf> = OnceLock::new();
static FOREIGN_ADB: Mutex<Vec<String>> = Mutex::new(Vec::new());

/// A line from the window (decoder, connection and error events).
#[tauri::command]
fn log_event(area: String, text: String) {
    log::line(&format!("window/{area}"), &text);
}

/// adb programs from other software running on this PC (they can take over the USB link).
#[tauri::command]
async fn foreign_adb() -> Result<Vec<String>, String> {
    blocking(|| {
        let list = diag::foreign_adb();
        *FOREIGN_ADB.lock().unwrap() = list.clone();
        Ok(list)
    })
    .await
}

/// Build the connection report, save it next to the log and return it.
#[tauri::command]
async fn connection_report(app: AppHandle, window_info: String) -> Result<String, String> {
    let version = app.package_info().version.to_string();
    let jar = SERVER_JAR.get().cloned();
    blocking(move || {
        let mut text = diag::report(&version, jar.as_ref());
        text.push_str(&format!("\n=== Window (WebView2) ===\n{}\n", window_info.trim_end()));
        if let Some(dir) = log::dir() {
            let _ = std::fs::write(dir.join("tandem-report.txt"), text.replace('\n', "\r\n"));
        }
        tlog!("app", "connection report created");
        Ok(text)
    })
    .await
}

#[tauri::command]
fn open_log_folder(app: AppHandle) -> Result<(), String> {
    let dir = log::dir().cloned().ok_or("No log folder")?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    app.opener().open_path(dir.to_string_lossy(), None::<&str>).map_err(|e| e.to_string())
}

fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> impl std::future::Future<Output = Result<T, String>> {
    async move { tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())? }
}

// ------------------------------------------------------------------ engine and devices

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct EngineInfo {
    adb_found: bool,
    server_found: bool,
    scrcpy: String,
    app_version: String,
}

#[tauri::command]
fn engine_info(app: AppHandle) -> EngineInfo {
    EngineInfo {
        adb_found: adb::adb_path().map(|p| p.exists()).unwrap_or(false),
        server_found: SERVER_JAR.get().map(|p| p.exists()).unwrap_or(false),
        scrcpy: mirror::scrcpy_version().to_string(),
        app_version: app.package_info().version.to_string(),
    }
}

#[tauri::command]
fn devices() -> Vec<adb::DeviceRow> {
    DEVICES.lock().unwrap().clone()
}

#[tauri::command]
async fn restart_adb() -> Result<(), String> {
    blocking(|| {
        tlog!("adb", "restart requested from the window");
        mirror::stop_device(None);
        adb::kill_server();
        std::thread::sleep(Duration::from_millis(600));
        adb::start_server().map_err(|e| e.to_string())
    })
    .await
}

fn track_devices(app: AppHandle) {
    std::thread::spawn(move || loop {
        let app2 = app.clone();
        let result = adb::track_devices(move |list| {
            let previous = {
                let mut d = DEVICES.lock().unwrap();
                std::mem::replace(&mut *d, list.clone())
            };
            if previous != list {
                let desc: Vec<String> = list.iter().map(|d| format!("{} {} ({})", d.serial, d.state, if d.model.is_empty() { "?" } else { &d.model })).collect();
                tlog!("devices", "{}", if desc.is_empty() { "no devices".to_string() } else { desc.join(", ") });
            }
            // Stop mirroring for devices that went away or lost authorization.
            for old in previous.iter().filter(|o| o.state == "device") {
                if !list.iter().any(|n| n.serial == old.serial && n.state == "device") {
                    mirror::stop_device(Some(&old.serial));
                }
            }
            let _ = app2.emit("devices", &list);
        });
        if let Err(e) = &result {
            tlog!("adb", "device tracking stopped ({e}); restarting the adb server");
            {
                let mut d = DEVICES.lock().unwrap();
                if !d.is_empty() {
                    d.clear();
                    let _ = app.emit("devices", Vec::<adb::DeviceRow>::new());
                }
            }
            let _ = app.emit("adb-status", "restarting");
            std::thread::sleep(Duration::from_millis(1500));
            let _ = adb::start_server();
        }
    });
}

#[tauri::command]
async fn device_info(serial: String) -> Result<files::DeviceInfo, String> {
    blocking(move || files::device_info(&serial)).await
}

// ------------------------------------------------------------------ files

#[tauri::command]
async fn list_dir(serial: String, path: String) -> Result<Vec<files::Entry>, String> {
    blocking(move || files::list_dir(&serial, &path)).await
}

#[tauri::command]
async fn places(serial: String) -> Result<Vec<files::Place>, String> {
    blocking(move || files::places(&serial)).await
}

#[tauri::command]
async fn make_dir(serial: String, path: String) -> Result<(), String> {
    blocking(move || files::make_dir(&serial, &path)).await
}

#[tauri::command]
async fn rename_entry(serial: String, from: String, to: String) -> Result<(), String> {
    blocking(move || files::rename(&serial, &from, &to)).await
}

#[tauri::command]
async fn move_entries(serial: String, paths: Vec<String>, dest: String) -> Result<u32, String> {
    blocking(move || files::transfer_within(&serial, &paths, &dest, false)).await
}

#[tauri::command]
async fn copy_entries(serial: String, paths: Vec<String>, dest: String) -> Result<u32, String> {
    blocking(move || files::transfer_within(&serial, &paths, &dest, true)).await
}

#[tauri::command]
async fn delete_entries(serial: String, paths: Vec<String>) -> Result<(), String> {
    blocking(move || files::delete(&serial, &paths)).await
}

fn emitter(app: &AppHandle) -> transfers::Emit {
    let app = app.clone();
    Arc::new(move |s: &transfers::TransferStatus| {
        let _ = app.emit("transfer", s);
    })
}

#[tauri::command]
fn start_upload(app: AppHandle, serial: String, locals: Vec<String>, remote_dir: String) -> u64 {
    transfers::start_upload(serial, locals.into_iter().map(PathBuf::from).collect(), remote_dir, emitter(&app))
}

#[tauri::command]
fn start_download(app: AppHandle, serial: String, remotes: Vec<String>, local_dir: String) -> u64 {
    transfers::start_download(serial, remotes, PathBuf::from(local_dir), emitter(&app))
}

#[tauri::command]
fn cancel_transfer(id: u64) {
    transfers::cancel(id);
}

/// Copy a device file into the cache (re-using it while it's unchanged) and return its path.
fn cached_copy(serial: &str, path: &str, size: u64, mtime: i64, max: u64) -> Result<PathBuf, String> {
    if size > max {
        return Err("This file is too large to preview.".into());
    }
    let cache = CACHE_DIR.get().ok_or("No cache folder")?;
    let name = path.rsplit('/').next().unwrap_or("file");
    let key = format!("{:016x}", fnv(&format!("{serial}|{path}|{size}|{mtime}")));
    let dir = cache.join("files").join(key);
    let local = dir.join(transfers::windows_safe(name));
    if local.exists() {
        return Ok(local);
    }
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let mut conn = sync::SyncConn::open(serial).map_err(|e| e.to_string())?;
    conn.pull(path, &local, &mut |_| true).map_err(|e| e.to_string())?;
    Ok(local)
}

fn fnv(s: &str) -> u64 {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in s.bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    h
}

#[tauri::command]
async fn preview_file(serial: String, path: String, size: u64, mtime: i64) -> Result<String, String> {
    blocking(move || cached_copy(&serial, &path, size, mtime, 300 * 1024 * 1024).map(|p| p.to_string_lossy().into_owned())).await
}

#[tauri::command]
async fn open_remote(app: AppHandle, serial: String, path: String, size: u64, mtime: i64) -> Result<(), String> {
    let local = blocking(move || cached_copy(&serial, &path, size, mtime, 8 * 1024 * 1024 * 1024)).await?;
    app.opener().open_path(local.to_string_lossy(), None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
fn reveal(app: AppHandle, path: String) -> Result<(), String> {
    app.opener().reveal_item_in_dir(PathBuf::from(path)).map_err(|e| e.to_string())
}

#[tauri::command]
fn open_folder(app: AppHandle, path: String) -> Result<(), String> {
    std::fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    app.opener().open_path(path, None::<&str>).map_err(|e| e.to_string())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Folders {
    pictures: String,
    videos: String,
    downloads: String,
}

#[tauri::command]
fn default_folders(app: AppHandle) -> Folders {
    let p = app.path();
    let home = p.home_dir().unwrap_or_else(|_| PathBuf::from("."));
    let pick = |r: tauri::Result<PathBuf>, fallback: &str| r.unwrap_or_else(|_| home.join(fallback)).join("Tandem").to_string_lossy().into_owned();
    Folders {
        pictures: pick(p.picture_dir(), "Pictures"),
        videos: pick(p.video_dir(), "Videos"),
        downloads: pick(p.download_dir(), "Downloads"),
    }
}

// ------------------------------------------------------------------ saving screenshots and recordings

fn header_path(request: &tauri::ipc::Request<'_>) -> Result<PathBuf, String> {
    let raw = request
        .headers()
        .get("x-path")
        .and_then(|v| v.to_str().ok())
        .ok_or("Missing file name")?;
    let decoded = percent_decode(raw);
    Ok(PathBuf::from(decoded))
}

fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).ok().and_then(|h| u8::from_str_radix(h, 16).ok());
            if let Some(v) = hex {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn body_bytes(request: &tauri::ipc::Request<'_>) -> Result<Vec<u8>, String> {
    match request.body() {
        tauri::ipc::InvokeBody::Raw(b) => Ok(b.clone()),
        _ => Err("Expected file data".into()),
    }
}

/// Write a new file (screenshot, or the first part of a recording). Returns the final path,
/// numbered when the name is taken.
#[tauri::command]
fn write_file(request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let wanted = header_path(&request)?;
    let data = body_bytes(&request)?;
    let dir = wanted.parent().ok_or("Bad path")?.to_path_buf();
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let name = wanted.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "file".into());
    let chosen = files::free_name(&transfers::windows_safe(&name), &|n| dir.join(n).exists());
    let path = dir.join(chosen);
    std::fs::write(&path, data).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
fn append_file(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    use std::io::Write;
    let path = header_path(&request)?;
    let data = body_bytes(&request)?;
    let mut f = std::fs::OpenOptions::new().append(true).open(&path).map_err(|e| e.to_string())?;
    f.write_all(&data).map_err(|e| e.to_string())
}

// ------------------------------------------------------------------ mirroring

#[tauri::command]
async fn mirror_start(serial: String, options: mirror::MirrorOptions) -> Result<mirror::StartInfo, String> {
    let jar = SERVER_JAR.get().cloned().ok_or("The mirroring engine is missing — reinstall Tandem.")?;
    mirror::start(serial, options, jar).await
}

#[tauri::command]
fn mirror_stop(session_id: String) {
    mirror::stop(&session_id);
}

#[tauri::command]
fn mirror_log(session_id: String) -> String {
    mirror::server_log(&session_id)
}

/// Install an APK dropped on the mirrored screen.
#[tauri::command]
async fn install_apk(serial: String, local: String) -> Result<String, String> {
    blocking(move || {
        let remote = "/data/local/tmp/tandem-install.apk";
        let mut conn = sync::SyncConn::open(&serial).map_err(|e| e.to_string())?;
        conn.push(std::path::Path::new(&local), remote, &mut |_| true).map_err(|e| e.to_string())?;
        drop(conn);
        let out = adb::shell(&serial, &format!("pm install -r -t {remote}; rm -f {remote}"), Duration::from_secs(300))
            .map_err(|e| e.to_string())?;
        let text = format!("{}{}", out.out(), out.errtext());
        if text.contains("Success") {
            Ok("Installed".into())
        } else {
            let reason = text
                .lines()
                .find(|l| l.contains("Failure") || l.contains("INSTALL_"))
                .unwrap_or("the device refused the app")
                .trim()
                .to_string();
            Err(format!("Couldn't install: {reason}"))
        }
    })
    .await
}

/// Run a few common device actions that aren't part of the mirroring protocol.
#[tauri::command]
async fn device_action(serial: String, action: String) -> Result<(), String> {
    blocking(move || {
        let cmd = match action.as_str() {
            "screen-wake" => "input keyevent KEYCODE_WAKEUP",
            "open-developer-options" => "am start -a android.settings.APPLICATION_DEVELOPMENT_SETTINGS",
            "open-camera" => "am start -a android.media.action.STILL_IMAGE_CAMERA",
            _ => return Err("Unknown action".into()),
        };
        adb::shell(&serial, cmd, Duration::from_secs(10)).map(|_| ()).map_err(|e| e.to_string())
    })
    .await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let logs = app.path().app_log_dir().unwrap_or_else(|_| std::env::temp_dir().join("Tandem").join("logs"));
            log::init(&logs);
            tlog!("app", "Tandem {} starting", app.package_info().version);
            let res = app.path().resource_dir().unwrap_or_else(|_| PathBuf::from("."));
            let exe = if cfg!(windows) { "adb.exe" } else { "adb" };
            adb::set_adb_path(res.join("bin").join(exe));
            let _ = SERVER_JAR.set(res.join("bin").join("scrcpy-server"));
            let cache = app.path().app_cache_dir().unwrap_or_else(|_| std::env::temp_dir().join("Tandem"));
            // Start each launch with an empty preview cache.
            let _ = std::fs::remove_dir_all(cache.join("files"));
            let _ = std::fs::create_dir_all(&cache);
            let _ = CACHE_DIR.set(cache);
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                let foreign = diag::foreign_adb();
                for p in &foreign {
                    tlog!("adb", "another program's adb is running: {p}");
                }
                *FOREIGN_ADB.lock().unwrap() = foreign;
                if let Err(e) = adb::start_server() {
                    tlog!("adb", "couldn't start the adb server: {e}");
                }
                track_devices(handle);
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            engine_info,
            devices,
            restart_adb,
            device_info,
            list_dir,
            places,
            make_dir,
            rename_entry,
            move_entries,
            copy_entries,
            delete_entries,
            start_upload,
            start_download,
            cancel_transfer,
            preview_file,
            open_remote,
            reveal,
            open_folder,
            default_folders,
            write_file,
            append_file,
            mirror_start,
            mirror_stop,
            mirror_log,
            device_action,
            install_apk,
            log_event,
            foreign_adb,
            connection_report,
            open_log_folder,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Tandem");

    app.run(|_app, event| {
        if let RunEvent::Exit = event {
            mirror::stop_device(None);
            // Release the USB connection so updates and other tools aren't blocked by adb.exe.
            adb::kill_server();
        }
    });
}
