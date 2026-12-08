//! Plain HTTPS calls made by the app itself (no browser, so no CORS): pCloud's API, file
//! downloads and uploads.

use crate::{err, Job, R};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;
use std::time::Duration;
use ureq::config::Config;
use ureq::tls::{TlsConfig, TlsProvider};
use ureq::{Agent, SendBody};

fn agent() -> Agent {
    let cfg = Config::builder()
        .tls_config(TlsConfig::builder().provider(TlsProvider::NativeTls).build())
        .timeout_connect(Some(Duration::from_secs(20)))
        .timeout_recv_body(Some(Duration::from_secs(120)))
        .http_status_as_error(false)
        .user_agent("Drawer")
        .build();
    Agent::new_with_config(cfg)
}

pub fn http_get(url: &str) -> R<String> {
    let mut resp = agent().get(url).call().map_err(|e| format!("Network problem: {e}"))?;
    resp.body_mut().read_to_string().map_err(err)
}

pub fn download(job: &Job, url: &str, dest: &str, expected: u64) -> R<()> {
    let out = Path::new(dest);
    if let Some(p) = out.parent() {
        fs::create_dir_all(p).map_err(err)?;
    }
    let part = format!("{dest}.part");
    let mut resp = agent().get(url).call().map_err(|e| format!("Network problem: {e}"))?;
    let code = resp.status().as_u16();
    if code != 200 {
        return Err(format!("The download failed (error {code})."));
    }
    let len = resp.body().content_length().unwrap_or(expected);
    job.set_total(if len > 0 { len } else { expected });
    job.add_total(0, 1);
    job.name(&out.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default());
    job.emit();
    let res = (|| -> R<()> {
        let mut f = File::create(&part).map_err(err)?;
        let mut r = resp.body_mut().as_reader();
        let mut buf = vec![0u8; 256 * 1024];
        loop {
            let n = r.read(&mut buf).map_err(err)?;
            if n == 0 {
                break;
            }
            f.write_all(&buf[..n]).map_err(err)?;
            job.add(n as u64);
            job.check()?;
        }
        Ok(())
    })();
    if let Err(e) = res {
        let _ = fs::remove_file(&part);
        return Err(e);
    }
    let _ = fs::remove_file(out);
    fs::rename(&part, out).map_err(|e| format!("Could not save the file: {e}"))?;
    job.file_done();
    Ok(())
}

struct Counting<'a> {
    inner: File,
    job: &'a Job,
}
impl Read for Counting<'_> {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        if self.job.check().is_err() {
            return Err(std::io::Error::new(std::io::ErrorKind::Interrupted, crate::CANCELLED));
        }
        let n = self.inner.read(buf)?;
        self.job.add(n as u64);
        Ok(n)
    }
}

/// PUTs the file as the body and returns the server's answer.
pub fn upload(job: &Job, url: &str, path: &str) -> R<String> {
    let f = File::open(path).map_err(err)?;
    let len = f.metadata().map_err(err)?.len();
    job.set_total(len);
    job.add_total(0, 1);
    job.name(&Path::new(path).file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default());
    job.emit();
    let mut body = Counting { inner: f, job };
    let sent = agent()
        .put(url)
        .header("Content-Type", "application/octet-stream")
        .header("Content-Length", len.to_string())
        .send(SendBody::from_reader(&mut body));
    job.check()?;
    let mut resp = sent.map_err(|e| format!("Network problem: {e}"))?;
    let code = resp.status().as_u16();
    let text = resp.body_mut().read_to_string().unwrap_or_default();
    if code >= 400 && text.is_empty() {
        return Err(format!("The upload failed (error {code})."));
    }
    job.file_done();
    Ok(text)
}
