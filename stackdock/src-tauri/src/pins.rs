//! Taskbar pins for stacks. A pinned stack is a shortcut in the user's taskbar pinned folder
//! (the same folder Windows uses when you pin an app). It points back at StackDock with the
//! stack's ID, so clicking it opens that stack.

use std::path::{Path, PathBuf};

/// Command-line switch that carries the stack ID.
pub const ARG: &str = "--stack";

/// A file-name-safe version of a stack name.
pub fn sanitize(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| {
            if "\\/:*?\"<>|".contains(c) || c.is_control() {
                ' '
            } else {
                c
            }
        })
        .collect();
    let joined = cleaned.split_whitespace().collect::<Vec<_>>().join(" ");
    let short: String = joined.chars().take(60).collect();
    if short.is_empty() {
        "Stack".into()
    } else {
        short
    }
}

/// Wraps a PNG in an .ico container. Windows Vista and later read PNG-compressed icons.
pub fn wrap_ico(png: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(22 + png.len());
    out.extend_from_slice(&[0, 0, 1, 0, 1, 0]); // reserved, type = icon, one image
    out.extend_from_slice(&[0, 0, 0, 0]); // width, height (0 = 256), palette, reserved
    out.extend_from_slice(&1u16.to_le_bytes()); // colour planes
    out.extend_from_slice(&32u16.to_le_bytes()); // bits per pixel
    out.extend_from_slice(&(png.len() as u32).to_le_bytes());
    out.extend_from_slice(&22u32.to_le_bytes()); // image data offset
    out.extend_from_slice(png);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_are_safe_for_file_systems() {
        assert_eq!(sanitize("  Work:  notes/2026  "), "Work notes 2026");
        assert_eq!(sanitize("???"), "Stack");
    }

    #[test]
    fn ico_header_points_at_the_png() {
        let png = [137u8, 80, 78, 71];
        let ico = wrap_ico(&png);
        assert_eq!(&ico[0..4], &[0, 0, 1, 0]);
        assert_eq!(u32::from_le_bytes([ico[14], ico[15], ico[16], ico[17]]), 4);
        assert_eq!(u32::from_le_bytes([ico[18], ico[19], ico[20], ico[21]]), 22);
        assert_eq!(&ico[22..], &png);
    }
}

#[cfg(windows)]
mod imp {
    use super::{sanitize, wrap_ico, ARG};
    use base64::Engine;
    use std::fmt::Display;
    use std::path::{Path, PathBuf};
    use windows::core::{Interface, HSTRING, PCSTR, PCWSTR, PSTR};
    use windows::Win32::Foundation::HWND;
    use windows::Win32::System::Com::IBindCtx;
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, IPersistFile, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::Common::ITEMIDLIST;
    use windows::Win32::UI::Shell::{
        IContextMenu, IShellFolder, IShellLinkW, SHBindToParent, SHParseDisplayName, ShellLink,
        CMF_NORMAL, CMINVOKECOMMANDINFO, GCS_VERBW,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CreatePopupMenu, DestroyMenu, GetMenuItemCount, GetMenuItemID, HMENU,
    };

    fn es<E: Display>(e: E) -> String {
        e.to_string()
    }

    struct Com(bool);
    impl Com {
        fn new() -> Self {
            Com(unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.is_ok())
        }
    }
    impl Drop for Com {
        fn drop(&mut self) {
            if self.0 {
                unsafe { CoUninitialize() };
            }
        }
    }

    /// Where Windows keeps taskbar pins.
    fn pin_folder() -> Result<PathBuf, String> {
        let appdata = std::env::var("APPDATA").map_err(es)?;
        Ok(PathBuf::from(appdata)
            .join(r"Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar"))
    }

    fn create_shortcut(
        path: &Path,
        target: &Path,
        args: &str,
        icon: &Path,
        description: &str,
    ) -> Result<(), String> {
        let _com = Com::new();
        unsafe {
            let link: IShellLinkW = CoCreateInstance(
                &ShellLink,
                None::<&windows::core::IUnknown>,
                CLSCTX_INPROC_SERVER,
            )
            .map_err(es)?;
            let target_str = target.to_string_lossy().into_owned();
            link.SetPath(&HSTRING::from(target_str.as_str()))
                .map_err(es)?;
            link.SetArguments(&HSTRING::from(args)).map_err(es)?;
            if let Some(dir) = target.parent() {
                let dir_str = dir.to_string_lossy().into_owned();
                link.SetWorkingDirectory(&HSTRING::from(dir_str.as_str()))
                    .map_err(es)?;
            }
            let icon_str = icon.to_string_lossy().into_owned();
            link.SetIconLocation(&HSTRING::from(icon_str.as_str()), 0)
                .map_err(es)?;
            link.SetDescription(&HSTRING::from(description))
                .map_err(es)?;
            let file: IPersistFile = link.cast().map_err(es)?;
            let path_str = path.to_string_lossy().into_owned();
            file.Save(&HSTRING::from(path_str.as_str()), true)
                .map_err(es)?;
        }
        Ok(())
    }

    /// Restarts Explorer so Windows 11 reads the taskbar pinned folder again. Refreshing the
    /// shell alone does not add or remove pins there. Pins and other taskbar items are kept;
    /// the taskbar flickers for a moment.
    fn restart_explorer() {
        use std::os::windows::process::CommandExt;
        use std::process::Command;
        const NO_WINDOW: u32 = 0x0800_0000;
        let root = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
        let _ = Command::new(format!(r"{root}\System32\taskkill.exe"))
            .args(["/F", "/IM", "explorer.exe"])
            .creation_flags(NO_WINDOW)
            .status();
        std::thread::sleep(std::time::Duration::from_millis(600));
        let _ = Command::new(format!(r"{root}\explorer.exe")).spawn();
        std::thread::sleep(std::time::Duration::from_millis(1200));
    }

    /// Appends a line to pin.log in StackDock's data folder, so pinning can be followed.
    fn log(dir: &Path, msg: &str) {
        use std::io::Write;
        if let Ok(mut f) = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(dir.join("pin.log"))
        {
            let secs = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_secs())
                .unwrap_or(0);
            let _ = writeln!(f, "[{secs}] {msg}");
        }
    }

    /// Runs one command from the shortcut's right-click menu. Returns the menu's command names.
    fn run_menu_command(
        menu: &IContextMenu,
        hmenu: HMENU,
        want: &[&str],
    ) -> Result<Vec<String>, String> {
        let mut names = Vec::new();
        let mut target: Option<u32> = None;
        unsafe {
            let count = GetMenuItemCount(Some(hmenu));
            for pos in 0..count {
                let id = GetMenuItemID(hmenu, pos);
                // Separators and submenus have no command ID.
                if id == 0 || id == u32::MAX {
                    continue;
                }
                let offset = id - 1;
                let mut buf = [0u16; 128];
                let _ = menu.GetCommandString(
                    offset as usize,
                    GCS_VERBW,
                    None,
                    PSTR(buf.as_mut_ptr() as *mut u8),
                    buf.len() as u32,
                );
                let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
                let name = String::from_utf16_lossy(&buf[..len]);
                if want.iter().any(|w| name.eq_ignore_ascii_case(w)) {
                    target = Some(offset);
                }
                names.push(name);
            }
            let offset = target.ok_or("no 'Pin to taskbar' command in the shortcut's menu")?;
            let info = CMINVOKECOMMANDINFO {
                cbSize: std::mem::size_of::<CMINVOKECOMMANDINFO>() as u32,
                lpVerb: PCSTR(offset as usize as *const u8),
                nShow: 1,
                ..Default::default()
            };
            menu.InvokeCommand(&info).map_err(es)?;
        }
        Ok(names)
    }

    /// Asks the shell for the shortcut's right-click menu and chooses "Pin to taskbar", the same
    /// as doing it by hand. The menu's command names are written to the log.
    fn pin_via_context_menu(path: &Path, log_dir: &Path) -> Result<(), String> {
        let _com = Com::new();
        let wide: Vec<u16> = path
            .to_string_lossy()
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();
        unsafe {
            let mut pidl: *mut ITEMIDLIST = std::ptr::null_mut();
            SHParseDisplayName(PCWSTR(wide.as_ptr()), None::<&IBindCtx>, &mut pidl, 0, None)
                .map_err(es)?;
            let mut child: *mut ITEMIDLIST = std::ptr::null_mut();
            let folder: IShellFolder =
                SHBindToParent(pidl, Some(&mut child as *mut _)).map_err(es)?;
            let apidl = [child as *const ITEMIDLIST];
            let menu: IContextMenu = folder
                .GetUIObjectOf(HWND::default(), &apidl, None)
                .map_err(es)?;
            let hmenu = CreatePopupMenu().map_err(es)?;
            let result = (|| -> Result<(), String> {
                menu.QueryContextMenu(hmenu, 0, 1, 0x7FFF, CMF_NORMAL)
                    .ok()
                    .map_err(es)?;
                let names = run_menu_command(&menu, hmenu, &["taskbarpin", "pintotaskbar"])?;
                log(log_dir, &format!("menu commands: {}", names.join(", ")));
                Ok(())
            })();
            let _ = DestroyMenu(hmenu);
            result
        }
    }

    /// Creates (or re-creates, when renamed) the taskbar pin for a stack and returns its path.
    pub fn pin(
        icons_dir: &Path,
        stack_id: &str,
        name: &str,
        png_b64: &str,
        old_path: Option<&str>,
    ) -> Result<String, String> {
        let png = base64::engine::general_purpose::STANDARD
            .decode(png_b64)
            .map_err(es)?;
        std::fs::create_dir_all(icons_dir).map_err(es)?;
        let icon = icons_dir.join(format!("{stack_id}.ico"));
        std::fs::write(&icon, wrap_ico(&png)).map_err(es)?;

        let folder = pin_folder()?;
        std::fs::create_dir_all(&folder).map_err(es)?;
        if let Some(old) = old_path {
            let _ = std::fs::remove_file(old);
        }
        let base = sanitize(name);
        let mut path = folder.join(format!("{base}.lnk"));
        if path.exists() {
            path = folder.join(format!("{base} ({stack_id}).lnk"));
        }

        let log_dir = icons_dir.parent().unwrap_or(icons_dir);
        let exe = std::env::current_exe().map_err(es)?;
        log(
            log_dir,
            &format!(
                "pin '{name}' id={stack_id} exe={} folder={}",
                exe.display(),
                folder.display()
            ),
        );
        if let Err(e) = create_shortcut(
            &path,
            &exe,
            &format!("{ARG} {stack_id}"),
            &icon,
            &format!("StackDock - {name}"),
        ) {
            log(log_dir, &format!("shortcut FAILED: {e}"));
            return Err(e);
        }
        log(
            log_dir,
            &format!(
                "shortcut written: {} exists={}",
                path.display(),
                path.exists()
            ),
        );
        match pin_via_context_menu(&path, log_dir) {
            Ok(()) => log(log_dir, "pinned through the shortcut's context menu"),
            Err(e) => log(log_dir, &format!("context menu pin FAILED: {e}")),
        }
        restart_explorer();
        log(
            log_dir,
            &format!("after explorer restart: exists={}", path.exists()),
        );
        Ok(path.to_string_lossy().into_owned())
    }

    /// Removes a pin. Only files inside the taskbar pinned folder can be removed.
    pub fn unpin(path: &str) -> Result<(), String> {
        let folder = pin_folder()?.to_string_lossy().to_lowercase();
        if !path.to_lowercase().starts_with(&folder) {
            return Err("That is not a taskbar pin.".into());
        }
        let p = Path::new(path);
        if p.exists() {
            std::fs::remove_file(p).map_err(es)?;
        }
        restart_explorer();
        Ok(())
    }
}

#[cfg(windows)]
pub use imp::{pin, unpin};

#[cfg(not(windows))]
pub fn pin(_: &Path, _: &str, _: &str, _: &str, _: Option<&str>) -> Result<String, String> {
    Err("Taskbar pins are only available on Windows.".into())
}

#[cfg(not(windows))]
pub fn unpin(_: &str) -> Result<(), String> {
    Ok(())
}
