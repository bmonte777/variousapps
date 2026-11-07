//! The connection report: everything needed to tell why a device won't connect on one PC —
//! Windows version, Tandem's engine files, which adb programs are running (another program's
//! adb is the usual culprit), how Windows sees the USB device and its driver, the devices adb
//! reports, a few checks on each device, and the latest log lines.

use crate::{adb, files, log};
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::time::Duration;

fn hidden(program: &str) -> Command {
    #[allow(unused_mut)]
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    cmd
}

/// Run a program with a time limit and return its output (or why it failed).
fn run(program: &str, args: &[&str], limit: Duration) -> String {
    let child = hidden(program).args(args).spawn();
    let mut child = match child {
        Ok(c) => c,
        Err(e) => return format!("(couldn't run {program}: {e})"),
    };
    let start = std::time::Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) if start.elapsed() > limit => {
                let _ = child.kill();
                return format!("(timed out after {} s)", limit.as_secs());
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(50)),
            Err(e) => return format!("({e})"),
        }
    }
    match child.wait_with_output() {
        Ok(o) => {
            let mut t = String::from_utf8_lossy(&o.stdout).replace("\r\n", "\n");
            let e = String::from_utf8_lossy(&o.stderr);
            if !e.trim().is_empty() {
                t.push_str(&format!("\n(stderr) {}", e.trim()));
            }
            t.trim().to_string()
        }
        Err(e) => format!("({e})"),
    }
}

fn powershell(script: &str) -> String {
    run(
        "powershell.exe",
        &["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
        Duration::from_secs(20),
    )
}

/// adb.exe programs running on this PC: (pid, path).
pub fn adb_processes() -> Vec<(String, String)> {
    if !cfg!(windows) {
        return Vec::new();
    }
    let out = powershell(
        "Get-CimInstance Win32_Process -Filter \"Name='adb.exe'\" | ForEach-Object { \"$($_.ProcessId)|$($_.ExecutablePath)\" }",
    );
    out.lines()
        .filter_map(|l| l.split_once('|'))
        .map(|(a, b)| (a.trim().to_string(), b.trim().to_string()))
        .filter(|(pid, _)| pid.chars().all(|c| c.is_ascii_digit()) && !pid.is_empty())
        .collect()
}

fn same_path(a: &str, b: &PathBuf) -> bool {
    let norm = |s: &str| s.replace('/', "\\").trim_start_matches("\\\\?\\").to_lowercase();
    norm(a) == norm(&b.to_string_lossy())
}

/// adb programs that don't belong to Tandem.
pub fn foreign_adb() -> Vec<String> {
    let Some(ours) = adb::adb_path() else { return Vec::new() };
    adb_processes()
        .into_iter()
        .filter(|(_, path)| !path.is_empty() && !same_path(path, ours))
        .map(|(_, p)| p)
        .collect()
}

fn file_line(p: &PathBuf) -> String {
    match std::fs::metadata(p) {
        Ok(m) => format!("{}  ({} bytes)", p.display(), m.len()),
        Err(_) => format!("{}  MISSING", p.display()),
    }
}

pub fn report(app_version: &str, server_jar: Option<&PathBuf>) -> String {
    let mut r = String::new();
    let mut section = |title: &str, body: String| {
        r.push_str(&format!("\n=== {title} ===\n{}\n", body.trim_end()));
    };

    section(
        "Tandem",
        format!(
            "Tandem {app_version} · scrcpy server {}\nReport time (UTC): {}\nWindows: {}",
            crate::mirror::scrcpy_version(),
            log::timestamp(),
            if cfg!(windows) { run("cmd.exe", &["/c", "ver"], Duration::from_secs(5)) } else { std::env::consts::OS.to_string() }
        ),
    );

    let mut engine = String::new();
    if let Some(adb_exe) = adb::adb_path() {
        engine.push_str(&file_line(adb_exe));
        engine.push('\n');
        if let Some(dir) = adb_exe.parent() {
            for f in ["AdbWinApi.dll", "AdbWinUsbApi.dll"] {
                engine.push_str(&file_line(&dir.join(f)));
                engine.push('\n');
            }
        }
        engine.push_str(&format!("adb version: {}\n", run(&adb_exe.to_string_lossy(), &["version"], Duration::from_secs(10)).lines().take(2).collect::<Vec<_>>().join(" · ")));
    }
    if let Some(jar) = server_jar {
        engine.push_str(&file_line(jar));
    }
    section("Engine files", engine);

    let server = match adb::host_query("host:version") {
        Ok(v) => format!("adb server on 127.0.0.1:{} answers, protocol version {}", adb::ADB_PORT, u32::from_str_radix(v.trim(), 16).unwrap_or(0)),
        Err(e) => format!("adb server on 127.0.0.1:{} NOT reachable: {e}", adb::ADB_PORT),
    };
    let procs = adb_processes();
    let mut p = server + "\n";
    if procs.is_empty() {
        p.push_str("adb.exe processes: none found\n");
    }
    for (pid, path) in &procs {
        let mine = adb::adb_path().map(|o| same_path(path, o)).unwrap_or(false);
        p.push_str(&format!("adb.exe pid {pid}: {path}{}\n", if mine { "  (Tandem's)" } else { "  <-- ANOTHER PROGRAM'S adb" }));
    }
    section("USB link (adb)", p);

    if cfg!(windows) {
        section(
            "Windows USB devices (Android / ADB / phones)",
            powershell(
                "Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -match 'VID_(2717|18D1|04E8|22B8|0BB4|12D1|2A70|05C6|1949|0E8D|19D2|2B4C|2D95|17EF)' -or $_.FriendlyName -match 'ADB|Android|Xiaomi|Redmi|POCO|MTP|Composite ADB|Pad' } | Sort-Object InstanceId | ForEach-Object { \"$($_.Status) | $($_.Class) | $($_.FriendlyName) | $($_.InstanceId)\" }",
            ),
        );
    }

    if cfg!(windows) {
        section(
            "Windows USB problems (devices with errors, incl. Unknown USB Device)",
            powershell(
                r#"$p = Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.Status -ne 'OK' -or $_.FriendlyName -match 'Unknown USB|Descriptor|Enumeration' }; if (-not $p) { 'none' } else { $p | ForEach-Object { $code = (Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName DEVPKEY_Device_ProblemCode -ErrorAction SilentlyContinue).Data; "$($_.Status) | problem $code | $($_.Class) | $($_.FriendlyName) | $($_.InstanceId)" } }"#,
            ),
        );
        section(
            "Phone / ADB devices Windows has seen before (with drivers)",
            powershell(
                r#"$d = Get-PnpDevice -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -match 'VID_(2717|18D1|04E8|22B8|0BB4|12D1|2A70|05C6|1949|0E8D|19D2|2B4C|2D95)' -or $_.FriendlyName -match 'ADB|Android' }; if (-not $d) { 'none' } else { $d | Sort-Object InstanceId | ForEach-Object { $prov = (Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName DEVPKEY_Device_DriverProvider -ErrorAction SilentlyContinue).Data; $ver = (Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName DEVPKEY_Device_DriverVersion -ErrorAction SilentlyContinue).Data; $inf = (Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName DEVPKEY_Device_DriverInfPath -ErrorAction SilentlyContinue).Data; "$(if ($_.Present) {'connected'} else {'not connected'}) | $($_.Status) | $($_.Class) | $($_.FriendlyName) | driver $prov $ver $inf | $($_.InstanceId)" } }"#,
            ),
        );
        section(
            "Recent Windows USB events (last 3 hours)",
            powershell(
                r#"$e = Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-Kernel-PnP/Configuration'; StartTime = (Get-Date).AddHours(-3) } -ErrorAction SilentlyContinue | Where-Object { $_.Message -match 'USB\\VID_|ADB|Android|Unknown' } | Select-Object -First 40; if (-not $e) { 'none' } else { $e | ForEach-Object { "$($_.TimeCreated.ToString('HH:mm:ss')) | event $($_.Id) | $(($_.Message -split "`n")[0..2] -join ' ' -replace '\s+', ' ')" } }"#,
            ),
        );
        let ss = run(
            "powercfg.exe",
            &["/query", "SCHEME_CURRENT", "2a737441-1930-4402-8d77-b2bebba308a3", "48e6b7a6-50f5-4782-a5d4-53bb8f07e226"],
            Duration::from_secs(10),
        );
        let idx: Vec<String> = ss
            .lines()
            .filter(|l| l.contains("0x0000000"))
            .map(|l| {
                let v = l.trim().rsplit(' ').next().unwrap_or("");
                let on = v.ends_with('1');
                format!("{} → {}", l.trim().split(':').next().unwrap_or("").trim(), if on { "enabled" } else { "disabled" })
            })
            .collect();
        section("USB selective suspend (power plan)", if idx.is_empty() { ss } else { idx.join("\n") });
    }

    let raw = adb::host_query("host:devices-l").unwrap_or_else(|e| format!("(failed: {e})"));
    section("Devices adb reports", if raw.trim().is_empty() { "(none)".into() } else { raw.clone() });

    for row in adb::parse_devices(&raw).into_iter().filter(|d| d.state == "device") {
        let mut d = String::new();
        match files::device_info(&row.serial) {
            Ok(i) => d.push_str(&format!(
                "{} {} ({}) · Android {} (SDK {}) · screen {} · battery {:?}%\n",
                i.manufacturer, i.marketing_name, i.model, i.android, i.sdk, i.screen, i.battery
            )),
            Err(e) => d.push_str(&format!("device info failed: {e}\n")),
        }
        let checks = "echo \"engine on device: $(ls -l /data/local/tmp/tandem-server-*.jar 2>&1)\"; \
                      echo \"USB debugging (Security settings) / adbinput: $(getprop persist.security.adbinput)\"; \
                      echo \"screen: $(dumpsys power 2>/dev/null | grep -m1 -E 'mWakefulness=' | tr -d ' ')\"; \
                      echo \"app_process: $(ls /system/bin/app_process* 2>&1 | tr '\\n' ' ')\"";
        match adb::shell(&row.serial, checks, Duration::from_secs(15)) {
            Ok(o) => d.push_str(&o.out()),
            Err(e) => d.push_str(&format!("shell failed: {e}")),
        }
        section(&format!("Device {}", row.serial), d);
    }

    section("Latest log lines", log::recent(250).join("\n"));
    if let Some(dir) = log::dir() {
        r.push_str(&format!("\nFull log: {}\n", dir.join("tandem.log").display()));
    }
    r
}
