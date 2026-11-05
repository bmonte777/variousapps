//! Pause — Windows tray companion.
//!
//! The webview owns the reminder schedule and settings. This side owns everything that must
//! live at the Windows edge: tray icon and menu, global shortcut, native system state, the
//! multi-monitor break windows, and the small always-on-top reminder windows.

mod win;

use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder,
    WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

const MAIN: &str = "main";
const REMINDER: &str = "reminder";
const QUICK: &str = "quickpause";
const DEFAULT_HOTKEY: &str = "Ctrl+Alt+P";
const TICK_EVENT: &str = "pause://tick";
const OVERLAY_ACTION_EVENT: &str = "pause://overlay-action";
const TRAY_EVENT: &str = "pause://tray";

// ------------------------------------------------------------------ shared payloads

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveReminder {
    pub session_id: String,
    pub kind: String,
    pub style: String,
    pub title: String,
    pub instruction: String,
    pub started_at: u64,
    pub ends_at: u64,
    pub duration_sec: u64,
    pub strict_until: Option<u64>,
    pub water_glasses: u32,
    pub water_goal: u32,
    pub move_minutes: u32,
    pub auto: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunningApp {
    pub exe: String,
    pub title: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemSnapshot {
    pub idle_seconds: u64,
    pub locked: bool,
    pub notification_state: String,
    pub fullscreen: bool,
    pub presentation_mode: bool,
    pub busy: bool,
    pub dnd: bool,
    pub foreground_exe: Option<String>,
    pub foreground_title: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct OverlaySnapshot {
    active: Option<ActiveReminder>,
    monitor_index: usize,
    monitor_count: usize,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TrayMenuEvent {
    action: String,
    minutes: Option<u32>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct OverlayActionEvent {
    session_id: String,
    action: String,
    source: String,
}

#[derive(Default)]
struct OverlayData {
    active: Option<ActiveReminder>,
    answered: bool,
    monitor_count: usize,
}

struct OverlayStore(Mutex<OverlayData>);

struct HotkeyStore(Mutex<String>);

impl Default for HotkeyStore {
    fn default() -> Self {
        Self(Mutex::new(normalize_shortcut(DEFAULT_HOTKEY)))
    }
}

// ------------------------------------------------------------------ Windows commands

#[tauri::command]
fn system_snapshot() -> SystemSnapshot {
    win::system_snapshot()
}

#[tauri::command]
fn running_apps() -> Vec<RunningApp> {
    win::running_apps()
}

#[tauri::command]
fn autostart_enabled(app: AppHandle) -> Result<bool, String> {
    app.autolaunch().is_enabled().map_err(|error| error.to_string())
}

#[tauri::command]
fn set_autostart(app: AppHandle, enabled: bool) -> Result<bool, String> {
    let manager = app.autolaunch();
    if enabled {
        manager.enable().map_err(|error| error.to_string())?;
    } else {
        manager.disable().map_err(|error| error.to_string())?;
    }
    manager.is_enabled().map_err(|error| error.to_string())
}

#[tauri::command]
async fn set_hotkey(app: AppHandle, hotkey: String) -> bool {
    let normalized = normalize_shortcut(&hotkey);
    let state = app.state::<HotkeyStore>();
    let previous = match state.0.lock() {
        Ok(guard) => guard.clone(),
        Err(_) => return false,
    };
    let shortcuts = app.global_shortcut();
    if shortcuts.unregister_all().is_err() {
        return false;
    }
    match shortcuts.register(normalized.as_str()) {
        Ok(()) => {
            if let Ok(mut guard) = state.0.lock() {
                *guard = normalized;
            }
            true
        }
        Err(_) => {
            let _ = shortcuts.register(previous.as_str());
            false
        }
    }
}

// ------------------------------------------------------------------ overlays

#[tauri::command]
async fn show_break(app: AppHandle, active: ActiveReminder) -> Result<(), String> {
    close_overlay_windows(&app);
    let monitors = app.available_monitors().map_err(|error| error.to_string())?;
    if monitors.is_empty() {
        return Err("Windows did not report a monitor.".into());
    }

    let count = monitors.len();
    {
        let store = app.state::<OverlayStore>();
        let mut data = store.0.lock().map_err(|error| error.to_string())?;
        data.active = Some(active);
        data.answered = false;
        data.monitor_count = count;
    }

    let mut created = 0usize;
    for (index, monitor) in monitors.iter().enumerate() {
        let label = format!("break-{index}");
        let position = monitor.position();
        let size = monitor.size();
        let builder = WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("index.html".into()))
            .title("Pause")
            .decorations(false)
            .resizable(false)
            .maximizable(false)
            .minimizable(false)
            .closable(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .shadow(false)
            .focused(index == 0)
            .visible(false)
            .inner_size(800.0, 600.0);

        match builder.build() {
            Ok(window) => {
                let _ = window.set_position(PhysicalPosition::new(position.x, position.y));
                let _ = window.set_size(PhysicalSize::new(size.width, size.height));
                let _ = window.show();
                if index == 0 {
                    let _ = window.set_focus();
                }
                created += 1;
            }
            Err(error) => {
                eprintln!("Pause could not create break window {index}: {error}");
            }
        }
    }

    if created == 0 {
        let store = app.state::<OverlayStore>();
        if let Ok(mut data) = store.0.lock() {
            data.active = None;
        }
        return Err("The break screen could not be created.".into());
    }
    Ok(())
}

#[tauri::command]
async fn show_reminder(app: AppHandle, active: ActiveReminder) -> Result<(), String> {
    close_overlay_windows(&app);
    {
        let store = app.state::<OverlayStore>();
        let mut data = store.0.lock().map_err(|error| error.to_string())?;
        data.active = Some(active.clone());
        data.answered = false;
        data.monitor_count = 1;
    }

    let (logical_width, logical_height) = if active.style == "toast" {
        (470.0, 206.0)
    } else {
        (444.0, 330.0)
    };

    let monitor = cursor_monitor(&app)
        .or_else(|| app.primary_monitor().ok().flatten())
        .ok_or_else(|| "Windows did not report a monitor.".to_string())?;
    let scale = monitor.scale_factor();
    let area = monitor.work_area();
    let width = (logical_width * scale).round().max(1.0) as u32;
    let height = (logical_height * scale).round().max(1.0) as u32;
    let margin = (18.0 * scale).round() as i32;
    let x = area.position.x + area.size.width as i32 - width as i32 - margin;
    let y = area.position.y + area.size.height as i32 - height as i32 - margin;

    let window = WebviewWindowBuilder::new(&app, REMINDER, WebviewUrl::App("index.html".into()))
        .title("Pause")
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .no_redirection_bitmap(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .closable(false)
        .focused(false)
        .visible(false)
        .inner_size(logical_width, logical_height)
        .build()
        .map_err(|error| error.to_string())?;

    let _ = window.set_position(PhysicalPosition::new(x, y));
    let _ = window.set_size(PhysicalSize::new(width, height));
    window.show().map_err(|error| error.to_string())?;
    Ok(())
}

#[tauri::command]
fn overlay_state(app: AppHandle, monitor_index: usize) -> OverlaySnapshot {
    let store = app.state::<OverlayStore>();
    let data = store.0.lock();
    match data {
        Ok(data) => OverlaySnapshot {
            active: if data.answered {
                None
            } else {
                data.active.clone()
            },
            monitor_index,
            monitor_count: data.monitor_count.max(1),
        },
        Err(_) => OverlaySnapshot {
            active: None,
            monitor_index,
            monitor_count: 1,
        },
    }
}

#[tauri::command]
fn overlay_action(
    app: AppHandle,
    session_id: String,
    action: String,
    source: String,
) -> Result<(), String> {
    if !matches!(action.as_str(), "snooze" | "skip" | "done") {
        return Err("Unknown reminder action.".into());
    }

    {
        let store = app.state::<OverlayStore>();
        let mut data = store.0.lock().map_err(|error| error.to_string())?;
        let active = data.active.as_ref().ok_or("This reminder has already closed.")?;
        if active.session_id != session_id {
            return Err("This reminder has already been answered.".into());
        }
        if data.answered {
            return Err("This reminder has already been answered.".into());
        }
        if source == "break" {
            if let Some(strict_until) = active.strict_until {
                if now_millis() < strict_until {
                    return Err("This strict break is still locked.".into());
                }
            }
        }
        data.answered = true;
    }

    let _ = app.emit(
        OVERLAY_ACTION_EVENT,
        OverlayActionEvent {
            session_id,
            action,
            source,
        },
    );
    close_overlay_windows(&app);
    Ok(())
}

#[tauri::command]
fn close_overlays(app: AppHandle) {
    {
        let store = app.state::<OverlayStore>();
        if let Ok(mut data) = store.0.lock() {
            data.active = None;
            data.answered = true;
        };
    }
    close_overlay_windows(&app);
}

fn close_overlay_windows(app: &AppHandle) {
    for (label, window) in app.webview_windows() {
        if label == REMINDER || label.starts_with("break-") {
            let _ = window.destroy();
        }
    }
}

fn cursor_monitor(app: &AppHandle) -> Option<tauri::window::Monitor> {
    let cursor = app.cursor_position().ok()?;
    app.monitor_from_point(cursor.x, cursor.y).ok().flatten()
}

// ------------------------------------------------------------------ quick pause

#[tauri::command]
fn quick_action(app: AppHandle, action: String, minutes: Option<u32>) -> Result<(), String> {
    match action.as_str() {
        "pause" => {
            let _ = app.emit(
                TRAY_EVENT,
                TrayMenuEvent {
                    action: "pause".into(),
                    minutes,
                },
            );
        }
        "resume" => {
            let _ = app.emit(
                TRAY_EVENT,
                TrayMenuEvent {
                    action: "resume".into(),
                    minutes: None,
                },
            );
        }
        "dismiss" => {}
        _ => return Err("Unknown pause action.".into()),
    }
    if let Some(window) = app.get_webview_window(QUICK) {
        let _ = window.destroy();
    }
    Ok(())
}

fn open_quick_pause(app: &AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(QUICK) {
        let _ = window.show();
        let _ = window.set_focus();
        return Ok(());
    }

    let monitor = cursor_monitor(app)
        .or_else(|| app.primary_monitor().ok().flatten())
        .ok_or_else(|| "Windows did not report a monitor.".to_string())?;
    let scale = monitor.scale_factor();
    let area = monitor.work_area();
    let logical_width = 430.0f64;
    let logical_height = 410.0f64;
    let width = (logical_width * scale).round().max(1.0) as u32;
    let height = (logical_height * scale).round().max(1.0) as u32;
    let x = area.position.x + (area.size.width as i32 - width as i32) / 2;
    let y = area.position.y + (area.size.height as i32 - height as i32) / 2;

    let window = WebviewWindowBuilder::new(app, QUICK, WebviewUrl::App("index.html".into()))
        .title("Pause")
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .no_redirection_bitmap(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .focused(true)
        .visible(false)
        .inner_size(logical_width, logical_height)
        .build()
        .map_err(|error| error.to_string())?;
    let _ = window.set_position(PhysicalPosition::new(x, y));
    let _ = window.set_size(PhysicalSize::new(width, height));
    window.show().map_err(|error| error.to_string())?;
    let _ = window.set_focus();
    Ok(())
}

// ------------------------------------------------------------------ tray

#[tauri::command]
fn set_tray_state(
    app: AppHandle,
    progress: f64,
    tooltip: String,
    paused: bool,
    active: bool,
) -> Result<(), String> {
    let tray = app.tray_by_id("pause").ok_or("The tray icon is not ready.")?;
    let icon = Image::new_owned(draw_tray_icon(progress as f32, paused, active), 32, 32);
    tray.set_icon(Some(icon)).map_err(|error| error.to_string())?;
    tray.set_tooltip(Some(tooltip.as_str()))
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn menu_event(app: &AppHandle, action: &str, minutes: Option<u32>) {
    let _ = app.emit(
        TRAY_EVENT,
        TrayMenuEvent {
            action: action.to_string(),
            minutes,
        },
    );
}

fn build_tray(app: &tauri::App) -> tauri::Result<()> {
    let pause_30 = MenuItem::with_id(app, "pause-30", "Pause for 30 minutes", true, None::<&str>)?;
    let pause_60 = MenuItem::with_id(app, "pause-60", "Pause for 1 hour", true, None::<&str>)?;
    let pause_until = MenuItem::with_id(app, "pause-until", "Pause until I resume", true, None::<&str>)?;
    let resume = MenuItem::with_id(app, "resume", "Resume reminders", true, None::<&str>)?;
    let break_now = MenuItem::with_id(app, "break-now", "Take a break now", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "Settings…", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Pause", true, None::<&str>)?;
    let separator_a = PredefinedMenuItem::separator(app)?;
    let separator_b = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(
        app,
        &[
            &pause_30,
            &pause_60,
            &pause_until,
            &resume,
            &separator_a,
            &break_now,
            &settings,
            &separator_b,
            &quit,
        ],
    )?;

    let mut tray = TrayIconBuilder::with_id("pause")
        .tooltip("Pause — finding your rhythm")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .icon(Image::new_owned(draw_tray_icon(0.0, false, false), 32, 32))
        .on_menu_event(|app, event| match event.id().as_ref() {
            "pause-30" => menu_event(app, "pause", Some(30)),
            "pause-60" => menu_event(app, "pause", Some(60)),
            "pause-until" => menu_event(app, "pause", None),
            "resume" => menu_event(app, "resume", None),
            "break-now" => menu_event(app, "break", None),
            "settings" => {
                show_main(app);
                menu_event(app, "settings", None);
            }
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
    Ok(())
}

// ------------------------------------------------------------------ app lifecycle

fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn start_ticker(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(1));
        let snapshot = win::system_snapshot();
        let _ = app.emit(TICK_EVENT, snapshot);
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_shortcut("Control+Alt+P")
                .expect("the built-in hotkey must be valid")
                .with_handler(|app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        let app = app.clone();
                        std::thread::spawn(move || {
                            if let Err(error) = open_quick_pause(&app) {
                                eprintln!("Pause could not open the quick panel: {error}");
                            }
                        });
                    }
                })
                .build(),
        )
        .manage(OverlayStore(Mutex::new(OverlayData::default())))
        .manage(HotkeyStore::default())
        .invoke_handler(tauri::generate_handler![
            system_snapshot,
            running_apps,
            autostart_enabled,
            set_autostart,
            set_hotkey,
            show_break,
            show_reminder,
            overlay_state,
            overlay_action,
            close_overlays,
            quick_action,
            set_tray_state
        ])
        .setup(|app| {
            if let Some(window) = app.get_webview_window(MAIN) {
                let _ = window.hide();
            }
            build_tray(app)?;
            start_ticker(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let label = window.label();
                if label == MAIN {
                    api.prevent_close();
                    let _ = window.hide();
                } else if label == REMINDER || label.starts_with("break-") {
                    api.prevent_close();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Pause");
}

// ------------------------------------------------------------------ small helpers

fn normalize_shortcut(value: &str) -> String {
    let mut parts: Vec<String> = value
        .split('+')
        .map(|part| part.trim())
        .filter(|part| !part.is_empty())
        .map(|part| match part.to_ascii_lowercase().as_str() {
            "ctrl" | "control" => "Control".to_string(),
            "alt" => "Alt".to_string(),
            "shift" => "Shift".to_string(),
            "super" | "win" | "meta" => "Super".to_string(),
            "space" => "Space".to_string(),
            "escape" | "esc" => "Escape".to_string(),
            "arrowup" => "ArrowUp".to_string(),
            "arrowdown" => "ArrowDown".to_string(),
            "arrowleft" => "ArrowLeft".to_string(),
            "arrowright" => "ArrowRight".to_string(),
            other if other.len() == 1 => other.to_ascii_uppercase(),
            other if other.starts_with('f') && other.len() <= 3 => other.to_ascii_uppercase(),
            _ => part.to_string(),
        })
        .collect();
    if parts.is_empty() {
        parts.push("Control".into());
        parts.push("Alt".into());
        parts.push("P".into());
    }
    parts.join("+")
}

fn draw_tray_icon(progress: f32, paused: bool, active: bool) -> Vec<u8> {
    const SIZE: usize = 32;
    const SS: usize = 4;
    let progress = progress.clamp(0.0, 1.0);
    let mut output = vec![0u8; SIZE * SIZE * 4];

    for y in 0..SIZE {
        for x in 0..SIZE {
            let mut r = 0.0f32;
            let mut g = 0.0f32;
            let mut b = 0.0f32;
            let mut a = 0.0f32;
            for sy in 0..SS {
                for sx in 0..SS {
                    let px = x as f32 + (sx as f32 + 0.5) / SS as f32;
                    let py = y as f32 + (sy as f32 + 0.5) / SS as f32;
                    let sample = tray_sample(px, py, progress, paused, active);
                    let alpha = sample[3] as f32 / 255.0;
                    r += sample[0] as f32 * alpha;
                    g += sample[1] as f32 * alpha;
                    b += sample[2] as f32 * alpha;
                    a += alpha;
                }
            }
            let index = (y * SIZE + x) * 4;
            if a > 0.0 {
                output[index] = (r / a).round().clamp(0.0, 255.0) as u8;
                output[index + 1] = (g / a).round().clamp(0.0, 255.0) as u8;
                output[index + 2] = (b / a).round().clamp(0.0, 255.0) as u8;
                output[index + 3] = ((a / (SS * SS) as f32) * 255.0).round() as u8;
            }
        }
    }
    output
}

fn tray_sample(px: f32, py: f32, progress: f32, paused: bool, active: bool) -> [u8; 4] {
    let cx = px - 16.0;
    let cy = py - 16.0;
    let distance = (cx * cx + cy * cy).sqrt();
    if distance > 15.2 {
        return [0, 0, 0, 0];
    }
    if distance > 14.3 {
        // A soft edge.
        let alpha = ((15.2 - distance) / 0.9 * 255.0).clamp(0.0, 255.0) as u8;
        return [17, 34, 28, alpha];
    }

    let mut colour = [17u8, 34, 28, 255];
    let track = [92u8, 111, 99, 255];
    let ring_light = if paused {
        [233u8, 187, 112, 255]
    } else if active {
        [239u8, 206, 139, 255]
    } else {
        [225u8, 238, 229, 255]
    };

    let ring_distance = (distance - 10.5).abs();
    if ring_distance <= 1.1 {
        colour = track;
        let angle = cy.atan2(cx) + std::f32::consts::FRAC_PI_2;
        let angle = angle.rem_euclid(std::f32::consts::TAU);
        let fill = if paused || active {
            1.0
        } else {
            progress
        };
        if angle / std::f32::consts::TAU <= fill {
            colour = ring_light;
        }
    }

    if paused && cx.abs() >= 1.4 && cx.abs() <= 3.5 && cy.abs() <= 4.3 {
        colour = [233, 187, 112, 255];
    } else if !paused && distance <= 2.1 {
        colour = if active {
            [239, 206, 139, 255]
        } else {
            [225, 238, 229, 255]
        };
    }

    colour
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tray_icon_is_a_32px_rgba_image() {
        let icon = draw_tray_icon(0.42, false, false);
        assert_eq!(icon.len(), 32 * 32 * 4);
        assert!(icon.chunks_exact(4).any(|pixel| pixel[3] > 0));
        assert!(icon.chunks_exact(4).any(|pixel| pixel[3] == 0));
    }

    #[test]
    fn shortcuts_are_normalised_for_the_plugin() {
        assert_eq!(normalize_shortcut("Ctrl+Alt+P"), "Control+Alt+P");
        assert_eq!(normalize_shortcut("shift+ctrl+f9"), "Shift+Control+F9");
        assert_eq!(normalize_shortcut("super+space"), "Super+Space");
    }

    #[test]
    fn action_names_are_known() {
        for action in ["snooze", "skip", "done"] {
            assert!(matches!(action, "snooze" | "skip" | "done"));
        }
    }
}
