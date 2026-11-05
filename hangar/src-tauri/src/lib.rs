//! Hangar's Windows side: installed versions from the registry, the GitHub token in Windows
//! Credential Manager, downloading and starting installers, and the tray icon.

use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, WindowEvent};

static CLOSE_TO_TRAY: AtomicBool = AtomicBool::new(true);
const SERVICE: &str = "Hangar";

// ------------------------------------------------------------------ installed apps
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct InstalledEntry {
    key: String,
    display_name: String,
    display_version: String,
    publisher: String,
    install_date: String,
    install_location: String,
    scope: String,
}

#[cfg(windows)]
fn read_uninstall_keys() -> Vec<InstalledEntry> {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ, KEY_WOW64_32KEY, KEY_WOW64_64KEY};
    use winreg::RegKey;
    const PATH: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall";
    let roots = [
        (RegKey::predef(HKEY_CURRENT_USER), KEY_READ, "user"),
        (RegKey::predef(HKEY_LOCAL_MACHINE), KEY_READ | KEY_WOW64_64KEY, "machine"),
        (RegKey::predef(HKEY_LOCAL_MACHINE), KEY_READ | KEY_WOW64_32KEY, "machine-32"),
    ];
    let mut out = Vec::new();
    for (root, flags, scope) in roots.iter() {
        let Ok(base) = root.open_subkey_with_flags(PATH, *flags) else { continue };
        for name in base.enum_keys().flatten() {
            let Ok(k) = base.open_subkey_with_flags(&name, *flags) else { continue };
            let get = |v: &str| k.get_value::<String, _>(v).unwrap_or_default();
            let display_name = get("DisplayName");
            if display_name.is_empty() {
                continue;
            }
            out.push(InstalledEntry {
                key: name.clone(),
                display_name,
                display_version: get("DisplayVersion"),
                publisher: get("Publisher"),
                install_date: get("InstallDate"),
                install_location: get("InstallLocation"),
                scope: scope.to_string(),
            });
        }
    }
    out
}

#[cfg(not(windows))]
fn read_uninstall_keys() -> Vec<InstalledEntry> {
    Vec::new()
}

#[tauri::command]
fn installed_apps() -> Vec<InstalledEntry> {
    read_uninstall_keys()
}

// ------------------------------------------------------------------ secure storage
#[cfg(windows)]
#[tauri::command]
fn secure_set(key: String, value: String) -> Result<(), String> {
    let entry = keyring::Entry::new(SERVICE, &key).map_err(|e| e.to_string())?;
    if value.is_empty() {
        match entry.delete_credential() {
            Ok(_) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    } else {
        entry.set_password(&value).map_err(|e| e.to_string())
    }
}

#[cfg(windows)]
#[tauri::command]
fn secure_get(key: String) -> Result<Option<String>, String> {
    let entry = keyring::Entry::new(SERVICE, &key).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(v) => Ok(Some(v)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

// Development builds on other systems keep the value in memory only.
#[cfg(not(windows))]
static DEV_SECRETS: std::sync::Mutex<Vec<(String, String)>> = std::sync::Mutex::new(Vec::new());

#[cfg(not(windows))]
#[tauri::command]
fn secure_set(key: String, value: String) -> Result<(), String> {
    let mut s = DEV_SECRETS.lock().map_err(|e| e.to_string())?;
    s.retain(|(k, _)| k != &key);
    if !value.is_empty() {
        s.push((key, value));
    }
    Ok(())
}

#[cfg(not(windows))]
#[tauri::command]
fn secure_get(key: String) -> Result<Option<String>, String> {
    let s = DEV_SECRETS.lock().map_err(|e| e.to_string())?;
    Ok(s.iter().find(|(k, _)| k == &key).map(|(_, v)| v.clone()))
}

// ------------------------------------------------------------------ download and run installers
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Progress {
    file_name: String,
    received: u64,
    total: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Downloaded {
    path: String,
    size: u64,
}

#[tauri::command]
async fn download_file(app: AppHandle, url: String, file_name: String, headers: std::collections::HashMap<String, String>) -> Result<Downloaded, String> {
    use std::io::Write;
    use tauri_plugin_http::reqwest;
    let safe: String = file_name.chars().map(|c| if "\\/:*?\"<>|".contains(c) { '_' } else { c }).collect();
    let dir = std::env::temp_dir().join("Hangar");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let target = dir.join(&safe);
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("Hangar")
        .build()
        .map_err(|e| e.to_string())?;
    let first_host = reqwest::Url::parse(&url).map_err(|e| e.to_string())?.host_str().unwrap_or("").to_string();
    let mut current = url.clone();
    for _hop in 0..6 {
        let u = reqwest::Url::parse(&current).map_err(|e| e.to_string())?;
        let same_host = u.host_str().unwrap_or("") == first_host;
        let mut req = client.get(u.clone());
        for (k, v) in headers.iter() {
            // The token only goes to GitHub's API, never to the signed storage link.
            if !same_host && (k.eq_ignore_ascii_case("authorization") || k.eq_ignore_ascii_case("accept")) {
                continue;
            }
            req = req.header(k.as_str(), v.as_str());
        }
        let mut res = req.send().await.map_err(|e| e.to_string())?;
        let status = res.status();
        if status.is_redirection() {
            let loc = res
                .headers()
                .get("location")
                .and_then(|v| v.to_str().ok())
                .ok_or("redirect without a target")?
                .to_string();
            current = u.join(&loc).map_err(|e| e.to_string())?.to_string();
            continue;
        }
        if !status.is_success() {
            return Err(format!("HTTP {}", status.as_u16()));
        }
        let total = res.content_length().unwrap_or(0);
        let mut file = std::fs::File::create(&target).map_err(|e| e.to_string())?;
        let mut got: u64 = 0;
        let mut last = std::time::Instant::now();
        while let Some(chunk) = res.chunk().await.map_err(|e| e.to_string())? {
            file.write_all(&chunk).map_err(|e| e.to_string())?;
            got += chunk.len() as u64;
            if last.elapsed().as_millis() > 200 {
                last = std::time::Instant::now();
                let _ = app.emit("download-progress", Progress { file_name: safe.clone(), received: got, total });
            }
        }
        file.flush().map_err(|e| e.to_string())?;
        let _ = app.emit("download-progress", Progress { file_name: safe.clone(), received: got, total: got });
        return Ok(Downloaded { path: target.to_string_lossy().to_string(), size: got });
    }
    Err("too many redirects".into())
}

/// Starts a downloaded installer (Setup.exe or .msi) the way Explorer would, so Windows can
/// show its own prompts (SmartScreen, UAC) if the installer needs them.
#[tauri::command]
fn run_installer(path: String) -> Result<(), String> {
    tauri_plugin_opener::open_path(&path, None::<&str>).map_err(|e| e.to_string())
}

// ------------------------------------------------------------------ tray
#[tauri::command]
fn set_close_to_tray(on: bool) {
    CLOSE_TO_TRAY.store(on, Ordering::Relaxed);
}

#[tauri::command]
fn set_tray_tooltip(app: AppHandle, text: String) {
    if let Some(t) = app.tray_by_id("hangar") {
        let _ = t.set_tooltip(Some(text));
    }
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            installed_apps,
            secure_get,
            secure_set,
            download_file,
            run_installer,
            set_close_to_tray,
            set_tray_tooltip
        ])
        .setup(|app| {
            let open = MenuItem::with_id(app, "open", "Open Hangar", true, None::<&str>)?;
            let check = MenuItem::with_id(app, "check", "Check for new builds", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit Hangar", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &check, &quit])?;
            let mut tray = TrayIconBuilder::with_id("hangar")
                .tooltip("Hangar")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, ev| match ev.id().as_ref() {
                    "open" => show_main(app),
                    "check" => {
                        show_main(app);
                        let _ = app.emit("tray-check", ());
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, ev| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = ev {
                        show_main(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if CLOSE_TO_TRAY.load(Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Hangar");
}
