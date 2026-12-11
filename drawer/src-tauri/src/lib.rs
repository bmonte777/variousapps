//! Drawer's Windows side: thin Tauri commands over `drawer-core`. The web UI calls each one as
//! `drawer_<name>` with a single argument object `a`; long jobs report on the "drawer-progress"
//! event and settle their call when they finish.

use drawer_core as core;
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_opener::OpenerExt;

type Res = Result<Value, String>;

async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

fn sink(app: &AppHandle) -> core::Sink {
    let app = app.clone();
    Arc::new(move |p: &core::Progress| {
        let _ = app.emit("drawer-progress", p);
    })
}

#[derive(Deserialize)]
struct PathArg {
    path: String,
}
#[derive(Deserialize)]
struct RenameArg {
    path: String,
    to: String,
}
#[derive(Deserialize)]
struct PathsArg {
    paths: Vec<String>,
}
#[derive(Deserialize)]
struct IdsArg {
    #[serde(default)]
    ids: Vec<String>,
}
#[derive(Deserialize)]
struct RemoveArg {
    job: String,
    paths: Vec<String>,
    trash: bool,
}
#[derive(Deserialize)]
struct Pair {
    from: String,
    to: String,
}
#[derive(Deserialize)]
struct CopyArg {
    job: String,
    items: Vec<Pair>,
    #[serde(rename = "move")]
    mv: bool,
    overwrite: bool,
}
#[derive(Deserialize)]
struct JobArg {
    job: String,
}
#[derive(Deserialize)]
struct ArcListArg {
    path: String,
    password: Option<String>,
}
#[derive(Deserialize)]
struct ArcExtractArg {
    job: String,
    path: String,
    dest: String,
    #[serde(default)]
    entries: Vec<String>,
    #[serde(default)]
    base: String,
    password: Option<String>,
    overwrite: bool,
}
#[derive(Deserialize)]
struct ArcCreateArg {
    job: String,
    paths: Vec<String>,
    dest: String,
    format: String,
    password: Option<String>,
}
#[derive(Deserialize)]
struct ThumbArg {
    path: String,
    size: u32,
}
#[derive(Deserialize)]
struct SearchArg {
    job: String,
    path: String,
    query: String,
    max: usize,
}
#[derive(Deserialize)]
struct DownloadArg {
    job: String,
    url: String,
    dest: String,
    #[serde(default)]
    size: u64,
    /// MEGA: AES-128-CTR key and starting block (hex); the bytes are decrypted on the way to disk.
    #[serde(default, rename = "aesKey")]
    aes_key: Option<String>,
    #[serde(default, rename = "aesIv")]
    aes_iv: Option<String>,
}
#[derive(Deserialize)]
struct UploadArg {
    job: String,
    url: String,
    path: String,
}
#[derive(Deserialize)]
struct ReadTextArg {
    path: String,
    max: usize,
}
#[derive(Deserialize)]
struct UrlArg {
    url: String,
}

// ------------------------------------------------------------------ browsing
#[tauri::command]
async fn drawer_status() -> Res {
    Ok(json!({ "cacheDir": std::env::temp_dir().to_string_lossy() }))
}

#[tauri::command]
async fn drawer_roots() -> Res {
    blocking(|| Ok(json!({ "roots": core::roots::roots() }))).await
}

#[tauri::command]
async fn drawer_list(a: PathArg) -> Res {
    blocking(move || Ok(json!({ "entries": core::fsops::list(&a.path)? }))).await
}

#[tauri::command]
async fn drawer_stat(a: PathArg) -> Res {
    blocking(move || Ok(json!(core::fsops::stat(&a.path)?))).await
}

#[tauri::command]
async fn drawer_mkdir(a: PathArg) -> Res {
    blocking(move || core::fsops::mkdir(&a.path).map(|_| Value::Null)).await
}

#[tauri::command]
async fn drawer_rename(a: RenameArg) -> Res {
    blocking(move || core::fsops::rename(&a.path, &a.to).map(|_| Value::Null)).await
}

#[tauri::command]
async fn drawer_exists(a: PathsArg) -> Res {
    blocking(move || Ok(json!({ "exists": core::fsops::exists(&a.paths) }))).await
}

#[tauri::command]
async fn drawer_size(a: PathsArg) -> Res {
    blocking(move || {
        let (bytes, files, dirs) = core::fsops::size_of(&a.paths);
        Ok(json!({ "bytes": bytes, "files": files, "dirs": dirs }))
    })
    .await
}

#[tauri::command]
async fn drawer_walk(a: PathArg) -> Res {
    blocking(move || {
        let (files, dirs) = core::fsops::walk(&a.path);
        let files: Vec<Value> = files.into_iter().map(|(rel, size)| json!({ "rel": rel, "size": size })).collect();
        Ok(json!({ "files": files, "dirs": dirs }))
    })
    .await
}

// ------------------------------------------------------------------ copy, delete, bin
#[tauri::command]
async fn drawer_copy(app: AppHandle, jobs: State<'_, core::Jobs>, a: CopyArg) -> Res {
    let (jobs, sink) = (jobs.inner().clone(), sink(&app));
    blocking(move || {
        let items: Vec<(String, String)> = a.items.into_iter().map(|p| (p.from, p.to)).collect();
        core::run_job(&jobs, &sink, &a.job, if a.mv { "move" } else { "copy" }, |j| core::fsops::copy_items(j, &items, a.mv, a.overwrite)).map(|_| Value::Null)
    })
    .await
}

#[tauri::command]
async fn drawer_remove(app: AppHandle, jobs: State<'_, core::Jobs>, a: RemoveArg) -> Res {
    let (jobs, sink) = (jobs.inner().clone(), sink(&app));
    blocking(move || core::run_job(&jobs, &sink, &a.job, "delete", |j| core::fsops::remove(j, &a.paths, a.trash)).map(|_| Value::Null)).await
}

#[tauri::command]
async fn drawer_cancel(jobs: State<'_, core::Jobs>, a: JobArg) -> Res {
    jobs.cancel(&a.job);
    Ok(Value::Null)
}

#[tauri::command]
async fn drawer_trash_list() -> Res {
    blocking(|| Ok(json!({ "items": core::trashops::list()? }))).await
}

#[tauri::command]
async fn drawer_trash_restore(a: IdsArg) -> Res {
    blocking(move || Ok(json!({ "restored": core::trashops::restore(&a.ids)? }))).await
}

#[tauri::command]
async fn drawer_trash_empty(a: IdsArg) -> Res {
    blocking(move || core::trashops::empty(&a.ids).map(|_| Value::Null)).await
}

// ------------------------------------------------------------------ archives
#[tauri::command]
async fn drawer_archive_list(a: ArcListArg) -> Res {
    blocking(move || {
        let (entries, encrypted) = core::archive::list(&a.path, a.password.as_deref().unwrap_or(""))?;
        Ok(json!({ "entries": entries, "encrypted": encrypted }))
    })
    .await
}

#[tauri::command]
async fn drawer_archive_extract(app: AppHandle, jobs: State<'_, core::Jobs>, a: ArcExtractArg) -> Res {
    let (jobs, sink) = (jobs.inner().clone(), sink(&app));
    blocking(move || {
        let pw = a.password.unwrap_or_default();
        core::run_job(&jobs, &sink, &a.job, "extract", |j| core::archive::extract(j, &a.path, &a.dest, &a.entries, &a.base, &pw, a.overwrite)).map(|_| Value::Null)
    })
    .await
}

#[tauri::command]
async fn drawer_archive_create(app: AppHandle, jobs: State<'_, core::Jobs>, a: ArcCreateArg) -> Res {
    let (jobs, sink) = (jobs.inner().clone(), sink(&app));
    blocking(move || {
        let pw = a.password.unwrap_or_default();
        core::run_job(&jobs, &sink, &a.job, "archive", |j| core::archive::create(j, &a.paths, &a.dest, &a.format, &pw)).map(|_| Value::Null)
    })
    .await
}

// ------------------------------------------------------------------ previews, open, search, text
#[tauri::command]
async fn drawer_thumb(a: ThumbArg) -> Res {
    blocking(move || Ok(json!({ "path": core::thumb::thumb(&a.path, a.size)? }))).await
}

#[tauri::command]
async fn drawer_open(app: AppHandle, a: PathArg) -> Res {
    app.opener().open_path(a.path, None::<&str>).map_err(|e| format!("Could not open this file: {e}"))?;
    Ok(Value::Null)
}

#[tauri::command]
async fn drawer_reveal(app: AppHandle, a: PathArg) -> Res {
    app.opener().reveal_item_in_dir(a.path).map_err(|e| format!("Could not show this in Explorer: {e}"))?;
    Ok(Value::Null)
}

#[tauri::command]
async fn drawer_search(jobs: State<'_, core::Jobs>, a: SearchArg) -> Res {
    let jobs = jobs.inner().clone();
    blocking(move || {
        let r = core::quiet_job(&jobs, &a.job, |j| core::fsops::search(j, &a.path, &a.query, a.max))?;
        Ok(match r {
            Some((entries, truncated)) => json!({ "entries": entries, "truncated": truncated }),
            None => json!({ "entries": [], "truncated": false }),
        })
    })
    .await
}

#[tauri::command]
async fn drawer_read_text(a: ReadTextArg) -> Res {
    blocking(move || {
        let (text, truncated) = core::fsops::read_text(&a.path, a.max)?;
        Ok(json!({ "text": text, "truncated": truncated }))
    })
    .await
}

// ------------------------------------------------------------------ network
#[tauri::command]
async fn drawer_http_get(a: UrlArg) -> Res {
    blocking(move || Ok(json!({ "body": core::net::http_get(&a.url)? }))).await
}

#[tauri::command]
async fn drawer_download(app: AppHandle, jobs: State<'_, core::Jobs>, a: DownloadArg) -> Res {
    let (jobs, sink) = (jobs.inner().clone(), sink(&app));
    blocking(move || core::run_job(&jobs, &sink, &a.job, "download", |j| {
            let aes = match (&a.aes_key, &a.aes_iv) {
                (Some(k), Some(iv)) if !k.is_empty() => Some((k.as_str(), iv.as_str())),
                _ => None,
            };
            core::net::download_decrypt(j, &a.url, &a.dest, a.size, aes)
        })
        .map(|_| Value::Null))
        .await
}

#[tauri::command]
async fn drawer_upload(app: AppHandle, jobs: State<'_, core::Jobs>, a: UploadArg) -> Res {
    let (jobs, sink) = (jobs.inner().clone(), sink(&app));
    blocking(move || {
        let body = core::run_job(&jobs, &sink, &a.job, "upload", |j| core::net::upload(j, &a.url, &a.path))?;
        Ok(json!({ "body": body.unwrap_or_default() }))
    })
    .await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(core::Jobs::new())
        .invoke_handler(tauri::generate_handler![
            drawer_status,
            drawer_roots,
            drawer_list,
            drawer_stat,
            drawer_mkdir,
            drawer_rename,
            drawer_exists,
            drawer_size,
            drawer_walk,
            drawer_copy,
            drawer_remove,
            drawer_cancel,
            drawer_trash_list,
            drawer_trash_restore,
            drawer_trash_empty,
            drawer_archive_list,
            drawer_archive_extract,
            drawer_archive_create,
            drawer_thumb,
            drawer_open,
            drawer_reveal,
            drawer_search,
            drawer_read_text,
            drawer_http_get,
            drawer_download,
            drawer_upload,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Drawer");
}
