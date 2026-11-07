//! Screen mirroring. Tandem runs scrcpy's own server on the device (the same engine scrcpy uses,
//! so the same speed: the phone's hardware encoder, H.264 over the USB cable) and relays its
//! three streams — video, audio and control — to the window through a private local WebSocket.
//! The window decodes video with the GPU (WebCodecs) and sends touches and keys back.

use crate::adb;
use crate::sync::SyncConn;
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::HashMap;
use std::io;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::mpsc;
use tokio::task::JoinHandle;
use tokio_tungstenite::tungstenite::handshake::server::{Request, Response};
use tokio_tungstenite::tungstenite::Message;

const VERSION_RAW: &str = include_str!("../../scrcpy.version");

pub fn scrcpy_version() -> &'static str {
    VERSION_RAW.trim()
}

pub const MSG_VIDEO: u8 = 1;
pub const MSG_AUDIO: u8 = 2;
const DEVICE_NAME_LEN: usize = 64;

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct MirrorOptions {
    /// Longest side in pixels; 0 keeps the device's resolution.
    pub max_size: u32,
    /// Video bit rate in bits per second.
    pub bit_rate: u32,
    /// 0 = as fast as the device draws.
    pub max_fps: u32,
    pub audio: bool,
    /// Keep the sound playing on the device too (Android 13+).
    pub audio_on_device: bool,
    pub stay_awake: bool,
    pub show_touches: bool,
    pub power_off_on_close: bool,
}

impl Default for MirrorOptions {
    fn default() -> Self {
        Self {
            max_size: 1920,
            bit_rate: 12_000_000,
            max_fps: 60,
            audio: true,
            audio_on_device: false,
            stay_awake: true,
            show_touches: false,
            power_off_on_close: false,
        }
    }
}

/// The scrcpy server's command line for these options.
pub fn server_args(opts: &MirrorOptions, scid: u32) -> Vec<String> {
    let mut a = vec![
        format!("scid={scid:08x}"),
        "log_level=info".into(),
        "tunnel_forward=true".into(),
        format!("video_bit_rate={}", opts.bit_rate.clamp(500_000, 200_000_000)),
    ];
    if opts.max_size > 0 {
        a.push(format!("max_size={}", opts.max_size));
    }
    if opts.max_fps > 0 {
        a.push(format!("max_fps={}", opts.max_fps));
    }
    if opts.audio {
        if opts.audio_on_device {
            a.push("audio_source=playback".into());
            a.push("audio_dup=true".into());
        }
    } else {
        a.push("audio=false".into());
    }
    if opts.stay_awake {
        a.push("stay_awake=true".into());
    }
    if opts.show_touches {
        a.push("show_touches=true".into());
    }
    if opts.power_off_on_close {
        a.push("power_off_on_close=true".into());
    }
    a
}

struct Streams {
    video: TcpStream,
    audio: Option<TcpStream>,
    control: TcpStream,
}

pub struct Session {
    id: String,
    serial: String,
    token: String,
    device_name: String,
    port: u16,
    streams: Mutex<Option<Streams>>,
    relay: Mutex<Option<JoinHandle<()>>>,
    server_task: Mutex<Option<JoinHandle<()>>>,
    out: Mutex<Option<mpsc::Sender<Message>>>,
    log: Arc<Mutex<String>>,
}

fn sessions() -> &'static Mutex<HashMap<String, Arc<Session>>> {
    static S: OnceLock<Mutex<HashMap<String, Arc<Session>>>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(HashMap::new()))
}

static WS_PORT: tokio::sync::OnceCell<u16> = tokio::sync::OnceCell::const_new();

async fn ws_port() -> io::Result<u16> {
    WS_PORT
        .get_or_try_init(|| async {
            let listener = TcpListener::bind(("127.0.0.1", 0)).await?;
            let port = listener.local_addr()?.port();
            tokio::spawn(accept_loop(listener));
            Ok::<u16, io::Error>(port)
        })
        .await
        .copied()
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct StartInfo {
    pub session_id: String,
    pub ws_url: String,
    pub device_name: String,
    pub audio: bool,
    pub engine: String,
}

fn token() -> String {
    (0..24).map(|_| fastrand::alphanumeric()).collect()
}

fn free_port() -> io::Result<u16> {
    let l = std::net::TcpListener::bind(("127.0.0.1", 0))?;
    Ok(l.local_addr()?.port())
}

fn remote_jar() -> String {
    format!("/data/local/tmp/tandem-server-{}.jar", scrcpy_version())
}

/// Copy the server to the device unless the same version is already there.
fn install_server(serial: &str, jar: &PathBuf) -> io::Result<()> {
    let local_size = std::fs::metadata(jar)
        .map_err(|_| adb::err("The mirroring engine is missing — reinstall Tandem."))?
        .len();
    let remote = remote_jar();
    let mut conn = SyncConn::open(serial)?;
    let st = conn.stat(&remote)?;
    if st.exists() && st.size as u64 == local_size {
        crate::tlog!("mirror", "engine already on the device ({remote}, {local_size} bytes)");
        return Ok(());
    }
    let t = std::time::Instant::now();
    conn.push(jar, &remote, &mut |_| true)?;
    crate::tlog!("mirror", "copied engine to the device ({local_size} bytes, {} ms)", t.elapsed().as_millis());
    Ok(())
}

/// Start the server process through an adb shell connection that stays open for the session.
fn launch_server(serial: &str, opts: &MirrorOptions, scid: u32) -> io::Result<std::net::TcpStream> {
    let mut s = adb::transport(serial)?;
    let cmd = format!(
        "shell:CLASSPATH={} app_process / com.genymobile.scrcpy.Server {} {}",
        remote_jar(),
        scrcpy_version(),
        server_args(opts, scid).join(" ")
    );
    s.set_read_timeout(Some(Duration::from_secs(10)))?;
    adb::send_request(&mut s, &cmd)?;
    adb::read_status(&mut s)?;
    s.set_read_timeout(None)?;
    Ok(s)
}

fn friendly_server_error(log: &str) -> String {
    let l = log.to_lowercase();
    if l.contains("does not match") || l.contains("version") && l.contains("server") && l.contains("client") {
        "The mirroring engine on the device is a different version. Unplug and plug the device back in, then try again.".into()
    } else if l.contains("could not open video stream") || l.contains("mediacodec") || l.contains("encoder") {
        "The device's video encoder refused these settings. Pick a lower quality preset in Settings and try again.".into()
    } else if l.contains("securityexception") {
        "Android blocked the mirroring engine. On Xiaomi, Redmi and POCO devices also turn on \"USB debugging (Security settings)\" in Developer options.".into()
    } else if !log.trim().is_empty() {
        let last = log.lines().rev().find(|l| l.contains("ERROR") || l.contains("Exception")).unwrap_or("");
        if last.is_empty() {
            "The device closed the mirroring connection.".into()
        } else {
            format!("The device reported: {}", last.trim().trim_start_matches("[server] "))
        }
    } else {
        "The device didn't answer. Check that the screen is unlocked and USB debugging is allowed.".into()
    }
}

pub async fn start(serial: String, opts: MirrorOptions, jar: PathBuf) -> Result<StartInfo, String> {
    let ws = ws_port().await.map_err(|e| format!("Couldn't open the local video channel: {e}"))?;
    let scid = fastrand::u32(1..0x7fff_ffff);
    let socket_name = format!("localabstract:scrcpy_{scid:08x}");
    crate::tlog!(
        "mirror",
        "start {serial}: scrcpy {} · {}",
        scrcpy_version(),
        server_args(&opts, scid).join(" ")
    );
    let started = std::time::Instant::now();

    // Install the server, forward a local port to its socket and launch it (blocking adb work).
    let (port, shell) = {
        let serial = serial.clone();
        let opts = opts.clone();
        tokio::task::spawn_blocking(move || -> io::Result<(u16, std::net::TcpStream)> {
            install_server(&serial, &jar).map_err(|e| {
                crate::tlog!("mirror", "copying the engine failed: {e}");
                e
            })?;
            let port = free_port()?;
            adb::forward(&serial, port, &socket_name).map_err(|e| {
                crate::tlog!("mirror", "port forward tcp:{port} -> {socket_name} failed: {e}");
                e
            })?;
            crate::tlog!("mirror", "forwarded tcp:{port} -> {socket_name}");
            match launch_server(&serial, &opts, scid) {
                Ok(shell) => {
                    crate::tlog!("mirror", "engine launched");
                    Ok((port, shell))
                }
                Err(e) => {
                    crate::tlog!("mirror", "launching the engine failed: {e}");
                    adb::kill_forward(&serial, port);
                    Err(e)
                }
            }
        })
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| format!("Couldn't start mirroring: {e}"))?
    };

    // Collect what the server prints (errors and warnings).
    let log = Arc::new(Mutex::new(String::new()));
    let server_alive = Arc::new(std::sync::atomic::AtomicBool::new(true));
    shell.set_nonblocking(true).map_err(|e| e.to_string())?;
    let shell = TcpStream::from_std(shell).map_err(|e| e.to_string())?;

    let session_id = token();
    let server_task = {
        let log = log.clone();
        let alive = server_alive.clone();
        let sid = session_id.clone();
        tokio::spawn(async move {
            let mut shell = shell;
            let mut buf = [0u8; 4096];
            let mut pending = String::new();
            loop {
                match shell.read(&mut buf).await {
                    Ok(0) | Err(_) => break,
                    Ok(n) => {
                        pending.push_str(&String::from_utf8_lossy(&buf[..n]));
                        while let Some(i) = pending.find('\n') {
                            let line: String = pending.drain(..=i).collect();
                            let line = line.trim_end().to_string();
                            if line.is_empty() {
                                continue;
                            }
                            crate::log::line("engine", &line);
                            {
                                let mut l = log.lock().unwrap();
                                l.push_str(&line);
                                l.push('\n');
                                if l.len() > 16_000 {
                                    let cut = l.len() - 8_000;
                                    l.drain(..cut);
                                }
                            }
                            if line.contains("WARN") || line.contains("ERROR") || line.contains("Exception") {
                                forward_log(&sid, &line);
                            }
                        }
                    }
                }
            }
            alive.store(false, std::sync::atomic::Ordering::SeqCst);
            crate::tlog!("mirror", "engine process on the device exited");
        })
    };

    let fail = |msg: String, serial: &str, port: u16, server_task: &JoinHandle<()>| {
        crate::tlog!("mirror", "start failed after {} ms: {msg}", started.elapsed().as_millis());
        server_task.abort();
        let serial = serial.to_string();
        std::thread::spawn(move || adb::kill_forward(&serial, port));
        msg
    };

    let alive = server_alive.clone();
    let (streams, device_name) = match handshake(port, opts.audio, move || alive.load(std::sync::atomic::Ordering::SeqCst)).await {
        Ok(v) => v,
        Err(HandshakeError::ServerGone) | Err(HandshakeError::NoAnswer) => {
            tokio::time::sleep(Duration::from_millis(150)).await;
            let text = log.lock().unwrap().clone();
            return Err(fail(friendly_server_error(&text), &serial, port, &server_task));
        }
        Err(HandshakeError::Failed(msg)) => {
            let text = log.lock().unwrap().clone();
            let msg = if text.to_lowercase().contains("exception") { friendly_server_error(&text) } else { msg };
            return Err(fail(msg, &serial, port, &server_task));
        }
    };

    crate::tlog!(
        "mirror",
        "connected to \"{device_name}\" in {} ms (sound channel: {})",
        started.elapsed().as_millis(),
        if streams.audio.is_some() { "yes" } else { "no" }
    );
    let token = token();
    let session = Arc::new(Session {
        id: session_id.clone(),
        serial: serial.clone(),
        token: token.clone(),
        device_name: device_name.clone(),
        port,
        streams: Mutex::new(Some(streams)),
        relay: Mutex::new(None),
        server_task: Mutex::new(Some(server_task)),
        out: Mutex::new(None),
        log,
    });
    sessions().lock().unwrap().insert(session_id.clone(), session.clone());

    // If the window never picks the session up, release the device.
    {
        let sid = session_id.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_secs(20)).await;
            let unclaimed = sessions()
                .lock()
                .unwrap()
                .get(&sid)
                .map(|s| s.streams.lock().unwrap().is_some())
                .unwrap_or(false);
            if unclaimed {
                stop(&sid);
            }
        });
    }

    Ok(StartInfo {
        session_id: session_id.clone(),
        ws_url: format!("ws://127.0.0.1:{ws}/s/{session_id}?t={token}"),
        device_name,
        audio: opts.audio,
        engine: format!("scrcpy {}", scrcpy_version()),
    })
}

#[derive(Debug)]
enum HandshakeError {
    /// The server process on the device exited.
    ServerGone,
    /// The server never started listening.
    NoAnswer,
    Failed(String),
}

async fn connect_channel(port: u16, what: &str) -> Result<TcpStream, HandshakeError> {
    let s = tokio::time::timeout(Duration::from_secs(5), TcpStream::connect(("127.0.0.1", port)))
        .await
        .map_err(|e| {
            crate::tlog!("mirror", "{what} channel: connect timed out");
            e
        })
        .map_err(|_| HandshakeError::Failed(format!("The device didn't open the {what} channel.")))?
        .map_err(|e| HandshakeError::Failed(format!("Couldn't open the {what} channel: {e}")))?;
    let _ = s.set_nodelay(true);
    Ok(s)
}

/// Connect to the scrcpy server the way scrcpy's own client does (tunnel_forward mode):
/// 1. connect the video socket, retrying until the server answers with its one "dummy" byte;
/// 2. connect the audio socket (when sound is on), then the control socket;
/// 3. only then read the 64-byte device name — the server sends it after all sockets are accepted.
async fn handshake(port: u16, audio: bool, alive: impl Fn() -> bool) -> Result<(Streams, String), HandshakeError> {
    let mut video = None;
    for _ in 0..150 {
        if !alive() {
            return Err(HandshakeError::ServerGone);
        }
        if let Ok(mut s) = TcpStream::connect(("127.0.0.1", port)).await {
            let _ = s.set_nodelay(true);
            let mut b = [0u8; 1];
            // Before the server listens, adb accepts and immediately closes (read returns 0).
            if let Ok(Ok(1)) = tokio::time::timeout(Duration::from_secs(3), s.read(&mut b)).await {
                video = Some(s);
                break;
            }
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    let Some(mut video) = video else {
        crate::tlog!("mirror", "video channel: the engine never answered ({})", if alive() { "still running" } else { "exited" });
        return Err(if alive() { HandshakeError::NoAnswer } else { HandshakeError::ServerGone });
    };
    crate::tlog!("mirror", "video channel open");
    let audio = if audio { Some(connect_channel(port, "sound").await?) } else { None };
    let control = connect_channel(port, "control").await?;
    crate::tlog!("mirror", "control channel open, waiting for the device name");

    let mut name = [0u8; DEVICE_NAME_LEN];
    match tokio::time::timeout(Duration::from_secs(15), video.read_exact(&mut name)).await {
        Ok(Ok(_)) => {}
        Ok(Err(_)) => return Err(if alive() { HandshakeError::Failed("The device closed the connection while starting.".into()) } else { HandshakeError::ServerGone }),
        Err(_) => return Err(HandshakeError::Failed("The device stopped answering while starting.".into())),
    }
    let end = name.iter().position(|b| *b == 0).unwrap_or(DEVICE_NAME_LEN);
    let device_name = String::from_utf8_lossy(&name[..end]).into_owned();
    Ok((Streams { video, audio, control }, device_name))
}

fn forward_log(session_id: &str, line: &str) {
    let tx = sessions()
        .lock()
        .unwrap()
        .get(session_id)
        .and_then(|s| s.out.lock().unwrap().clone());
    if let Some(tx) = tx {
        let _ = tx.try_send(text(json!({ "t": "log", "text": line })));
    }
}

/// End a session: stop relaying, close the sockets (the server then exits) and remove the forward.
pub fn stop(session_id: &str) {
    let session = sessions().lock().unwrap().remove(session_id);
    if let Some(s) = session {
        if let Some(h) = s.relay.lock().unwrap().take() {
            h.abort();
        }
        if let Some(h) = s.server_task.lock().unwrap().take() {
            h.abort();
        }
        s.streams.lock().unwrap().take();
        let serial = s.serial.clone();
        let port = s.port;
        std::thread::spawn(move || adb::kill_forward(&serial, port));
    }
}

/// Stop every session of a device (used when it's unplugged), or all of them.
pub fn stop_device(serial: Option<&str>) {
    let ids: Vec<String> = sessions()
        .lock()
        .unwrap()
        .values()
        .filter(|s| serial.map(|x| x == s.serial).unwrap_or(true))
        .map(|s| s.id.clone())
        .collect();
    for id in ids {
        stop(&id);
    }
}

pub fn server_log(session_id: &str) -> String {
    sessions()
        .lock()
        .unwrap()
        .get(session_id)
        .map(|s| s.log.lock().unwrap().clone())
        .unwrap_or_default()
}

fn text(v: serde_json::Value) -> Message {
    Message::Text(v.to_string().into())
}

async fn accept_loop(listener: TcpListener) {
    loop {
        let Ok((stream, _)) = listener.accept().await else { continue };
        tokio::spawn(handle_ws(stream));
    }
}

async fn handle_ws(stream: TcpStream) {
    let _ = stream.set_nodelay(true);
    let mut path = String::new();
    let callback = |req: &Request, resp: Response| {
        path = req.uri().to_string();
        Ok(resp)
    };
    let Ok(ws) = tokio_tungstenite::accept_hdr_async(stream, callback).await else { return };
    let (id, tok) = parse_ws_path(&path);
    let session = sessions().lock().unwrap().get(&id).cloned();
    let Some(session) = session else { return };
    if session.token != tok {
        return;
    }
    let Some(streams) = session.streams.lock().unwrap().take() else { return };
    let sess = session.clone();
    let handle = tokio::spawn(async move {
        let reason = relay(ws, streams, sess.clone()).await;
        tracing_end(&sess, &reason);
    });
    *session.relay.lock().unwrap() = Some(handle);
}

fn tracing_end(session: &Arc<Session>, _reason: &str) {
    // The relay already told the window why it ended; release the device side.
    let id = session.id.clone();
    stop(&id);
}

pub fn parse_ws_path(path: &str) -> (String, String) {
    // /s/<id>?t=<token>
    let (p, q) = path.split_once('?').unwrap_or((path, ""));
    let id = p.trim_start_matches("/s/").trim_matches('/').to_string();
    let tok = q
        .split('&')
        .find_map(|kv| kv.strip_prefix("t="))
        .unwrap_or("")
        .to_string();
    (id, tok)
}

async fn relay(
    ws: tokio_tungstenite::WebSocketStream<TcpStream>,
    streams: Streams,
    session: Arc<Session>,
) -> String {
    let (mut sink, mut source) = ws.split();
    let (tx, mut rx) = mpsc::channel::<Message>(512);
    *session.out.lock().unwrap() = Some(tx.clone());

    let writer = tokio::spawn(async move {
        while let Some(m) = rx.recv().await {
            if sink.send(m).await.is_err() {
                break;
            }
        }
        let _ = sink.close().await;
    });

    let _ = tx
        .send(text(json!({
            "t": "ready",
            "name": session.device_name,
            "audio": streams.audio.is_some(),
            "engine": format!("scrcpy {}", scrcpy_version()),
        })))
        .await;

    let Streams { video, audio, control } = streams;
    let (ctrl_read, mut ctrl_write) = control.into_split();

    let mut video_task = tokio::spawn(read_media(video, true, tx.clone()));
    let audio_task = audio.map(|a| tokio::spawn(read_media(a, false, tx.clone())));
    let device_task = tokio::spawn(read_device_messages(ctrl_read, tx.clone()));
    let mut input_task = tokio::spawn(async move {
        while let Some(msg) = source.next().await {
            match msg {
                Ok(Message::Binary(b)) => {
                    if ctrl_write.write_all(&b).await.is_err() {
                        return "The control channel closed.".to_string();
                    }
                }
                Ok(Message::Close(_)) | Err(_) => return "closed".to_string(),
                _ => {}
            }
        }
        "closed".to_string()
    });

    let reason = tokio::select! {
        r = &mut video_task => r.unwrap_or_else(|_| "stopped".into()),
        r = &mut input_task => r.unwrap_or_else(|_| "stopped".into()),
    };
    crate::tlog!("mirror", "session {} ended: {reason}", session.id);
    if reason != "closed" {
        let mut why = reason.clone();
        if why == "eof" {
            let log = session.log.lock().unwrap().clone();
            why = if log.to_lowercase().contains("exception") || log.contains("ERROR") {
                friendly_server_error(&log)
            } else {
                "The device ended mirroring (it was unplugged, locked down or the screen capture stopped).".into()
            };
        }
        let _ = tx.send(text(json!({ "t": "ended", "reason": why }))).await;
    }
    video_task.abort();
    input_task.abort();
    if let Some(a) = audio_task {
        a.abort();
    }
    device_task.abort();
    *session.out.lock().unwrap() = None;
    drop(tx);
    let _ = tokio::time::timeout(Duration::from_secs(2), writer).await;
    reason
}

/// Read a video or audio stream and forward each packet. Returns "eof" when the device closes it.
pub async fn read_media<R: AsyncRead + Unpin>(mut s: R, video: bool, tx: mpsc::Sender<Message>) -> String {
    let stream = if video { "video" } else { "audio" };
    let codec = match s.read_u32().await {
        Ok(c) => c,
        Err(_) => return "eof".into(),
    };
    match codec {
        0 => {
            let _ = tx.send(text(json!({ "t": "stream-off", "stream": stream }))).await;
            return "stream-off".into();
        }
        1 => {
            let _ = tx.send(text(json!({ "t": "stream-error", "stream": stream }))).await;
            return format!("The device couldn't start {stream}.");
        }
        _ => {}
    }
    if tx.send(text(json!({ "t": "codec", "stream": stream, "codec": codec }))).await.is_err() {
        return "closed".into();
    }
    let kind = if video { MSG_VIDEO } else { MSG_AUDIO };
    let mut head = [0u8; 12];
    loop {
        if s.read_exact(&mut head).await.is_err() {
            return "eof".into();
        }
        if video && head[0] & 0x80 != 0 {
            let flags = u32::from_be_bytes([head[0], head[1], head[2], head[3]]);
            let w = u32::from_be_bytes([head[4], head[5], head[6], head[7]]);
            let h = u32::from_be_bytes([head[8], head[9], head[10], head[11]]);
            let msg = json!({ "t": "session", "width": w, "height": h, "clientResize": flags & 1 == 1 });
            if tx.send(text(msg)).await.is_err() {
                return "closed".into();
            }
            continue;
        }
        let len = u32::from_be_bytes([head[8], head[9], head[10], head[11]]) as usize;
        if len > 64 * 1024 * 1024 {
            return "The device sent a damaged video packet.".into();
        }
        let mut msg = vec![0u8; 9 + len];
        msg[0] = kind;
        msg[1..9].copy_from_slice(&head[..8]);
        if s.read_exact(&mut msg[9..]).await.is_err() {
            return "eof".into();
        }
        if tx.send(Message::Binary(msg.into())).await.is_err() {
            return "closed".into();
        }
    }
}

/// Messages the device sends on the control socket (its clipboard, mostly).
pub async fn read_device_messages<R: AsyncRead + Unpin>(mut s: R, tx: mpsc::Sender<Message>) {
    loop {
        let Ok(kind) = s.read_u8().await else { return };
        match kind {
            0 => {
                let Ok(len) = s.read_u32().await else { return };
                let mut data = vec![0u8; len as usize];
                if s.read_exact(&mut data).await.is_err() {
                    return;
                }
                let text_value = String::from_utf8_lossy(&data).into_owned();
                if tx.send(text(json!({ "t": "clipboard", "text": text_value }))).await.is_err() {
                    return;
                }
            }
            1 => {
                let Ok(seq) = s.read_u64().await else { return };
                let _ = tx.send(text(json!({ "t": "clipboard-ack", "sequence": seq }))).await;
            }
            2 => {
                let Ok(_id) = s.read_u16().await else { return };
                let Ok(len) = s.read_u16().await else { return };
                let mut data = vec![0u8; len as usize];
                if s.read_exact(&mut data).await.is_err() {
                    return;
                }
            }
            _ => return,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Register a session whose device sockets are plain local TCP connections.
    async fn fake_session(video: TcpStream, control: TcpStream) -> String {
        let ws = ws_port().await.unwrap();
        let id = token();
        let tok = token();
        let session = Arc::new(Session {
            id: id.clone(),
            serial: "test".into(),
            token: tok.clone(),
            device_name: "Fake".into(),
            port: 1,
            streams: Mutex::new(Some(Streams { video, audio: None, control })),
            relay: Mutex::new(None),
            server_task: Mutex::new(None),
            out: Mutex::new(None),
            log: Arc::new(Mutex::new(String::new())),
        });
        sessions().lock().unwrap().insert(id.clone(), session);
        format!("ws://127.0.0.1:{ws}/s/{id}?t={tok}")
    }

    async fn pair() -> (TcpStream, TcpStream) {
        let l = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let a = TcpStream::connect(l.local_addr().unwrap()).await.unwrap();
        let (b, _) = l.accept().await.unwrap();
        (a, b)
    }

    /// Behaves like scrcpy-server 5.x's DesktopConnection.open (tunnel_forward=true) followed by
    /// sendDeviceMeta: accept video → dummy byte → accept audio → accept control → device name.
    async fn fake_scrcpy_server(audio: bool, delay_listen_ms: u64) -> (u16, tokio::task::JoinHandle<Vec<TcpStream>>) {
        // Reserve a port, then (like adb before the device socket exists) accept-and-close until ready.
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let h = tokio::spawn(async move {
            let started = std::time::Instant::now();
            loop {
                let (s, _) = listener.accept().await.unwrap();
                if started.elapsed() < Duration::from_millis(delay_listen_ms) {
                    drop(s); // adb: device socket not there yet
                    continue;
                }
                let mut video = s;
                video.write_all(&[0]).await.unwrap();
                let mut socks = vec![];
                if audio {
                    let (a, _) = listener.accept().await.unwrap();
                    socks.push(a);
                }
                let (c, _) = listener.accept().await.unwrap();
                socks.push(c);
                let mut name = [0u8; DEVICE_NAME_LEN];
                name[..12].copy_from_slice(b"Xiaomi Pad 7");
                video.write_all(&name).await.unwrap();
                video.write_all(&0x6832_3634u32.to_be_bytes()).await.unwrap();
                socks.insert(0, video);
                return socks;
            }
        });
        (port, h)
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn handshake_follows_scrcpy_server_order() {
        for audio in [true, false] {
            let (port, server) = fake_scrcpy_server(audio, 400).await;
            let (mut streams, name) = tokio::time::timeout(Duration::from_secs(10), handshake(port, audio, || true))
                .await
                .expect("handshake must not deadlock")
                .expect("handshake failed");
            assert_eq!(name, "Xiaomi Pad 7");
            assert_eq!(streams.audio.is_some(), audio);
            assert_eq!(streams.video.read_u32().await.unwrap(), 0x6832_3634);
            let socks = server.await.unwrap();
            assert_eq!(socks.len(), if audio { 3 } else { 2 });
        }
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn handshake_reports_dead_server() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let r = handshake(port, true, || false).await;
        assert!(matches!(r, Err(HandshakeError::ServerGone)));
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn websocket_relay_end_to_end() {
        let (video_app, mut video_dev) = pair().await;
        let (control_app, mut control_dev) = pair().await;
        let url = fake_session(video_app, control_app).await;

        // A wrong token is refused.
        let bad = url.replace("?t=", "?t=x");
        if let Ok((mut ws, _)) = tokio_tungstenite::connect_async(&bad).await {
            assert!(tokio::time::timeout(Duration::from_secs(2), ws.next()).await.map(|m| m.is_none() || m.unwrap().is_err()).unwrap_or(true));
        }

        let (mut ws, _) = tokio_tungstenite::connect_async(&url).await.unwrap();
        let ready = ws.next().await.unwrap().unwrap();
        assert!(ready.to_text().unwrap().contains("\"ready\""));

        // Device → window: codec, session, a key frame and the clipboard.
        video_dev.write_all(&0x6832_3634u32.to_be_bytes()).await.unwrap();
        video_dev.write_all(&0x8000_0000u32.to_be_bytes()).await.unwrap();
        video_dev.write_all(&720u32.to_be_bytes()).await.unwrap();
        video_dev.write_all(&1600u32.to_be_bytes()).await.unwrap();
        video_dev.write_all(&packet((1 << 61) | 5, b"frame")).await.unwrap();
        let mut clip = vec![0u8];
        clip.extend_from_slice(&3u32.to_be_bytes());
        clip.extend_from_slice(b"abc");
        control_dev.write_all(&clip).await.unwrap();

        let mut got_frame = false;
        let mut got_clip = false;
        let mut got_session = false;
        for _ in 0..6 {
            let m = tokio::time::timeout(Duration::from_secs(3), ws.next()).await.unwrap().unwrap().unwrap();
            match m {
                Message::Binary(b) => got_frame = b[0] == MSG_VIDEO && &b[9..] == b"frame",
                Message::Text(t) => {
                    got_clip |= t.contains("clipboard") && t.contains("abc");
                    got_session |= t.contains("session") && t.contains("1600");
                }
                _ => {}
            }
            if got_frame && got_clip && got_session {
                break;
            }
        }
        assert!(got_frame && got_clip && got_session);

        // Window → device: a control message arrives byte for byte.
        ws.send(Message::Binary(vec![4u8, 0].into())).await.unwrap();
        let mut buf = [0u8; 2];
        tokio::time::timeout(Duration::from_secs(3), control_dev.read_exact(&mut buf)).await.unwrap().unwrap();
        assert_eq!(buf, [4, 0]);

        // The device closing its video socket ends the session with a reason.
        drop(video_dev);
        let mut ended = false;
        while let Ok(Some(Ok(m))) = tokio::time::timeout(Duration::from_secs(3), ws.next()).await {
            if let Message::Text(t) = m {
                ended |= t.contains("ended");
            }
        }
        assert!(ended);
    }

    #[test]
    fn builds_server_arguments() {
        let opts = MirrorOptions { max_size: 1600, bit_rate: 8_000_000, max_fps: 120, audio: false, ..Default::default() };
        let a = server_args(&opts, 0x1234abcd);
        assert!(a.contains(&"scid=1234abcd".to_string()));
        assert!(a.contains(&"tunnel_forward=true".to_string()));
        assert!(a.contains(&"max_size=1600".to_string()));
        assert!(a.contains(&"video_bit_rate=8000000".to_string()));
        assert!(a.contains(&"max_fps=120".to_string()));
        assert!(a.contains(&"audio=false".to_string()));
        let dup = server_args(&MirrorOptions { audio_on_device: true, ..Default::default() }, 1);
        assert!(dup.contains(&"audio_source=playback".to_string()));
        assert!(dup.contains(&"audio_dup=true".to_string()));
        assert_eq!(server_args(&MirrorOptions { max_size: 0, ..Default::default() }, 1).iter().filter(|x| x.starts_with("max_size")).count(), 0);
    }

    #[test]
    fn parses_ws_paths() {
        assert_eq!(parse_ws_path("/s/abc123?t=tok"), ("abc123".into(), "tok".into()));
        assert_eq!(parse_ws_path("/s/abc?x=1&t=zz"), ("abc".into(), "zz".into()));
    }

    fn packet(pts_flags: u64, payload: &[u8]) -> Vec<u8> {
        let mut v = pts_flags.to_be_bytes().to_vec();
        v.extend_from_slice(&(payload.len() as u32).to_be_bytes());
        v.extend_from_slice(payload);
        v
    }

    #[tokio::test]
    async fn relays_video_stream_framing() {
        let mut wire = Vec::new();
        wire.extend_from_slice(&0x6832_3634u32.to_be_bytes()); // "h264"
        wire.extend_from_slice(&0x8000_0000u32.to_be_bytes()); // session packet
        wire.extend_from_slice(&1080u32.to_be_bytes());
        wire.extend_from_slice(&2400u32.to_be_bytes());
        wire.extend_from_slice(&packet(1 << 62, &[0, 0, 0, 1, 0x67, 0x64, 0, 0x28]));
        wire.extend_from_slice(&packet((1 << 61) | 16_666, &[0, 0, 0, 1, 0x65, 0xaa]));
        let (tx, mut rx) = mpsc::channel(16);
        let reason = read_media(wire.as_slice(), true, tx).await;
        assert_eq!(reason, "eof");
        let m1 = rx.recv().await.unwrap();
        assert!(m1.to_text().unwrap().contains("\"codec\":1748121140"));
        let m2 = rx.recv().await.unwrap();
        let v: serde_json::Value = serde_json::from_str(m2.to_text().unwrap()).unwrap();
        assert_eq!(v["t"], "session");
        assert_eq!(v["width"], 1080);
        assert_eq!(v["height"], 2400);
        let Message::Binary(cfg) = rx.recv().await.unwrap() else { panic!() };
        assert_eq!(cfg[0], MSG_VIDEO);
        assert_eq!(u64::from_be_bytes(cfg[1..9].try_into().unwrap()), 1 << 62);
        assert_eq!(&cfg[9..], &[0, 0, 0, 1, 0x67, 0x64, 0, 0x28]);
        let Message::Binary(key) = rx.recv().await.unwrap() else { panic!() };
        assert_eq!(u64::from_be_bytes(key[1..9].try_into().unwrap()), (1 << 61) | 16_666);
        assert_eq!(key.len(), 9 + 6);
    }

    #[tokio::test]
    async fn audio_disabled_by_device() {
        let wire = 0u32.to_be_bytes();
        let (tx, mut rx) = mpsc::channel(4);
        assert_eq!(read_media(&wire[..], false, tx).await, "stream-off");
        assert!(rx.recv().await.unwrap().to_text().unwrap().contains("stream-off"));
    }

    #[tokio::test]
    async fn reads_clipboard_messages() {
        let mut wire = vec![0u8];
        wire.extend_from_slice(&5u32.to_be_bytes());
        wire.extend_from_slice(b"hello");
        wire.push(1);
        wire.extend_from_slice(&42u64.to_be_bytes());
        let (tx, mut rx) = mpsc::channel(4);
        read_device_messages(wire.as_slice(), tx).await;
        assert!(rx.recv().await.unwrap().to_text().unwrap().contains("hello"));
        assert!(rx.recv().await.unwrap().to_text().unwrap().contains("42"));
    }
}
