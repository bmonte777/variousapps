//! The Controls panel: monitor brightness, volume, display mode and battery.

use serde::Serialize;

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorBrightness {
    pub id: String,
    pub name: String,
    pub min: u32,
    pub max: u32,
    pub current: u32,
    /// "ddc" for external monitors, "internal" for a laptop panel.
    pub kind: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Volume {
    pub available: bool,
    pub level: f32,
    pub muted: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Battery {
    pub present: bool,
    pub percent: u32,
    pub charging: bool,
    pub on_ac: bool,
}

#[cfg(windows)]
mod imp {
    use super::*;
    use std::os::windows::process::CommandExt;
    use std::process::Command;
    use windows::core::Result as WinResult;
    use windows::core::BOOL;
    use windows::Win32::Devices::Display::{
        DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR,
        GetPhysicalMonitorsFromHMONITOR, SetMonitorBrightness, PHYSICAL_MONITOR,
    };
    use windows::Win32::Foundation::{LPARAM, RECT};
    use windows::Win32::Graphics::Gdi::{EnumDisplayMonitors, HDC, HMONITOR};
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
    };
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    // -------------------------------------------------------------- brightness

    unsafe extern "system" fn collect_monitor(
        monitor: HMONITOR,
        _dc: HDC,
        _rect: *mut RECT,
        data: LPARAM,
    ) -> BOOL {
        let list = &mut *(data.0 as *mut Vec<HMONITOR>);
        list.push(monitor);
        BOOL(1)
    }

    fn monitors() -> Vec<HMONITOR> {
        let mut list: Vec<HMONITOR> = Vec::new();
        unsafe {
            let _ = EnumDisplayMonitors(
                None,
                None,
                Some(collect_monitor),
                LPARAM(&mut list as *mut Vec<HMONITOR> as isize),
            );
        }
        list
    }

    fn physical(monitor: HMONITOR) -> Vec<PHYSICAL_MONITOR> {
        unsafe {
            let mut count = 0u32;
            if GetNumberOfPhysicalMonitorsFromHMONITOR(monitor, &mut count).is_err() || count == 0 {
                return Vec::new();
            }
            let mut arr = vec![PHYSICAL_MONITOR::default(); count as usize];
            if GetPhysicalMonitorsFromHMONITOR(monitor, &mut arr).is_err() {
                return Vec::new();
            }
            arr
        }
    }

    fn description(pm: &PHYSICAL_MONITOR) -> String {
        let d: [u16; 128] = pm.szPhysicalMonitorDescription;
        let end = d.iter().position(|c| *c == 0).unwrap_or(d.len());
        String::from_utf16_lossy(&d[..end])
    }

    fn has_battery() -> bool {
        let mut st = SYSTEM_POWER_STATUS::default();
        unsafe {
            GetSystemPowerStatus(&mut st).is_ok() && st.BatteryFlag != 128 && st.BatteryFlag != 255
        }
    }

    fn powershell(script: &str) -> Option<String> {
        let out = Command::new("powershell")
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-WindowStyle",
                "Hidden",
                "-Command",
                script,
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .ok()?;
        if !out.status.success() {
            return None;
        }
        Some(String::from_utf8_lossy(&out.stdout).trim().to_string())
    }

    pub fn list_brightness() -> Vec<MonitorBrightness> {
        let mut out = Vec::new();
        for (mi, monitor) in monitors().into_iter().enumerate() {
            let pms = physical(monitor);
            for (pi, pm) in pms.iter().enumerate() {
                let (mut min, mut cur, mut max) = (0u32, 0u32, 0u32);
                let ok = unsafe {
                    GetMonitorBrightness(pm.hPhysicalMonitor, &mut min, &mut cur, &mut max)
                };
                if ok != 0 && max > min {
                    let mut name = description(pm);
                    if name.is_empty() {
                        name = format!("Monitor {}", mi + 1);
                    }
                    out.push(MonitorBrightness {
                        id: format!("ddc:{mi}:{pi}"),
                        name,
                        min,
                        max,
                        current: cur,
                        kind: "ddc".into(),
                    });
                }
            }
            unsafe {
                let _ = DestroyPhysicalMonitors(&pms);
            }
        }
        if has_battery() {
            let script = "(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness | Select-Object -First 1).CurrentBrightness";
            if let Some(text) = powershell(script) {
                if let Ok(v) = text.parse::<u32>() {
                    out.insert(
                        0,
                        MonitorBrightness {
                            id: "internal".into(),
                            name: "Built-in display".into(),
                            min: 0,
                            max: 100,
                            current: v.min(100),
                            kind: "internal".into(),
                        },
                    );
                }
            }
        }
        out
    }

    pub fn set_brightness(id: &str, value: u32) -> Result<(), String> {
        if id == "internal" {
            let v = value.min(100);
            let script = format!(
                "Invoke-CimMethod -InputObject (Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods | Select-Object -First 1) -MethodName WmiSetBrightness -Arguments @{{Timeout=1;Brightness={v}}} | Out-Null"
            );
            return powershell(&script)
                .map(|_| ())
                .ok_or_else(|| "could not set the built-in display".to_string());
        }
        let mut parts = id.split(':');
        let (Some("ddc"), Some(mi), Some(pi)) = (parts.next(), parts.next(), parts.next()) else {
            return Err("unknown monitor".into());
        };
        let (mi, pi): (usize, usize) = (
            mi.parse().map_err(|_| "bad monitor id")?,
            pi.parse().map_err(|_| "bad monitor id")?,
        );
        let monitor = *monitors().get(mi).ok_or("monitor not found")?;
        let pms = physical(monitor);
        let result = match pms.get(pi) {
            Some(pm) => {
                let ok = unsafe { SetMonitorBrightness(pm.hPhysicalMonitor, value) };
                if ok != 0 {
                    Ok(())
                } else {
                    Err("this monitor did not accept the change".to_string())
                }
            }
            None => Err("monitor not found".to_string()),
        };
        unsafe {
            let _ = DestroyPhysicalMonitors(&pms);
        }
        result
    }

    // ------------------------------------------------------------------ volume

    struct Com(bool);
    impl Com {
        fn new() -> Self {
            Com(unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }.is_ok())
        }
    }
    impl Drop for Com {
        fn drop(&mut self) {
            if self.0 {
                unsafe { CoUninitialize() };
            }
        }
    }

    fn endpoint() -> WinResult<IAudioEndpointVolume> {
        unsafe {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            let device = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia)?;
            device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None)
        }
    }

    pub fn get_volume() -> Volume {
        let _com = Com::new();
        let read = || -> WinResult<Volume> {
            let ep = endpoint()?;
            unsafe {
                Ok(Volume {
                    available: true,
                    level: ep.GetMasterVolumeLevelScalar()?,
                    muted: ep.GetMute()?.as_bool(),
                })
            }
        };
        read().unwrap_or(Volume {
            available: false,
            level: 0.0,
            muted: false,
        })
    }

    pub fn set_volume(level: f32) -> Result<(), String> {
        let _com = Com::new();
        let ep = endpoint().map_err(|e| e.to_string())?;
        unsafe {
            ep.SetMasterVolumeLevelScalar(level.clamp(0.0, 1.0), std::ptr::null())
                .map_err(|e| e.to_string())
        }
    }

    pub fn set_mute(muted: bool) -> Result<(), String> {
        let _com = Com::new();
        let ep = endpoint().map_err(|e| e.to_string())?;
        unsafe {
            ep.SetMute(muted, std::ptr::null())
                .map_err(|e| e.to_string())
        }
    }

    // ----------------------------------------------------------------- battery

    pub fn get_battery() -> Battery {
        let mut st = SYSTEM_POWER_STATUS::default();
        let ok = unsafe { GetSystemPowerStatus(&mut st).is_ok() };
        if !ok || st.BatteryFlag == 128 || st.BatteryFlag == 255 {
            return Battery {
                present: false,
                percent: 0,
                charging: false,
                on_ac: st.ACLineStatus == 1,
            };
        }
        Battery {
            present: true,
            percent: if st.BatteryLifePercent == 255 {
                0
            } else {
                st.BatteryLifePercent as u32
            },
            charging: st.BatteryFlag & 8 != 0,
            on_ac: st.ACLineStatus == 1,
        }
    }

    // ------------------------------------------------------------ display mode

    pub fn display_mode(mode: &str) -> Result<(), String> {
        let flag = match mode {
            "internal" => "/internal",
            "clone" => "/clone",
            "extend" => "/extend",
            "external" => "/external",
            _ => return Err("unknown display mode".into()),
        };
        let windir = std::env::var("windir").unwrap_or_else(|_| "C:\\Windows".into());
        Command::new(format!("{windir}\\System32\\DisplaySwitch.exe"))
            .arg(flag)
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map(|_| ())
            .map_err(|e| e.to_string())
    }
}

#[cfg(windows)]
pub use imp::*;

#[cfg(not(windows))]
mod stub {
    use super::*;
    pub fn list_brightness() -> Vec<MonitorBrightness> {
        Vec::new()
    }
    pub fn set_brightness(_id: &str, _value: u32) -> Result<(), String> {
        Err("Windows only".into())
    }
    pub fn get_volume() -> Volume {
        Volume {
            available: false,
            level: 0.0,
            muted: false,
        }
    }
    pub fn set_volume(_level: f32) -> Result<(), String> {
        Err("Windows only".into())
    }
    pub fn set_mute(_muted: bool) -> Result<(), String> {
        Err("Windows only".into())
    }
    pub fn get_battery() -> Battery {
        Battery {
            present: false,
            percent: 0,
            charging: false,
            on_ac: true,
        }
    }
    pub fn display_mode(_mode: &str) -> Result<(), String> {
        Err("Windows only".into())
    }
}

#[cfg(not(windows))]
pub use stub::*;
