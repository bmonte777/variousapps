//! Screen recording and video export on Windows, with the FFmpeg that ships next to the app.
//!
//! Recording: every segment (the whole recording, or the part between two pauses) is one FFmpeg
//! run grabbing the chosen area (Desktop Duplication, GDI as a fallback) into a Matroska file whose
//! timestamps are wall-clock times. Device sound and the microphone are captured here with WASAPI
//! into WAV files that also know their wall-clock start, so they can be lined up exactly when the
//! segments are joined into the final MP4.
//!
//! The control bar and the frame around the area are content-protected windows: they are visible
//! on screen but left out of the recording. The click highlights are deliberately recorded.

use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{BufRead, BufReader, BufWriter, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder};

use crate::{captures_dir, new_id, restore_after, safe_id, save_capture, unique_path, BUSY};

/// True while frames are being recorded (not during the countdown or a pause).
static REC_ACTIVE: AtomicBool = AtomicBool::new(false);

// ------------------------------------------------------------------ types
#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct RecOptions {
    pub fps: u32,
    pub max_short: u32,
    pub cursor: bool,
    pub system_audio: bool,
    pub mic: bool,
    pub clicks: bool,
    pub countdown: u32,
    pub instant: bool,
}

/// The recorded area: a rectangle (physical pixels) on one monitor.
#[derive(Clone, Copy, Debug)]
pub struct Region {
    pub mon_x: i32,
    pub mon_y: i32,
    pub mon_w: u32,
    pub mon_h: u32,
    pub scale: f64,
    pub x: u32,
    pub y: u32,
    pub w: u32,
    pub h: u32,
}

#[derive(Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct RecStatus {
    /// "idle", "countdown", "recording", "paused" or "finishing"
    pub phase: String,
    pub count: u32,
    /// Recorded time before the current segment.
    pub elapsed_ms: u64,
    /// Wall-clock start of the current segment (ms since 1970), 0 when not recording.
    pub segment_start: u64,
    pub sound: bool,
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Phase {
    Countdown,
    Recording,
    Paused,
    Finishing,
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Grabber {
    Dda(u32),
    Gdi,
}

pub struct AudioTrack {
    path: PathBuf,
    start_epoch: f64,
    frames: u64,
}

struct Segment {
    mkv: PathBuf,
    audio: Vec<AudioTrack>,
}

struct Running {
    child: Child,
    stdin: Option<ChildStdin>,
    log: Arc<Mutex<String>>,
    audio: Option<AudioRec>,
    mkv: PathBuf,
    started: Instant,
    started_epoch_ms: u64,
    index: usize,
}

struct Recorder {
    id: String,
    dir: PathBuf,
    opts: RecOptions,
    region: Region,
    phase: Phase,
    count: u32,
    segments: Vec<Segment>,
    running: Option<Running>,
    accumulated: Duration,
    main_was_visible: bool,
    bubble_was_visible: bool,
    clicks_stop: Option<Arc<AtomicBool>>,
    encoder: String,
    grabber: Grabber,
    cancelled: bool,
    retries: u32,
}

#[derive(Default)]
pub struct VideoState {
    rec: Mutex<Option<Recorder>>,
    encoder: Mutex<Option<String>>,
}

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct VideoMeta {
    pub duration: f64,
    pub width: u32,
    pub height: u32,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Captured {
    id: String,
    instant: bool,
    kind: String,
}

#[derive(Serialize, Clone)]
struct ClickEvent {
    x: i32,
    y: i32,
    right: bool,
}

// ------------------------------------------------------------------ helpers
fn epoch_secs() -> f64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs_f64()).unwrap_or(0.0)
}

fn epoch_ms() -> u64 {
    (epoch_secs() * 1000.0) as u64
}

fn even(v: u32) -> u32 {
    (v & !1).max(2)
}

fn s<T: ToString>(v: T) -> String {
    v.to_string()
}

pub fn ffmpeg_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().resource_dir().map_err(|e| e.to_string())?;
    for p in [dir.join("ffmpeg.exe"), dir.join("binaries").join("ffmpeg.exe")] {
        if p.exists() {
            return Ok(p);
        }
    }
    Err("The video tool (ffmpeg.exe) is missing. Reinstall Framegrab to fix it.".into())
}

fn ffmpeg(app: &AppHandle) -> Result<Command, String> {
    let mut c = Command::new(ffmpeg_path(app)?);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::piped());
    Ok(c)
}

fn tail(s: &str, lines: usize) -> String {
    let v: Vec<&str> = s.lines().filter(|l| !l.trim().is_empty()).collect();
    v[v.len().saturating_sub(lines)..].join("\n")
}

/// Runs FFmpeg to completion; on failure returns the last lines it printed.
fn run_ffmpeg(app: &AppHandle, args: &[String]) -> Result<(), String> {
    let out = ffmpeg(app)?.args(args).output().map_err(|e| format!("Could not start the video tool: {e}"))?;
    if out.status.success() {
        Ok(())
    } else {
        Err(tail(&String::from_utf8_lossy(&out.stderr), 4))
    }
}

pub fn videos_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .video_dir()
        .or_else(|_| app.path().home_dir().map(|h| h.join("Videos")))
        .map_err(|e| e.to_string())?;
    Ok(base.join("Framegrab"))
}

fn work_dir(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    let d = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join(name);
    fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

// ------------------------------------------------------------------ probing a file
struct Probe {
    start: f64,
    duration: f64,
    width: u32,
    height: u32,
}

fn parse_clock(t: &str) -> Option<f64> {
    let mut p = t.trim().split(':');
    let h: f64 = p.next()?.parse().ok()?;
    let m: f64 = p.next()?.parse().ok()?;
    let s: f64 = p.next()?.parse().ok()?;
    Some(h * 3600.0 + m * 60.0 + s)
}

fn probe(app: &AppHandle, path: &Path) -> Result<Probe, String> {
    let out = ffmpeg(app)?.arg("-hide_banner").arg("-i").arg(path).output().map_err(|e| e.to_string())?;
    let text = String::from_utf8_lossy(&out.stderr).to_string();
    let mut pr = Probe { start: 0.0, duration: 0.0, width: 0, height: 0 };
    for line in text.lines() {
        let l = line.trim();
        if let Some(i) = l.find("Duration: ") {
            let rest = &l[i + 10..];
            pr.duration = parse_clock(rest.split(',').next().unwrap_or("")).unwrap_or(0.0);
            if let Some(j) = rest.find("start: ") {
                pr.start = rest[j + 7..].split(',').next().unwrap_or("0").trim().parse().unwrap_or(0.0);
            }
        }
        if pr.width == 0 && l.contains("Video:") {
            for tok in l.split(|c: char| c == ' ' || c == ',') {
                if let Some((a, b)) = tok.split_once('x') {
                    let ok = (2..=5).contains(&a.len()) && (2..=5).contains(&b.len()) && a.chars().all(|c| c.is_ascii_digit()) && b.chars().all(|c| c.is_ascii_digit());
                    if ok {
                        pr.width = a.parse().unwrap_or(0);
                        pr.height = b.parse().unwrap_or(0);
                        break;
                    }
                }
            }
        }
    }
    if pr.width == 0 && pr.duration == 0.0 {
        return Err(format!("Could not read the video: {}", tail(&text, 2)));
    }
    Ok(pr)
}

// ------------------------------------------------------------------ encoders
const CANDIDATES: [&str; 5] = ["h264_nvenc", "h264_amf", "h264_qsv", "h264_mf", "libx264"];

fn encoder_args(enc: &str, kbps: u32) -> Vec<String> {
    let b = format!("{kbps}k");
    let max = format!("{}k", kbps * 3 / 2);
    let buf = format!("{}k", kbps * 2);
    let v: Vec<&str> = match enc {
        "h264_nvenc" => vec!["-c:v", "h264_nvenc", "-preset", "p4", "-rc", "vbr", "-b:v", &b, "-maxrate", &max, "-bufsize", &buf],
        "h264_amf" => vec!["-c:v", "h264_amf", "-quality", "speed", "-rc", "vbr_peak", "-b:v", &b, "-maxrate", &max],
        "h264_qsv" => vec!["-c:v", "h264_qsv", "-preset", "veryfast", "-b:v", &b, "-maxrate", &max],
        "h264_mf" => vec!["-c:v", "h264_mf", "-hw_encoding", "1", "-b:v", &b],
        _ => vec!["-c:v", "libx264", "-preset", "veryfast", "-tune", "zerolatency", "-crf", "23"],
    };
    v.into_iter().map(String::from).collect()
}

fn kbps_for(w: u32, h: u32, fps: u32) -> u32 {
    ((w as f64 * h as f64 * fps as f64 * 0.10 / 1000.0) as u32).clamp(2500, 40000)
}

/// The fastest H.264 encoder that works on this PC (graphics card first, processor last).
fn pick_encoder(app: &AppHandle) -> String {
    let st = app.state::<VideoState>();
    if let Some(e) = st.encoder.lock().unwrap().clone() {
        return e;
    }
    let cache = work_dir(app, "settings").ok().map(|d| d.join("encoder.txt"));
    if let Some(c) = &cache {
        if let Ok(e) = fs::read_to_string(c) {
            let e = e.trim().to_string();
            if CANDIDATES.contains(&e.as_str()) {
                *st.encoder.lock().unwrap() = Some(e.clone());
                return e;
            }
        }
    }
    let mut chosen = "libx264".to_string();
    for enc in CANDIDATES {
        if enc == "libx264" {
            break;
        }
        let mut args: Vec<String> = ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=black:s=1280x720:r=30", "-frames:v", "10", "-vf", "format=nv12"].iter().map(|v| s(v)).collect();
        args.extend(encoder_args(enc, 3000));
        args.extend(["-f", "null", "-"].iter().map(|v| s(v)));
        if run_ffmpeg(app, &args).is_ok() {
            chosen = enc.to_string();
            break;
        }
    }
    if let Some(c) = &cache {
        let _ = fs::write(c, &chosen);
    }
    *st.encoder.lock().unwrap() = Some(chosen.clone());
    chosen
}

fn remember_encoder(app: &AppHandle, enc: &str) {
    *app.state::<VideoState>().encoder.lock().unwrap() = Some(enc.to_string());
    if let Ok(d) = work_dir(app, "settings") {
        let _ = fs::write(d.join("encoder.txt"), enc);
    }
}

/// Desktop Duplication numbers the screens of the main graphics adapter; find ours by position.
#[cfg(windows)]
fn dxgi_output_index(mon_x: i32, mon_y: i32) -> Option<u32> {
    use windows::Win32::Graphics::Dxgi::{CreateDXGIFactory1, IDXGIFactory1};
    unsafe {
        let factory: IDXGIFactory1 = CreateDXGIFactory1().ok()?;
        let adapter = factory.EnumAdapters1(0).ok()?;
        let mut i = 0u32;
        while let Ok(out) = adapter.EnumOutputs(i) {
            if let Ok(d) = out.GetDesc() {
                if d.DesktopCoordinates.left == mon_x && d.DesktopCoordinates.top == mon_y {
                    return Some(i);
                }
            }
            i += 1;
            if i > 16 {
                break;
            }
        }
    }
    None
}

#[cfg(not(windows))]
fn dxgi_output_index(_x: i32, _y: i32) -> Option<u32> {
    None
}

fn target_size(w: u32, h: u32, max_short: u32) -> Option<(u32, u32)> {
    let short = w.min(h);
    if max_short == 0 || short <= max_short {
        return None;
    }
    let k = max_short as f64 / short as f64;
    Some((even((w as f64 * k).round() as u32), even((h as f64 * k).round() as u32)))
}

fn segment_args(r: &Recorder, mkv: &Path) -> Vec<String> {
    let reg = r.region;
    let fps = r.opts.fps.clamp(10, 60);
    let w = even(reg.w.min(reg.mon_w.saturating_sub(reg.x)));
    let h = even(reg.h.min(reg.mon_h.saturating_sub(reg.y)));
    let cursor = if r.opts.cursor { 1 } else { 0 };
    let mut a: Vec<String> = ["-hide_banner", "-loglevel", "warning", "-y", "-use_wallclock_as_timestamps", "1"].iter().map(|v| s(v)).collect();
    match r.grabber {
        Grabber::Dda(i) => {
            a.extend([s("-f"), s("lavfi"), s("-i")]);
            a.push(format!("ddagrab=output_idx={i}:framerate={fps}:draw_mouse={cursor}:video_size={w}x{h}:offset_x={}:offset_y={}", reg.x, reg.y));
        }
        Grabber::Gdi => {
            a.extend([s("-f"), s("gdigrab"), s("-framerate"), s(fps), s("-draw_mouse"), s(cursor)]);
            a.extend([s("-offset_x"), s(reg.mon_x + reg.x as i32), s("-offset_y"), s(reg.mon_y + reg.y as i32)]);
            a.extend([s("-video_size"), format!("{w}x{h}"), s("-i"), s("desktop")]);
        }
    }
    let mut vf: Vec<String> = Vec::new();
    if matches!(r.grabber, Grabber::Dda(_)) {
        vf.push(s("hwdownload"));
        vf.push(s("format=bgra"));
    }
    let (ow, oh) = match target_size(w, h, r.opts.max_short) {
        Some((tw, th)) => {
            vf.push(format!("scale={tw}:{th}:flags=bicubic"));
            (tw, th)
        }
        None => (w, h),
    };
    vf.push(s("format=nv12"));
    a.extend([s("-vf"), vf.join(",")]);
    a.extend(encoder_args(&r.encoder, kbps_for(ow, oh, fps)));
    a.extend([s("-g"), s(fps * 2), s("-fps_mode"), s("passthrough"), s("-copyts"), s("-f"), s("matroska")]);
    a.push(mkv.to_string_lossy().to_string());
    a
}

// ------------------------------------------------------------------ status
fn status_of(r: Option<&Recorder>) -> RecStatus {
    match r {
        None => RecStatus { phase: s("idle"), ..Default::default() },
        Some(r) => RecStatus {
            phase: s(match r.phase {
                Phase::Countdown => "countdown",
                Phase::Recording => "recording",
                Phase::Paused => "paused",
                Phase::Finishing => "finishing",
            }),
            count: r.count,
            elapsed_ms: r.accumulated.as_millis() as u64,
            segment_start: if r.phase == Phase::Recording { r.running.as_ref().map(|x| x.started_epoch_ms).unwrap_or(0) } else { 0 },
            sound: r.opts.system_audio || r.opts.mic,
        },
    }
}

fn emit_status(app: &AppHandle) {
    let st = app.state::<VideoState>();
    let status = status_of(st.rec.lock().unwrap().as_ref());
    let _ = app.emit("rec-state", status);
}

pub fn is_recording(app: &AppHandle) -> bool {
    app.state::<VideoState>().rec.lock().unwrap().is_some()
}

#[tauri::command]
pub fn rec_status(app: AppHandle) -> RecStatus {
    let st = app.state::<VideoState>();
    let g = st.rec.lock().unwrap();
    status_of(g.as_ref())
}

fn set_tray(app: &AppHandle, recording: bool) {
    if let Some(tray) = app.tray_by_id("framegrab") {
        if recording {
            if let Ok(img) = tauri::image::Image::from_bytes(include_bytes!("../icons/tray-rec.png")) {
                let _ = tray.set_icon(Some(img));
            }
            let _ = tray.set_tooltip(Some("Framegrab is recording. Click to stop."));
        } else {
            if let Some(icon) = app.default_window_icon() {
                let _ = tray.set_icon(Some(icon.clone()));
            }
            let _ = tray.set_tooltip(Some("Framegrab: click to capture an area"));
        }
    }
}

// ------------------------------------------------------------------ recording windows
fn rec_window(app: &AppHandle, label: &str, protected: bool, transparent: bool, click_through: bool) -> Result<tauri::WebviewWindow, String> {
    if let Some(w) = app.get_webview_window(label) {
        let _ = w.set_content_protected(protected);
        return Ok(w);
    }
    let w = WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html".into()))
        .title("Framegrab recording")
        .decorations(false)
        .transparent(transparent)
        .resizable(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .shadow(false)
        .focused(false)
        .visible(false)
        .content_protected(protected)
        .inner_size(240.0, 60.0)
        .build()
        .map_err(|e| e.to_string())?;
    if click_through {
        let _ = w.set_ignore_cursor_events(true);
    }
    Ok(w)
}

fn place(w: &tauri::WebviewWindow, x: i32, y: i32, wd: u32, ht: u32) {
    let _ = w.set_position(PhysicalPosition::new(x, y));
    let _ = w.set_size(PhysicalSize::new(wd.max(1), ht.max(1)));
    let _ = w.show();
}

fn open_rec_windows(app: &AppHandle, reg: &Region, clicks: bool) {
    let ax = reg.mon_x + reg.x as i32;
    let ay = reg.mon_y + reg.y as i32;
    // A frame just outside the area (not recorded), also used for the countdown.
    let m = (6.0 * reg.scale).round() as i32;
    if let Ok(f) = rec_window(app, "recframe", true, true, true) {
        place(&f, ax - m, ay - m, reg.w + 2 * m as u32, reg.h + 2 * m as u32);
    }
    if clicks {
        if let Ok(c) = rec_window(app, "recclicks", false, true, true) {
            place(&c, ax, ay, reg.w, reg.h);
        }
    }
    // The control bar: below the area, else above it, else inside its bottom edge (still not recorded).
    if let Ok(b) = rec_window(app, "recbar", true, true, false) {
        let bw = (330.0 * reg.scale).round() as u32;
        let bh = (56.0 * reg.scale).round() as u32;
        let gap = (10.0 * reg.scale).round() as i32;
        let mon_bottom = reg.mon_y + reg.mon_h as i32;
        let mut by = ay + reg.h as i32 + gap;
        if by + bh as i32 > mon_bottom {
            by = ay - gap - bh as i32;
            if by < reg.mon_y {
                by = ay + reg.h as i32 - bh as i32 - gap;
            }
        }
        let mut bx = ax + reg.w as i32 / 2 - bw as i32 / 2;
        bx = bx.clamp(reg.mon_x + 4, reg.mon_x + reg.mon_w as i32 - bw as i32 - 4);
        place(&b, bx, by, bw, bh);
    }
}

fn close_rec_windows(app: &AppHandle) {
    for label in ["recbar", "recframe", "recclicks"] {
        if let Some(w) = app.get_webview_window(label) {
            let _ = w.hide();
        }
    }
    if let Some(b) = app.get_webview_window("bubble") {
        let _ = b.set_content_protected(false);
    }
}

#[cfg(windows)]
fn spawn_click_watch(app: AppHandle, reg: Region, stop: Arc<AtomicBool>) {
    thread::spawn(move || {
        use windows::Win32::Foundation::POINT;
        use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON, VK_RBUTTON};
        use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;
        let (mut pl, mut pr) = (false, false);
        let ax = reg.mon_x + reg.x as i32;
        let ay = reg.mon_y + reg.y as i32;
        while !stop.load(Ordering::SeqCst) {
            let l = unsafe { GetAsyncKeyState(VK_LBUTTON.0 as i32) } as u16 & 0x8000 != 0;
            let r = unsafe { GetAsyncKeyState(VK_RBUTTON.0 as i32) } as u16 & 0x8000 != 0;
            if REC_ACTIVE.load(Ordering::SeqCst) && ((l && !pl) || (r && !pr)) {
                let mut p = POINT::default();
                if unsafe { GetCursorPos(&mut p) }.is_ok() {
                    let (x, y) = (p.x - ax, p.y - ay);
                    if x >= 0 && y >= 0 && x < reg.w as i32 && y < reg.h as i32 {
                        let _ = app.emit_to("recclicks", "rec-click", ClickEvent { x, y, right: r && !pr });
                    }
                }
            }
            pl = l;
            pr = r;
            thread::sleep(Duration::from_millis(12));
        }
    });
}

#[cfg(not(windows))]
fn spawn_click_watch(_app: AppHandle, _reg: Region, _stop: Arc<AtomicBool>) {}

// ------------------------------------------------------------------ recording flow
/// Starts a recording of `region`: countdown, then the first segment. Call from a worker thread.
pub fn begin(app: AppHandle, region: Region, opts: RecOptions, main_was_visible: bool, bubble_was_visible: bool) {
    let fail_early = |app: &AppHandle, msg: String| {
        restore_after(app, true, main_was_visible, bubble_was_visible);
        BUSY.store(false, Ordering::SeqCst);
        let _ = app.emit_to("main", "capture-error", msg);
    };
    if let Err(e) = ffmpeg_path(&app) {
        return fail_early(&app, e);
    }
    let id = new_id();
    let dir = match work_dir(&app, "recording") {
        Ok(d) => d.join(&id),
        Err(e) => return fail_early(&app, e),
    };
    if let Err(e) = fs::create_dir_all(&dir) {
        return fail_early(&app, e.to_string());
    }
    let grabber = dxgi_output_index(region.mon_x, region.mon_y).map(Grabber::Dda).unwrap_or(Grabber::Gdi);
    let countdown = opts.countdown.min(10);
    {
        let st = app.state::<VideoState>();
        *st.rec.lock().unwrap() = Some(Recorder {
            id,
            dir,
            opts: opts.clone(),
            region,
            phase: Phase::Countdown,
            count: countdown,
            segments: Vec::new(),
            running: None,
            accumulated: Duration::ZERO,
            main_was_visible,
            bubble_was_visible,
            clicks_stop: None,
            encoder: s("libx264"),
            grabber,
            cancelled: false,
            retries: 0,
        });
    }
    if let Some(b) = app.get_webview_window("bubble") {
        let _ = b.set_content_protected(true);
        if bubble_was_visible {
            let _ = b.show();
        }
    }
    open_rec_windows(&app, &region, opts.clicks);
    set_tray(&app, true);
    emit_status(&app);

    // The encoder check (first time only) runs during the countdown.
    let started = Instant::now();
    let encoder = pick_encoder(&app);
    {
        let st = app.state::<VideoState>();
        let mut g = st.rec.lock().unwrap();
        if let Some(r) = g.as_mut() {
            r.encoder = encoder;
        }
    }
    for n in (1..=countdown).rev() {
        {
            let st = app.state::<VideoState>();
            let mut g = st.rec.lock().unwrap();
            match g.as_mut() {
                Some(r) if !r.cancelled => r.count = n,
                _ => break,
            }
        }
        emit_status(&app);
        let until = Duration::from_secs((countdown - n + 1) as u64);
        while started.elapsed() < until {
            if cancelled(&app) {
                break;
            }
            thread::sleep(Duration::from_millis(50));
        }
    }
    if cancelled(&app) {
        return abandon(&app, None);
    }
    {
        let st = app.state::<VideoState>();
        let mut g = st.rec.lock().unwrap();
        if let Some(r) = g.as_mut() {
            r.count = 0;
        }
    }
    // Let the countdown number fade before the first frame.
    if let Some(f) = app.get_webview_window("recframe") {
        let _ = app.emit_to("recframe", "rec-state", RecStatus { phase: s("starting"), ..Default::default() });
        let _ = f.show();
    }
    thread::sleep(Duration::from_millis(150));
    if opts.clicks {
        let stop = Arc::new(AtomicBool::new(false));
        spawn_click_watch(app.clone(), region, stop.clone());
        let st = app.state::<VideoState>();
        let mut g = st.rec.lock().unwrap();
        if let Some(r) = g.as_mut() {
            r.clicks_stop = Some(stop);
        }
    }
    if let Err(e) = start_segment(&app) {
        abandon(&app, Some(e));
    }
}

fn cancelled(app: &AppHandle) -> bool {
    let st = app.state::<VideoState>();
    let g = st.rec.lock().unwrap();
    g.as_ref().map(|r| r.cancelled).unwrap_or(true)
}

/// Ends without a video (cancelled during the countdown, or nothing could be recorded).
fn abandon(app: &AppHandle, error: Option<String>) {
    REC_ACTIVE.store(false, Ordering::SeqCst);
    let rec = app.state::<VideoState>().rec.lock().unwrap().take();
    close_rec_windows(app);
    set_tray(app, false);
    let (mv, bv) = match rec {
        Some(mut r) => {
            if let Some(stop) = &r.clicks_stop {
                stop.store(true, Ordering::SeqCst);
            }
            if let Some(run) = r.running.take() {
                let _ = stop_running(run);
            }
            let _ = fs::remove_dir_all(&r.dir);
            (r.main_was_visible, r.bubble_was_visible)
        }
        None => (true, false),
    };
    BUSY.store(false, Ordering::SeqCst);
    restore_after(app, error.is_some(), mv, bv);
    let _ = app.emit("rec-state", RecStatus { phase: s("idle"), ..Default::default() });
    if let Some(e) = error {
        let _ = app.emit_to("main", "capture-error", e);
    }
}

fn start_segment(app: &AppHandle) -> Result<(), String> {
    let st = app.state::<VideoState>();
    let (args, mkv, opts, dir, index) = {
        let g = st.rec.lock().unwrap();
        let r = g.as_ref().ok_or("The recording has ended")?;
        let index = r.segments.len() * 10 + r.retries as usize;
        let mkv = r.dir.join(format!("seg{index}.mkv"));
        (segment_args(r, &mkv), mkv, r.opts.clone(), r.dir.clone(), index)
    };
    let audio = if opts.system_audio || opts.mic { Some(AudioRec::start(&dir, index, opts.system_audio, opts.mic)) } else { None };
    let mut child = ffmpeg(app)?
        .args(&args)
        .stdin(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Could not start recording: {e}"))?;
    let stdin = child.stdin.take();
    let log = Arc::new(Mutex::new(String::new()));
    if let Some(err) = child.stderr.take() {
        let log2 = log.clone();
        thread::spawn(move || {
            for line in BufReader::new(err).lines().map_while(Result::ok) {
                let mut l = log2.lock().unwrap();
                if l.len() > 16000 {
                    let cut = l.len() - 8000;
                    l.drain(..cut);
                }
                l.push_str(&line);
                l.push('\n');
            }
        });
    }
    {
        let mut g = st.rec.lock().unwrap();
        match g.as_mut() {
            Some(r) => {
                r.running = Some(Running { child, stdin, log, audio, mkv, started: Instant::now(), started_epoch_ms: epoch_ms(), index });
                r.phase = Phase::Recording;
            }
            None => {
                let _ = child.kill();
                return Err("The recording has ended".into());
            }
        }
    }
    REC_ACTIVE.store(true, Ordering::SeqCst);
    emit_status(app);
    let app2 = app.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(2500));
        check_early_exit(&app2, index);
    });
    Ok(())
}

/// FFmpeg quitting in the first seconds means the grabber or the encoder does not work here:
/// fall back to GDI capture, then to the processor encoder, before giving up.
fn check_early_exit(app: &AppHandle, index: usize) {
    let st = app.state::<VideoState>();
    let failure = {
        let mut g = st.rec.lock().unwrap();
        let Some(r) = g.as_mut() else { return };
        let Some(run) = r.running.as_mut() else { return };
        if run.index != index {
            return;
        }
        match run.child.try_wait() {
            Ok(Some(_)) => {
                let log = run.log.lock().unwrap().clone();
                let run = r.running.take().unwrap();
                Some((log, run))
            }
            _ => None,
        }
    };
    let Some((log, run)) = failure else { return };
    let _ = run.audio.map(|a| a.stop());
    let _ = fs::remove_file(&run.mkv);
    REC_ACTIVE.store(false, Ordering::SeqCst);
    let lower = log.to_lowercase();
    let retry = {
        let mut g = st.rec.lock().unwrap();
        let Some(r) = g.as_mut() else { return };
        r.retries += 1;
        if r.retries > 3 {
            false
        } else if matches!(r.grabber, Grabber::Dda(_)) && (lower.contains("ddagrab") || lower.contains("dxgi") || lower.contains("duplicat") || lower.contains("d3d11")) {
            r.grabber = Grabber::Gdi;
            true
        } else if r.encoder != "libx264" {
            r.encoder = s("libx264");
            remember_encoder(app, "libx264");
            true
        } else if matches!(r.grabber, Grabber::Dda(_)) {
            r.grabber = Grabber::Gdi;
            true
        } else {
            false
        }
    };
    if retry {
        if let Err(e) = start_segment(app) {
            abandon(app, Some(e));
        }
    } else {
        let msg = tail(&log, 3);
        abandon(app, Some(format!("Recording failed{}{}", if msg.is_empty() { "" } else { ": " }, msg)));
    }
}

fn stop_running(mut run: Running) -> Segment {
    if let Some(mut stdin) = run.stdin.take() {
        let _ = stdin.write_all(b"q");
        let _ = stdin.flush();
    }
    let until = Instant::now() + Duration::from_secs(8);
    loop {
        match run.child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) if Instant::now() < until => thread::sleep(Duration::from_millis(50)),
            _ => {
                let _ = run.child.kill();
                let _ = run.child.wait();
                break;
            }
        }
    }
    let audio = run.audio.map(|a| a.stop()).unwrap_or_default();
    Segment { mkv: run.mkv, audio }
}

#[tauri::command]
pub async fn rec_pause(app: AppHandle) -> Result<(), String> {
    let run = {
        let st = app.state::<VideoState>();
        let mut g = st.rec.lock().unwrap();
        let Some(r) = g.as_mut() else { return Ok(()) };
        if r.phase != Phase::Recording {
            return Ok(());
        }
        r.phase = Phase::Paused;
        let run = r.running.take();
        if let Some(run) = &run {
            r.accumulated += run.started.elapsed();
        }
        run
    };
    REC_ACTIVE.store(false, Ordering::SeqCst);
    emit_status(&app);
    if let Some(run) = run {
        let seg = tauri::async_runtime::spawn_blocking(move || stop_running(run)).await.map_err(|e| e.to_string())?;
        let st = app.state::<VideoState>();
        let mut g = st.rec.lock().unwrap();
        if let Some(r) = g.as_mut() {
            r.segments.push(seg);
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn rec_resume(app: AppHandle) -> Result<(), String> {
    {
        let st = app.state::<VideoState>();
        let g = st.rec.lock().unwrap();
        match g.as_ref() {
            Some(r) if r.phase == Phase::Paused => {}
            _ => return Ok(()),
        }
    }
    let app2 = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        if let Err(e) = start_segment(&app2) {
            abandon(&app2, Some(e));
        }
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn rec_stop(app: AppHandle) -> Result<(), String> {
    let app2 = app.clone();
    tauri::async_runtime::spawn_blocking(move || stop(&app2)).await.map_err(|e| e.to_string())
}

/// Stops (or, during the countdown, cancels) the recording and builds the video.
pub fn stop(app: &AppHandle) {
    let run = {
        let st = app.state::<VideoState>();
        let mut g = st.rec.lock().unwrap();
        let Some(r) = g.as_mut() else { return };
        match r.phase {
            Phase::Countdown => {
                r.cancelled = true;
                return;
            }
            Phase::Finishing => return,
            Phase::Recording | Phase::Paused => {
                if let Some(run) = &r.running {
                    r.accumulated += run.started.elapsed();
                }
                r.phase = Phase::Finishing;
                r.running.take()
            }
        }
    };
    REC_ACTIVE.store(false, Ordering::SeqCst);
    emit_status(app);
    close_rec_windows(app);
    if let Some(run) = run {
        let seg = stop_running(run);
        let st = app.state::<VideoState>();
        let mut g = st.rec.lock().unwrap();
        if let Some(r) = g.as_mut() {
            r.segments.push(seg);
        }
    }
    finalize(app);
}

fn finalize(app: &AppHandle) {
    let st = app.state::<VideoState>();
    let Some(mut r) = st.rec.lock().unwrap().take() else { return };
    if let Some(stop) = &r.clicks_stop {
        stop.store(true, Ordering::SeqCst);
    }
    set_tray(app, false);
    let segments = std::mem::take(&mut r.segments);
    let result = build_video(app, &r.id, &r.dir, &segments);
    let _ = fs::remove_dir_all(&r.dir);
    BUSY.store(false, Ordering::SeqCst);
    let _ = app.emit("rec-state", RecStatus { phase: s("idle"), ..Default::default() });
    match result {
        Ok(id) => {
            restore_after(app, !r.opts.instant, r.main_was_visible, r.bubble_was_visible);
            let _ = app.emit_to("main", "captured", Captured { id, instant: r.opts.instant, kind: s("video") });
        }
        Err(e) => {
            restore_after(app, true, r.main_was_visible, r.bubble_was_visible);
            let _ = app.emit_to("main", "capture-error", e);
        }
    }
}

/// Lines each segment's sound up with its picture, joins the segments and files the MP4.
fn build_video(app: &AppHandle, id: &str, dir: &Path, segments: &[Segment]) -> Result<String, String> {
    let mut parts = Vec::new();
    for (i, seg) in segments.iter().enumerate() {
        if fs::metadata(&seg.mkv).map(|m| m.len()).unwrap_or(0) < 1024 {
            continue;
        }
        let info = match probe(app, &seg.mkv) {
            Ok(p) => p,
            Err(_) => continue,
        };
        if info.duration < 0.05 {
            continue;
        }
        let out = dir.join(format!("part{i}.mkv"));
        mux_segment(app, seg, &info, &out)?;
        parts.push(out);
    }
    if parts.is_empty() {
        return Err("Nothing was recorded".into());
    }
    let caps = captures_dir(app)?;
    let tmp = caps.join(format!("{id}.mp4.part"));
    let fin = caps.join(format!("{id}.mp4"));
    let mut args: Vec<String> = vec![s("-y"), s("-hide_banner"), s("-loglevel"), s("error")];
    if parts.len() == 1 {
        args.extend([s("-i"), parts[0].to_string_lossy().to_string()]);
    } else {
        let list = dir.join("parts.txt");
        let text: String = parts
            .iter()
            .map(|p| format!("file '{}'\n", p.to_string_lossy().replace('\\', "/").replace('\'', "'\\''")))
            .collect();
        fs::write(&list, text).map_err(|e| e.to_string())?;
        args.extend([s("-f"), s("concat"), s("-safe"), s("0"), s("-i"), list.to_string_lossy().to_string()]);
    }
    args.extend([s("-c"), s("copy"), s("-movflags"), s("+faststart"), s("-f"), s("mp4"), tmp.to_string_lossy().to_string()]);
    run_ffmpeg(app, &args).map_err(|e| format!("Could not finish the video: {e}"))?;
    let _ = fs::remove_file(&fin);
    fs::rename(&tmp, &fin).map_err(|e| e.to_string())?;
    let info = probe(app, &fin)?;
    let meta = VideoMeta { duration: info.duration, width: info.width, height: info.height };
    let _ = fs::write(caps.join(format!("{id}.vmeta.json")), serde_json::to_string(&meta).unwrap_or_default());
    let t = (info.duration / 2.0).min(0.6);
    let _ = run_ffmpeg(
        app,
        &[
            s("-y"), s("-hide_banner"), s("-loglevel"), s("error"), s("-ss"), format!("{t:.2}"),
            s("-i"), fin.to_string_lossy().to_string(), s("-frames:v"), s("1"),
            s("-vf"), s("scale='min(420,iw)':-2"), s("-q:v"), s("4"),
            caps.join(format!("{id}.thumb.jpg")).to_string_lossy().to_string(),
        ],
    );
    Ok(id.to_string())
}

fn mux_segment(app: &AppHandle, seg: &Segment, info: &Probe, out: &Path) -> Result<(), String> {
    let tracks: Vec<&AudioTrack> = seg.audio.iter().filter(|t| t.frames > 0 && t.path.exists()).collect();
    let mut args: Vec<String> = vec![s("-y"), s("-hide_banner"), s("-loglevel"), s("error"), s("-i"), seg.mkv.to_string_lossy().to_string()];
    for t in &tracks {
        args.extend([s("-i"), t.path.to_string_lossy().to_string()]);
    }
    if tracks.is_empty() {
        args.extend([s("-map"), s("0:v"), s("-c:v"), s("copy")]);
    } else {
        let mut fc = String::new();
        for (k, t) in tracks.iter().enumerate() {
            let d = t.start_epoch - info.start;
            let shift = if d >= 0.0 {
                format!("adelay=delays={}:all=1", (d * 1000.0).round() as i64)
            } else {
                format!("atrim=start={:.3},asetpts=PTS-STARTPTS", -d)
            };
            fc.push_str(&format!("[{}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,{}[a{}];", k + 1, shift, k));
        }
        if tracks.len() >= 2 {
            fc.push_str("[a0][a1]amix=inputs=2:duration=longest:normalize=0[am];");
        } else {
            fc.push_str("[a0]anull[am];");
        }
        fc.push_str(&format!("[am]apad,atrim=end={:.3}[aout]", info.duration));
        args.extend([s("-filter_complex"), fc, s("-map"), s("0:v"), s("-map"), s("[aout]"), s("-c:v"), s("copy"), s("-c:a"), s("aac"), s("-b:a"), s("160k")]);
    }
    args.push(out.to_string_lossy().to_string());
    run_ffmpeg(app, &args).map_err(|e| format!("Could not join the sound: {e}"))
}

// ------------------------------------------------------------------ sound
struct WavSink {
    writer: Option<hound::WavWriter<BufWriter<fs::File>>>,
    path: PathBuf,
    ch_in: usize,
    ch_out: u16,
    rate: u32,
    t0: Option<Instant>,
    epoch0: f64,
    written: u64,
}

impl WavSink {
    fn new(path: PathBuf, channels: u16, rate: u32) -> Option<WavSink> {
        let ch_out = if channels >= 2 { 2 } else { 1 };
        let spec = hound::WavSpec { channels: ch_out, sample_rate: rate, bits_per_sample: 32, sample_format: hound::SampleFormat::Float };
        let writer = hound::WavWriter::create(&path, spec).ok()?;
        Some(WavSink { writer: Some(writer), path, ch_in: channels.max(1) as usize, ch_out, rate: rate.max(1), t0: None, epoch0: 0.0, written: 0 })
    }

    fn zeros(&mut self, frames: u64) {
        if let Some(w) = self.writer.as_mut() {
            for _ in 0..frames * self.ch_out as u64 {
                let _ = w.write_sample(0.0f32);
            }
        }
        self.written += frames;
    }

    /// Interleaved samples. Windows sends nothing while nothing plays, so gaps are filled with
    /// silence by the clock to keep the sound in step with the picture.
    fn push(&mut self, d: &[f32]) {
        let frames = d.len() / self.ch_in;
        if frames == 0 || self.writer.is_none() {
            return;
        }
        let now = Instant::now();
        if self.t0.is_none() {
            let back = Duration::from_secs_f64(frames as f64 / self.rate as f64);
            self.t0 = Some(now.checked_sub(back).unwrap_or(now));
            self.epoch0 = epoch_secs() - back.as_secs_f64();
        }
        let elapsed = now.duration_since(self.t0.unwrap()).as_secs_f64();
        let should = (elapsed * self.rate as f64) as i64;
        let gap = should - (self.written as i64 + frames as i64);
        if gap > self.rate as i64 * 15 / 100 {
            self.zeros(gap as u64);
        }
        let (ch_in, ch_out) = (self.ch_in, self.ch_out);
        if let Some(w) = self.writer.as_mut() {
            for f in 0..frames {
                let base = f * ch_in;
                let _ = w.write_sample(d[base]);
                if ch_out == 2 {
                    let _ = w.write_sample(d[base + if ch_in >= 2 { 1 } else { 0 }]);
                }
            }
        }
        self.written += frames as u64;
    }

    fn finish(&mut self) -> Option<AudioTrack> {
        if let Some(t0) = self.t0 {
            let should = (t0.elapsed().as_secs_f64() * self.rate as f64) as u64;
            if should > self.written {
                self.zeros((should - self.written).min(self.rate as u64 * 3600));
            }
        }
        let w = self.writer.take()?;
        let _ = w.finalize();
        self.t0?;
        Some(AudioTrack { path: self.path.clone(), start_epoch: self.epoch0, frames: self.written })
    }
}

struct AudioRec {
    stop: Arc<AtomicBool>,
    handle: Option<thread::JoinHandle<Vec<AudioTrack>>>,
}

impl AudioRec {
    fn start(dir: &Path, index: usize, system: bool, mic: bool) -> AudioRec {
        let stop = Arc::new(AtomicBool::new(false));
        let stop2 = stop.clone();
        let dir = dir.to_path_buf();
        let (tx, rx) = std::sync::mpsc::channel::<()>();
        let handle = thread::spawn(move || audio_thread(dir, index, system, mic, stop2, tx));
        let _ = rx.recv_timeout(Duration::from_secs(3));
        AudioRec { stop, handle: Some(handle) }
    }

    fn stop(mut self) -> Vec<AudioTrack> {
        self.stop.store(true, Ordering::SeqCst);
        self.handle.take().and_then(|h| h.join().ok()).unwrap_or_default()
    }
}

#[cfg(windows)]
fn audio_err(e: cpal::StreamError) {
    eprintln!("audio: {e}");
}

#[cfg(windows)]
fn open_stream(dev: &cpal::Device, cfg: cpal::SupportedStreamConfig, path: PathBuf) -> Option<(cpal::Stream, Arc<Mutex<WavSink>>)> {
    use cpal::traits::DeviceTrait;
    let sink = Arc::new(Mutex::new(WavSink::new(path, cfg.channels(), cfg.sample_rate().0)?));
    let config: cpal::StreamConfig = cfg.config();
    let k = sink.clone();
    let stream = match cfg.sample_format() {
        cpal::SampleFormat::F32 => dev.build_input_stream(
            &config,
            move |d: &[f32], _: &cpal::InputCallbackInfo| {
                if let Ok(mut s) = k.lock() {
                    s.push(d);
                }
            },
            audio_err,
            None,
        ),
        cpal::SampleFormat::I16 => dev.build_input_stream(
            &config,
            move |d: &[i16], _: &cpal::InputCallbackInfo| {
                let v: Vec<f32> = d.iter().map(|x| *x as f32 / 32768.0).collect();
                if let Ok(mut s) = k.lock() {
                    s.push(&v);
                }
            },
            audio_err,
            None,
        ),
        cpal::SampleFormat::I32 => dev.build_input_stream(
            &config,
            move |d: &[i32], _: &cpal::InputCallbackInfo| {
                let v: Vec<f32> = d.iter().map(|x| *x as f32 / 2_147_483_648.0).collect();
                if let Ok(mut s) = k.lock() {
                    s.push(&v);
                }
            },
            audio_err,
            None,
        ),
        cpal::SampleFormat::U16 => dev.build_input_stream(
            &config,
            move |d: &[u16], _: &cpal::InputCallbackInfo| {
                let v: Vec<f32> = d.iter().map(|x| (*x as f32 - 32768.0) / 32768.0).collect();
                if let Ok(mut s) = k.lock() {
                    s.push(&v);
                }
            },
            audio_err,
            None,
        ),
        _ => return None,
    }
    .ok()?;
    Some((stream, sink))
}

#[cfg(windows)]
fn audio_thread(dir: PathBuf, index: usize, system: bool, mic: bool, stop: Arc<AtomicBool>, ready: std::sync::mpsc::Sender<()>) -> Vec<AudioTrack> {
    use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
    let host = cpal::default_host();
    let mut streams = Vec::new();
    let mut sinks = Vec::new();
    if system {
        // An output device opened for input records what it plays (WASAPI loopback).
        if let Some(dev) = host.default_output_device() {
            if let Ok(cfg) = dev.default_output_config() {
                if let Some((st, sink)) = open_stream(&dev, cfg, dir.join(format!("sys{index}.wav"))) {
                    streams.push(st);
                    sinks.push(sink);
                }
            }
        }
    }
    if mic {
        if let Some(dev) = host.default_input_device() {
            if let Ok(cfg) = dev.default_input_config() {
                if let Some((st, sink)) = open_stream(&dev, cfg, dir.join(format!("mic{index}.wav"))) {
                    streams.push(st);
                    sinks.push(sink);
                }
            }
        }
    }
    for st in &streams {
        let _ = st.play();
    }
    let _ = ready.send(());
    while !stop.load(Ordering::SeqCst) {
        thread::sleep(Duration::from_millis(20));
    }
    drop(streams);
    sinks.iter().filter_map(|k| k.lock().ok().and_then(|mut s| s.finish())).collect()
}

#[cfg(not(windows))]
fn audio_thread(_dir: PathBuf, _index: usize, _system: bool, _mic: bool, _stop: Arc<AtomicBool>, ready: std::sync::mpsc::Sender<()>) -> Vec<AudioTrack> {
    let _ = ready.send(());
    Vec::new()
}

// ------------------------------------------------------------------ export
#[derive(Deserialize, Clone, Copy, Debug)]
pub struct CropRect {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ExportOpts {
    start: Option<f64>,
    end: Option<f64>,
    crop: Option<CropRect>,
    mute: bool,
    format: String,
    max_short: u32,
    gif_width: u32,
    gif_fps: u32,
    dir: Option<String>,
    path: Option<String>,
    name: String,
    clipboard: bool,
}

#[derive(Serialize, Clone)]
struct Progress {
    id: String,
    fraction: f64,
}

fn crop_filter(c: &CropRect, vw: u32, vh: u32) -> (String, u32, u32) {
    let x = (c.x.max(0.0) as u32).min(vw.saturating_sub(2));
    let y = (c.y.max(0.0) as u32).min(vh.saturating_sub(2));
    let w = even((c.w as u32).min(vw - x));
    let h = even((c.h as u32).min(vh - y));
    (format!("crop={w}:{h}:{x}:{y}"), w, h)
}

fn export_blocking(app: &AppHandle, id: &str, o: ExportOpts) -> Result<String, String> {
    let id = safe_id(id)?;
    let src = captures_dir(app)?.join(format!("{id}.mp4"));
    let info = probe(app, &src)?;
    let out = if o.clipboard {
        let d = work_dir(app, "clipboard")?;
        if let Ok(rd) = fs::read_dir(&d) {
            for e in rd.flatten() {
                let _ = fs::remove_file(e.path());
            }
        }
        d.join(&o.name)
    } else if let Some(p) = o.path.clone().filter(|p| !p.trim().is_empty()) {
        PathBuf::from(p)
    } else {
        let d = match o.dir.clone().filter(|d| !d.trim().is_empty()) {
            Some(d) => PathBuf::from(d),
            None => videos_dir(app)?,
        };
        fs::create_dir_all(&d).map_err(|e| e.to_string())?;
        unique_path(&d, &o.name)
    };
    if let Some(parent) = out.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let start = o.start.filter(|v| *v > 0.01);
    let end = o.end.filter(|v| *v < info.duration - 0.01);
    let clip = end.unwrap_or(info.duration) - start.unwrap_or(0.0);
    let (mut vf, mut cw, mut ch) = (Vec::<String>::new(), info.width, info.height);
    if let Some(c) = &o.crop {
        let (f, w, h) = crop_filter(c, info.width, info.height);
        if w < info.width || h < info.height {
            vf.push(f);
            cw = w;
            ch = h;
        }
    }
    let mut args: Vec<String> = vec![s("-y"), s("-hide_banner"), s("-loglevel"), s("error"), s("-nostats"), s("-progress"), s("pipe:1")];
    if let Some(a) = start {
        args.extend([s("-ss"), format!("{a:.3}")]);
    }
    if let Some(b) = end {
        args.extend([s("-to"), format!("{b:.3}")]);
    }
    args.extend([s("-i"), src.to_string_lossy().to_string()]);

    if o.format == "gif" {
        let fps = o.gif_fps.clamp(5, 30);
        let gw = o.gif_width.max(160).min(cw);
        vf.push(format!("fps={fps}"));
        vf.push(format!("scale={gw}:-2:flags=lanczos"));
        let chain = format!("{},split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle", vf.join(","));
        args.extend([s("-vf"), chain, s("-loop"), s("0"), s("-f"), s("gif")]);
    } else {
        if let Some((tw, th)) = target_size(cw, ch, o.max_short) {
            vf.push(format!("scale={tw}:{th}:flags=lanczos"));
        }
        if vf.is_empty() && start.is_none() && end.is_none() {
            // Nothing to change in the picture: copy it as it is.
            if !o.mute {
                fs::copy(&src, &out).map_err(|e| e.to_string())?;
                return finish_export(app, &out, o.clipboard);
            }
            args.extend([s("-c:v"), s("copy"), s("-an")]);
        } else {
            if !vf.is_empty() {
                args.extend([s("-vf"), vf.join(",")]);
            }
            args.extend([s("-c:v"), s("libx264"), s("-preset"), s("veryfast"), s("-crf"), s("20"), s("-pix_fmt"), s("yuv420p")]);
            if o.mute {
                args.push(s("-an"));
            } else {
                args.extend([s("-c:a"), s("aac"), s("-b:a"), s("160k")]);
            }
        }
        args.extend([s("-movflags"), s("+faststart"), s("-f"), s("mp4")]);
    }
    args.push(out.to_string_lossy().to_string());

    let mut child = ffmpeg(app)?
        .args(&args)
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Could not start the video tool: {e}"))?;
    let errlog = Arc::new(Mutex::new(String::new()));
    if let Some(mut err) = child.stderr.take() {
        let e2 = errlog.clone();
        thread::spawn(move || {
            let mut t = String::new();
            let _ = err.read_to_string(&mut t);
            *e2.lock().unwrap() = t;
        });
    }
    if let Some(stdout) = child.stdout.take() {
        let mut last = 0.0;
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            let v = line.strip_prefix("out_time_us=").or_else(|| line.strip_prefix("out_time_ms="));
            if let Some(us) = v.and_then(|v| v.trim().parse::<f64>().ok()) {
                let f = (us / 1e6 / clip.max(0.1)).clamp(0.0, 1.0);
                if f - last > 0.01 {
                    last = f;
                    let _ = app.emit_to("main", "video-progress", Progress { id: id.clone(), fraction: f });
                }
            }
        }
    }
    let status = child.wait().map_err(|e| e.to_string())?;
    if !status.success() {
        let _ = fs::remove_file(&out);
        thread::sleep(Duration::from_millis(50));
        return Err(tail(&errlog.lock().unwrap(), 3));
    }
    finish_export(app, &out, o.clipboard)
}

fn finish_export(app: &AppHandle, out: &Path, clipboard: bool) -> Result<String, String> {
    let _ = app;
    if clipboard {
        copy_file_to_clipboard(out)?;
    }
    Ok(out.to_string_lossy().to_string())
}

#[cfg(windows)]
fn copy_file_to_clipboard(p: &Path) -> Result<(), String> {
    use clipboard_win::Setter;
    let paths = [p.to_string_lossy().to_string()];
    let _open = clipboard_win::Clipboard::new_attempts(10).map_err(|e| format!("Could not open the clipboard: {e}"))?;
    clipboard_win::formats::FileList.write_clipboard(&paths[..]).map_err(|e| format!("Could not copy: {e}"))
}

#[cfg(not(windows))]
fn copy_file_to_clipboard(_p: &Path) -> Result<(), String> {
    Err("Copying files is only available on Windows".into())
}

#[tauri::command]
pub async fn video_export(app: AppHandle, id: String, opts: ExportOpts) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || export_blocking(&app, &id, opts)).await.map_err(|e| e.to_string())?
}

/// Turns the frame at `time` into a new screenshot (with the video's crop) and returns its id.
#[tauri::command]
pub async fn video_frame(app: AppHandle, id: String, time: f64, crop: Option<CropRect>) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || -> Result<String, String> {
        let id = safe_id(&id)?;
        let src = captures_dir(&app)?.join(format!("{id}.mp4"));
        let out = ffmpeg(&app)?
            .args(["-hide_banner", "-loglevel", "error", "-ss"])
            .arg(format!("{:.3}", time.max(0.0)))
            .arg("-i")
            .arg(&src)
            .args(["-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"])
            .stdout(Stdio::piped())
            .output()
            .map_err(|e| e.to_string())?;
        if out.stdout.is_empty() {
            return Err(format!("Could not take that frame: {}", tail(&String::from_utf8_lossy(&out.stderr), 2)));
        }
        let mut img = image::load_from_memory(&out.stdout).map_err(|e| e.to_string())?.to_rgba8();
        if let Some(c) = crop {
            let (_, w, h) = crop_filter(&c, img.width(), img.height());
            let x = (c.x.max(0.0) as u32).min(img.width().saturating_sub(2));
            let y = (c.y.max(0.0) as u32).min(img.height().saturating_sub(2));
            img = image::imageops::crop_imm(&img, x, y, w, h).to_image();
        }
        save_capture(&app, &img)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn default_video_dir(app: AppHandle) -> Result<String, String> {
    Ok(videos_dir(&app)?.to_string_lossy().to_string())
}

/// Reads a recording's stored size and length.
pub fn read_meta(dir: &Path, id: &str) -> VideoMeta {
    fs::read_to_string(dir.join(format!("{id}.vmeta.json")))
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default()
}
