# Phase 3 handoff (work in progress — delete this file when Phase 3 ships)

Branch `wip/cruise-previs` holds the unfinished simulator. Merge to `main` when done.

## Done
- Scaffold copied from prop-blur: `android/` (package `pt.brunomonte.cruiseprevis`), `src-tauri/` (no plugins), `package.json`, `pnpm-lock.yaml` (pnpm 11.28.5, hoisted), `.gitignore`, `pnpm-workspace.yaml`, `svelte.config.js`.
- `tools/generate_shots.py` writes `src/data/shots.json`; `tools/build_storyboard.py` writes `docs/storyboard.md`; `tools/check_shots.py` passes.
- `docs/storyboard.md`, `docs/mission_topdown.png` copied from Phase 2.

## To do (in order)
1. `tsconfig.json`, `vite.config.ts` (base './'), `capacitor.config.ts` (appId pt.brunomonte.cruiseprevis, appName "Cruise Pre-Vis"), `index.html`.
2. `src/lib/flight.ts` — exact port of Python Hermite (tangent = (p[i+1]-p[i-1])/(t[i+1]-t[i-1]); 0 at ends and stop keys), sticks (throttle vz/6, yaw rate/60, pitch v_fwd/15, roll v_right/15), attitude (accel tilt + drag 20° at 15 m/s, max 35°), ship state, hull clearance.
3. `src/lib/scene.ts` — water, Sky shader + sun from `environment.sun`, banks from `geo.north_bank/south_bank`, bridge (deck 70 m), Cristo Rei, castle, pad, 300 m ship (bow −Z, starboard +X), drone with props and gimbal. three: X east, Y up, Z −north; rotation.y = −heading; Euler 'YXZ'.
4. Views: drone cam (16:9 / 2.39 frame), chase, ortho top-down map, free orbit; PiP drone cam.
5. Svelte HUD: phase, camera settings, two Mode 2 stick canvases, telemetry, timeline (play/pause, scrub, phase jump, 0.25–4×), Day/Night toggle, safety/abort panel.
6. `scripts/test-consistency.ts` (JS vs JSON stick means), `scripts/screenshots.mjs`.
7. New icon set; `.github/workflows/cruise-previs.yml` (tag cruise-previs-latest; CruisePrevis.apk / -Setup.exe / .msi); README (GUI steps, sources, assumptions, limitations); root README row; `Regenerate.bat`.
8. Merge to main, publish web build as Artifact, send zip, summarise Phase 3.
