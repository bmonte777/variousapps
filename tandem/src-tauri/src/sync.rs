//! adb's file-sync protocol: push and pull files with progress, without spawning adb.exe.

use crate::adb::{self, err};
use std::fs::File;
use std::io::{self, BufWriter, Read, Write};
use std::net::TcpStream;
use std::path::Path;
use std::time::Duration;

pub const DATA_MAX: usize = 64 * 1024;

/// Returned by progress callbacks to stop a transfer.
pub const CANCELLED: &str = "Cancelled";

pub struct SyncConn {
    s: TcpStream,
    open: bool,
}

#[derive(Debug, Clone, Copy)]
pub struct RemoteStat {
    pub mode: u32,
    pub size: u32,
    pub mtime: u32,
}

impl RemoteStat {
    pub fn exists(&self) -> bool {
        self.mode != 0
    }
    pub fn is_dir(&self) -> bool {
        self.mode & 0o170000 == 0o040000
    }
}

impl SyncConn {
    pub fn open(serial: &str) -> io::Result<Self> {
        let mut s = adb::transport(serial)?;
        s.set_read_timeout(Some(Duration::from_secs(30)))?;
        adb::send_request(&mut s, "sync:")?;
        adb::read_status(&mut s)?;
        Ok(Self { s, open: true })
    }

    fn send(&mut self, id: &[u8; 4], data: &[u8]) -> io::Result<()> {
        let mut buf = Vec::with_capacity(8 + data.len());
        buf.extend_from_slice(id);
        buf.extend_from_slice(&(data.len() as u32).to_le_bytes());
        buf.extend_from_slice(data);
        self.s.write_all(&buf)
    }

    fn read_u32(&mut self) -> io::Result<u32> {
        let mut b = [0u8; 4];
        self.s.read_exact(&mut b)?;
        Ok(u32::from_le_bytes(b))
    }

    fn read_id(&mut self) -> io::Result<[u8; 4]> {
        let mut b = [0u8; 4];
        self.s.read_exact(&mut b)?;
        Ok(b)
    }

    fn read_fail(&mut self) -> io::Error {
        match self.read_u32() {
            Ok(len) => {
                let mut msg = vec![0u8; len.min(64 * 1024) as usize];
                if self.s.read_exact(&mut msg).is_ok() {
                    return err(String::from_utf8_lossy(&msg).into_owned());
                }
                err("The device refused the transfer.")
            }
            Err(e) => e,
        }
    }

    pub fn stat(&mut self, remote: &str) -> io::Result<RemoteStat> {
        self.send(b"STAT", remote.as_bytes())?;
        let id = self.read_id()?;
        if &id != b"STAT" {
            return Err(err("Unexpected reply to STAT"));
        }
        let mode = self.read_u32()?;
        let size = self.read_u32()?;
        let mtime = self.read_u32()?;
        Ok(RemoteStat { mode, size, mtime })
    }

    /// Download one file. `progress(chunk_len)` returns false to cancel.
    pub fn pull(
        &mut self,
        remote: &str,
        local: &Path,
        progress: &mut dyn FnMut(u64) -> bool,
    ) -> io::Result<u64> {
        let part = local.with_extension(match local.extension() {
            Some(ext) => format!("{}.part", ext.to_string_lossy()),
            None => "part".to_string(),
        });
        let result = self.pull_into(remote, &part, progress);
        match result {
            Ok(n) => {
                if local.exists() {
                    let _ = std::fs::remove_file(local);
                }
                std::fs::rename(&part, local)?;
                Ok(n)
            }
            Err(e) => {
                let _ = std::fs::remove_file(&part);
                Err(e)
            }
        }
    }

    fn pull_into(
        &mut self,
        remote: &str,
        local: &Path,
        progress: &mut dyn FnMut(u64) -> bool,
    ) -> io::Result<u64> {
        if let Some(dir) = local.parent() {
            std::fs::create_dir_all(dir)?;
        }
        let mut out = BufWriter::with_capacity(1 << 20, File::create(local)?);
        self.send(b"RECV", remote.as_bytes())?;
        let mut total = 0u64;
        let mut buf = vec![0u8; DATA_MAX];
        loop {
            let id = self.read_id()?;
            match &id {
                b"DATA" => {
                    let len = self.read_u32()? as usize;
                    if len > buf.len() {
                        buf.resize(len, 0);
                    }
                    self.s.read_exact(&mut buf[..len])?;
                    out.write_all(&buf[..len])?;
                    total += len as u64;
                    if !progress(len as u64) {
                        // The protocol can't abort a RECV; drop the connection instead.
                        self.open = false;
                        let _ = self.s.shutdown(std::net::Shutdown::Both);
                        return Err(err(CANCELLED));
                    }
                }
                b"DONE" => {
                    let _ = self.read_u32();
                    out.flush()?;
                    return Ok(total);
                }
                b"FAIL" => return Err(self.read_fail()),
                _ => return Err(err("Unexpected reply while downloading")),
            }
        }
    }

    /// Upload one file. `progress(chunk_len)` returns false to cancel.
    pub fn push(
        &mut self,
        local: &Path,
        remote: &str,
        progress: &mut dyn FnMut(u64) -> bool,
    ) -> io::Result<u64> {
        let meta = std::fs::metadata(local)?;
        let mtime = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs() as u32)
            .unwrap_or(0);
        let mut file = File::open(local)?;
        let header = format!("{remote},{}", 0o100664);
        self.send(b"SEND", header.as_bytes())?;
        let mut buf = vec![0u8; DATA_MAX];
        let mut total = 0u64;
        loop {
            let n = file.read(&mut buf)?;
            if n == 0 {
                break;
            }
            self.send(b"DATA", &buf[..n])?;
            total += n as u64;
            if !progress(n as u64) {
                self.open = false;
                let _ = self.s.shutdown(std::net::Shutdown::Both);
                return Err(err(CANCELLED));
            }
        }
        let mut done = Vec::with_capacity(8);
        done.extend_from_slice(b"DONE");
        done.extend_from_slice(&mtime.to_le_bytes());
        self.s.write_all(&done)?;
        self.s.set_read_timeout(Some(Duration::from_secs(120)))?;
        let id = self.read_id()?;
        match &id {
            b"OKAY" => {
                let _ = self.read_u32();
                Ok(total)
            }
            b"FAIL" => Err(self.read_fail()),
            _ => Err(err("Unexpected reply after upload")),
        }
    }

    pub fn is_open(&self) -> bool {
        self.open
    }
}

impl Drop for SyncConn {
    fn drop(&mut self) {
        if self.open {
            let _ = self.send(b"QUIT", &[]);
        }
    }
}
