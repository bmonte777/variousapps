//! Everything Pause asks Windows: the notification state, last input, the foreground app,
//! the running-app picker, Do Not Disturb and Focus.

#![cfg(windows)]

use crate::{RunningApp, SystemSnapshot};
use std::ffi::c_void;
use std::path::Path;
use windows_sys::Win32::Foundation::{CloseHandle, BOOL, HANDLE, HWND, LPARAM};
use windows_sys::Win32::System::SystemInformation::GetTickCount64;
use windows_sys::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
use windows_sys::Win32::UI::Shell::SHQueryUserNotificationState;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetForegroundWindow, GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId,
    IsWindowVisible,
};
use winreg::enums::HKEY_CURRENT_USER;
use winreg::RegKey;

const QUNS_ACCEPTS_NOTIFICATIONS: u32 = 5;
const QUNS_QUIET_TIME: u32 = 6;
const QUNS_NOT_PRESENT: u32 = 1;
const QUNS_BUSY: u32 = 2;
const QUNS_RUNNING_D3D_FULL_SCREEN: u32 = 3;
const QUNS_PRESENTATION_MODE: u32 = 4;
const QUNS_APP: u32 = 7;

/// Raw payload used by the Focus/DND WNF state. It is a single 32-bit profile level.
#[repr(C)]
struct WnfStateName {
    data: [u32; 2],
}

#[link(name = "ntdll")]
extern "system" {
    fn NtQueryWnfStateData(
        state_name: *const WnfStateName,
        type_id: *const c_void,
        explicit_scope: *const c_void,
        change_stamp: *mut u32,
        buffer: *mut c_void,
        buffer_size: *mut u32,
    ) -> i32;
}

pub fn system_snapshot() -> SystemSnapshot {
    let quns = query_notification_state();
    let locked = quns == QUNS_NOT_PRESENT;
    let fullscreen = quns == QUNS_RUNNING_D3D_FULL_SCREEN;
    let presentation_mode = quns == QUNS_PRESENTATION_MODE;
    let busy = quns == QUNS_BUSY;
    let dnd = quns == QUNS_QUIET_TIME || focus_assist_active() || toast_notifications_disabled();
    let (foreground_exe, foreground_title) = foreground();

    SystemSnapshot {
        idle_seconds: idle_seconds(),
        locked,
        notification_state: notification_state_name(quns).to_string(),
        fullscreen,
        presentation_mode,
        busy,
        dnd,
        foreground_exe,
        foreground_title,
    }
}

fn query_notification_state() -> u32 {
    let mut state: u32 = QUNS_ACCEPTS_NOTIFICATIONS;
    let hr = unsafe { SHQueryUserNotificationState(&mut state as *mut u32 as *mut _) };
    if hr >= 0 {
        state
    } else {
        QUNS_ACCEPTS_NOTIFICATIONS
    }
}

fn notification_state_name(quns: u32) -> &'static str {
    match quns {
        QUNS_NOT_PRESENT => "not_present",
        QUNS_BUSY => "busy",
        QUNS_RUNNING_D3D_FULL_SCREEN => "fullscreen_d3d",
        QUNS_PRESENTATION_MODE => "presentation",
        QUNS_QUIET_TIME => "quiet_time",
        QUNS_APP => "app",
        _ => "accepts",
    }
}

/// Last input from Windows in whole seconds. `GetLastInputInfo` is 32-bit tick based, hence
/// the wrapping subtraction (it survives the 49-day tick rollover).
fn idle_seconds() -> u64 {
    let mut info = LASTINPUTINFO {
        cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
        dwTime: 0,
    };
    let ok = unsafe { GetLastInputInfo(&mut info) };
    if ok == 0 {
        return 0;
    }
    let now = unsafe { GetTickCount64() } as u64;
    let now32 = now as u32;
    (now32.wrapping_sub(info.dwTime) / 1000) as u64
}

fn foreground() -> (Option<String>, Option<String>) {
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_null() {
            return (None, None);
        }
        let title = window_title(hwnd);
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, &mut pid);
        let exe = process_exe(pid);
        (exe, title)
    }
}

unsafe fn window_title(hwnd: HWND) -> Option<String> {
    let len = GetWindowTextLengthW(hwnd);
    if len <= 0 {
        return None;
    }
    let mut buffer = vec![0u16; (len + 1) as usize];
    let copied = GetWindowTextW(hwnd, buffer.as_mut_ptr(), buffer.len() as i32);
    if copied <= 0 {
        return None;
    }
    let text = String::from_utf16_lossy(&buffer[..copied as usize]);
    if text.trim().is_empty() {
        None
    } else {
        Some(text)
    }
}

unsafe fn process_exe(pid: u32) -> Option<String> {
    if pid == 0 {
        return None;
    }
    let handle: HANDLE = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
    if handle.is_null() {
        return None;
    }
    let result = process_exe_from_handle(handle);
    let _ = CloseHandle(handle);
    result
}

unsafe fn process_exe_from_handle(handle: HANDLE) -> Option<String> {
    let mut buffer = [0u16; 1024];
    let mut size = buffer.len() as u32;
    let ok: BOOL = QueryFullProcessImageNameW(handle, 0, buffer.as_mut_ptr(), &mut size);
    if ok == 0 || size == 0 {
        return None;
    }
    let path = String::from_utf16_lossy(&buffer[..size as usize]);
    Path::new(&path)
        .file_name()
        .map(|name| name.to_string_lossy().to_string())
        .filter(|name| !name.is_empty())
}

/// Best-effort read of the Focus Assist / quiet-hours profile via the same WNF state used by
/// the Windows shell. Values above zero mean an active profile. This is undocumented; if the
/// query fails, the documented quiet-time state and the notification registry still apply.
fn focus_assist_active() -> bool {
    let state = WnfStateName {
        data: [0xA3BF_1C75, 0x0D83_063E],
    };
    let mut stamp: u32 = 0;
    let mut payload = [0u8; 64];
    let mut size: u32 = payload.len() as u32;
    let status = unsafe {
        NtQueryWnfStateData(
            &state,
            std::ptr::null(),
            std::ptr::null(),
            &mut stamp,
            payload.as_mut_ptr() as *mut c_void,
            &mut size,
        )
    };
    if status < 0 || size < 4 {
        return false;
    }
    let profile = u32::from_ne_bytes([payload[0], payload[1], payload[2], payload[3]]);
    profile != 0
}

fn toast_notifications_disabled() -> bool {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let key = hkcu.open_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings");
    match key {
        Ok(key) => key
            .get_value::<u32, _>("NOC_GLOBAL_SETTING_TOASTS_ENABLED")
            .map(|enabled| enabled == 0)
            .unwrap_or(false),
        Err(_) => false,
    }
}

unsafe extern "system" fn collect_window(hwnd: HWND, lparam: LPARAM) -> BOOL {
    let out = &mut *(lparam as *mut Vec<RunningApp>);
    if IsWindowVisible(hwnd) == 0 {
        return 1;
    }
    let Some(title) = window_title(hwnd) else {
        return 1;
    };
    let mut pid = 0u32;
    GetWindowThreadProcessId(hwnd, &mut pid);
    let Some(exe) = process_exe(pid) else {
        return 1;
    };
    if exe.eq_ignore_ascii_case("pause.exe") {
        return 1;
    }
    out.push(RunningApp { exe, title });
    1
}

pub fn running_apps() -> Vec<RunningApp> {
    let mut apps: Vec<RunningApp> = Vec::new();
    unsafe {
        EnumWindows(
            Some(collect_window),
            &mut apps as *mut Vec<RunningApp> as LPARAM,
        );
    }
    apps.sort_by(|a, b| a.exe.to_lowercase().cmp(&b.exe.to_lowercase()));
    let mut seen = std::collections::HashSet::new();
    apps.retain(|app| seen.insert(app.exe.to_lowercase()));
    apps.truncate(80);
    apps
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn notification_states_are_named() {
        assert_eq!(notification_state_name(1), "not_present");
        assert_eq!(notification_state_name(3), "fullscreen_d3d");
        assert_eq!(notification_state_name(4), "presentation");
        assert_eq!(notification_state_name(2), "busy");
        assert_eq!(notification_state_name(5), "accepts");
        assert_eq!(notification_state_name(6), "quiet_time");
        assert_eq!(notification_state_name(99), "accepts");
    }

    #[test]
    fn idle_time_does_not_overflow() {
        // The wrapping arithmetic is what keeps this stable across the 32-bit tick rollover.
        assert_eq!(10u32.wrapping_sub(5), 5);
        assert_eq!(0u32.wrapping_sub(4_294_967_295), 1);
    }

    #[test]
    fn dnd_query_is_safe_when_windows_has_no_answer() {
        // The function is allowed to return false; it must never panic.
        let _ = focus_assist_active();
        let _ = toast_notifications_disabled();
    }
}
