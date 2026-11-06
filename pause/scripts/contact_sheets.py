"""Build the design contact sheets from the captured Pause screenshots.

This is a development-only helper. It expects `docs/screens` to contain the 20 PNGs
produced by `scripts/screenshots.mjs`.
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SCREENS = ROOT / "docs" / "screens"
DESIGN = ROOT / "design"
DESIGN.mkdir(exist_ok=True)

THEMES = [
    ("stillwater", "Stillwater", "A quiet lake before the day starts", "#356E60", "#8AC7B2"),
    ("sunroom", "Sunroom", "Warm light through an old window", "#C55E37", "#F0A36F"),
    ("fernway", "Fernway", "A field journal left open on the table", "#436B4D", "#9CC487"),
    ("nocturne", "Nocturne", "A small planetarium for your desk", "#675A93", "#B3A3F0"),
    ("sumi", "Sumi", "Ink, paper and one red seal", "#B4432D", "#E27961"),
]

FONT_PATH = Path(r"C:\Windows\Fonts")
SERIF = FONT_PATH / "georgia.ttf"
SERIF_ITALIC = FONT_PATH / "georgiai.ttf"
SANS = FONT_PATH / "segoeui.ttf"
SANS_BOLD = FONT_PATH / "seguisb.ttf"
MONO = FONT_PATH / "consola.ttf"


def font(path: Path, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(path), size)


def rounded(image: Image.Image, size: tuple[int, int], radius: int) -> Image.Image:
    image = image.convert("RGB").resize(size, Image.Resampling.LANCZOS)
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius=radius, fill=255)
    out = Image.new("RGBA", size, (0, 0, 0, 0))
    out.paste(image, (0, 0), mask)
    return out


def break_sheet(mode: str) -> Image.Image:
    day = mode == "day"
    bg = (241, 238, 228) if day else (10, 21, 20)
    ink = (30, 43, 36) if day else (236, 242, 235)
    muted = (101, 112, 103) if day else (157, 176, 165)
    faint = (145, 154, 144) if day else (105, 122, 111)
    line = (213, 207, 193) if day else (43, 59, 53)
    panel = (250, 247, 238) if day else (17, 32, 29)

    margin = 40
    gap = 26
    tile_w, tile_h = 800, 500
    label_h = 76
    header = 180
    footer = 68
    width = margin * 2 + tile_w * 3 + gap * 2
    height = header + 2 * (tile_h + label_h) + gap + footer

    sheet = Image.new("RGBA", (width, height), bg + (255,))
    draw = ImageDraw.Draw(sheet)
    draw.text((margin, 42), "FIVE ROOMS FOR A PAUSE", font=font(MONO, 14), fill=muted)
    draw.text((margin, 64), "A break should feel like stepping into another room.", font=font(SERIF, 47), fill=ink)
    label = f"{mode.upper()}  ·  {len(THEMES)} DIRECTIONS  ·  EVERY THEME SWITCHABLE IN SETTINGS"
    draw.text((width - margin, 92), label, anchor="ra", font=font(SANS_BOLD, 12), fill=muted)
    draw.line((margin, 143, width - margin, 143), fill=line, width=1)

    for index, (theme_id, name, tagline, accent_day, accent_night) in enumerate(THEMES):
        row, col = divmod(index, 3)
        x = margin + col * (tile_w + gap)
        y = header + row * (tile_h + label_h + gap)
        source = SCREENS / f"break-{theme_id}-{mode}.png"
        image = Image.open(source)
        sheet.alpha_composite(rounded(image, (tile_w, tile_h), 20), (x, y))
        draw.rounded_rectangle((x, y, x + tile_w - 1, y + tile_h - 1), radius=20, outline=line + (255,), width=1)
        accent = accent_day if day else accent_night
        draw.ellipse((x + 2, y + tile_h + 25, x + 10, y + tile_h + 33), fill=accent)
        draw.text((x + 20, y + tile_h + 16), name, font=font(SERIF, 29), fill=ink)
        draw.text((x + 20, y + tile_h + 49), tagline, font=font(SANS, 15), fill=muted)

    if len(THEMES) % 3:
        x = margin + 2 * (tile_w + gap)
        y = header + (tile_h + label_h + gap)
        draw.rounded_rectangle((x, y, x + tile_w - 1, y + tile_h - 1), radius=20, fill=panel, outline=line, width=1)
        draw.text((x + 34, y + 38), "All five rooms,", font=font(SERIF, 38), fill=ink)
        draw.text((x + 34, y + 86), "one gentle rhythm.", font=font(SERIF_ITALIC, 38), fill=ink)
        note = (
            "The full break screen is the hero. Each room has its own\n"
            "type, material, controls and Day / Night palette. Switch\n"
            "between them in Settings; Auto follows Windows."
        )
        draw.multiline_text((x + 34, y + 158), note, font=font(SANS, 18), fill=muted, spacing=9)
        draw.text((x + 34, y + 290), "THE ROOMS", font=font(MONO, 12), fill=faint)
        draw.text(
            (x + 34, y + 315),
            "Stillwater  ·  Sunroom  ·  Fernway\nNocturne  ·  Sumi",
            font=font(SANS_BOLD, 17),
            fill=ink,
            spacing=9,
        )

    draw.text((margin, height - 40), "Pause  ·  break screen  ·  1600 × 1000", font=font(MONO, 12), fill=faint)
    draw.text((width - margin, height - 40), "bmonte777 / variousapps", anchor="ra", font=font(MONO, 12), fill=faint)
    return sheet


def main_sheet() -> Image.Image:
    bg = (238, 235, 225)
    ink = (30, 43, 36)
    muted = (101, 112, 103)
    line = (211, 206, 192)
    margin = 40
    gap = 22
    tile_w, tile_h = 420, 504
    header = 150
    footer = 64
    width = margin * 2 + tile_w * 5 + gap * 4
    height = header + 2 * (tile_h + 68) + footer

    sheet = Image.new("RGBA", (width, height), bg + (255,))
    draw = ImageDraw.Draw(sheet)
    draw.text((margin, 38), "PAUSE  ·  WINDOWS 11", font=font(MONO, 13), fill=muted)
    draw.text((margin, 60), "The same small window, ten moods.", font=font(SERIF, 43), fill=ink)
    draw.line((margin, 128, width - margin, 128), fill=line, width=1)

    for row, mode in enumerate(("day", "night")):
        y = header + row * (tile_h + 68)
        draw.text((margin, y - 28), mode.upper(), font=font(MONO, 12), fill=muted)
        draw.line((margin + 58, y - 21, width - margin, y - 21), fill=line, width=1)
        for col, (theme_id, name, _tagline, _accent_day, _accent_night) in enumerate(THEMES):
            x = margin + col * (tile_w + gap)
            source = SCREENS / f"main-{theme_id}-{mode}.png"
            image = Image.open(source)
            sheet.alpha_composite(rounded(image, (tile_w, tile_h), 16), (x, y))
            draw.rounded_rectangle((x, y, x + tile_w - 1, y + tile_h - 1), radius=16, outline=line, width=1)
            draw.text((x + 4, y + tile_h + 17), name, font=font(SANS_BOLD, 15), fill=ink)
            draw.text((x + tile_w - 4, y + tile_h + 18), mode, anchor="ra", font=font(MONO, 11), fill=muted)

    draw.text((margin, height - 36), "Pause  ·  main window  ·  600 × 720", font=font(MONO, 12), fill=muted)
    draw.text((width - margin, height - 36), "bmonte777 / variousapps", anchor="ra", font=font(MONO, 12), fill=muted)
    return sheet


def main() -> None:
    day = break_sheet("day")
    night = break_sheet("night")
    day.convert("RGB").save(DESIGN / "directions-day.png", optimize=True)
    night.convert("RGB").save(DESIGN / "directions-night.png", optimize=True)

    all_sheet = Image.new("RGB", (day.width, day.height + night.height + 12), (238, 235, 225))
    all_sheet.paste(day.convert("RGB"), (0, 0))
    all_sheet.paste(night.convert("RGB"), (0, day.height + 12))
    all_sheet.save(DESIGN / "directions-all.png", optimize=True)

    main_sheet().convert("RGB").save(DESIGN / "main-windows.png", optimize=True)
    print("wrote design/directions-day.png, directions-night.png, directions-all.png and main-windows.png")


if __name__ == "__main__":
    main()
