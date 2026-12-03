// Notebook for Windows: the same web apps as the Android version,
// in a native window using Windows' built-in WebView2 engine.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD, Engine as _};
use tauri_plugin_dialog::DialogExt;

/// Called by www/shared/native.js when a page downloads a file
/// (Export data, Save copy of page, XMP presets). Shows the Windows
/// "Save as" window and writes the file where the user chooses.
/// Returns false if the user cancels.
#[tauri::command]
async fn save_file(app: tauri::AppHandle, name: String, data: String) -> Result<bool, String> {
    let bytes = STANDARD.decode(data.as_bytes()).map_err(|e| e.to_string())?;
    let chosen = app.dialog().file().set_file_name(&name).blocking_save_file();
    match chosen {
        Some(path) => {
            let path = path.into_path().map_err(|e| e.to_string())?;
            std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
            Ok(true)
        }
        None => Ok(false),
    }
}

/// Opens an http(s) link in the default browser (Notebook links).
#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    let lower = url.to_lowercase();
    if !(lower.starts_with("http://") || lower.starts_with("https://")) {
        return Err("only http and https links can be opened".into());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", &url])
            .creation_flags(0x0800_0000) // no console window
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(not(windows))]
    {
        let _ = url;
    }
    Ok(())
}

/// Called by www/shared/share.js ("Share as PDF" on a note or a ship).
/// Writes the PDF to a temporary folder and opens the Windows Share window
/// for it (Mail, Outlook, WhatsApp, Nearby sharing...). If the Share window
/// can't open, the page falls back to the "Save as" window.
#[tauri::command]
async fn share_file(window: tauri::WebviewWindow, name: String, data: String, title: String) -> Result<bool, String> {
    let bytes = STANDARD.decode(data.as_bytes()).map_err(|e| e.to_string())?;
    let safe: String = name
        .chars()
        .map(|c| if "\\/:*?\"<>|".contains(c) || c.is_control() { '_' } else { c })
        .collect();
    let dir = std::env::temp_dir().join("Notebook share");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(if safe.trim().is_empty() { "Notebook.pdf".to_string() } else { safe });
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;

    #[cfg(windows)]
    {
        let hwnd = window.hwnd().map_err(|e| e.to_string())?.0 as isize;
        let (tx, rx) = std::sync::mpsc::channel();
        window
            .run_on_main_thread(move || {
                let r = share::show(hwnd, &path, &title).map_err(|e| e.to_string());
                let _ = tx.send(r);
            })
            .map_err(|e| e.to_string())?;
        rx.recv().map_err(|e| e.to_string())??;
        Ok(true)
    }
    #[cfg(not(windows))]
    {
        let _ = (window, title, path);
        Err("sharing is only built for Windows".into())
    }
}

/// The Windows Share window (DataTransferManager) for a desktop window.
#[cfg(windows)]
mod share {
    use std::cell::{Cell, RefCell};
    use windows::core::{factory, Interface, Ref, HSTRING};
    use windows::ApplicationModel::DataTransfer::{DataRequestedEventArgs, DataTransferManager};
    use windows::Foundation::TypedEventHandler;
    use windows::Storage::{IStorageItem, StorageFile};
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::Shell::IDataTransferManagerInterop;
    use windows_collections::IIterable;

    // Everything here runs on the window's (main) thread.
    thread_local! {
        static CURRENT: RefCell<Option<(StorageFile, String)>> = RefCell::new(None);
        static HOOKED: Cell<bool> = Cell::new(false);
    }

    pub fn show(hwnd_raw: isize, path: &std::path::Path, title: &str) -> windows::core::Result<()> {
        let hwnd = HWND(hwnd_raw as *mut core::ffi::c_void);
        let p = path.to_string_lossy().to_string();
        let file = StorageFile::GetFileFromPathAsync(&HSTRING::from(p.as_str()))?.join()?;
        CURRENT.with(|c| *c.borrow_mut() = Some((file, title.to_string())));
        let interop = factory::<DataTransferManager, IDataTransferManagerInterop>()?;
        if !HOOKED.with(|h| h.get()) {
            let dtm: DataTransferManager = unsafe { interop.GetForWindow(hwnd)? };
            dtm.DataRequested(&TypedEventHandler::new(
                |_sender: Ref<DataTransferManager>, args: Ref<DataRequestedEventArgs>| {
                    let request = args.ok()?.Request()?;
                    CURRENT.with(|c| -> windows::core::Result<()> {
                        match c.borrow().as_ref() {
                            Some((file, title)) => {
                                let data = request.Data()?;
                                data.Properties()?.SetTitle(&HSTRING::from(title.as_str()))?;
                                let item: IStorageItem = file.cast()?;
                                let items: IIterable<IStorageItem> = vec![Some(item)].into();
                                data.SetStorageItemsReadOnly(&items)?;
                            }
                            None => request.FailWithDisplayText(&HSTRING::from("Nothing to share"))?,
                        }
                        Ok(())
                    })
                },
            ))?;
            HOOKED.with(|h| h.set(true));
        }
        unsafe { interop.ShowShareUIForWindow(hwnd) }
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![save_file, open_url, share_file])
        .run(tauri::generate_context!())
        .expect("error while running Notebook");
}
