---
name: Cruise Pre-Vis
description: A drone-shoot rehearsal screen where the live camera picture owns the display and the plan steps one phase at a time.
colors:
  ink: "#000000"
  fg: "#ffffff"
  fg-2: "rgba(255, 255, 255, 0.8)"
  fg-3: "rgba(255, 255, 255, 0.7)"
  line: "rgba(255, 255, 255, 0.2)"
  fill: "rgba(255, 255, 255, 0.1)"
  fill-hover: "rgba(255, 255, 255, 0.2)"
  sheet: "rgba(8, 8, 8, 0.94)"
  fg-2-day: "rgba(255, 255, 255, 0.92)"
  fg-3-day: "rgba(255, 255, 255, 0.8)"
  line-day: "rgba(255, 255, 255, 0.34)"
  fill-day: "rgba(0, 0, 0, 0.5)"
  fill-hover-day: "rgba(0, 0, 0, 0.7)"
  sheet-day: "rgba(0, 0, 0, 0.97)"
  rec: "#ff453a"
  warn: "#ffd60a"
  map-flight-a: "#b4b4b4"
  map-flight-b: "#767676"
  map-ship-track: "#e5e5e5"
  map-clearance: "#d8d8d8"
typography:
  display:
    fontFamily: "Antonio, Archivo, sans-serif"
    fontSize: "108px"
    fontWeight: 600
    lineHeight: 0.86
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Archivo, 'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 650
    lineHeight: 1.15
    letterSpacing: "-0.015em"
    fontFeature: "tnum"
  readout:
    fontFamily: "Archivo, 'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.01em"
    fontFeature: "tnum"
  clock:
    fontFamily: "Archivo, 'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.01em"
    fontFeature: "tnum"
  title:
    fontFamily: "Archivo, 'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 650
    lineHeight: 1.2
    fontFeature: "tnum"
  body:
    fontFamily: "Archivo, 'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "tnum"
  body-sm:
    fontFamily: "Archivo, 'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "tnum"
  control:
    fontFamily: "Archivo, 'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1
    fontFeature: "tnum"
  label:
    fontFamily: "Archivo, 'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.25
    fontFeature: "tnum"
rounded:
  key: "4px"
  frame: "6px"
  control: "8px"
  segment-inner: "7px"
  segment: "9px"
  toast: "10px"
  panel: "12px"
  full: "9999px"
spacing:
  edge: "28px"
  edge-right: "24px"
  top: "20px"
  edge-compact: "12px"
  edge-right-compact: "8px"
  top-compact: "8px"
  rail-gap: "10px"
  caption-gap: "14px"
  dock-gap: "28px"
components:
  rail-disc:
    backgroundColor: "rgba(0, 0, 0, 0.5)"
    textColor: "{colors.fg}"
    rounded: "{rounded.full}"
    size: "44px"
  rail-disc-on:
    backgroundColor: "{colors.fg}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    size: "44px"
  button-play:
    backgroundColor: "{colors.fg}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    size: "46px"
  button-ghost:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.fg}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "34px"
  button-ghost-hover:
    backgroundColor: "{colors.fill-hover}"
  button-icon:
    textColor: "{colors.fg}"
    rounded: "{rounded.full}"
    size: "38px"
  segment:
    backgroundColor: "rgba(255, 255, 255, 0.12)"
    textColor: "{colors.fg-2}"
    rounded: "{rounded.segment}"
    padding: "2px"
  segment-on:
    backgroundColor: "{colors.fg}"
    textColor: "{colors.ink}"
    rounded: "{rounded.segment-inner}"
    padding: "7px 10px"
  switch:
    backgroundColor: "rgba(255, 255, 255, 0.2)"
    rounded: "13px"
    width: "42px"
    height: "26px"
  switch-on:
    backgroundColor: "{colors.fg}"
  select-bare:
    backgroundColor: "transparent"
    textColor: "{colors.fg}"
    rounded: "{rounded.control}"
    padding: "7px 30px 7px 10px"
  popover:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.fg}"
    rounded: "{rounded.panel}"
    padding: "6px 16px 14px"
    width: "340px"
---

# Design System: Cruise Pre-Vis

## Overview

**Creative North Star: "One Shot at a Time"**

The rendered camera picture fills the screen edge to edge and is the product; the interface is a thin layer of white type and white drawn glyphs that sits on soft black scrims at the top, right and bottom edges. Nothing persistent is boxed in an opaque panel. Each flight phase is one complete state of the screen, and stepping to the next is a single hard snap of the caption, like the next item in a vertical video feed.

The screen is dense where the pilot reads numbers (a right-aligned telemetry grid, stick read-outs, a typed timeline) and quiet everywhere else. Colour belongs to the picture. The interface owns black, white and two signals: red for recording and for hull clearance at the abort limit, yellow for warnings. Day and Night are the same design at two contrast levels, never two palettes.

The same world runs on a 1920-wide desktop and on an 844×390 phone in landscape; the phone gets the same regions at a smaller scale, not a different layout.

**Key Characteristics:**
- Full-bleed live 3D picture; no shipping rasters, nothing painted over it but scrims, type and line glyphs.
- White is the only interface colour; red and yellow are signals, not accents.
- Antonio for the phase number alone; Archivo with tabular numerals for everything else.
- Engaged state is a filled white shape with black content (rail disc, segment, switch, play button).
- One signature move: the 200 ms phase-to-phase snap.

## Colors

A monochrome interface over a full-colour picture: black, white at four strengths, and two signal colours that appear only when something is true.

### Primary
- **Signal White** (`fg`): all type, all icon strokes, the play button, the engaged state of every control, the timeline playhead, the current-phase flight line on the map. It is the interface.

### Secondary
- **Record Red** (`rec`): the REC status dot and word, the "Recording" status bar during animatic export, and hull clearance below 40 m (the plan's abort limit) in the telemetry cell and the map clearance ring. Nothing else.

### Tertiary
- **Caution Yellow** (`warn`): hull clearance below 60 m (telemetry cell and map ring) and the "Abort if" heading in the shot card. Nothing else.

### Neutral
- **Black Ink** (`ink`): page background behind the canvas, content on white fills (engaged discs, segments, switch thumb, play glyph), timeline label text on solid segments.
- **Secondary White** (`fg-2` / `fg-2-day`): camera line, time, STBY, card body text, unselected segment labels, units.
- **Tertiary White** (`fg-3` / `fg-3-day`): telemetry labels, key/value terms, popover descriptions, timeline tick times.
- **Hairline** (`line` / `line-day`): 1px borders on discs, ghost buttons, popovers, sheet, PiP outline, stick well and axes.
- **Fill** (`fill`, `fill-hover` and Day variants): ghost button and select hover backgrounds. In Night it is a white wash; in Day it becomes a black wash so the control reads in sunlight.
- **Sheet** (`sheet` / `sheet-day`): the near-opaque black of transient surfaces only: popovers, the Info sheet, the timeline tooltip, toast and status bars.
- **Map greys** (`map-flight-a`, `map-flight-b`, `map-ship-track`, `map-clearance`): the plan drawn on the map view. Flight A light grey, flight B mid grey, the ship's track a dashed near-white, the current phase pure white (4.5 px, thicker). The clearance ring is grey at rest and takes `warn` or `rec` from the same thresholds as the telemetry.

### Named Rules
**The Two Signals Rule.** Red means recording or clearance under 40 m; yellow means clearance under 60 m or the abort criteria. If neither is true, the interface is black and white. No third hue, no tinted panels, no coloured hover states.

**The Contrast-Not-Colour Rule.** Day differs from Night only in scrim density, secondary text strength, hairline strength and fill polarity (`*-day` tokens, set by `data-theme="day"`). Never introduce a Day-only colour.

**The Picture Owns Colour Rule.** Anything coloured on screen is either the rendered world or one of the two signals. Map overlays are drawn in greys and white for this reason.

## Typography

**Display Font:** Antonio (with Archivo, sans-serif), self-hosted variable 100–700
**Body Font:** Archivo (with Segoe UI Variable, Segoe UI, system-ui), self-hosted variable 100–900

**Character:** A tall condensed numeral for the one thing the pilot must read from across the room, the phase id; a neutral grotesque with tabular figures for every number that changes while the plan plays, so columns never jitter.

### Hierarchy
- **Display** (Antonio 600, 108px, line-height 0.86): the phase id (A5, B11) in the caption, and nowhere else. Steps to 72px when the window is 820px tall or less and to 40px on compact.
- **Clock** (600, 22px, 1): the plan clock in the top-left status row; 16px compact.
- **Headline** (650, 26px, 1.15, balanced wrap): the phase name under the id; 23px at ≤820px height, 16px single line compact.
- **Readout** (600, 18px, 1.1): telemetry values, units at 12px 500 in `fg-2`; 17px at ≤820px height, 14px compact.
- **Sheet title** (650, 22px, 1.2): the Info sheet heading only.
- **Title** (650, 15px, 1.2): shot-card section heads (Safety, Abort if, Focus and exposure, Camera, Stick plan) and Info sheet section heads; popover group heads use 700 15px.
- **Body** (400, 16px, 1.5, max 62ch): the phase purpose, clamped to two lines until the card opens.
- **Body small** (400, 14px, 1.5): card paragraphs and lists, sheet lists, toast.
- **Control** (600, 13px, 1): button and select text; the phase select and ship select use 500 14px and 600 15px respectively.
- **Label** (500, 12px, 1.25): telemetry labels, stick captions, popover descriptions; 10.5–11px on compact.
- **Status** (700, 13px, 0.06em tracking, uppercase words): REC, STBY, PHOTO.

### Named Rules
**The One Display Rule.** Antonio sets the phase id and only the phase id. Headings, readouts and the clock stay in Archivo.

**The Tabular Rule.** `font-variant-numeric: tabular-nums` is set on the root; never switch a live number to proportional figures.

## Layout

The canvas is fixed and full-viewport; a single HUD layer sits on top with pointer events only on its controls. Regions:

- **Scrims.** Top: a vertical gradient `--scrim-top-h` tall (240px Night, 290px Day). Right: a horizontal gradient `min(560px, 42vw)` wide behind telemetry and the rail. Bottom: sized from the measured dock and caption heights (`dock + caption + 150px`, at least 34vh), so it is always dense under the text it carries. Left: hidden until the shot card opens, then fades in (`min(760px, 70vw)`). Scrim alphas are theme variables: Night top 0.62 / mid 0.45 / bottom 0.84; Day 0.86 / 0.8 / 0.94.
- **Top-left (lead).** Status row (REC/STBY/PHOTO, clock, time zone, sun, lens), the ship select beneath, then the picture-in-picture (300px wide, 16:9) when the main view is not the drone camera.
- **Top-right (telemetry).** A right-aligned 4-column grid (min 88px columns, 10px × 22px gaps) under an "Airborne m:ss" line, followed by a one-line ship summary.
- **Right edge (rail).** Vertically centred column of 44px discs with 11px labels: Cam, Chase, Map, Orbit, a 6px gap, then Look, Export, Info. Popovers open to the rail's left.
- **Low-left (caption).** Anchored 12px above the dock, `min(600px, 46vw)` wide: id row, name, camera line, two-line purpose, then "Shot card" and "Next A6 …" actions. It expands upward in place into the full shot card, capped to the space under the top-left block; the body scrolls with a fade mask.
- **Bottom (dock).** Three-column grid (`auto 1fr auto`, 28px gap): left stick, transport (play, previous, next, phase select, speeds, then the timeline), right stick, matching the controller in the pilot's hands.

Edges respect safe areas: `max(28px, inset-left)`, `max(24px, inset-right)`, `max(20px, inset-top)`, bottom `max(16px, inset-bottom)`.

**Short desktop** (height ≤ 820px): smaller display id and headline, tighter telemetry, 40px discs.

**Compact** (width ≤ 900px or height ≤ 520px; the phone in landscape): edges drop to 12/8/8px; the top scrim is 62% height; the right side becomes a row with telemetry and the rail as its own right column (36px discs, no labels), and the dock pads 52px on the right to clear it; telemetry shows the six core readouts in 3 columns with an "All readouts" toggle that restores all of them in 4 columns; the caption is `min(420px, 56vw)`, id 40px, name and camera line on one line each, purpose hidden until the card opens; the Next button shows the id only; sticks shrink to 54px without their names; the ship select hides while the card is open; the Look popover puts Display first.

### Named Rules
**The Edge-to-Edge Rule.** The picture is never inset, letterboxed by chrome or framed by a panel. Text sits on scrims, not boxes.

**The Measured Scrim Rule.** The bottom scrim is sized from the measured caption and dock, so expanding the card darkens exactly as much picture as it needs.

## Elevation & Depth

Flat at rest. Depth comes from gradient scrims and a text shadow, not from raised surfaces. Every HUD text block carries `--shade` (Night `0 1px 2px rgba(0,0,0,.55), 0 0 12px rgba(0,0,0,.35)`; Day denser) so white type survives bright sky. Drop shadows exist only on transient opaque surfaces that float above the picture.

### Shadow Vocabulary
- **Text shade** (`--shade`): every piece of HUD type over the picture.
- **Popover lift** (`box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55)`): Look and Export popovers.
- **Bar lift** (`box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5)`): toast and export status bars.
- **Tip lift** (`box-shadow: 0 6px 18px rgba(0, 0, 0, 0.5)`): timeline hover tooltip.
- **Focus halo** (`outline: 2px solid #fff; outline-offset: 2px; box-shadow: 0 0 0 5px rgba(0, 0, 0, 0.6)`): every focusable element; the black halo keeps the white ring visible over a white sky.

### Named Rules
**The Transient-Only Lift Rule.** Only things that appear and go away (popovers, sheet, toast, status bars, tooltip) are opaque and shadowed. The persistent HUD never is.

## Shapes

Round where the thumb or eye lands, soft-cornered elsewhere. Circles for the primary actions and engaged rail state (play 46px, rail discs 44px, icon buttons 38px); 8px corners on ghost buttons and selects; 9px segmented tracks with 7px inner pills; 12px on popovers and status bars; 6px on the PiP and the tooltip; 4px on key caps. The stick well is a 26-unit rounded square. Borders are single 1px hairlines; there are no thick rules, no inset bevels and no side stripes.

## Components

### Rail button (view and tool)
Glyph in a circle with a short label under it.
- **Shape:** 44px circle (40px short desktop, 36px compact), 1px hairline.
- **Rest:** half-black disc (`rgba(0,0,0,.5)`), white glyph.
- **Hover:** disc darkens to `rgba(0,0,0,.6)`, border to 50% white.
- **Engaged** (current view, or the popover it opened): filled white disc, black glyph, `aria-pressed`/`aria-expanded`. Transition 150ms.
- **Disabled:** 40% opacity while an export or ship load is busy.

### Play button
Filled white 46px circle (36px compact) with a black play/pause glyph; hover 86% white. The only always-filled control on screen.

### Ghost button
"Shot card", "Stop and save", "Cancel". 34px high (30px compact), 8px corners, `fill` background, hairline, 600 13px; hover `fill-hover`. Carries a trailing 16px chevron when it toggles.

### Next-phase button
Borderless, `fg-2` text: down chevron, "Next", the bold white id, the phase name truncated. Hover adds `fill` and white text. Steps forward one phase.

### Icon button
38px transparent circle (32px compact), hover `fill-hover`. Previous/next phase and the sheet close.

### Selects (ship, phase)
Bare text that looks like a heading until hovered: transparent, transparent 1px border, 8px corners, right chevron glyph; hover shows `fill` and hairline. `field-sizing: content`, truncated with ellipsis.

### Segmented toggle
Speeds (0.25× to 4×) in the dock and Colour/Contrast/Orbit-around in Look. Track 2px padding, 9px corners (dock track is black 35% with a hairline; popover track is white 12%); options `fg-2`, hover white; selected option is a white pill with black text. `aria-pressed` on each.

### Switch
`role="switch"`, 42×26px track, 20px thumb. Off: 20% white track, white thumb. On: white track, black thumb slid 16px. Thumb moves on 220ms `--ease-out`.

### Popover (Look, Export)
340px, `sheet` fill, hairline, 12px corners, popover lift, opens left of the rail, vertically centred. Group heads in Title; rows separated by 10% white hairlines with label, optional key cap and description on the left and the switch or segment on the right. Export rows are full-width menu items (bold title, `fg-3` description) with a 10% white hover.

### Telemetry cell
Label above value, right-aligned. When a cell has a level, label, value and unit all take the signal colour and the label gains a note ("· under 60 m"). Six cells are core (H, Speed, To ship, Hull clearance, Heading, Gimbal) and stay visible on compact.

### Caption and shot card (signature)
The phase as a feed item: Antonio id, type and elapsed/duration beside it, name, camera line, purpose. "Shot card" expands it in place, Safety first, then Abort if (heading in `warn`) with the "Then." action, Focus and exposure, Camera key/value list, Stick plan for the current third. Wheel (60px of travel, 380ms lock) or a vertical swipe over it steps one phase, swipe up for next as in a feed; when the open card overflows, the wheel scrolls the card instead, and swipes step only while the card is closed.

### Timeline
A 24px slider (`role="slider"`, keyboard focusable). Phase type is carried by how much white a segment holds: video shots solid 90% white with black labels, stills hatched (135°, 72%/28% white), moves (transit, reposition, return) 30% white, ground (preflight, takeoff, landing) 14% white. 2px gaps between segments. The current phase grows 2px above and below with a 2px white inner ring (plus a black inner ring on solid and hatched segments). Ids show only where a segment is at least 30px wide. Event ticks are 2×5px white marks above; the playhead is a 3px white bar with a black 1px edge. Hover shows a tooltip with clock, id and name. Start, middle and end times sit under it in `fg-3`.

### Control stick
An SVG figure per stick: rounded-square well (black 35%, hairline), cross axes and a half-radius ring in hairline, a 2 s trail at 40% white, a 60% white shaft and a white knob with a black edge. Caption: name, then each axis as `fg-3` label and signed percentage with a true minus sign. 84px dock size, 54px compact.

### Status bar and toast
Centred, `sheet` fill, hairline, bar lift; the export bar carries a 4px white progress line on a 20% white track, and REC in red while recording.

### Info sheet
Right-anchored dialog `min(580px, 100vw)` over a 45% black veil, `sheet` fill with a hairline left edge, close icon button focused on open, key caps for shortcuts.

### Iconography
One authored SVG family (`src/ui/Icon.svelte`): 24-unit grid, 1.75 stroke, round caps and joins, `currentColor`; play, pause, rec and small dots are filled with the same weight. Default 20px, 16px inline with text, 22px in the play button, 18px in compact discs. Icons are always `aria-hidden` and paired with a label, `aria-label` or `title`.

### Motion
- **Phase snap** (signature): on every phase change the caption body re-enters with a 40px translate over 200ms on an exponential ease-out, from below when stepping forward and from above when stepping back. Under `prefers-reduced-motion: reduce` the duration is 0.
- **Card scrim:** the left scrim fades in over 300ms `--ease-out` when the card opens.
- **Controls:** disc colour 150ms, switch track 180ms and thumb 220ms `--ease-out`. No other animation.

## Do's and Don'ts

### Do:
- **Do** keep the picture full-bleed and put every persistent piece of interface on a scrim with the text shade.
- **Do** use white for type, glyph strokes and the engaged state (white fill, black content) of every control.
- **Do** reserve `rec` for REC/recording and hull clearance under 40 m, and `warn` for clearance under 60 m and the "Abort if" heading.
- **Do** change only contrast between Night and Day, through the `*-day` tokens and scrim variables.
- **Do** set the phase id in Antonio and everything else in Archivo with tabular numerals.
- **Do** draw new icons in the Icon.svelte family (24 grid, 1.75 stroke, round joins) and pair each with a text label or accessible name.
- **Do** show a phase's type in the timeline by white density (solid, hatched, faint, fainter), never by hue.
- **Do** step phases with the 200ms snap and keep it off under reduced motion.
- **Do** use standard controls (button, select, segmented toggle, `role="switch"`, slider) with visible focus: white ring plus black halo.
- **Do** shrink the same regions on compact rather than inventing a phone layout.

### Don't:
- **Don't** add a third interface hue, tinted panels, coloured hovers or coloured map overlays; the map plan is greys and white.
- **Don't** box the persistent HUD in opaque panels; opaque `sheet` surfaces are for popovers, the Info sheet, toasts, status bars and the tooltip only.
- **Don't** use Unicode characters or emoji as icons. Arrows in key caps and the × in speed labels are text, not icons.
- **Don't** put small uppercase kickers or eyebrows above headings; the type label beside the phase id is its only companion.
- **Don't** use side-stripe accent borders, thick rules or bevels; borders are 1px hairlines.
- **Don't** use Antonio for headings, readouts or the clock.
- **Don't** add drop shadows to persistent HUD elements, or animation beyond the snap, the card scrim fade and control state transitions.
- **Don't** add shipping raster images; the picture is rendered live.
