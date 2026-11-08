//! StackDock — a macOS-style dock of folder stacks for Windows 11.
//!
//! The webview owns the look, the settings and the stack logic. This side owns what must
//! live at the Windows edge: the always-on-top dock window and its popup, the tray icon,
//! taskbar pins, shell icons, folder listing and the system controls.

mod focus;
mod fsx;
mod icons;
mod pins;
mod quick;
mod sysctl;

use serde::Deserialize;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewWindow, WindowEvent,
};
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_opener::OpenerExt;

const DOCK: &str = "dock";
const POPUP: &str = "popup";
const SETTINGS: &str = "settings";
const CONFIG_EVENT: &str = "stackdock://config";
const POPUP_EVENT: &str = "stackdock://popup";
const SELECT_EVENT: &str = "stackdock://select-stack";
const OPEN_STACK_EVENT: &str = "stackdock://open-stack";
/// Transparent margin inside the popup window that holds the panel's drop shadow.
const POPUP_PAD: f64 = 18.0;
const POPUP_GAP: f64 = 8.0;

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Anchor {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

#[derive(Default)]
struct PopupState {
    key: String,
    anchor: Option<Anchor>,
    edge: String,
    /// True when the anchor is a screen point (a click on a taskbar pin), not a dock icon.
    absolute: bool,
    /// A stack to open as soon as the popup view is ready.
    pending: Option<String>,
    shown_at: Option<Instant>,
    last_blur: Option<Instant>,
    last_key: String,
}

struct DockShown(AtomicBool);
struct IconCache(Mutex<HashMap<String, String>>);
/// Stack ID passed on the command line when StackDock was started by a taskbar pin.
struct LaunchStack(Mutex<Option<String>>);
/// Whether the dock hides while another app is in front.
struct SmartHide(AtomicBool);

fn es<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

/// The stack ID after `--stack`, if the command line has one.
fn stack_arg(args: &[String]) -> Option<String> {
    let i = args.iter().position(|a| a == pins::ARG)?;
    args.get(i + 1)
        .cloned()
        .filter(|s| !s.is_empty() && !s.starts_with("--"))
}

// ------------------------------------------------------------------ config

fn config_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(es)?;
    std::fs::create_dir_all(&dir).map_err(es)?;
    Ok(dir.join("config.json"))
}

#[tauri::command]
fn load_config(app: AppHandle) -> Result<Option<String>, String> {
    let path = config_path(&app)?;
    match std::fs::read_to_string(&path) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(es(e)),
    }
}

#[tauri::command]
fn save_config(app: AppHandle, json: String) -> Result<(), String> {
    serde_json::from_str::<serde_json::Value>(&json).map_err(es)?;
    let path = config_path(&app)?;
    std::fs::write(&path, &json).map_err(es)?;
    let _ = app.emit(CONFIG_EVENT, json);
    Ok(())
}

fn set_theme_value(app: &AppHandle, theme: &str) {
    let Ok(path) = config_path(app) else { return };
    let mut value = std::fs::read_to_string(&path)
        .ok()
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .unwrap_or_else(|| serde_json::json!({}));
    if let Some(obj) = value.as_object_mut() {
        obj.insert("theme".into(), serde_json::Value::String(theme.into()));
    }
    if let Ok(text) = serde_json::to_string_pretty(&value) {
        if std::fs::write(&path, &text).is_ok() {
            let _ = app.emit(CONFIG_EVENT, text);
        }
    }
}

// ------------------------------------------------------------ files & icons

#[tauri::command]
fn list_dir(path: String, show_hidden: bool) -> Result<Vec<fsx::Entry>, String> {
    fsx::list_dir(&path, show_hidden)
}

#[tauri::command]
fn stat_paths(paths: Vec<String>) -> Vec<fsx::Entry> {
    fsx::stat_paths(&paths)
}

#[tauri::command]
fn path_exists(path: String) -> bool {
    std::path::Path::new(&path).exists()
}

#[tauri::command]
async fn get_icon(
    app: AppHandle,
    path: String,
    size: i32,
    thumbnail: bool,
) -> Result<String, String> {
    let key = format!("{path}|{size}|{thumbnail}");
    {
        let cache = app.state::<IconCache>();
        let map = cache.0.lock().unwrap();
        if let Some(hit) = map.get(&key) {
            return Ok(hit.clone());
        }
    }
    let url = tauri::async_runtime::spawn_blocking(move || icons::data_url(&path, size, thumbnail))
        .await
        .map_err(es)??;
    let cache = app.state::<IconCache>();
    let mut map = cache.0.lock().unwrap();
    if map.len() > 1500 {
        map.clear();
    }
    map.insert(key, url.clone());
    Ok(url)
}

#[tauri::command]
fn open_path(app: AppHandle, path: String) -> Result<(), String> {
    app.opener().open_path(path, None::<&str>).map_err(es)
}

#[tauri::command]
fn reveal_path(app: AppHandle, path: String) -> Result<(), String> {
    app.opener().reveal_item_in_dir(path).map_err(es)
}

/// Opens a Windows Settings page such as `ms-settings:display`.
#[tauri::command]
fn open_url(app: AppHandle, url: String) -> Result<(), String> {
    if !url.starts_with("ms-settings:") {
        return Err("only Windows Settings links are allowed".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(es)
}

// ------------------------------------------------------------- taskbar pins

fn icons_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_config_dir().map_err(es)?.join("icons"))
}

#[tauri::command]
async fn pin_stack(
    app: AppHandle,
    stack_id: String,
    name: String,
    png_base64: String,
    old_path: Option<String>,
) -> Result<String, String> {
    let dir = icons_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        pins::pin(&dir, &stack_id, &name, &png_base64, old_path.as_deref())
    })
    .await
    .map_err(es)?
}

#[tauri::command]
async fn unpin_stack(path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || pins::unpin(&path))
        .await
        .map_err(es)?
}

// ---------------------------------------------------------------- controls

#[tauri::command]
async fn list_brightness() -> Vec<sysctl::MonitorBrightness> {
    tauri::async_runtime::spawn_blocking(sysctl::list_brightness)
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn set_brightness(id: String, value: u32) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || sysctl::set_brightness(&id, value))
        .await
        .map_err(es)?
}

#[tauri::command]
async fn get_volume() -> sysctl::Volume {
    tauri::async_runtime::spawn_blocking(sysctl::get_volume)
        .await
        .unwrap_or(sysctl::Volume {
            available: false,
            level: 0.0,
            muted: false,
        })
}

#[tauri::command]
async fn set_volume(level: f32) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || sysctl::set_volume(level))
        .await
        .map_err(es)?
}

#[tauri::command]
async fn set_mute(muted: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || sysctl::set_mute(muted))
        .await
        .map_err(es)?
}

#[tauri::command]
fn get_battery() -> sysctl::Battery {
    sysctl::get_battery()
}

#[tauri::command]
fn display_mode(mode: String) -> Result<(), String> {
    sysctl::display_mode(&mode)
}

#[tauri::command]
async fn quick_state() -> quick::QuickState {
    tauri::async_runtime::spawn_blocking(quick::state)
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn set_radio(kind: String, on: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || quick::set_radio(&kind, on))
        .await
        .map_err(es)?
}

#[tauri::command]
async fn set_taskbar_autohide(on: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || quick::set_taskbar_autohide(on))
        .await
        .map_err(es)
}

#[tauri::command]
async fn set_power_plan(plan: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || quick::set_power_plan(&plan))
        .await
        .map_err(es)?
}

// ----------------------------------------------------------------- windows

/// Work area, scale factor and origin of the primary monitor, in physical pixels.
fn dock_monitor_area(win: &WebviewWindow) -> Option<(i32, i32, i32, i32, f64)> {
    let monitor = win
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| win.current_monitor().ok().flatten())?;
    let wa = monitor.work_area();
    Some((
        wa.position.x,
        wa.position.y,
        wa.size.width as i32,
        wa.size.height as i32,
        monitor.scale_factor(),
    ))
}

/// Work area and scale of the monitor under a screen point.
fn monitor_at(win: &WebviewWindow, x: f64, y: f64) -> Option<(i32, i32, i32, i32, f64)> {
    let monitor = win.monitor_from_point(x, y).ok().flatten()?;
    let wa = monitor.work_area();
    Some((
        wa.position.x,
        wa.position.y,
        wa.size.width as i32,
        wa.size.height as i32,
        monitor.scale_factor(),
    ))
}

fn show_dock_if_wanted(app: &AppHandle, win: &WebviewWindow) {
    let wanted = app.state::<DockShown>().0.load(Ordering::Relaxed);
    if !wanted || win.is_visible().unwrap_or(false) {
        return;
    }
    // Resizing the dock must not bring it back over an app while "hide behind apps" is on.
    if app.state::<SmartHide>().0.load(Ordering::Relaxed) && focus::other_app_in_front() {
        return;
    }
    let _ = win.show();
}

/// Turns "hide when another app is in front" on or off. The dock comes back at once when off.
#[tauri::command]
fn set_smart_hide(app: AppHandle, on: bool) {
    app.state::<SmartHide>().0.store(on, Ordering::Relaxed);
    if let Some(win) = app.get_webview_window(DOCK) {
        show_dock_if_wanted(&app, &win);
    }
}

/// One check, run a few times a second: hide the dock while another app is in front, and show
/// it again when the desktop or taskbar is in front or the pointer is over the dock.
fn smart_hide_tick(app: &AppHandle) {
    if !app.state::<SmartHide>().0.load(Ordering::Relaxed)
        || !app.state::<DockShown>().0.load(Ordering::Relaxed)
    {
        return;
    }
    let Some(dock) = app.get_webview_window(DOCK) else {
        return;
    };
    // The dock's window keeps its place while hidden, so the pointer can still reveal it.
    let hovering = match (focus::cursor(), dock.outer_position(), dock.outer_size()) {
        (Some((cx, cy)), Ok(pos), Ok(size)) => {
            let (cx, cy) = (cx as i64, cy as i64);
            let (x, y) = (pos.x as i64, pos.y as i64);
            cx >= x && cx < x + size.width as i64 && cy >= y && cy < y + size.height as i64
        }
        _ => false,
    };
    let want_visible = hovering || !focus::other_app_in_front();
    let visible = dock.is_visible().unwrap_or(false);
    if want_visible && !visible {
        let _ = dock.show();
    } else if !want_visible && visible {
        let _ = dock.hide();
    }
}

/// Where the dock sits: the screen edge it is against, and how far along that edge its centre
/// is (0 = start, 1 = end).
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct DockPlacement {
    edge: String,
    along: f64,
}

/// The work area of the monitor the dock is on (physical pixels) and its scale factor.
fn dock_area(win: &WebviewWindow) -> Option<(i32, i32, i32, i32, f64)> {
    if let (Ok(pos), Ok(size)) = (win.outer_position(), win.outer_size()) {
        let cx = pos.x as f64 + size.width as f64 / 2.0;
        let cy = pos.y as f64 + size.height as f64 / 2.0;
        if let Some(area) = monitor_at(win, cx, cy) {
            return Some(area);
        }
    }
    dock_monitor_area(win)
}

/// Sizes the dock (physical pixels) and puts it on an edge, at a fraction along that edge.
fn place_dock(
    win: &WebviewWindow,
    pw: i32,
    ph: i32,
    area: (i32, i32, i32, i32),
    edge: &str,
    along: f64,
) -> Result<(), String> {
    let (wx, wy, ww, wh) = area;
    let t = along.clamp(0.0, 1.0);
    let (x, y) = match edge {
        "top" => (wx as f64 + t * ww as f64 - pw as f64 / 2.0, wy as f64),
        "left" => (wx as f64, wy as f64 + t * wh as f64 - ph as f64 / 2.0),
        "right" => (
            (wx + ww - pw) as f64,
            wy as f64 + t * wh as f64 - ph as f64 / 2.0,
        ),
        _ => (
            wx as f64 + t * ww as f64 - pw as f64 / 2.0,
            (wy + wh - ph) as f64,
        ),
    };
    // Keep the whole dock on the screen.
    let x = x.round().clamp(wx as f64, (wx + ww - pw).max(wx) as f64) as i32;
    let y = y.round().clamp(wy as f64, (wy + wh - ph).max(wy) as f64) as i32;
    win.set_size(PhysicalSize::new(pw.max(1) as u32, ph.max(1) as u32))
        .map_err(es)?;
    win.set_position(PhysicalPosition::new(x, y)).map_err(es)
}

/// Sizes the dock window (logical pixels) and places it on its edge.
#[tauri::command]
fn dock_layout(
    app: AppHandle,
    width: f64,
    height: f64,
    edge: String,
    along: f64,
) -> Result<(), String> {
    let win = app.get_webview_window(DOCK).ok_or("dock window missing")?;
    let (wx, wy, ww, wh, scale) = dock_area(&win).ok_or("no monitor")?;
    let pw = (width * scale).round() as i32;
    let ph = (height * scale).round() as i32;
    place_dock(&win, pw, ph, (wx, wy, ww, wh), &edge, along)?;
    show_dock_if_wanted(&app, &win);
    Ok(())
}

/// After the dock was dragged: snaps it to the nearest screen edge, where it stays.
#[tauri::command]
fn snap_dock(app: AppHandle) -> Result<DockPlacement, String> {
    let win = app.get_webview_window(DOCK).ok_or("dock window missing")?;
    let pos = win.outer_position().map_err(es)?;
    let size = win.outer_size().map_err(es)?;
    let (wx, wy, ww, wh, _) = dock_area(&win).ok_or("no monitor")?;
    let cx = pos.x as f64 + size.width as f64 / 2.0;
    let cy = pos.y as f64 + size.height as f64 / 2.0;
    let (left, right) = (cx - wx as f64, (wx + ww) as f64 - cx);
    let (top, bottom) = (cy - wy as f64, (wy + wh) as f64 - cy);
    let mut edge = "bottom";
    let mut best = bottom;
    for (name, d) in [("top", top), ("left", left), ("right", right)] {
        if d < best {
            best = d;
            edge = name;
        }
    }
    let along = match edge {
        "top" | "bottom" => (cx - wx as f64) / ww as f64,
        _ => (cy - wy as f64) / wh as f64,
    }
    .clamp(0.0, 1.0);
    place_dock(
        &win,
        size.width as i32,
        size.height as i32,
        (wx, wy, ww, wh),
        edge,
        along,
    )?;
    Ok(DockPlacement {
        edge: edge.to_string(),
        along,
    })
}

#[tauri::command]
fn set_dock_visible(app: AppHandle, visible: bool) -> Result<(), String> {
    app.state::<DockShown>().0.store(visible, Ordering::Relaxed);
    if let Some(win) = app.get_webview_window(DOCK) {
        if visible {
            let _ = win.show();
        } else {
            let _ = win.hide();
            hide_popup(&app);
        }
    }
    Ok(())
}

fn toggle_dock(app: &AppHandle) {
    let now = app.state::<DockShown>().0.load(Ordering::Relaxed);
    let _ = set_dock_visible(app.clone(), !now);
}

fn hide_popup(app: &AppHandle) {
    if let Some(p) = app.get_webview_window(POPUP) {
        let _ = p.hide();
    }
}

/// Opens (or toggles closed) the popup next to a dock icon. The popup view then measures its
/// content and calls `popup_place`, which sizes, positions and shows the window.
#[tauri::command]
fn popup_show(
    app: AppHandle,
    key: String,
    kind: String,
    stack_id: Option<String>,
    anchor: Anchor,
    edge: String,
) -> Result<(), String> {
    let popup = app
        .get_webview_window(POPUP)
        .ok_or("popup window missing")?;
    {
        let state = app.state::<Mutex<PopupState>>();
        let mut s = state.lock().unwrap();
        let now = Instant::now();
        if popup.is_visible().unwrap_or(false) && s.key == key {
            let _ = popup.hide();
            s.last_key = key;
            s.last_blur = Some(now);
            return Ok(());
        }
        // A click on the same icon that just took focus away from the popup means "close".
        if s.last_key == key {
            if let Some(t) = s.last_blur {
                if now.duration_since(t) < Duration::from_millis(350) {
                    return Ok(());
                }
            }
        }
        s.key = key;
        s.anchor = Some(anchor);
        s.edge = edge;
        s.absolute = false;
    }
    app.emit_to(
        POPUP,
        POPUP_EVENT,
        serde_json::json!({ "kind": kind, "stackId": stack_id }),
    )
    .map_err(es)
}

/// Opens a stack beside the mouse pointer. Used by taskbar pins, where the pointer is on the
/// pinned icon when the stack opens.
#[tauri::command]
fn open_stack_at_cursor(app: AppHandle, stack_id: String) -> Result<(), String> {
    let popup = app
        .get_webview_window(POPUP)
        .ok_or("popup window missing")?;
    let dock = app.get_webview_window(DOCK).ok_or("dock window missing")?;
    let cursor = dock.cursor_position().map_err(es)?;
    let key = format!("stack:{stack_id}");
    {
        let state = app.state::<Mutex<PopupState>>();
        let mut s = state.lock().unwrap();
        let now = Instant::now();
        if popup.is_visible().unwrap_or(false) && s.key == key {
            let _ = popup.hide();
            s.last_key = key;
            s.last_blur = Some(now);
            return Ok(());
        }
        // Clicking the pin while its popup is open first takes focus (closing the popup);
        // don't reopen it straight away.
        if s.last_key == key {
            if let Some(t) = s.last_blur {
                if now.duration_since(t) < Duration::from_millis(350) {
                    return Ok(());
                }
            }
        }
        s.key = key;
        s.anchor = Some(Anchor {
            x: cursor.x,
            y: cursor.y,
            w: 0.0,
            h: 0.0,
        });
        s.absolute = true;
        s.pending = Some(stack_id.clone());
    }
    app.emit_to(
        POPUP,
        POPUP_EVENT,
        serde_json::json!({ "kind": "stack", "stackId": stack_id }),
    )
    .map_err(es)
}

/// The popup view asks for a stack that was requested before it finished loading.
#[tauri::command]
fn take_pending_popup(app: AppHandle) -> Option<String> {
    app.state::<Mutex<PopupState>>()
        .lock()
        .unwrap()
        .pending
        .take()
}

/// The dock asks, once at start-up, for a stack that a taskbar pin launched StackDock with.
#[tauri::command]
fn take_launch_stack(app: AppHandle) -> Option<String> {
    app.state::<LaunchStack>().0.lock().unwrap().take()
}

/// Places the popup (logical size, including its shadow margin) beside the anchor.
#[tauri::command]
fn popup_place(app: AppHandle, width: f64, height: f64) -> Result<(), String> {
    let popup = app
        .get_webview_window(POPUP)
        .ok_or("popup window missing")?;
    let dock = app.get_webview_window(DOCK).ok_or("dock window missing")?;
    let (anchor, edge, absolute) = {
        let state = app.state::<Mutex<PopupState>>();
        let s = state.lock().unwrap();
        match &s.anchor {
            Some(a) => (a.clone(), s.edge.clone(), s.absolute),
            None => return Ok(()),
        }
    };
    let (ax, ay, aw, ah, (wx, wy, ww, wh, scale)) = if absolute {
        let area = monitor_at(&dock, anchor.x, anchor.y).ok_or("no monitor")?;
        (anchor.x, anchor.y, 0.0, 0.0, area)
    } else {
        let area = dock_monitor_area(&dock).ok_or("no monitor")?;
        let dpos = dock.outer_position().map_err(es)?;
        let s = area.4;
        (
            dpos.x as f64 + anchor.x * s,
            dpos.y as f64 + anchor.y * s,
            anchor.w * s,
            anchor.h * s,
            area,
        )
    };
    let (pw, ph) = (width * scale, height * scale);
    let (pad, gap) = (POPUP_PAD * scale, POPUP_GAP * scale);
    let (mut x, mut y) = if absolute {
        // A taskbar pin: open above the taskbar when it is at the bottom, below when at the top.
        let below = ay < wy as f64 + wh as f64 / 2.0;
        (
            ax - pw / 2.0,
            if below {
                ay + gap - pad
            } else {
                ay - gap - (ph - pad)
            },
        )
    } else {
        match edge.as_str() {
            "top" => (ax + aw / 2.0 - pw / 2.0, ay + ah + gap - pad),
            "left" => (ax + aw + gap - pad, ay + ah / 2.0 - ph / 2.0),
            "right" => (ax - gap - (pw - pad), ay + ah / 2.0 - ph / 2.0),
            _ => (ax + aw / 2.0 - pw / 2.0, ay - gap - (ph - pad)),
        }
    };
    // Keep the panel (not just the window) inside the work area.
    let (minx, maxx) = (
        wx as f64 - pad + 6.0 * scale,
        (wx + ww) as f64 - pw + pad - 6.0 * scale,
    );
    let (miny, maxy) = (
        wy as f64 - pad + 6.0 * scale,
        (wy + wh) as f64 - ph + pad - 6.0 * scale,
    );
    x = x.min(maxx).max(minx);
    y = y.min(maxy).max(miny);
    popup
        .set_size(PhysicalSize::new(pw.round() as u32, ph.round() as u32))
        .map_err(es)?;
    popup
        .set_position(PhysicalPosition::new(x.round() as i32, y.round() as i32))
        .map_err(es)?;
    if !popup.is_visible().unwrap_or(false) {
        {
            let state = app.state::<Mutex<PopupState>>();
            let mut s = state.lock().unwrap();
            s.shown_at = Some(Instant::now());
            s.pending = None;
        }
        popup.show().map_err(es)?;
        let _ = popup.set_focus();
    }
    Ok(())
}

#[tauri::command]
fn popup_hide(app: AppHandle) {
    hide_popup(&app);
}

fn show_settings(app: &AppHandle, stack_id: Option<String>) {
    if let Some(win) = app.get_webview_window(SETTINGS) {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
        if let Some(id) = stack_id {
            let _ = app.emit_to(SETTINGS, SELECT_EVENT, id);
        }
    }
}

#[tauri::command]
fn open_settings(app: AppHandle, stack_id: Option<String>) {
    hide_popup(&app);
    show_settings(&app, stack_id);
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

// -------------------------------------------------------------------- tray

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let toggle = MenuItem::with_id(app, "toggle", "Show / hide the dock", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "Settings…", true, None::<&str>)?;
    let day = MenuItem::with_id(app, "theme-day", "Day mode", true, None::<&str>)?;
    let night = MenuItem::with_id(app, "theme-night", "Night mode", true, None::<&str>)?;
    let auto = MenuItem::with_id(
        app,
        "theme-auto",
        "Follow Windows (auto)",
        true,
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(app, "quit", "Quit StackDock", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(
        app,
        &[&toggle, &settings, &sep1, &day, &night, &auto, &sep2, &quit],
    )?;

    let mut builder = TrayIconBuilder::with_id("stackdock")
        .tooltip("StackDock")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "toggle" => toggle_dock(app),
            "settings" => show_settings(app, None),
            "theme-day" => set_theme_value(app, "day"),
            "theme-night" => set_theme_value(app, "night"),
            "theme-auto" => set_theme_value(app, "auto"),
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
                toggle_dock(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

// ---------------------------------------------------------------------- run

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(
            |app, args, _cwd| match stack_arg(&args) {
                // A taskbar pin was clicked while StackDock is already running.
                Some(id) => {
                    let _ = app.emit_to(DOCK, OPEN_STACK_EVENT, id);
                }
                None => show_settings(app, None),
            },
        ))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(Mutex::new(PopupState::default()))
        .manage(DockShown(AtomicBool::new(true)))
        .manage(IconCache(Mutex::new(HashMap::new())))
        .manage(LaunchStack(Mutex::new(None)))
        .manage(SmartHide(AtomicBool::new(false)))
        .on_window_event(|window, event| match (window.label(), event) {
            (SETTINGS, WindowEvent::CloseRequested { api, .. }) => {
                api.prevent_close();
                let _ = window.hide();
            }
            (POPUP, WindowEvent::Focused(false)) => {
                let app = window.app_handle();
                let state = app.state::<Mutex<PopupState>>();
                let mut s = state.lock().unwrap();
                // Ignore a focus flicker right after the popup opened.
                if let Some(t) = s.shown_at {
                    if t.elapsed() < Duration::from_millis(250) {
                        return;
                    }
                }
                let _ = window.hide();
                s.last_key = s.key.clone();
                s.last_blur = Some(Instant::now());
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            set_smart_hide,
            load_config,
            save_config,
            list_dir,
            stat_paths,
            path_exists,
            get_icon,
            open_path,
            reveal_path,
            open_url,
            pin_stack,
            unpin_stack,
            list_brightness,
            set_brightness,
            get_volume,
            set_volume,
            set_mute,
            get_battery,
            display_mode,
            quick_state,
            set_radio,
            set_taskbar_autohide,
            set_power_plan,
            dock_layout,
            snap_dock,
            set_dock_visible,
            popup_show,
            open_stack_at_cursor,
            take_pending_popup,
            take_launch_stack,
            popup_place,
            popup_hide,
            open_settings,
            quit_app,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            build_tray(&handle)?;
            let watcher = handle.clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(Duration::from_millis(250));
                smart_hide_tick(&watcher);
            });
            // Started by a taskbar pin: open that stack, not Settings.
            let launch = stack_arg(&std::env::args().collect::<Vec<_>>());
            let from_pin = launch.is_some();
            *app.state::<LaunchStack>().0.lock().unwrap() = launch;
            // First run: there is no config yet, so show Settings to create the first stacks.
            if !from_pin && config_path(&handle).map(|p| !p.exists()).unwrap_or(false) {
                show_settings(&handle, None);
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running StackDock");
}
