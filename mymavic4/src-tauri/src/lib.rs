mod adb;
mod dgt;
mod dgt_core;
mod mtp;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![adb::adb_run, adb::adb_pull_bytes, adb::adb_push_bytes, mtp::mtp_list, mtp::mtp_read, mtp::mtp_write, dgt::dgt_login, dgt::dgt_search, dgt::dgt_tile, dgt::dgt_cache_info, dgt::dgt_cache_clear])
        .run(tauri::generate_context!())
        .expect("error while running MyMavic4");
}
