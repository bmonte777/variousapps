//! Recomp Hub's Windows side: plugins, the tray (from ShiftClock: closing the window keeps the app
//! running in the tray so shift alarms and workout reminders still fire; a second launch just shows
//! the window; optional start with Windows), keep-awake for the workout player (from Kettle), and a
//! check for the standalone ShiftClock / Kettle so only one app rings while both are installed,
//! and the tea timer's alert (from Steep): a native timer that shows the "tea is ready"
//! notification even with the window closed to the tray, and the tray tooltip while it brews.

use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, WindowEvent,
};
use tauri_plugin_notification::NotificationExt;

/// Bumped by every new or cancelled tea timer, so only the latest one rings.
static TEA_TIMER: AtomicU64 = AtomicU64::new(0);

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// The tea timer (Tea module): shows `title` / `body` at `at_ms` (epoch ms) with Windows'
/// notifications, from the app process, so it rings with the window hidden in the tray and the
/// page asleep. A new call replaces the previous timer.
#[tauri::command]
fn tea_timer_set(app: AppHandle, at_ms: u64, title: String, body: String) {
    let gen = TEA_TIMER.fetch_add(1, Ordering::SeqCst) + 1;
    std::thread::spawn(move || {
        loop {
            if TEA_TIMER.load(Ordering::SeqCst) != gen {
                return;
            }
            let now = now_ms();
            if now >= at_ms {
                break;
            }
            // short naps, checked against the wall clock, so a cancel or a PC that slept is noticed
            std::thread::sleep(Duration::from_millis((at_ms - now).min(500)));
        }
        if TEA_TIMER.load(Ordering::SeqCst) == gen {
            let _ = app.notification().builder().title(title).body(body).show();
        }
    });
}

/// A one-off notification at `at_ms` (Settings › Alarms and reminders › Test): shown from the app
/// process like the tea timer, so it also appears with the window closed to the tray. Several can
/// be pending at once and none replaces the tea timer.
#[tauri::command]
fn notify_at(app: AppHandle, at_ms: u64, title: String, body: String) {
    std::thread::spawn(move || {
        loop {
            let now = now_ms();
            if now >= at_ms {
                break;
            }
            std::thread::sleep(Duration::from_millis((at_ms - now).min(500)));
        }
        let _ = app.notification().builder().title(title).body(body).show();
    });
}

/// Cancels the pending tea timer (pause, reset, another tea).
#[tauri::command]
fn tea_timer_cancel() {
    TEA_TIMER.fetch_add(1, Ordering::SeqCst);
}

/// The tray icon's tooltip ("Recomp Hub · Sencha · 14:32" while a tea brews).
#[tauri::command]
fn set_tray_tooltip(app: AppHandle, text: String) {
    if let Some(tray) = app.tray_by_id("main") {
        let _ = tray.set_tooltip(Some(text));
    }
}

#[cfg(windows)]
#[link(name = "kernel32")]
extern "system" {
    fn SetThreadExecutionState(es_flags: u32) -> u32;
}

/// Keeps the display and system awake while the workout player is open.
/// Runs on the main thread (a synchronous command), which lives as long as the app.
#[tauri::command]
fn keep_awake(on: bool) {
    #[cfg(windows)]
    unsafe {
        const ES_CONTINUOUS: u32 = 0x8000_0000;
        const ES_SYSTEM_REQUIRED: u32 = 0x0000_0001;
        const ES_DISPLAY_REQUIRED: u32 = 0x0000_0002;
        if on {
            SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED);
        } else {
            SetThreadExecutionState(ES_CONTINUOUS);
        }
    }
    #[cfg(not(windows))]
    let _ = on;
}

/// True when a Windows build of `product` (e.g. "ShiftClock") is installed for this user (NSIS,
/// %LOCALAPPDATA%\<product>) or for everyone (MSI, Program Files\<product>).
fn installed(product: &str) -> bool {
    let mut roots: Vec<std::path::PathBuf> = Vec::new();
    for var in ["LOCALAPPDATA", "ProgramFiles", "ProgramFiles(x86)", "ProgramW6432"] {
        if let Ok(v) = std::env::var(var) {
            roots.push(std::path::PathBuf::from(v).join(product));
        }
    }
    if let Ok(v) = std::env::var("LOCALAPPDATA") {
        roots.push(std::path::PathBuf::from(v).join("Programs").join(product));
    }
    roots.iter().any(|dir| {
        std::fs::read_dir(dir)
            .map(|it| {
                it.flatten().any(|e| {
                    e.path().extension().map(|x| x.eq_ignore_ascii_case("exe")).unwrap_or(false)
                        && !e.file_name().to_string_lossy().to_lowercase().starts_with("uninstall")
                })
            })
            .unwrap_or(false)
    })
}

#[derive(serde::Serialize)]
struct Standalone {
    shiftclock: bool,
    kettle: bool,
}

/// Which standalone apps are installed on this PC.
#[tauri::command]
fn standalone_installed() -> Standalone {
    Standalone { shiftclock: installed("ShiftClock"), kettle: installed("Kettle") }
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn tray_menu(app: &AppHandle, open: &str, quit: &str) -> tauri::Result<Menu<tauri::Wry>> {
    let open = MenuItem::with_id(app, "open", open, true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", quit, true, None::<&str>)?;
    Menu::with_items(app, &[&open, &quit])
}

/// The tray menu in the language chosen in Settings.
#[tauri::command]
fn set_tray_labels(app: AppHandle, open: String, quit: String) {
    if let (Some(tray), Ok(menu)) = (app.tray_by_id("main"), tray_menu(&app, &open, &quit)) {
        let _ = tray.set_menu(Some(menu));
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // a second launch (e.g. from the Start menu while it sits in the tray) just shows the window
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .invoke_handler(tauri::generate_handler![keep_awake, standalone_installed, set_tray_labels, tea_timer_set, tea_timer_cancel, set_tray_tooltip, notify_at])
        .setup(|app| {
            let menu = tray_menu(app.handle(), "Open Recomp Hub", "Quit Recomp Hub")?;
            let mut tray = TrayIconBuilder::with_id("main")
                .tooltip("Recomp Hub")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_main(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;
            // started with Windows: stay quietly in the tray
            if std::env::args().any(|a| a == "--minimized") {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.hide();
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // closing the window keeps Recomp Hub running in the tray so alarms, reminders and the
            // tea timer still fire
            if let WindowEvent::CloseRequested { api, .. } = event {
                let _ = window.hide();
                api.prevent_close();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Recomp Hub");
}
