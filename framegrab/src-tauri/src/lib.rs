//! Framegrab's Windows side.
//!
//! Capturing: every capture hides Framegrab's own windows, grabs each monitor with xcap and then
//! either saves straight away (full screen / all screens) or opens one frozen, full-screen overlay
//! per monitor where a region or a window is picked. The overlays are kept (hidden) after the
//! first use so the next capture opens instantly.
//!
//! Everything the tray, the floating button and the native menus trigger is forwarded to the
//! main window as an "action" event, so the capture settings live in one place (the web UI).

mod video;

use base64::Engine;
use image::codecs::jpeg::JpegEncoder;
use image::codecs::png::{CompressionType, FilterType, PngEncoder};
use image::{DynamicImage, ImageEncoder, RgbaImage};
use serde::Serialize;
use std::fs;
use std::io::BufWriter;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::window::Color;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder, WindowEvent};

static CLOSE_TO_TRAY: AtomicBool = AtomicBool::new(true);
static QUITTING: AtomicBool = AtomicBool::new(false);
static BUSY: AtomicBool = AtomicBool::new(false);

// ------------------------------------------------------------------ state
struct Shot {
    x: i32,
    y: i32,
    w: u32,
    h: u32,
    scale: f32,
    img: RgbaImage,
    path: PathBuf,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct WinRect {
    x: i32,
    y: i32,
    w: i32,
    h: i32,
    title: String,
    app: String,
}

struct Session {
    shots: Vec<Shot>,
    windows: Vec<WinRect>,
    instant: bool,
    main_was_visible: bool,
    bubble_was_visible: bool,
    /// Set when the area is picked for a recording rather than a screenshot.
    record: Option<video::RecOptions>,
}

#[derive(Default)]
struct AppState {
    session: Mutex<Option<Session>>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Captured {
    id: String,
    instant: bool,
    kind: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct OverlayInfo {
    index: usize,
    path: String,
    width: u32,
    height: u32,
    scale: f32,
    windows: Vec<WinRect>,
    total: usize,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CaptureEntry {
    id: String,
    kind: String,
    path: String,
    thumb: String,
    has_edits: bool,
    mtime: u64,
    width: u32,
    height: u32,
    bytes: u64,
    duration: f64,
}

// ------------------------------------------------------------------ paths
fn captures_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app.path().app_data_dir().map_err(|e| e.to_string())?.join("captures");
    fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

fn temp_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("frozen");
    fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

fn pictures_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .picture_dir()
        .or_else(|_| app.path().home_dir().map(|h| h.join("Pictures")))
        .map_err(|e| e.to_string())?;
    Ok(base.join("Framegrab"))
}

fn safe_id(id: &str) -> Result<String, String> {
    if id.is_empty() || id.len() > 80 || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("Bad capture id".into());
    }
    Ok(id.to_string())
}

fn new_id() -> String {
    chrono::Local::now().format("%Y%m%d-%H%M%S-%3f").to_string()
}

fn mtime(p: &Path) -> u64 {
    fs::metadata(p)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

// ------------------------------------------------------------------ image helpers
fn write_png(img: &RgbaImage, path: &Path, fast: bool) -> Result<(), String> {
    let f = fs::File::create(path).map_err(|e| e.to_string())?;
    let w = BufWriter::new(f);
    let (ct, ft) = if fast { (CompressionType::Fast, FilterType::Sub) } else { (CompressionType::Default, FilterType::Adaptive) };
    if fast {
        PngEncoder::new_with_quality(w, ct, ft)
            .write_image(img.as_raw(), img.width(), img.height(), image::ExtendedColorType::Rgba8)
            .map_err(|e| e.to_string())
    } else {
        // Screens are opaque: RGB keeps the files a quarter smaller.
        let rgb = DynamicImage::ImageRgba8(img.clone()).to_rgb8();
        PngEncoder::new_with_quality(w, ct, ft)
            .write_image(rgb.as_raw(), rgb.width(), rgb.height(), image::ExtendedColorType::Rgb8)
            .map_err(|e| e.to_string())
    }
}

fn write_thumb(img: &RgbaImage, path: &Path) -> Result<(), String> {
    let max = 420f32;
    let k = (max / img.width().max(img.height()) as f32).min(1.0);
    let tw = ((img.width() as f32 * k).round() as u32).max(1);
    let th = ((img.height() as f32 * k).round() as u32).max(1);
    let small = image::imageops::thumbnail(img, tw, th);
    let rgb = DynamicImage::ImageRgba8(small).to_rgb8();
    let f = fs::File::create(path).map_err(|e| e.to_string())?;
    JpegEncoder::new_with_quality(BufWriter::new(f), 82)
        .encode_image(&rgb)
        .map_err(|e| e.to_string())
}

fn opaque(img: &mut RgbaImage) {
    for p in img.pixels_mut() {
        p.0[3] = 255;
    }
}

fn save_capture(app: &AppHandle, img: &RgbaImage) -> Result<String, String> {
    let dir = captures_dir(app)?;
    let mut id = new_id();
    while dir.join(format!("{id}.png")).exists() {
        id = new_id();
        std::thread::sleep(Duration::from_millis(2));
    }
    write_png(img, &dir.join(format!("{id}.png")), false)?;
    write_thumb(img, &dir.join(format!("{id}.thumb.jpg")))?;
    Ok(id)
}

fn decode_b64(data: &str) -> Result<Vec<u8>, String> {
    let s = match data.find("base64,") {
        Some(i) => &data[i + 7..],
        None => data,
    };
    base64::engine::general_purpose::STANDARD.decode(s.trim()).map_err(|e| e.to_string())
}

fn unique_path(dir: &Path, name: &str) -> PathBuf {
    let clean: String = name
        .chars()
        .map(|c| if "<>:\"/\\|?*".contains(c) || c.is_control() { '-' } else { c })
        .collect();
    let p = dir.join(&clean);
    if !p.exists() {
        return p;
    }
    let (stem, ext) = match clean.rfind('.') {
        Some(i) => (clean[..i].to_string(), clean[i..].to_string()),
        None => (clean.clone(), String::new()),
    };
    for n in 2..10_000 {
        let q = dir.join(format!("{stem} ({n}){ext}"));
        if !q.exists() {
            return q;
        }
    }
    p
}

// ------------------------------------------------------------------ window helpers
fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn hide_overlays(app: &AppHandle) {
    for (label, w) in app.webview_windows() {
        if label.starts_with("overlay") {
            let _ = w.hide();
        }
    }
}

fn restore_after(app: &AppHandle, open_main: bool, main_was_visible: bool, bubble_was_visible: bool) {
    hide_overlays(app);
    if open_main || main_was_visible {
        show_main(app);
    }
    if bubble_was_visible {
        if let Some(b) = app.get_webview_window("bubble") {
            let _ = b.show();
        }
    }
}

fn finish(app: &AppHandle, img: RgbaImage, instant: bool, main_was_visible: bool, bubble_was_visible: bool) {
    let res = save_capture(app, &img);
    restore_after(app, !instant, main_was_visible, bubble_was_visible);
    BUSY.store(false, Ordering::SeqCst);
    match res {
        Ok(id) => {
            let _ = app.emit_to("main", "captured", Captured { id, instant, kind: "image".into() });
        }
        Err(e) => {
            let _ = app.emit_to("main", "capture-error", e);
        }
    }
}

fn fail(app: &AppHandle, msg: String, main_was_visible: bool, bubble_was_visible: bool) {
    restore_after(app, true, main_was_visible, bubble_was_visible);
    BUSY.store(false, Ordering::SeqCst);
    let _ = app.emit_to("main", "capture-error", msg);
}

fn grab_monitors(app: &AppHandle) -> Result<Vec<Shot>, String> {
    let monitors = xcap::Monitor::all().map_err(|e| format!("Could not list the screens: {e}"))?;
    let tmp = temp_dir(app)?;
    let mut shots = Vec::new();
    for (i, m) in monitors.iter().enumerate() {
        let mut img = match m.capture_image() {
            Ok(i) => i,
            Err(e) => {
                eprintln!("monitor {i}: {e}");
                continue;
            }
        };
        opaque(&mut img);
        shots.push(Shot {
            x: m.x().unwrap_or(0),
            y: m.y().unwrap_or(0),
            w: img.width(),
            h: img.height(),
            scale: m.scale_factor().unwrap_or(1.0),
            path: tmp.join(format!("screen{i}.png")),
            img,
        });
    }
    if shots.is_empty() {
        return Err("No screen could be captured".into());
    }
    Ok(shots)
}

fn list_windows() -> Vec<WinRect> {
    let me = std::process::id();
    let mut out = Vec::new();
    if let Ok(ws) = xcap::Window::all() {
        for w in ws {
            if w.pid().ok() == Some(me) || w.is_minimized().unwrap_or(false) {
                continue;
            }
            let (Ok(x), Ok(y), Ok(wd), Ok(ht)) = (w.x(), w.y(), w.width(), w.height()) else { continue };
            if wd < 40 || ht < 30 {
                continue;
            }
            let title = w.title().unwrap_or_default();
            let app_name = w.app_name().unwrap_or_default();
            if title.is_empty() && app_name.is_empty() {
                continue;
            }
            // The desktop itself and the taskbar are not useful targets.
            if title == "Program Manager" {
                continue;
            }
            out.push(WinRect { x, y, w: wd as i32, h: ht as i32, title, app: app_name });
        }
    }
    out
}

fn compose_all(shots: &[Shot]) -> RgbaImage {
    let minx = shots.iter().map(|s| s.x).min().unwrap_or(0);
    let miny = shots.iter().map(|s| s.y).min().unwrap_or(0);
    let maxx = shots.iter().map(|s| s.x + s.w as i32).max().unwrap_or(1);
    let maxy = shots.iter().map(|s| s.y + s.h as i32).max().unwrap_or(1);
    let mut out = RgbaImage::from_pixel((maxx - minx).max(1) as u32, (maxy - miny).max(1) as u32, image::Rgba([0, 0, 0, 255]));
    for s in shots {
        image::imageops::replace(&mut out, &s.img, (s.x - minx) as i64, (s.y - miny) as i64);
    }
    out
}

fn open_overlays(app: &AppHandle, count: usize, shots_pos: Vec<(i32, i32)>) -> Result<(), String> {
    for i in 0..count {
        let label = format!("overlay{i}");
        let win = match app.get_webview_window(&label) {
            Some(w) => w,
            None => WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
                .title("Framegrab — pick an area")
                .decorations(false)
                .resizable(false)
                .skip_taskbar(true)
                .always_on_top(true)
                .visible(false)
                .shadow(false)
                .background_color(Color(0, 0, 0, 255))
                .inner_size(480.0, 320.0)
                .build()
                .map_err(|e| e.to_string())?,
        };
        let (x, y) = shots_pos[i];
        let _ = win.set_fullscreen(false);
        let _ = win.set_position(PhysicalPosition::new(x + 60, y + 60));
        let _ = win.set_fullscreen(true);
        let _ = app.emit_to(label.as_str(), "overlay-open", i);
    }
    Ok(())
}

// ------------------------------------------------------------------ capture commands
/// mode: "region" (pick an area or a window), "full" (the screen under the pointer), "all" (every screen).
#[tauri::command]
fn capture_start(app: AppHandle, mode: String, delay: Option<u32>, instant: Option<bool>, record: Option<video::RecOptions>) -> Result<(), String> {
    if BUSY.swap(true, Ordering::SeqCst) {
        return Err(if video::is_recording(&app) { "Stop the recording first".into() } else { "A capture is already in progress".into() });
    }
    let instant = instant.unwrap_or(false);
    let delay = if record.is_some() { 0 } else { delay.unwrap_or(0).min(60) };
    std::thread::spawn(move || {
        let main = app.get_webview_window("main");
        let bubble = app.get_webview_window("bubble");
        let main_was_visible = main.as_ref().map(|w| w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(false)).unwrap_or(false);
        let bubble_was_visible = bubble.as_ref().map(|w| w.is_visible().unwrap_or(false)).unwrap_or(false);

        if let Some(m) = &main {
            let _ = m.hide();
        }

        // Recording a whole screen needs no picking: start straight away on the screen under the pointer.
        if let (Some(opts), true) = (record.clone(), mode != "region") {
            std::thread::sleep(Duration::from_millis(200));
            match screen_under_pointer(&app) {
                Some(region) => video::begin(app.clone(), region, opts, main_was_visible, bubble_was_visible),
                None => fail(&app, "No screen found to record".into(), main_was_visible, bubble_was_visible),
            }
            return;
        }
        // Countdown is shown on the floating button (if it is on screen).
        for n in (1..=delay).rev() {
            let _ = app.emit_to("bubble", "countdown", n);
            std::thread::sleep(Duration::from_secs(1));
        }
        let _ = app.emit_to("bubble", "countdown", 0);
        if let Some(b) = &bubble {
            let _ = b.hide();
        }
        hide_overlays(&app);
        // Let Windows finish the hide animations before grabbing the pixels.
        std::thread::sleep(Duration::from_millis(if delay > 0 { 160 } else { 280 }));

        let shots = match grab_monitors(&app) {
            Ok(s) => s,
            Err(e) => return fail(&app, e, main_was_visible, bubble_was_visible),
        };

        match mode.as_str() {
            "all" => {
                let img = if shots.len() == 1 { shots.into_iter().next().unwrap().img } else { compose_all(&shots) };
                finish(&app, img, instant, main_was_visible, bubble_was_visible);
            }
            "full" => {
                let cur = app.cursor_position().ok();
                let idx = cur
                    .and_then(|c| {
                        shots.iter().position(|s| {
                            let (cx, cy) = (c.x as i32, c.y as i32);
                            cx >= s.x && cy >= s.y && cx < s.x + s.w as i32 && cy < s.y + s.h as i32
                        })
                    })
                    .unwrap_or(0);
                let img = shots.into_iter().nth(idx).unwrap().img;
                finish(&app, img, instant, main_was_visible, bubble_was_visible);
            }
            _ => {
                // Region / window: write the frozen screens and open the overlays.
                for s in &shots {
                    if let Err(e) = write_png(&s.img, &s.path, true) {
                        return fail(&app, e, main_was_visible, bubble_was_visible);
                    }
                }
                let windows = list_windows();
                let pos: Vec<(i32, i32)> = shots.iter().map(|s| (s.x, s.y)).collect();
                let count = shots.len();
                {
                    let st = app.state::<AppState>();
                    *st.session.lock().unwrap() = Some(Session { shots, windows, instant, main_was_visible, bubble_was_visible, record });
                }
                if let Err(e) = open_overlays(&app, count, pos) {
                    let st = app.state::<AppState>();
                    st.session.lock().unwrap().take();
                    fail(&app, e, main_was_visible, bubble_was_visible);
                }
            }
        }
    });
    Ok(())
}

#[tauri::command]
fn overlay_info(app: AppHandle, index: usize) -> Result<Option<OverlayInfo>, String> {
    let st = app.state::<AppState>();
    let guard = st.session.lock().unwrap();
    let Some(sess) = guard.as_ref() else { return Ok(None) };
    let Some(s) = sess.shots.get(index) else { return Ok(None) };
    // Windows that touch this screen, in screen-local pixels, topmost first.
    let windows = sess
        .windows
        .iter()
        .filter_map(|w| {
            let x0 = w.x.max(s.x);
            let y0 = w.y.max(s.y);
            let x1 = (w.x + w.w).min(s.x + s.w as i32);
            let y1 = (w.y + w.h).min(s.y + s.h as i32);
            if x1 - x0 < 24 || y1 - y0 < 24 {
                return None;
            }
            Some(WinRect { x: x0 - s.x, y: y0 - s.y, w: x1 - x0, h: y1 - y0, title: w.title.clone(), app: w.app.clone() })
        })
        .collect();
    Ok(Some(OverlayInfo {
        index,
        path: s.path.to_string_lossy().to_string(),
        width: s.w,
        height: s.h,
        scale: s.scale,
        windows,
        total: sess.shots.len(),
    }))
}

#[tauri::command]
fn capture_finish(app: AppHandle, index: usize, x: u32, y: u32, w: u32, h: u32) -> Result<(), String> {
    let sess = {
        let st = app.state::<AppState>();
        let taken = st.session.lock().unwrap().take();
        taken
    };
    let Some(sess) = sess else { return Err("The capture has expired".into()) };
    let Some(shot) = sess.shots.get(index) else { return Err("Unknown screen".into()) };
    let x = x.min(shot.w.saturating_sub(1));
    let y = y.min(shot.h.saturating_sub(1));
    let w = w.max(1).min(shot.w - x);
    let h = h.max(1).min(shot.h - y);
    let (instant, mv, bv) = (sess.instant, sess.main_was_visible, sess.bubble_was_visible);
    hide_overlays(&app);
    if let Some(opts) = sess.record.clone() {
        let region = video::Region { mon_x: shot.x, mon_y: shot.y, mon_w: shot.w, mon_h: shot.h, scale: shot.scale as f64, x, y, w, h };
        std::thread::spawn(move || video::begin(app, region, opts, mv, bv));
        return Ok(());
    }
    let img = image::imageops::crop_imm(&shot.img, x, y, w, h).to_image();
    std::thread::spawn(move || finish(&app, img, instant, mv, bv));
    Ok(())
}

/// The whole monitor under the mouse pointer, as a recording area.
fn screen_under_pointer(app: &AppHandle) -> Option<video::Region> {
    let monitors = xcap::Monitor::all().ok()?;
    let cur = app.cursor_position().ok();
    let pick = monitors
        .iter()
        .find(|m| {
            let (Ok(x), Ok(y), Ok(w), Ok(h)) = (m.x(), m.y(), m.width(), m.height()) else { return false };
            cur.map(|c| (c.x as i32) >= x && (c.y as i32) >= y && (c.x as i32) < x + w as i32 && (c.y as i32) < y + h as i32).unwrap_or(false)
        })
        .or_else(|| monitors.iter().find(|m| m.is_primary().unwrap_or(false)))
        .or_else(|| monitors.first())?;
    let (x, y, w, h) = (pick.x().ok()?, pick.y().ok()?, pick.width().ok()?, pick.height().ok()?);
    Some(video::Region { mon_x: x, mon_y: y, mon_w: w, mon_h: h, scale: pick.scale_factor().unwrap_or(1.0) as f64, x: 0, y: 0, w, h })
}

#[tauri::command]
fn capture_cancel(app: AppHandle) {
    let sess = {
        let st = app.state::<AppState>();
        let taken = st.session.lock().unwrap().take();
        taken
    };
    let (mv, bv) = sess.map(|s| (s.main_was_visible, s.bubble_was_visible)).unwrap_or((true, false));
    restore_after(&app, false, mv, bv);
    BUSY.store(false, Ordering::SeqCst);
}

// ------------------------------------------------------------------ library
#[tauri::command]
fn library_dir(app: AppHandle) -> Result<String, String> {
    Ok(captures_dir(&app)?.to_string_lossy().to_string())
}

#[tauri::command]
fn list_captures(app: AppHandle) -> Result<Vec<CaptureEntry>, String> {
    let dir = captures_dir(&app)?;
    let mut out = Vec::new();
    for e in fs::read_dir(&dir).map_err(|e| e.to_string())?.flatten() {
        let p = e.path();
        let name = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
        let (id, kind) = if let Some(id) = name.strip_suffix(".png") {
            (id.to_string(), "image")
        } else if let Some(id) = name.strip_suffix(".mp4") {
            (id.to_string(), "video")
        } else {
            continue;
        };
        let (width, height, duration) = if kind == "image" {
            let (w, h) = image::image_dimensions(&p).unwrap_or((0, 0));
            (w, h, 0.0)
        } else {
            let m = video::read_meta(&dir, &id);
            (m.width, m.height, m.duration)
        };
        let thumb = dir.join(format!("{id}.thumb.jpg"));
        let json = dir.join(format!("{id}.json"));
        out.push(CaptureEntry {
            path: p.to_string_lossy().to_string(),
            kind: kind.into(),
            thumb: if thumb.exists() { thumb.to_string_lossy().to_string() } else { String::new() },
            has_edits: json.exists(),
            mtime: mtime(&p).max(mtime(&json)).max(mtime(&thumb)),
            bytes: fs::metadata(&p).map(|m| m.len()).unwrap_or(0),
            id,
            width,
            height,
            duration,
        });
    }
    out.sort_by(|a, b| b.id.cmp(&a.id));
    Ok(out)
}

#[tauri::command]
fn delete_captures(app: AppHandle, ids: Vec<String>) -> Result<(), String> {
    let dir = captures_dir(&app)?;
    for id in ids {
        let id = safe_id(&id)?;
        for suffix in [".png", ".mp4", ".vmeta.json", ".thumb.jpg", ".json"] {
            let _ = fs::remove_file(dir.join(format!("{id}{suffix}")));
        }
    }
    Ok(())
}

/// The capture's PNG bytes, so the editor can load it same-origin (asset URLs taint a canvas).
#[tauri::command]
fn read_capture(app: AppHandle, id: String) -> Result<tauri::ipc::Response, String> {
    let p = captures_dir(&app)?.join(format!("{}.png", safe_id(&id)?));
    let bytes = fs::read(p).map_err(|e| e.to_string())?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
fn read_doc(app: AppHandle, id: String) -> Result<Option<String>, String> {
    let p = captures_dir(&app)?.join(format!("{}.json", safe_id(&id)?));
    if !p.exists() {
        return Ok(None);
    }
    fs::read_to_string(p).map(Some).map_err(|e| e.to_string())
}

#[tauri::command]
fn write_doc(app: AppHandle, id: String, text: Option<String>) -> Result<(), String> {
    let p = captures_dir(&app)?.join(format!("{}.json", safe_id(&id)?));
    match text {
        Some(t) => fs::write(p, t).map_err(|e| e.to_string()),
        None => {
            let _ = fs::remove_file(p);
            Ok(())
        }
    }
}

#[tauri::command]
fn write_thumb_b64(app: AppHandle, id: String, data: String) -> Result<(), String> {
    let p = captures_dir(&app)?.join(format!("{}.thumb.jpg", safe_id(&id)?));
    fs::write(p, decode_b64(&data)?).map_err(|e| e.to_string())
}

/// Replaces a capture's pixels (used by "Apply crop to the file"). Keeps the id.
#[tauri::command]
fn replace_capture_b64(app: AppHandle, id: String, data: String) -> Result<(), String> {
    let dir = captures_dir(&app)?;
    let id = safe_id(&id)?;
    let bytes = decode_b64(&data)?;
    let img = image::load_from_memory(&bytes).map_err(|e| e.to_string())?.to_rgba8();
    write_png(&img, &dir.join(format!("{id}.png")), false)?;
    write_thumb(&img, &dir.join(format!("{id}.thumb.jpg")))
}

// ------------------------------------------------------------------ export
#[tauri::command]
fn default_export_dir(app: AppHandle) -> Result<String, String> {
    Ok(pictures_dir(&app)?.to_string_lossy().to_string())
}

/// Writes an exported image. With no dir it goes to Pictures\Framegrab. Returns the full path.
#[tauri::command]
fn export_b64(app: AppHandle, dir: Option<String>, name: String, data: String) -> Result<String, String> {
    let d = match dir.filter(|d| !d.trim().is_empty()) {
        Some(d) => PathBuf::from(d),
        None => pictures_dir(&app)?,
    };
    fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    let p = unique_path(&d, &name);
    fs::write(&p, decode_b64(&data)?).map_err(|e| e.to_string())?;
    Ok(p.to_string_lossy().to_string())
}

/// Writes to an exact path (from the Save As dialog, which already asked about overwriting).
#[tauri::command]
fn write_path_b64(path: String, data: String) -> Result<String, String> {
    let p = PathBuf::from(&path);
    if let Some(parent) = p.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(&p, decode_b64(&data)?).map_err(|e| e.to_string())?;
    Ok(path)
}

/// Copies an untouched capture into the export folder (used by "Save instantly").
#[tauri::command]
fn export_original(app: AppHandle, id: String, dir: Option<String>, name: String) -> Result<String, String> {
    let src = captures_dir(&app)?.join(format!("{}.png", safe_id(&id)?));
    let d = match dir.filter(|d| !d.trim().is_empty()) {
        Some(d) => PathBuf::from(d),
        None => pictures_dir(&app)?,
    };
    fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    let p = unique_path(&d, &name);
    fs::copy(&src, &p).map_err(|e| e.to_string())?;
    Ok(p.to_string_lossy().to_string())
}

#[tauri::command]
fn copy_image_b64(data: String) -> Result<(), String> {
    let bytes = decode_b64(&data)?;
    let img = image::load_from_memory(&bytes).map_err(|e| e.to_string())?.to_rgba8();
    let (w, h) = (img.width() as usize, img.height() as usize);
    let mut cb = arboard::Clipboard::new().map_err(|e| e.to_string())?;
    cb.set_image(arboard::ImageData { width: w, height: h, bytes: std::borrow::Cow::Owned(img.into_raw()) })
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn copy_original(app: AppHandle, id: String) -> Result<(), String> {
    let p = captures_dir(&app)?.join(format!("{}.png", safe_id(&id)?));
    let img = image::open(p).map_err(|e| e.to_string())?.to_rgba8();
    let (w, h) = (img.width() as usize, img.height() as usize);
    let mut cb = arboard::Clipboard::new().map_err(|e| e.to_string())?;
    cb.set_image(arboard::ImageData { width: w, height: h, bytes: std::borrow::Cow::Owned(img.into_raw()) })
        .map_err(|e| e.to_string())
}

/// Opens Explorer with the file selected (or the folder itself).
#[tauri::command]
fn reveal(path: String) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let p = PathBuf::from(&path);
        let mut cmd = std::process::Command::new("explorer");
        if p.is_file() {
            cmd.raw_arg(format!("/select,\"{}\"", path));
        } else {
            let _ = fs::create_dir_all(&p);
            cmd.arg(&path);
        }
        cmd.spawn().map_err(|e| e.to_string())?;
    }
    #[cfg(not(windows))]
    {
        let _ = path;
    }
    Ok(())
}

// ------------------------------------------------------------------ floating button
#[tauri::command]
async fn bubble_set(app: AppHandle, show: bool, x: Option<f64>, y: Option<f64>, size: Option<f64>) -> Result<(), String> {
    let size = size.unwrap_or(64.0).clamp(40.0, 120.0);
    if let Some(b) = app.get_webview_window("bubble") {
        if show {
            let _ = b.set_size(tauri::LogicalSize::new(size, size));
            b.show().map_err(|e| e.to_string())?;
        } else {
            b.hide().map_err(|e| e.to_string())?;
        }
        return Ok(());
    }
    if !show {
        return Ok(());
    }
    let mut builder = WebviewWindowBuilder::new(&app, "bubble", WebviewUrl::App("index.html".into()))
        .title("Framegrab button")
        .decorations(false)
        .transparent(true)
        .resizable(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .shadow(false)
        .focused(false)
        .inner_size(size, size);
    // Default spot: right edge, a third of the way down the primary screen.
    let (px, py) = match (x, y) {
        (Some(x), Some(y)) => (x, y),
        _ => {
            let (mut px, mut py) = (100.0, 200.0);
            if let Ok(Some(m)) = app.primary_monitor() {
                let s = m.scale_factor();
                let sz = m.size();
                let pos = m.position();
                px = pos.x as f64 / s + sz.width as f64 / s - size - 24.0;
                py = pos.y as f64 / s + sz.height as f64 / s / 3.0;
            }
            (px, py)
        }
    };
    builder = builder.position(px, py);
    builder.build().map_err(|e| e.to_string())?;
    Ok(())
}

fn capture_menu(app: &AppHandle, with_open: bool) -> tauri::Result<Menu<tauri::Wry>> {
    let region = MenuItem::with_id(app, "region", "Capture area or window", true, None::<&str>)?;
    let full = MenuItem::with_id(app, "full", "Capture this screen", true, None::<&str>)?;
    let all = MenuItem::with_id(app, "all", "Capture all screens", true, None::<&str>)?;
    let d3 = MenuItem::with_id(app, "delay3", "Area in 3 seconds", true, None::<&str>)?;
    let d5 = MenuItem::with_id(app, "delay5", "Area in 5 seconds", true, None::<&str>)?;
    let d10 = MenuItem::with_id(app, "delay10", "Area in 10 seconds", true, None::<&str>)?;
    let rec_area = MenuItem::with_id(app, "rec-region", "Record area or window", true, None::<&str>)?;
    let rec_full = MenuItem::with_id(app, "rec-full", "Record this screen", true, None::<&str>)?;
    let rec_stop = MenuItem::with_id(app, "rec-stop", "Stop recording", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let sep3 = PredefinedMenuItem::separator(app)?;
    let bubble = MenuItem::with_id(app, "bubble", if with_open { "Show / hide floating button" } else { "Hide floating button" }, true, None::<&str>)?;
    let open = MenuItem::with_id(app, "open", "Open Framegrab", true, None::<&str>)?;
    if with_open {
        let quit = MenuItem::with_id(app, "quit", "Quit Framegrab", true, None::<&str>)?;
        Menu::with_items(app, &[&region, &full, &all, &sep1, &rec_area, &rec_full, &rec_stop, &sep2, &d3, &d5, &d10, &sep3, &bubble, &open, &quit])
    } else {
        Menu::with_items(app, &[&region, &full, &all, &sep1, &rec_area, &rec_full, &rec_stop, &sep2, &d3, &d5, &d10, &sep3, &open, &bubble])
    }
}

#[tauri::command]
async fn bubble_menu(app: AppHandle) -> Result<(), String> {
    let menu = capture_menu(&app, false).map_err(|e| e.to_string())?;
    if let Some(b) = app.get_webview_window("bubble") {
        b.popup_menu(&menu).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn handle_menu(app: &AppHandle, id: &str) {
    match id {
        "quit" => {
            QUITTING.store(true, Ordering::SeqCst);
            app.exit(0);
        }
        "open" => show_main(app),
        "rec-stop" => {
            let app = app.clone();
            std::thread::spawn(move || video::stop(&app));
        }
        other => {
            let _ = app.emit_to("main", "action", other.to_string());
        }
    }
}

// ------------------------------------------------------------------ misc
#[tauri::command]
fn set_close_to_tray(on: bool) {
    CLOSE_TO_TRAY.store(on, Ordering::SeqCst);
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    QUITTING.store(true, Ordering::SeqCst);
    app.exit(0);
}

// ------------------------------------------------------------------ run
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::default())
        .manage(video::VideoState::default())
        .on_menu_event(|app, event| handle_menu(app, event.id().as_ref()))
        .setup(|app| {
            let handle = app.handle().clone();
            let menu = capture_menu(&handle, true)?;
            let mut tray = TrayIconBuilder::with_id("framegrab")
                .tooltip("Framegrab — click to capture an area")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| handle_menu(app, event.id().as_ref()))
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        let app = tray.app_handle().clone();
                        if video::is_recording(&app) {
                            std::thread::spawn(move || video::stop(&app));
                        } else {
                            let _ = app.emit_to("main", "action", "tray");
                        }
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
                let label = window.label();
                if label == "main" && CLOSE_TO_TRAY.load(Ordering::SeqCst) && !QUITTING.load(Ordering::SeqCst) {
                    api.prevent_close();
                    let _ = window.hide();
                } else if label.starts_with("overlay") || label.starts_with("rec") || label == "bubble" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            capture_start,
            overlay_info,
            capture_finish,
            capture_cancel,
            library_dir,
            list_captures,
            delete_captures,
            read_capture,
            read_doc,
            write_doc,
            write_thumb_b64,
            replace_capture_b64,
            default_export_dir,
            export_b64,
            write_path_b64,
            export_original,
            copy_image_b64,
            copy_original,
            reveal,
            bubble_set,
            bubble_menu,
            set_close_to_tray,
            quit_app,
            video::rec_status,
            video::rec_pause,
            video::rec_resume,
            video::rec_stop,
            video::video_export,
            video::video_frame,
            video::default_video_dir
        ])
        .run(tauri::generate_context!())
        .expect("error while running Framegrab");
}
