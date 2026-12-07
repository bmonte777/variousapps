---
version: 1
slug: "src-app-svelte"
primary_target: "src/App.svelte"
related_targets: ["src/ui/Timeline.svelte","src/ui/Stick.svelte","src/app.css"]
---

# Surface: simulator screen (src/App.svelte)

Mode: Operate. Single-screen app: Windows desktop first (1366–1920 wide), Android phone landscape (844×390) must work fully.
Audience and job: one drone pilot rehearsing a two-battery ship shoot; reads picture, telemetry, sticks and shot card together while the plan plays. Constraints: every existing function, deep link and keyboard shortcut stays; offline (fonts self-hosted); low-end Android GPUs.
Chosen direction: "One Shot at a Time" (full-bleed media surface), picked by the user on the decision page.

## Direction contract

THESIS: The camera picture owns the whole screen and each phase is one complete state, one snap from the next; refuses the dashboard of opaque panels boxing the picture in.

OWN-WORLD: Black and the picture itself; white type and white drawn glyphs are the only interface colour; soft black scrims at the bottom and top edges carry text. Red only for REC and critical clearance, yellow (#ffd60a) only for warnings. Display voice: Antonio (tall condensed) for the phase number; Archivo for everything else with tabular numerals. Controls are standard: buttons, selects, segmented toggles, switches, a slider timeline.

STORY: The pilot sees the shot first, reads what this phase is for low-left, checks the numbers top-right, steps phase by phase (↑/↓, [ ], wheel or swipe over the caption) and opens the full shot card in place when needed.

FIRST VIEWPORT: Picture edge to edge. Top-left: REC/STBY status, lens, clock, ship select, PiP when not in drone cam. Top-right: dense telemetry grid, right-aligned. Right edge: vertical glyph rail (4 views, Look, Export, Info). Low-left on the scrim: phase number at 72px, name, camera line, two-line purpose, "More" expands in place, "Next" line naming the phase one snap away. Bottom: transport, timeline, both sticks.

FORM: Challenger pop-culture-shelf-vertical-video-feed-surface, fused (competitive verdict, chosen by user); seed:b32377dbd12d29e2. Signature move: phase-to-phase snap — the caption block is the feed item; stepping replaces it with a hard upward snap and names the next phase in waiting.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
