use std::path::PathBuf;
use std::process::Command;
use tauri::ipc::Response;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

/// Runs DJI Thermal SDK's `dji_irp` on one R-JPEG and returns the temperature grid.
/// Reply bytes: width (u32 LE), height (u32 LE), then width*height float32 °C values (LE).
#[tauri::command]
fn tsdk_measure(
    exe: String,
    image: String,
    emissivity: f32,
    distance: f32,
    humidity: f32,
    reflection: f32,
) -> Result<Response, String> {
    let exe_path = PathBuf::from(&exe);
    if !exe_path.exists() {
        return Err(format!("dji_irp not found at {exe}"));
    }
    let out = std::env::temp_dir().join(format!("spanlume-irp-{}.raw", std::process::id()));
    let mut cmd = Command::new(&exe_path);
    if let Some(dir) = exe_path.parent() {
        cmd.current_dir(dir);
    }
    cmd.args([
        "-s",
        &image,
        "-a",
        "measure",
        "-o",
        out.to_string_lossy().as_ref(),
        "--measurefmt",
        "float32",
        "--emissivity",
        &format!("{:.2}", emissivity.clamp(0.10, 1.00)),
        "--distance",
        &format!("{:.1}", distance.clamp(1.0, 25.0)),
        "--humidity",
        &format!("{:.0}", humidity.clamp(20.0, 100.0)),
        "--reflection",
        &format!("{:.1}", reflection.clamp(-40.0, 500.0)),
    ]);
    #[cfg(windows)]
    cmd.creation_flags(0x0800_0000);
    let result = cmd.output().map_err(|e| format!("Could not start dji_irp: {e}"))?;
    let stdout = String::from_utf8_lossy(&result.stdout).to_string();
    let stderr = String::from_utf8_lossy(&result.stderr).to_string();
    let data = std::fs::read(&out).map_err(|_| {
        format!(
            "dji_irp produced no temperatures. {}{}",
            stdout.lines().last().unwrap_or(""),
            stderr.lines().last().unwrap_or("")
        )
    })?;
    let _ = std::fs::remove_file(&out);
    let pixels = (data.len() / 4) as u32;
    let (mut w, mut h) = (0u32, 0u32);
    for line in stdout.lines() {
        let l = line.to_lowercase();
        let num: String = l.chars().filter(|c| c.is_ascii_digit()).collect();
        if l.contains("width") && !num.is_empty() {
            w = num.parse().unwrap_or(0);
        } else if l.contains("height") && !num.is_empty() {
            h = num.parse().unwrap_or(0);
        }
    }
    if w == 0 || h == 0 || w * h != pixels {
        // fall back to the 5:4 sensor aspect (1280x1024 native, 2560x2048 UHR, 640x512 older)
        w = ((pixels as f64) * 5.0 / 4.0).sqrt().round() as u32;
        h = if w > 0 { pixels / w } else { 0 };
    }
    let mut reply = Vec::with_capacity(8 + data.len());
    reply.extend_from_slice(&w.to_le_bytes());
    reply.extend_from_slice(&h.to_le_bytes());
    reply.extend_from_slice(&data[..(w * h * 4) as usize]);
    Ok(Response::new(reply))
}

/// Checks that the configured dji_irp runs and returns its version banner.
#[tauri::command]
fn tsdk_check(exe: String) -> Result<String, String> {
    let exe_path = PathBuf::from(&exe);
    if !exe_path.exists() {
        return Err(format!("Not found: {exe}"));
    }
    let mut cmd = Command::new(&exe_path);
    if let Some(dir) = exe_path.parent() {
        cmd.current_dir(dir);
    }
    cmd.arg("-h");
    #[cfg(windows)]
    cmd.creation_flags(0x0800_0000);
    let out = cmd.output().map_err(|e| format!("Could not start: {e}"))?;
    let text = format!(
        "{}{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    );
    let first = text.lines().find(|l| !l.trim().is_empty()).unwrap_or("dji_irp answered").to_string();
    Ok(first)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![tsdk_measure, tsdk_check])
        .run(tauri::generate_context!())
        .expect("error while running Spanlume Ops");
}
