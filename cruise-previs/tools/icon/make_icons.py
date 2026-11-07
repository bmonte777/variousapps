"""Builds every app icon and splash image from tools/icon/master-*.png (run render.mjs first)."""
import os
from PIL import Image, ImageDraw
D = os.path.dirname(os.path.abspath(__file__)); APP = os.path.dirname(os.path.dirname(D))
full = Image.open(os.path.join(D, "master-full.png")).convert("RGBA")
bg = Image.open(os.path.join(D, "master-bg.png")).convert("RGBA")
fg = Image.open(os.path.join(D, "master-fg.png")).convert("RGBA")
def rs(im, n): return im.resize((n, n), Image.LANCZOS)
# --- web
for n, name in [(512, "icon-512.png"), (1024, "icon-1024.png"), (180, "apple-touch-icon.png")]:
    rs(full, n).save(os.path.join(APP, "public", name))
# --- Tauri / Windows
T = os.path.join(APP, "src-tauri", "icons")
for n, name in [(32, "32x32.png"), (64, "64x64.png"), (128, "128x128.png"), (256, "128x128@2x.png"), (256, "256x256.png"), (512, "512x512.png"), (1024, "1024x1024.png"), (512, "icon.png"),
                (30, "Square30x30Logo.png"), (44, "Square44x44Logo.png"), (71, "Square71x71Logo.png"), (89, "Square89x89Logo.png"), (107, "Square107x107Logo.png"),
                (142, "Square142x142Logo.png"), (150, "Square150x150Logo.png"), (284, "Square284x284Logo.png"), (310, "Square310x310Logo.png"), (50, "StoreLogo.png")]:
    rs(full, n).save(os.path.join(T, name))
full.save(os.path.join(T, "icon.ico"), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
full.save(os.path.join(T, "icon.icns"))
# --- Android launcher
R = os.path.join(APP, "android", "app", "src", "main", "res")
square = Image.alpha_composite(bg, fg)
for dens, n in [("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)]:
    m = os.path.join(R, f"mipmap-{dens}")
    rs(full, n).save(os.path.join(m, "ic_launcher.png"))
    circ = rs(square, n); mask = Image.new("L", (n, n), 0); ImageDraw.Draw(mask).ellipse((0, 0, n - 1, n - 1), fill=255)
    out = Image.new("RGBA", (n, n), (0, 0, 0, 0)); out.paste(circ, (0, 0), mask); out.save(os.path.join(m, "ic_launcher_round.png"))
    a = int(n * 108 / 48)
    rs(fg, a).save(os.path.join(m, "ic_launcher_foreground.png"))
    rs(bg, a).save(os.path.join(m, "ic_launcher_background.png"))
# --- Android splash: icon centred on the app background
BG = (14, 20, 24, 255)
for f, (w, h) in [("drawable", (512, 512))] + [(f"drawable-{o}-{d}", s if o == "land" else s[::-1]) for d, s in
                  [("mdpi", (480, 320)), ("hdpi", (800, 480)), ("xhdpi", (1280, 720)), ("xxhdpi", (1920, 1080)), ("xxxhdpi", (2560, 1440))] for o in ("land", "port")]:
    im = Image.new("RGBA", (w, h), BG); k = int(min(w, h) * 0.32); ic = rs(full, k)
    im.paste(ic, ((w - k) // 2, (h - k) // 2), ic); im.convert("RGB").save(os.path.join(R, f, "splash.png"))
print("icons written")
