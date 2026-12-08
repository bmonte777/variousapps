//! Picture previews, cached as small JPEGs in the temp folder.

use crate::{err, R};
use image::{DynamicImage, ImageDecoder, ImageReader};
use std::fs;
use std::path::{Path, PathBuf};

const MAX_SOURCE: u64 = 80 * 1024 * 1024;

fn cache_dir() -> PathBuf {
    std::env::temp_dir().join("drawer-thumbs")
}

fn key(path: &str, mtime: u128, len: u64, px: u32) -> String {
    let mut h = sha1_smol::Sha1::new();
    h.update(format!("{path}|{mtime}|{len}|{px}").as_bytes());
    h.digest().to_string()
}

pub fn thumb(path: &str, px: u32) -> R<String> {
    let px = px.clamp(64, 512);
    let p = Path::new(path);
    let md = fs::metadata(p).map_err(err)?;
    let ext = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    if !matches!(ext.as_str(), "jpg" | "jpeg" | "png" | "gif" | "webp" | "bmp") {
        return Err("No preview for this file.".into());
    }
    if md.len() > MAX_SOURCE {
        return Err("This picture is too large to preview.".into());
    }
    let mtime = md.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis()).unwrap_or(0);
    let dir = cache_dir();
    fs::create_dir_all(&dir).map_err(err)?;
    let out = dir.join(format!("{}.jpg", key(path, mtime, md.len(), px)));
    if out.exists() {
        return Ok(out.to_string_lossy().to_string());
    }
    let reader = ImageReader::open(p).map_err(err)?.with_guessed_format().map_err(err)?;
    let mut decoder = reader.into_decoder().map_err(err)?;
    let orientation = decoder.orientation().ok();
    let mut img = DynamicImage::from_decoder(decoder).map_err(err)?;
    if let Some(o) = orientation {
        img.apply_orientation(o);
    }
    // thumbnail() keeps the aspect ratio and is the fast resize
    let small = img.thumbnail(px, px).to_rgb8();
    let tmp = out.with_extension("tmp");
    small.save_with_format(&tmp, image::ImageFormat::Jpeg).map_err(err)?;
    fs::rename(&tmp, &out).map_err(err)?;
    Ok(out.to_string_lossy().to_string())
}
