//! Controller connection: runs the adb.exe bundled with the installer (Google platform-tools),
//! hidden — the pilot never sees a console. Falls back to an `adb` on PATH (development).
//! The planning/verification logic lives in the TypeScript engine (src/lib/engine/controller.ts).

use serde::Serialize;
use std::path::PathBuf;
use std::process::Command;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Manager};

#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Serialize)]
pub struct AdbOut {
    code: i32,
    stdout: String,
    stderr: String,
}

fn adb_path(app: &AppHandle) -> PathBuf {
    if let Ok(dir) = app.path().resource_dir() {
        let exe = if cfg!(windows) { "adb.exe" } else { "adb" };
        let p = dir.join("adb").join(exe);
        if p.exists() {
            return p;
        }
    }
    PathBuf::from("adb")
}

fn run(app: &AppHandle, args: &[String]) -> Result<std::process::Output, String> {
    let mut cmd = Command::new(adb_path(app));
    cmd.args(args);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd.output().map_err(|e| format!("could not start adb ({e})"))
}

fn temp_file(tag: &str) -> PathBuf {
    let n = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    std::env::temp_dir().join(format!("mymavic4-{tag}-{n}.kmz"))
}

pub fn decode(s: &str) -> String {
    // Minimal percent-decoding for the header values sent by the app.
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[tauri::command]
pub async fn adb_run(app: AppHandle, args: Vec<String>) -> Result<AdbOut, String> {
    let o = run(&app, &args)?;
    Ok(AdbOut {
        code: o.status.code().unwrap_or(-1),
        stdout: String::from_utf8_lossy(&o.stdout).into_owned(),
        stderr: String::from_utf8_lossy(&o.stderr).into_owned(),
    })
}

#[tauri::command]
pub async fn adb_pull_bytes(app: AppHandle, serial: String, remote: String) -> Result<Response, String> {
    let tmp = temp_file("pull");
    let args = vec!["-s".into(), serial, "pull".into(), remote.clone(), tmp.to_string_lossy().into_owned()];
    let o = run(&app, &args)?;
    if !o.status.success() {
        let _ = std::fs::remove_file(&tmp);
        return Err(format!("could not read {remote}: {}", String::from_utf8_lossy(&o.stderr).trim()));
    }
    let bytes = std::fs::read(&tmp).map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&tmp);
    Ok(Response::new(bytes))
}

#[tauri::command]
pub async fn adb_push_bytes(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected file bytes".into());
    };
    let header = |k: &str| request.headers().get(k).and_then(|v| v.to_str().ok()).map(decode);
    let serial = header("x-serial").ok_or("missing controller serial")?;
    let remote = header("x-remote").ok_or("missing destination")?;
    let tmp = temp_file("push");
    std::fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
    let args = vec!["-s".into(), serial, "push".into(), tmp.to_string_lossy().into_owned(), remote.clone()];
    let o = run(&app, &args);
    let _ = std::fs::remove_file(&tmp);
    let o = o?;
    if !o.status.success() {
        return Err(format!("could not write {remote}: {}", String::from_utf8_lossy(&o.stderr).trim()));
    }
    Ok(())
}
