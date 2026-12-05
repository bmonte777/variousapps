---
version: 1
slug: "src-app-svelte"
primary_target: "src/App.svelte"
related_targets: ["src/ui"]
---

# MyMavic4 app UI (all seven pages + theme system)

Scope: the whole app shell and every page (Projects, Plan, 3D view, Missions, Controller, Light & weather, Settings), every component state, and the five-theme Day/Night system. Mode: Operate. Build path: code-led.

Audience and task: Bruno plans at the PC the evening before, then confirms on the Pad 7 on site (landscape 1600x1068; portrait too). The flow, features and copy already work; this phase is identity and finish, not behaviour.

Keep: every feature, the page set and order, the 1 · 2 · 3 steps, labels and copy, the fixed mission-ID colours (src/lib/colors.ts) and map layer colours, the full-bleed map with floating controls, Controller hidden on Android.

Anti-goals: decorative glass or gradients, display faces in labels, invented controls, modals, side-stripe notices, unicode glyphs as icons, new features or copy rewrites.

Open decision resolved at build: Graphite's accent is FlightHub-style blue, not orange, because orange and yellow are already mission colours on the map (T0, C1).

## Direction contract

THESIS: MyMavic4 is a professional drone mission planner and should read as one at a glance: the category standard (DJI FlightHub 2 / Pilot 2) played straight, at full craft. It refuses the frosted-pill consumer look it had and any novelty world.

OWN-WORLD: Opaque, tightly-cornered (6–8 px) panels over a full-bleed map; a solid top bar; neutrals tinted from the theme's hue in OKLCH; one accent for selection and primary actions only; fixed state colours (green ready, amber caution, red danger). One workhorse sans (Archivo) with tabular figures, 14 px base, 1.15 scale. Dense tables, hairline dividers, square mission-colour chips. Five themes vary only tint and accent: Graphite (blue), Ortho (survey cyan), Splat (violet), Alentejo (ochre), Atlântico (teal), each Day and Night.

STORY: Open a project, set subject and take-off, plan, read the checks and fix them in place, export, load onto the controller. Every state is legible without hunting.

FIRST VIEWPORT: Plan page. 48 px solid top bar: mark, MyMavic4 / project name, page tabs with an accent underline, theme select and a Day / Night / Auto switch at the right. Below it the map fills the screen. Left: a floating icon tool rail. Right: the plan panel (≈380 px), header with project name and collapse, numbered sections, the primary "Plan the missions" button. Bottom: the mission strip with colour chips and the Export primary action. In portrait the panel becomes a bottom sheet.

FORM: The category standard (the standing exit), taken by the user over the rolled direction and the pick; craft bar DJI FlightHub 2 / Pilot 2. seed:cd4a83a1ff855b87 (roll ran degraded; standard chosen).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
