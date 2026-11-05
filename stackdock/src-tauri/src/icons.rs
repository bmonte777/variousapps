//! Real Windows shell icons and thumbnails, as PNG data URLs.

#[cfg(windows)]
mod imp {
    use base64::Engine;
    use std::ffi::c_void;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::SIZE;
    use windows::Win32::Graphics::Gdi::{
        DeleteObject, GetDC, GetDIBits, ReleaseDC, BITMAPINFO, BITMAPINFOHEADER, BI_RGB,
        DIB_RGB_COLORS, HGDIOBJ,
    };
    use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED};
    use windows::Win32::UI::Shell::{
        IShellItemImageFactory, SHCreateItemFromParsingName, SIIGBF_BIGGERSIZEOK, SIIGBF_ICONONLY,
    };

    struct Com(bool);
    impl Com {
        fn new() -> Self {
            Com(unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.is_ok())
        }
    }
    impl Drop for Com {
        fn drop(&mut self) {
            if self.0 {
                unsafe { CoUninitialize() };
            }
        }
    }

    pub fn icon_png(path: &str, size: i32, thumbnail: bool) -> Result<Vec<u8>, String> {
        let _com = Com::new();
        let wide: Vec<u16> = std::ffi::OsStr::new(path)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        unsafe {
            let factory: IShellItemImageFactory =
                SHCreateItemFromParsingName(PCWSTR(wide.as_ptr()), None)
                    .map_err(|e| format!("shell item: {e}"))?;
            let mut flags = SIIGBF_BIGGERSIZEOK;
            if !thumbnail {
                flags |= SIIGBF_ICONONLY;
            }
            let hbmp = factory
                .GetImage(SIZE { cx: size, cy: size }, flags)
                .map_err(|e| format!("get image: {e}"))?;

            let hdc = GetDC(None);
            let mut bmi = BITMAPINFO::default();
            bmi.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
            // First call fills in the bitmap's real width and height.
            GetDIBits(hdc, hbmp, 0, 0, None, &mut bmi, DIB_RGB_COLORS);
            let width = bmi.bmiHeader.biWidth;
            let height = bmi.bmiHeader.biHeight.abs();
            if width <= 0 || height <= 0 {
                ReleaseDC(None, hdc);
                let _ = DeleteObject(HGDIOBJ(hbmp.0));
                return Err("empty bitmap".into());
            }
            bmi.bmiHeader.biPlanes = 1;
            bmi.bmiHeader.biBitCount = 32;
            bmi.bmiHeader.biCompression = BI_RGB.0;
            bmi.bmiHeader.biHeight = -height; // top-down rows
            let mut buf = vec![0u8; (width * height * 4) as usize];
            let got = GetDIBits(
                hdc,
                hbmp,
                0,
                height as u32,
                Some(buf.as_mut_ptr() as *mut c_void),
                &mut bmi,
                DIB_RGB_COLORS,
            );
            ReleaseDC(None, hdc);
            let _ = DeleteObject(HGDIOBJ(hbmp.0));
            if got == 0 {
                return Err("could not read bitmap".into());
            }
            to_png(buf, width as u32, height as u32)
        }
    }

    /// Turns the BGRA buffer into straight-alpha RGBA, whichever way the shell filled it.
    fn to_png(mut buf: Vec<u8>, w: u32, h: u32) -> Result<Vec<u8>, String> {
        let all_alpha_zero = buf.chunks_exact(4).all(|p| p[3] == 0);
        let premultiplied = !all_alpha_zero
            && buf
                .chunks_exact(4)
                .all(|p| p[0] <= p[3] && p[1] <= p[3] && p[2] <= p[3]);
        for p in buf.chunks_exact_mut(4) {
            let (b, g, r, mut a) = (p[0], p[1], p[2], p[3]);
            if all_alpha_zero {
                a = 255;
            }
            let (r, g, b) = if premultiplied && a > 0 && a < 255 {
                let f = |c: u8| ((c as u32 * 255 + a as u32 / 2) / a as u32).min(255) as u8;
                (f(r), f(g), f(b))
            } else {
                (r, g, b)
            };
            p[0] = r;
            p[1] = g;
            p[2] = b;
            p[3] = a;
        }
        let mut out = Vec::new();
        {
            let mut enc = png::Encoder::new(&mut out, w, h);
            enc.set_color(png::ColorType::Rgba);
            enc.set_depth(png::BitDepth::Eight);
            let mut writer = enc.write_header().map_err(|e| e.to_string())?;
            writer.write_image_data(&buf).map_err(|e| e.to_string())?;
        }
        Ok(out)
    }

    pub fn data_url(path: &str, size: i32, thumbnail: bool) -> Result<String, String> {
        let png = icon_png(path, size, thumbnail)?;
        Ok(format!(
            "data:image/png;base64,{}",
            base64::engine::general_purpose::STANDARD.encode(png)
        ))
    }
}

#[cfg(windows)]
pub use imp::data_url;

#[cfg(not(windows))]
pub fn data_url(_path: &str, _size: i32, _thumbnail: bool) -> Result<String, String> {
    Err("icons are only available on Windows".into())
}
