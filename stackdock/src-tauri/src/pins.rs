//! Taskbar shortcuts for stacks. Each stack gets a shortcut file in StackDock's `shortcuts`
//! folder. It points back at StackDock with the stack's ID, so opening it opens that stack.
//! Windows 11 does not let an app pin a shortcut by itself, so the user drags the file onto the
//! taskbar once (the app shows the file in Explorer to make that easy).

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

/// The folder that holds the stack shortcuts. `icons_dir` is StackDock's `icons` folder.
pub fn shortcuts_folder(icons_dir: &Path) -> PathBuf {
    icons_dir.parent().unwrap_or(icons_dir).join("shortcuts")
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
    use super::{sanitize, shortcuts_folder, wrap_ico, ARG};
    use base64::Engine;
    use std::fmt::Display;
    use std::path::{Path, PathBuf};
    use windows::core::{Interface, HSTRING};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, IPersistFile, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{IShellLinkW, ShellLink};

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

    /// Where Windows keeps taskbar pins. Only used to tidy up files from earlier versions.
    fn old_pin_folder() -> Option<PathBuf> {
        let appdata = std::env::var("APPDATA").ok()?;
        Some(
            PathBuf::from(appdata)
                .join(r"Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar"),
        )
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

    /// Creates (or re-creates, when renamed) a stack's shortcut and returns its path. An older
    /// shortcut for the same stack, in either folder, is removed.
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

        let folder = shortcuts_folder(icons_dir);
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
        if let Err(e) = create_shortcut(
            &path,
            &exe,
            &format!("{ARG} {stack_id}"),
            &icon,
            &format!("StackDock - {name}"),
        ) {
            log(log_dir, &format!("shortcut FAILED for '{name}': {e}"));
            return Err(e);
        }
        log(
            log_dir,
            &format!("shortcut for '{name}' written: {}", path.display()),
        );
        Ok(path.to_string_lossy().into_owned())
    }

    /// Removes a stack's shortcut. Only files in StackDock's shortcut folder, or the taskbar
    /// folder used by earlier versions, can be removed.
    pub fn unpin(icons_dir: &Path, path: &str) -> Result<(), String> {
        let lower = path.to_lowercase();
        let mut allowed = vec![shortcuts_folder(icons_dir).to_string_lossy().to_lowercase()];
        if let Some(old) = old_pin_folder() {
            allowed.push(old.to_string_lossy().to_lowercase());
        }
        if !allowed.iter().any(|f| lower.starts_with(f)) {
            return Err("That is not a StackDock shortcut.".into());
        }
        let p = Path::new(path);
        if p.exists() {
            std::fs::remove_file(p).map_err(es)?;
        }
        Ok(())
    }
}

#[cfg(windows)]
pub use imp::{pin, unpin};

#[cfg(not(windows))]
pub fn pin(_: &Path, _: &str, _: &str, _: &str, _: Option<&str>) -> Result<String, String> {
    Err("Taskbar shortcuts are only available on Windows.".into())
}

#[cfg(not(windows))]
pub fn unpin(_: &Path, _: &str) -> Result<(), String> {
    Ok(())
}
