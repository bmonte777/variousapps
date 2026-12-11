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

const ST_BASE: &str = "https://www.space-track.org";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct StReply {
    login_failed: bool,
    error: Option<String>,
    results: Vec<HttpReply>,
}

/// Space-Track session: log in (their cookie is kept only inside this call), run each query
/// on Space-Track's own API, log out. Only basicspacedata queries on space-track.org.
#[tauri::command]
async fn spacetrack(user: String, pass: String, urls: Vec<String>) -> Result<StReply, String> {
    let allowed = format!("{ST_BASE}/basicspacedata/query/");
    if urls.is_empty() || urls.len() > 4 || urls.iter().any(|u| !u.starts_with(&allowed)) {
        return Err("Only Space-Track queries are allowed".into());
    }
    let c = reqwest::Client::builder()
        .user_agent(UA)
        .cookie_store(true)
        .timeout(Duration::from_secs(90))
        .connect_timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;
    let login = c
        .post(format!("{ST_BASE}/ajaxauth/login"))
        .form(&[("identity", user.as_str()), ("password", pass.as_str())])
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let status = login.status().as_u16();
    let body = login.text().await.unwrap_or_default();
    if status == 401 || body.contains("\"Login\":\"Failed\"") || body.contains("Failed") {
        return Ok(StReply { login_failed: true, error: None, results: vec![] });
    }
    if status != 200 {
        let short: String = body.chars().take(160).collect();
        return Ok(StReply { login_failed: false, error: Some(format!("login answered {status}: {short}")), results: vec![] });
    }
    let mut results = Vec::with_capacity(urls.len());
    for u in &urls {
        match c.get(u).header("Accept", "application/json").send().await {
            Ok(r) => {
                let status = r.status().as_u16();
                let body = r.text().await.unwrap_or_default();
                results.push(HttpReply { status, body });
            }
            Err(e) => results.push(HttpReply { status: 0, body: e.to_string() }),
        }
    }
    let _ = c.get(format!("{ST_BASE}/ajaxauth/logout")).send().await;
    Ok(StReply { login_failed: false, error: None, results })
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
        .invoke_handler(tauri::generate_handler![http_get, http_post, open_url, notify, spacetrack])
        .run(tauri::generate_context!())
        .expect("error while running Launches");
}
