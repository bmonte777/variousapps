//! Tauri commands for the DGT LiDAR download, with a disk cache so each 1 km tile is fetched once.
use crate::dgt_core;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn cache_path(app: &AppHandle, name: &str) -> Option<PathBuf> {
    let safe: String = name.chars().map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' { c } else { '_' }).collect();
    let dir = app.path().app_cache_dir().ok()?.join("dgt-lidar");
    std::fs::create_dir_all(&dir).ok()?;
    Some(dir.join(format!("{safe}.tif")))
}

#[tauri::command]
pub async fn dgt_login(user: String, password: String) -> Result<(), String> {
    dgt_core::check_login(&user, &password).await
}

#[tauri::command]
pub async fn dgt_search(user: String, password: String, bbox: Vec<f64>, collection: String) -> Result<String, String> {
    if bbox.len() != 4 {
        return Err("bbox needs 4 numbers".into());
    }
    dgt_core::search(&user, &password, [bbox[0], bbox[1], bbox[2], bbox[3]], &collection).await
}

#[tauri::command]
pub async fn dgt_tile(app: AppHandle, user: String, password: String, url: String, name: String) -> Result<tauri::ipc::Response, String> {
    let path = cache_path(&app, &name);
    if let Some(p) = &path {
        if let Ok(b) = std::fs::read(p) {
            if b.len() > 1024 {
                return Ok(tauri::ipc::Response::new(b));
            }
        }
    }
    let bytes = dgt_core::download(&user, &password, &url).await?;
    if let Some(p) = &path {
        let _ = std::fs::write(p, &bytes);
    }
    Ok(tauri::ipc::Response::new(bytes))
}

/// Size of the tile cache in bytes, and how many tiles it holds.
#[tauri::command]
pub fn dgt_cache_info(app: AppHandle) -> (u64, u32) {
    let Some(dir) = app.path().app_cache_dir().ok().map(|d| d.join("dgt-lidar")) else { return (0, 0) };
    let mut size = 0;
    let mut n = 0;
    if let Ok(rd) = std::fs::read_dir(dir) {
        for e in rd.flatten() {
            if let Ok(m) = e.metadata() {
                size += m.len();
                n += 1;
            }
        }
    }
    (size, n)
}

#[tauri::command]
pub fn dgt_cache_clear(app: AppHandle) -> Result<(), String> {
    if let Ok(dir) = app.path().app_cache_dir() {
        let d = dir.join("dgt-lidar");
        if d.exists() {
            std::fs::remove_dir_all(d).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}
