//! A small client for the adb server's host protocol (127.0.0.1:5037).
//!
//! Everything — device tracking, shell commands, file transfers, port forwarding and starting
//! the mirroring server — goes through the adb server's TCP socket. The bundled adb.exe is only
//! launched to start that server, so no console windows ever flash and file names are sent as
//! plain UTF-8 bytes instead of going through the Windows command line.

use std::io::{self, Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

pub const ADB_PORT: u16 = 5037;

static ADB_EXE: OnceLock<PathBuf> = OnceLock::new();
static START_LOCK: Mutex<()> = Mutex::new(());

/// Remember where the bundled adb.exe lives.
pub fn set_adb_path(path: PathBuf) {
    let _ = ADB_EXE.set(path);
}

pub fn adb_path() -> Option<&'static PathBuf> {
    ADB_EXE.get()
}

pub fn err(msg: impl Into<String>) -> io::Error {
    io::Error::new(io::ErrorKind::Other, msg.into())
}

fn hidden_command(exe: &PathBuf) -> Command {
    #[allow(unused_mut)]
    let mut cmd = Command::new(exe);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    cmd
}

/// Start the adb server with the bundled adb.exe (no-op when one is already running).
pub fn start_server() -> io::Result<()> {
    let _guard = START_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    if connect_raw().is_ok() {
        return Ok(());
    }
    let exe = adb_path().ok_or_else(|| err("The bundled adb tool is missing — reinstall Tandem."))?;
    crate::tlog!("adb", "starting the adb server: {}", exe.display());
    let mut child = hidden_command(exe).arg("start-server").spawn().map_err(|e| {
        crate::tlog!("adb", "couldn't run adb.exe: {e}");
        e
    })?;
    let started = Instant::now();
    loop {
        if let Some(status) = child.try_wait()? {
            crate::tlog!("adb", "adb start-server finished ({status}) in {} ms", started.elapsed().as_millis());
            break;
        }
        if started.elapsed() > Duration::from_secs(20) {
            let _ = child.kill();
            break;
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    Ok(())
}

/// Stop the adb server (used when the app quits, so the USB connection is released).
pub fn kill_server() {
    if let Ok(mut s) = connect_raw() {
        crate::tlog!("adb", "stopping the adb server");
        let _ = send_request(&mut s, "host:kill");
        let _ = s.set_read_timeout(Some(Duration::from_secs(2)));
        let _ = read_status(&mut s);
        // Wait until the server has really exited, so its files aren't left locked.
        let until = Instant::now() + Duration::from_secs(3);
        while Instant::now() < until && connect_raw().is_ok() {
            std::thread::sleep(Duration::from_millis(100));
        }
    }
}

fn connect_raw() -> io::Result<TcpStream> {
    let addr = SocketAddr::from(([127, 0, 0, 1], ADB_PORT));
    let s = TcpStream::connect_timeout(&addr, Duration::from_millis(800))?;
    s.set_nodelay(true)?;
    Ok(s)
}

/// Connect to the adb server, starting it first when it isn't running yet.
pub fn connect() -> io::Result<TcpStream> {
    if let Ok(s) = connect_raw() {
        return Ok(s);
    }
    start_server()?;
    let mut last = err("Could not start the adb server.");
    for _ in 0..40 {
        match connect_raw() {
            Ok(s) => return Ok(s),
            Err(e) => last = e,
        }
        std::thread::sleep(Duration::from_millis(150));
    }
    Err(last)
}

pub fn send_request(s: &mut TcpStream, req: &str) -> io::Result<()> {
    let bytes = req.as_bytes();
    if bytes.len() > 0xffff {
        return Err(err("adb request too long"));
    }
    let mut buf = Vec::with_capacity(4 + bytes.len());
    buf.extend_from_slice(format!("{:04x}", bytes.len()).as_bytes());
    buf.extend_from_slice(bytes);
    s.write_all(&buf)
}

pub fn read_hex_len(s: &mut impl Read) -> io::Result<usize> {
    let mut len = [0u8; 4];
    s.read_exact(&mut len)?;
    let text = std::str::from_utf8(&len).map_err(|_| err("bad adb length"))?;
    usize::from_str_radix(text, 16).map_err(|_| err("bad adb length"))
}

pub fn read_hex_string(s: &mut impl Read) -> io::Result<String> {
    let len = read_hex_len(s)?;
    let mut data = vec![0u8; len];
    s.read_exact(&mut data)?;
    Ok(String::from_utf8_lossy(&data).into_owned())
}

pub fn read_status(s: &mut impl Read) -> io::Result<()> {
    let mut status = [0u8; 4];
    s.read_exact(&mut status)?;
    match &status {
        b"OKAY" => Ok(()),
        b"FAIL" => {
            let msg = read_hex_string(s).unwrap_or_else(|_| "adb request failed".into());
            Err(err(msg))
        }
        _ => Err(err(format!("unexpected adb reply {:?}", String::from_utf8_lossy(&status)))),
    }
}

/// A host request that answers with one length-prefixed string (e.g. `host:devices-l`).
pub fn host_query(req: &str) -> io::Result<String> {
    let mut s = connect()?;
    s.set_read_timeout(Some(Duration::from_secs(10)))?;
    send_request(&mut s, req)?;
    read_status(&mut s)?;
    read_hex_string(&mut s)
}

/// Open a connection routed to one device; the next request runs on that device.
pub fn transport(serial: &str) -> io::Result<TcpStream> {
    let mut s = connect()?;
    s.set_read_timeout(Some(Duration::from_secs(15)))?;
    send_request(&mut s, &format!("host:transport:{serial}"))?;
    read_status(&mut s)?;
    s.set_read_timeout(None)?;
    Ok(s)
}

pub fn forward(serial: &str, local_port: u16, remote: &str) -> io::Result<()> {
    let mut s = connect()?;
    s.set_read_timeout(Some(Duration::from_secs(10)))?;
    send_request(&mut s, &format!("host-serial:{serial}:forward:tcp:{local_port};{remote}"))?;
    read_status(&mut s)?; // host accepted the request
    read_status(&mut s) // forward is in place
}

pub fn kill_forward(serial: &str, local_port: u16) {
    if let Ok(mut s) = connect() {
        let _ = s.set_read_timeout(Some(Duration::from_secs(5)));
        if send_request(&mut s, &format!("host-serial:{serial}:killforward:tcp:{local_port}")).is_ok() {
            let _ = read_status(&mut s);
        }
    }
}

// ------------------------------------------------------------------ devices

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceRow {
    pub serial: String,
    /// device, unauthorized, offline, recovery, sideload, bootloader, "no permissions", …
    pub state: String,
    pub model: String,
    pub product: String,
    pub device: String,
    pub usb: bool,
}

/// Parse the body of `host:devices-l` / `host:track-devices-l`.
pub fn parse_devices(text: &str) -> Vec<DeviceRow> {
    let mut out = Vec::new();
    for line in text.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('*') || line.starts_with("List of devices") {
            continue;
        }
        // A device whose USB descriptors couldn't be read is listed as "(no serial number)".
        let (serial, tail) = match line.strip_prefix("(no serial number)") {
            Some(t) => ("(no serial number)", t),
            None => match line.split_once(char::is_whitespace) {
                Some((s, t)) => (s, t),
                None => (line, ""),
            },
        };
        let rest: Vec<&str> = tail.split_whitespace().collect();
        // The state is every token until the first key:value pair ("no permissions" has a space).
        let mut state_words = Vec::new();
        let mut row = DeviceRow {
            serial: serial.to_string(),
            state: String::new(),
            model: String::new(),
            product: String::new(),
            device: String::new(),
            usb: false,
        };
        for tok in rest {
            if let Some((k, v)) = tok.split_once(':') {
                match k {
                    "model" => row.model = v.replace('_', " "),
                    "product" => row.product = v.to_string(),
                    "device" => row.device = v.to_string(),
                    "usb" => row.usb = true,
                    _ => {}
                }
            } else if row.model.is_empty() && row.product.is_empty() {
                state_words.push(tok);
            }
        }
        row.state = state_words
            .iter()
            .take_while(|w| !w.starts_with('('))
            .cloned()
            .collect::<Vec<_>>()
            .join(" ");
        if row.state.is_empty() {
            row.state = "unknown".into();
        }
        // Wireless connections look like 192.168.1.20:5555 or adb-XXXX._adb-tls-connect._tcp
        if !row.usb && !serial.contains(':') && !serial.contains("._adb") {
            row.usb = true;
        }
        out.push(row);
    }
    out
}

pub fn list_devices() -> io::Result<Vec<DeviceRow>> {
    Ok(parse_devices(&host_query("host:devices-l")?))
}

/// Block on `host:track-devices-l`, calling `on_change` with every new device list. Returns when
/// the adb server goes away (the caller restarts it).
pub fn track_devices(mut on_change: impl FnMut(Vec<DeviceRow>)) -> io::Result<()> {
    let mut s = connect()?;
    send_request(&mut s, "host:track-devices-l")?;
    read_status(&mut s)?;
    loop {
        let body = read_hex_string(&mut s)?;
        on_change(parse_devices(&body));
    }
}

// ------------------------------------------------------------------ shell

#[derive(Debug, Default)]
pub struct ShellOutput {
    pub stdout: Vec<u8>,
    pub stderr: Vec<u8>,
    pub exit: Option<i32>,
}

impl ShellOutput {
    pub fn out(&self) -> String {
        String::from_utf8_lossy(&self.stdout).replace("\r\n", "\n")
    }
    pub fn errtext(&self) -> String {
        String::from_utf8_lossy(&self.stderr).replace("\r\n", "\n")
    }
    pub fn ok(&self) -> bool {
        self.exit.unwrap_or(0) == 0
    }
}

/// Run a shell command on the device and collect its output (shell protocol v2 with separate
/// stdout/stderr and the exit code; falls back to v1 on very old devices).
pub fn shell(serial: &str, cmd: &str, timeout: Duration) -> io::Result<ShellOutput> {
    let mut s = transport(serial)?;
    s.set_read_timeout(Some(timeout))?;
    send_request(&mut s, &format!("shell,v2,raw:{cmd}"))?;
    match read_status(&mut s) {
        Ok(()) => read_shell_v2(&mut s),
        Err(_) => {
            let mut s = transport(serial)?;
            s.set_read_timeout(Some(timeout))?;
            send_request(&mut s, &format!("shell:{cmd}"))?;
            read_status(&mut s)?;
            let mut stdout = Vec::new();
            s.read_to_end(&mut stdout)?;
            Ok(ShellOutput { stdout, stderr: Vec::new(), exit: None })
        }
    }
}

pub fn read_shell_v2(s: &mut impl Read) -> io::Result<ShellOutput> {
    let mut out = ShellOutput::default();
    loop {
        let mut head = [0u8; 5];
        match s.read_exact(&mut head) {
            Ok(()) => {}
            Err(e) if e.kind() == io::ErrorKind::UnexpectedEof => return Ok(out),
            Err(e) => return Err(e),
        }
        let len = u32::from_le_bytes([head[1], head[2], head[3], head[4]]) as usize;
        let mut data = vec![0u8; len];
        s.read_exact(&mut data)?;
        match head[0] {
            1 => out.stdout.extend_from_slice(&data),
            2 => out.stderr.extend_from_slice(&data),
            3 => {
                out.exit = data.first().map(|b| *b as i32);
                return Ok(out);
            }
            _ => {}
        }
    }
}

/// Quote a string for the device's POSIX shell.
pub fn quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\\''"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_device_lines() {
        let text = "R5CT12345\tdevice usb:1-1 product:o1sxxx model:SM_G991B device:o1s transport_id:3\n\
                    9a8b7c\tunauthorized usb:1-2 transport_id:4\n\
                    192.168.1.20:5555\tdevice product:pipa model:23043RP34G device:pipa transport_id:5\n\
                    ZY22\tno permissions (missing udev rules?); see [http://developer.android.com/tools/device.html] usb:3-1 transport_id:9\n";
        let rows = parse_devices(text);
        assert_eq!(rows.len(), 4);
        assert_eq!(rows[0].serial, "R5CT12345");
        assert_eq!(rows[0].state, "device");
        assert_eq!(rows[0].model, "SM G991B");
        assert!(rows[0].usb);
        assert_eq!(rows[1].state, "unauthorized");
        assert_eq!(rows[2].model, "23043RP34G");
        assert!(!rows[2].usb);
        assert_eq!(rows[3].state, "no permissions");
        let odd = parse_devices("(no serial number)\toffline transport_id:1\n");
        assert_eq!(odd[0].serial, "(no serial number)");
        assert_eq!(odd[0].state, "offline");
    }

    #[test]
    fn reads_shell_v2_packets() {
        let mut bytes = Vec::new();
        bytes.extend_from_slice(&[1, 3, 0, 0, 0]);
        bytes.extend_from_slice(b"ok\n");
        bytes.extend_from_slice(&[2, 4, 0, 0, 0]);
        bytes.extend_from_slice(b"err\n");
        bytes.extend_from_slice(&[3, 1, 0, 0, 0, 7]);
        let out = read_shell_v2(&mut bytes.as_slice()).unwrap();
        assert_eq!(out.out(), "ok\n");
        assert_eq!(out.errtext(), "err\n");
        assert_eq!(out.exit, Some(7));
    }

    #[test]
    fn quotes_for_the_shell() {
        assert_eq!(quote("/sdcard/Bruno's photos"), "'/sdcard/Bruno'\\''s photos'");
    }
}
