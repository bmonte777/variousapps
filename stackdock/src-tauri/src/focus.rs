//! Which app is in front, and where the mouse pointer is. Used to hide the dock behind other apps.

#[cfg(windows)]
mod imp {
    use windows::Win32::Foundation::{HWND, POINT};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetCursorPos, GetForegroundWindow, GetWindowThreadProcessId,
    };

    /// The desktop and the taskbar are not "apps": showing the dock there is expected.
    const SHELL: [&str; 4] = [
        "Progman",
        "WorkerW",
        "Shell_TrayWnd",
        "Shell_SecondaryTrayWnd",
    ];

    /// True when a window of another program is in front. StackDock's own windows, the desktop
    /// and the taskbar do not count.
    pub fn other_app_in_front() -> bool {
        unsafe {
            let hwnd: HWND = GetForegroundWindow();
            if hwnd.is_invalid() {
                return false;
            }
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid as *mut u32));
            if pid == 0 || pid == std::process::id() {
                return false;
            }
            let mut buf = [0u16; 128];
            let n = GetClassNameW(hwnd, &mut buf);
            let class = String::from_utf16_lossy(&buf[..n.max(0) as usize]);
            !SHELL.contains(&class.as_str())
        }
    }

    /// Current mouse position in screen pixels.
    pub fn cursor() -> Option<(i32, i32)> {
        let mut pt = POINT::default();
        unsafe { GetCursorPos(&mut pt) }.ok()?;
        Some((pt.x, pt.y))
    }
}

#[cfg(not(windows))]
mod imp {
    pub fn other_app_in_front() -> bool {
        false
    }

    pub fn cursor() -> Option<(i32, i32)> {
        None
    }
}

pub use imp::{cursor, other_app_in_front};
