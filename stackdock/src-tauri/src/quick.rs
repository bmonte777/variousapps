//! Quick controls for the Controls panel: Wi-Fi and Bluetooth on or off, taskbar auto-hide,
//! and the power mode. Each one is changed directly, without opening Windows Settings.

use serde::Serialize;

#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickState {
    /// `None` when the PC has no such radio.
    pub wifi: Option<bool>,
    pub bluetooth: Option<bool>,
    pub taskbar_autohide: bool,
    /// "saver", "balanced", "performance" or "other".
    pub power: String,
}

#[cfg(windows)]
mod imp {
    use super::QuickState;
    use std::fmt::Display;
    use std::os::windows::process::CommandExt;
    use std::process::Command;
    use windows::core::Result as WinResult;
    use windows::Devices::Radios::{Radio, RadioAccessStatus, RadioKind, RadioState};
    use windows::Win32::Foundation::LPARAM;
    use windows::Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED};
    use windows::Win32::UI::Shell::{
        SHAppBarMessage, ABM_GETSTATE, ABM_SETSTATE, ABS_AUTOHIDE, APPBARDATA,
    };

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    const PLANS: [(&str, &str); 3] = [
        ("saver", "a1841308-3541-4fab-bc81-f71556f20b4a"),
        ("balanced", "381b4222-f694-41f0-9685-ff5bb260df2e"),
        ("performance", "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c"),
    ];

    fn es<E: Display>(e: E) -> String {
        e.to_string()
    }

    struct Ro(bool);
    impl Ro {
        fn new() -> Self {
            Ro(unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.is_ok())
        }
    }
    impl Drop for Ro {
        fn drop(&mut self) {
            if self.0 {
                unsafe { RoUninitialize() };
            }
        }
    }

    fn request_access() -> WinResult<RadioAccessStatus> {
        Radio::RequestAccessAsync()?.get()
    }

    fn find_radio(kind: RadioKind) -> WinResult<Option<Radio>> {
        let list = Radio::GetRadiosAsync()?.get()?;
        for i in 0..list.Size()? {
            let radio = list.GetAt(i)?;
            if radio.Kind()?.0 == kind.0 {
                return Ok(Some(radio));
            }
        }
        Ok(None)
    }

    fn radio_on(kind: RadioKind) -> Option<bool> {
        let _ro = Ro::new();
        let _ = request_access();
        find_radio(kind)
            .ok()
            .flatten()
            .and_then(|r| r.State().ok())
            .map(|s| s.0 == RadioState::On.0)
    }

    pub fn set_radio(kind: &str, on: bool) -> Result<(), String> {
        let want = match kind {
            "wifi" => RadioKind::WiFi,
            "bluetooth" => RadioKind::Bluetooth,
            _ => return Err("Unknown radio.".into()),
        };
        let _ro = Ro::new();
        let access = request_access().map_err(es)?;
        if access.0 != RadioAccessStatus::Allowed.0 {
            return Err("Windows did not allow StackDock to change radios.".into());
        }
        let radio = find_radio(want)
            .map_err(es)?
            .ok_or_else(|| "This PC has no such radio.".to_string())?;
        let state = if on { RadioState::On } else { RadioState::Off };
        let status = radio.SetStateAsync(state).map_err(es)?.get().map_err(es)?;
        if status.0 == RadioAccessStatus::Allowed.0 {
            Ok(())
        } else {
            Err("Windows did not change the radio.".into())
        }
    }

    fn appbar_state() -> u32 {
        let mut abd = APPBARDATA {
            cbSize: std::mem::size_of::<APPBARDATA>() as u32,
            ..Default::default()
        };
        unsafe { SHAppBarMessage(ABM_GETSTATE, &mut abd) as u32 }
    }

    pub fn taskbar_autohide() -> bool {
        appbar_state() & ABS_AUTOHIDE != 0
    }

    pub fn set_taskbar_autohide(on: bool) {
        let state = appbar_state();
        let next = if on {
            state | ABS_AUTOHIDE
        } else {
            state & !ABS_AUTOHIDE
        };
        let mut abd = APPBARDATA {
            cbSize: std::mem::size_of::<APPBARDATA>() as u32,
            lParam: LPARAM(next as isize),
            ..Default::default()
        };
        unsafe {
            SHAppBarMessage(ABM_SETSTATE, &mut abd);
        }
    }

    fn run(cmd: &str, args: &[&str]) -> Result<String, String> {
        let out = Command::new(cmd)
            .args(args)
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(es)?;
        if out.status.success() {
            Ok(String::from_utf8_lossy(&out.stdout).into_owned())
        } else {
            Err(format!("{cmd} could not complete the change."))
        }
    }

    pub fn power_plan() -> String {
        let out = run("powercfg", &["/getactivescheme"])
            .unwrap_or_default()
            .to_lowercase();
        PLANS
            .iter()
            .find(|(_, guid)| out.contains(*guid))
            .map(|(name, _)| name.to_string())
            .unwrap_or_else(|| "other".into())
    }

    pub fn set_power_plan(name: &str) -> Result<(), String> {
        let guid = PLANS
            .iter()
            .find(|(n, _)| *n == name)
            .map(|(_, g)| *g)
            .ok_or_else(|| "Unknown power mode.".to_string())?;
        run("powercfg", &["/setactive", guid]).map(|_| ())
    }

    pub fn state() -> QuickState {
        QuickState {
            wifi: radio_on(RadioKind::WiFi),
            bluetooth: radio_on(RadioKind::Bluetooth),
            taskbar_autohide: taskbar_autohide(),
            power: power_plan(),
        }
    }
}

#[cfg(windows)]
pub use imp::*;

#[cfg(not(windows))]
mod stub {
    use super::QuickState;
    pub fn state() -> QuickState {
        QuickState::default()
    }
    pub fn set_radio(_: &str, _: bool) -> Result<(), String> {
        Err("Windows only.".into())
    }
    pub fn set_taskbar_autohide(_: bool) {}
    pub fn set_power_plan(_: &str) -> Result<(), String> {
        Err("Windows only.".into())
    }
}

#[cfg(not(windows))]
pub use stub::*;
