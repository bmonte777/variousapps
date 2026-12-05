---
name: MyMavic4
description: A professional drone mission planner in the category standard, played straight at full craft.
colors:
  # Graphite (default theme), Day. Canonical source is OKLCH in src/app.css; every neutral is
  # derived from the theme's hue and tint, so other themes shift these by hue only.
  surface-bg: "oklch(0.952 0.0077 255)"
  surface-panel: "oklch(0.995 0.0025 255)"
  surface-panel-2: "oklch(0.968 0.007 255)"
  surface-raised: "oklch(1 0 0)"
  surface-field: "oklch(0.99 0.0035 255)"
  line: "oklch(0.9 0.0098 255)"
  line-strong: "oklch(0.82 0.0112 255)"
  ink: "oklch(0.23 0.0154 255)"
  ink-2: "oklch(0.37 0.014 255)"
  mute: "oklch(0.49 0.0126 255)"
  accent: "oklch(0.56 0.165 256)"
  accent-ink: "oklch(0.5 0.165 256)"
  on-accent: "#ffffff"
  accent-soft: "color-mix(in oklab, oklch(0.56 0.165 256) 13%, oklch(0.995 0.0025 255))"
  good: "oklch(0.52 0.13 152)"
  caution: "oklch(0.5 0.12 62)"
  danger: "oklch(0.53 0.19 26)"
  # Graphite, Night
  night-surface-bg: "oklch(0.165 0.007 255)"
  night-surface-panel: "oklch(0.218 0.0077 255)"
  night-surface-panel-2: "oklch(0.192 0.007 255)"
  night-surface-raised: "oklch(0.262 0.0084 255)"
  night-surface-field: "oklch(0.188 0.007 255)"
  night-line: "oklch(0.3 0.0091 255)"
  night-line-strong: "oklch(0.38 0.0098 255)"
  night-ink: "oklch(0.955 0.0042 255)"
  night-ink-2: "oklch(0.84 0.0063 255)"
  night-mute: "oklch(0.71 0.0077 255)"
  night-accent: "oklch(0.68 0.165 256)"
  night-accent-ink: "oklch(0.78 0.1485 256)"
  night-on-accent: "#08152b"
  night-good: "oklch(0.76 0.14 152)"
  night-caution: "oklch(0.8 0.13 75)"
  night-danger: "oklch(0.72 0.16 24)"
  # Theme accents (Day / Night)
  accent-ortho: "oklch(0.57 0.115 222)"
  accent-ortho-night: "oklch(0.74 0.115 222)"
  accent-splat: "oklch(0.54 0.17 296)"
  accent-splat-night: "oklch(0.7 0.17 296)"
  accent-alentejo: "oklch(0.74 0.135 74)"
  accent-alentejo-night: "oklch(0.78 0.135 74)"
  on-accent-alentejo: "#2a1c02"
  accent-atlantico: "oklch(0.55 0.105 192)"
  accent-atlantico-night: "oklch(0.74 0.105 192)"
  # Fixed mission-ID encoding (src/lib/colors.ts): data, not palette. Never themed.
  mission-t0: "#f08c00"
  mission-s1: "#e0245e"
  mission-s2: "#ff8fab"
  mission-s3: "#c9184a"
  mission-d: "#13a06a"
  mission-c1: "#e0a800"
  mission-c2: "#20c997"
  mission-c3: "#adb5bd"
typography:
  headline:
    fontFamily: "Archivo Variable, Archivo, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 640
    lineHeight: 1.2
    letterSpacing: "-0.012em"
  title:
    fontFamily: "Archivo Variable, Archivo, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 620
    lineHeight: 1.3
    letterSpacing: "-0.005em"
  title-panel:
    fontFamily: "Archivo Variable, Archivo, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 650
    lineHeight: 1.3
  body:
    fontFamily: "Archivo Variable, Archivo, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
  control:
    fontFamily: "Archivo Variable, Archivo, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 560
    lineHeight: 1.2
  label:
    fontFamily: "Archivo Variable, Archivo, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 520
  table-head:
    fontFamily: "Archivo Variable, Archivo, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
  code:
    fontFamily: "ui-monospace, Cascadia Mono, Consolas, monospace"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
spacing:
  gap: "10px"
  control-height: "32px"
  control-height-coarse: "48px"
  bar-height: "48px"
  bar-height-coarse: "56px"
  rail-width: "56px"
  plan-panel-width: "clamp(340px, 30vw, 400px)"
  page-max: "1180px"
components:
  button:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    padding: "5px 12px"
    height: "{spacing.control-height}"
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.md}"
    padding: "5px 12px"
    height: "{spacing.control-height}"
  button-on:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.md}"
  button-icon:
    backgroundColor: "transparent"
    textColor: "{colors.mute}"
    rounded: "{rounded.md}"
    width: "{spacing.control-height}"
    height: "{spacing.control-height}"
  input:
    backgroundColor: "{colors.surface-field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "5px 10px"
    height: "{spacing.control-height}"
  segmented:
    backgroundColor: "{colors.surface-panel-2}"
    rounded: "{rounded.md}"
    padding: "2px"
  segmented-on:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.sm}"
  top-bar:
    backgroundColor: "{colors.surface-panel}"
    textColor: "{colors.ink-2}"
    height: "{spacing.bar-height}"
  float-panel:
    backgroundColor: "{colors.surface-panel}"
    rounded: "{rounded.lg}"
  page-panel:
    backgroundColor: "{colors.surface-panel}"
    rounded: "{rounded.lg}"
    padding: "16px 18px"
  notice:
    backgroundColor: "{colors.surface-panel-2}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "8px 12px 8px 30px"
  mission-chip:
    backgroundColor: "{colors.surface-panel-2}"
    rounded: "{rounded.md}"
    padding: "3px 6px 3px 8px"
  table-head:
    backgroundColor: "{colors.surface-panel-2}"
    textColor: "{colors.mute}"
    typography: "{typography.table-head}"
    padding: "9px 12px"
---

# Design System: MyMavic4

## Overview

**Creative North Star: "The Flight Desk"**

MyMavic4 reads at a glance as a professional drone mission planner: the DJI FlightHub 2 / Pilot 2 category standard, played straight and finished with care. The map is the ground; everything else is an opaque, tightly cornered instrument panel sitting on it. A solid top bar carries the brand mark, the page tabs and the theme controls. Below it, Plan and 3D view are full-bleed maps with a floating tool rail on the left, the plan panel on the right and the mission strip along the bottom. The other pages (Projects, Missions, Controller, Light & weather, Settings) are one scrolling column of bordered panels and dense tables on the tinted background.

Density is high and calm. One workhorse sans with tabular figures, a 14px base, hairline dividers and square colour chips carry the information load. One accent marks selection and the primary action, and nothing else. State colours (good, caution, danger) are fixed in hue in every theme, and the mission-ID colours are a data encoding that never changes. Five named themes vary only the tint of the neutrals and the accent, each with Day and Night.

The system rejects the frosted-pill consumer look this app used before, decorative glass and gradients, display faces in labels, and novelty worlds.

**Key Characteristics:**
- Full-bleed map with opaque floating panels; solid 48px top bar on every page.
- Neutrals derived in OKLCH from one theme hue and tint; derived mixes in `color-mix(in oklab, ...)`.
- One accent, used for selection and primary actions only.
- Archivo variable for everything, tabular figures throughout.
- Tight corners (4 / 6 / 8px), hairline 1px borders, one soft shadow for floating surfaces.
- 32px controls at the desk, 48px under a coarse pointer (the Pad 7).

## Colors

A quiet, hue-tinted neutral field with one saturated accent, fixed state colours, and a separate, untouchable data encoding for missions.

### Primary
- **Survey Blue** (accent, Graphite): the selected tab underline, the active tool in the rail, the brand mark tile, primary buttons ("Plan the missions", "Export"), focus rings, checkbox and caret colour. `accent-ink` is the slightly darker (Day) or lighter (Night) variant for accent-coloured text and links on panels; `on-accent` is the text on an accent fill.
- **Theme accents:** Ortho (survey cyan, h222), Splat (point-cloud violet, h296), Alentejo (ochre, h74, with dark text on the accent), Atlântico (teal, h192). Each has its own Day and Night lightness and its own on-accent colour.

### Neutral
- **Background** (`surface-bg`): the page background behind non-map pages and under the map.
- **Panel** (`surface-panel`): floating panels, page panels, the top bar, table wrappers.
- **Panel Recess** (`surface-panel-2`): panel headers and footers, table heads, segmented-control tracks, list buttons, mission chips, info notices.
- **Raised** (`surface-raised`): default buttons and the selected segment, one step brighter than the panel.
- **Field** (`surface-field`): text inputs and selects.
- **Hairline / Hairline Strong** (`line`, `line-strong`): dividers and panel borders / control borders and the scrollbar thumb.
- **Ink, Ink 2, Mute**: primary text / secondary text and labels / placeholders, table heads, meta.

### State
- **Good** (green, h152), **Caution** (amber, h62 Day, h75 Night), **Danger** (red, h26 / h24). Each has a soft fill mixed into the panel (11 to 13%) for notices and toasts.

### Mission encoding
- Each mission ID has a fixed colour (T0 orange, S1/S2/S3 crimson to pink, D green, C1 gold, C2 mint, C3 grey). It appears on map paths, waypoints and the square chips in the mission strip and tables.

### Named Rules
**The Two Knobs Rule.** A theme sets only the neutral hue and tint (`--hue`, `--tint`) and the accent (`--acc-h`, `--acc-c` and its Day/Night lightness and on-accent colour). Every other colour is derived. A new theme adds one `:root[data-palette]` block and nothing else.

**The One Accent Rule.** The accent means "selected" or "do this next". It never decorates, never fills a section, and never stands in for a state colour.

**The Data Is Not Palette Rule.** Mission colours and map layer colours are fixed encodings. They never follow the theme, and no theme accent may be chosen to collide with them (this is why Graphite is blue: orange and gold are T0 and C1).

## Typography

**Font:** Archivo Variable (with Archivo, system-ui, sans-serif), weight axis only. Code uses ui-monospace (Cascadia Mono, Consolas).

**Character:** one neutral grotesque, worked through fine weight steps (400 to 680) rather than a second family; tabular figures everywhere so coordinates, heights and times align.

### Hierarchy
- **Headline** (640, 22px, 1.2, -0.012em): page titles on non-map pages.
- **Title** (620, 16px, 1.3): section headings on pages.
- **Panel title** (650, 15px): the plan panel header, its numbered sections ("1 · Subject", "2 · Take-off", "3 · What to capture"), card and settings section heads, the brand word (680).
- **Body** (400, 14px, 1.45, max 75ch): running text and table cells (13px in tables).
- **Control** (560, 14px, 1.2): buttons; primary buttons step up to 620.
- **Label** (520, 13px, ink-2): field labels above inputs; inline labels drop to 450.
- **Table head** (600, 12px, mute, sentence case).

### Named Rules
**The Weight Not Size Rule.** Hierarchy inside panels comes from weight steps (450 / 520 / 560 / 620 / 650) on a tight 12 to 16px range, not from large sizes. The type scale tops out at 22px.

**The Tabular Rule.** `font-variant-numeric: tabular-nums` is on at the body. Every number in the app sits on a fixed-width figure.

## Layout

The shell is a solid top bar (48px, 56px on coarse pointers, plus the safe-area inset) over a `main` area that fills the rest. On Plan and 3D view the map fills `main`; floating surfaces inset from its edges by the 10px gap. The tool rail is 56px wide at the left; the plan panel is `clamp(340px, 30vw, 400px)` at the right, collapsible to a reopen button; the mission strip (58px) runs between them along the bottom; hints centre at the top between rail and panel. The map's padding follows these panels so framing never hides under them.

Non-map pages are one scrolling column, max 1180px wide, padded 26px top and at least 28px at the sides.

Responsive behaviour:
- **Coarse pointer** (the Pad 7): control height 48px and bar height 56px.
- **Portrait up to 1200px, or any width up to 760px:** the plan panel becomes a bottom sheet at 52% of the height, full width between the gaps; the mission strip rides on top of it. 3D view follows the same rule.
- **Up to 1240px:** the project name leaves the top bar. **Up to 1020px:** the brand word goes, leaving the mark. **Up to 640px:** the theme select hides.
- **Android:** the Controller tab is hidden (loading onto the controller works only on Windows).

Spacing is an even, small rhythm: 2 / 4 / 6 / 8 / 10 / 12 / 16px, with 10px as the structural gap.

## Elevation & Depth

Two levels: things on the page, and things floating on the map. Page panels are flat with a hairline. Floating surfaces (rail, plan panel, mission strip, hints, map controls, toasts) are opaque panels with a hairline and one soft, hue-tinted two-layer shadow. Inside panels depth is tonal: the recessed `panel-2` for heads, footers and tracks; the brighter `raised` for buttons and the selected segment.

### Shadow Vocabulary
- **Float** (Day: `0 1px 2px oklch(0.2 0.02 hue / 0.1), 0 8px 24px -6px oklch(0.2 0.02 hue / 0.18)`; Night: `0 1px 2px oklch(0 0 0 / 0.35), 0 10px 28px -6px oklch(0 0 0 / 0.5)`): every surface floating over the map.
- **Segment lift** (`0 1px 2px oklch(0 0 0 / 0.12)`): the selected segment in a segmented control.
- **Focus halo** (`0 0 0 3px` accent at 22%): focused inputs and selects.

### Named Rules
**The Opaque Panel Rule.** Floating panels are solid. No backdrop blur, no translucency on panels; only the small MapLibre scale and attribution chips sit at 88% panel.

## Shapes

Tight, consistent corners: 4px for small inner parts (selected segments, code, scale chip), 6px for controls, notices and chips, 8px for panels, cards, toasts and the plan panel. Status marks and mission chips are near-square (2px radius), never round dots. Borders are always 1px hairlines; the selected tab is marked by a 2px accent underline that scales in from the centre. Off (hidden) mission chips switch to a dashed border.

## Components

### Buttons
Quiet, solid and exact.
- **Shape:** gently squared (6px), 32px tall (48px on touch), 5px 12px padding, icon gap 6px.
- **Default:** raised fill, strong hairline, ink text; hover and press mix 5% / 10% ink into the fill.
- **Primary:** accent fill and border, on-accent text, weight 620; hover and press mix 12% / 22% ink into the accent. The full-width "Plan the missions" variant is 6px taller at 15px.
- **On (toggled):** accent-soft fill, accent-line border, accent-ink text.
- **Icon / close:** square, transparent, mute icon; hover shows the ink hover wash.
- **Link:** underlined accent-ink text, no box.
- **Small:** 13px, 4px shorter.
- **Disabled:** 45% opacity.

### Segmented control
A recessed `panel-2` track (2px padding, 6px corners) holding transparent segments; the selected segment is raised with a hairline, a faint lift and accent-ink text at 640. Used for Day / Night / Auto, the plan kind (Subject / Area / Corridor / Panorama) and other exclusive choices.

### Inputs / Fields
- **Style:** field fill, strong hairline, 6px corners, 32px tall; labels sit above in 13px ink-2.
- **Hover:** border darkens toward ink.
- **Focus:** accent border plus a 3px accent halo at 22%.
- **Select:** native appearance removed, a stroked chevron at the right. Numeric inputs (`num`) are 84px and right-aligned.

### Navigation
The top bar holds the brand (accent tile with the drone icon, "MyMavic4" at 680, a hairline slash, then the project name in ink-2), the page tabs (ink-2 at 540; the current page goes ink at 640 with a 2px accent underline), and at the right the theme select and the Day / Night / Auto segmented control with sun, moon and desktop icons.

### Tool rail
A 56px floating column of stacked icon-over-label buttons (10.5px labels). The active tool is a solid accent tile with on-accent icon and label.

### Plan panel
A floating 8px panel with a recessed header (46px, title and collapse button), a scrolling body of numbered sections divided by hairlines, and a recessed footer holding the primary action. Grouped notices and list buttons inside it are stacked flush in one bordered group with hairline separators. In portrait it becomes the bottom sheet.

### Notices
A tinted box (6px corners, hairline in the state colour at 32 to 40%) with a small leading state mark: danger is a rotated square, caution a square, info and good are circles. Levels: danger, caution, info, good. A notice that finds a problem carries its fix button inside.

### Mission strip and chips
A floating bar of mission chips (square 10px colour mark, ID in 680, points and time in mute 11.5px, an eye toggle) with the Export primary at the right. Overflowing chips fade out at the right edge with a mask. The same square colour mark appears in tables.

### Tables
Full width, 13px tabular, 9px 12px cells, hairline rows, a recessed head in 12px mute 600, numeric columns right-aligned, a 3% ink wash on row hover. Wrapped in an 8px bordered panel on pages.

### Toasts
Floating panels centred above the mission strip: a busy toast with an accent spinner ring, and an error toast on the danger-soft fill with a close button. They rise 6px in over 0.2s.

## Do's and Don'ts

### Do:
- **Do** derive every new colour from the theme tokens, mixing in `color-mix(in oklab, ...)`; a new theme is one `:root[data-palette]` block setting hue, tint and accent.
- **Do** keep the accent for selection and primary actions only.
- **Do** use the fixed state colours (good, caution, danger) for state, and the mission colours from `src/lib/colors.ts` for missions, in every theme.
- **Do** make floating surfaces opaque panels with a hairline and the float shadow; 8px corners for panels, 6px for controls.
- **Do** size controls from the control-height token so the coarse-pointer 48px applies automatically.
- **Do** use Tabler outline icons at stroke 1.75, inlined through the Icon component.
- **Do** attach the fix to any notice that reports a problem.

### Don't:
- **Don't** use backdrop blur, translucent panels or decorative gradients. (A functional mask fade on an overflowing row is allowed.)
- **Don't** introduce a second typeface or a display face for labels.
- **Don't** theme the mission colours or pick an accent that collides with them.
- **Don't** mark notices with a side stripe; use the tinted box with its leading state mark.
- **Don't** use unicode glyphs as icons.
- **Don't** open modals for planning work; edits happen in the panel or in place on the map.
