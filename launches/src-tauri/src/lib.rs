//! Launches' Windows side. The app itself is the web code in ../www; this file only does
//! what a web page can't: requests to servers that don't allow browser pages (CORS),
//! opening links in the default browser, and Windows notifications for reentries.

use serde::Serialize;
use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;

const UA: &str = concat!("Launches/", env!("CARGO_PKG_VERSION"), " (personal app; Windows)");

#[derive(Serialize)]
struct HttpReply {
    status: u16,
    body: String,
}

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(UA)
        .timeout(Duration::from_secs(40))
        .connect_timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())
}

fn https_only(url: &str) -> Result<(), String> {
    if url.starts_with("https://") {
        Ok(())
    } else {
        Err("Only https addresses are allowed".into())
    }
}

/// GET with an optional Launch Library token.
#[tauri::command]
async fn http_get(url: String, token: Option<String>) -> Result<HttpReply, String> {
    https_only(&url)?;
    let mut req = client()?.get(&url).header("Accept", "application/json, text/html;q=0.9, */*;q=0.5");
    if let Some(t) = token.filter(|t| !t.is_empty()) {
        req = req.header("Authorization", format!("Token {t}"));
    }
    let res = req.send().await.map_err(|e| e.to_string())?;
    let status = res.status().as_u16();
    let body = res.text().await.map_err(|e| e.to_string())?;
    Ok(HttpReply { status, body })
}

/// Form POST (Space-Track login + query in one request).
#[tauri::command]
async fn http_post(url: String, body: String) -> Result<HttpReply, String> {
    https_only(&url)?;
    let res = client()?
        .post(&url)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .header("Accept", "application/json")
        .body(body)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let status = res.status().as_u16();
    let body = res.text().await.map_err(|e| e.to_string())?;
    Ok(HttpReply { status, body })
}

#[tauri::command]
fn open_url(app: AppHandle, url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("Not a web address".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
fn notify(app: AppHandle, title: String, body: String) -> Result<(), String> {
    app.notification().builder().title(title).body(body).show().map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![http_get, http_post, open_url, notify])
        .run(tauri::generate_context!())
        .expect("error while running Launches");
}
