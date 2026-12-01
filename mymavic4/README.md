# MyMavic4

Personal subject-to-mission planner for the **DJI Mavic 4 Pro** (RC Pro 2, DJI Fly waypoints). Give it a subject — a name, coordinates or a map tap — and it plans the whole capture: Gaussian-splat rings sized to the real building, a 70 mm detail ring, golden-hour cinematic shots and a loading test, all checked against the surrounding buildings, corrected for the take-off ground height and split by battery and DJI Fly's 200-waypoint limit. It exports a ready mission pack and, on Windows, loads it onto the controller.

**Platforms:** Xiaomi Pad 7 (Android tablet) and Windows 11. Projects sync between them through a secret Gist. Maps and terrain from MapTiler.

## Status

| Phase | What | State |
|---|---|---|
| 1 | **Planning engine** (this folder's `src/lib/engine`) | ✅ built and tested |
| 2 | Planner screens: subject search, footprint pick, take-off pick, options, checks, export | next |
| 3 | Controller upload from Windows (ADB over USB debugging, MTP fallback) — engine logic done, Tauri side next | in progress |
| 4 | Light & weather screens (engine done) | after 2 |
| 5 | More capture types: façade scan, area grid, resume-from-waypoint | later |
| 6 | 3D preview and photo-coverage map | later |
| — | UI design | last (chosen with a design skill) |

## The engine

No UI and no platform code — it runs in the app and in Node tests.

| File | Does |
|---|---|
| `autoplan.ts` | Subject + take-off + obstacles → missions. Ring model: distance `D` from an aim point at half wall height, elevation `e` → radius `D·cos e`, height `aimH + D·sin e`; rings raised to clear obstacles (full clearance within the lateral margin, half clearance out to twice that); cap, courtyard ring, detail ring, reveal on the sun-behind-camera side, orbit, top-down rise, loading test; merge or split by battery and waypoint limit. Presets: quick, standard, high, maximum. |
| `wpml.ts` | DJI Fly KMZ writer/reader/validator in the exact format DJI Fly writes for the Mavic 4 Pro (WPML 1.0.2 on `www.uav.com`, drone enum 68, stored ZIP, unique action IDs). Can copy the drone header from a placeholder mission. |
| `clearance.ts` | Every waypoint, leg, climb-out and return-home checked against every obstacle; warnings with fixes. |
| `controller.ts` | Loading onto the controller: placeholder detection in `Android/data/dji.go.v5/files/waypoint/<UUID>/<UUID>.kmz`, auto-pairing, backup, header copy, write, size + SHA-256 verify, DJI Fly stop/restart (`dji.go.v5`); ADB command lines for the Windows app's bundled adb. |
| `osm.ts` | Overpass query + parsing → obstacles with heights (OSM height, levels × 3 m, or marked estimates) and subject candidates. |
| `elevation.ts` | MapTiler terrain-rgb decoding (+ Open-Meteo fallback). |
| `geocode.ts` | Coordinates in any format / map links; MapTiler and Nominatim search. |
| `sun.ts` | Sunrise/noon/sunset, splat window (sun within 3° of its highest), golden windows, sun-behind-camera bearing. |
| `weather.ts` | Open-Meteo forecast → splat verdict (clear or even overcast, calm) and golden-hour verdict per day. |
| `export.ts` | Mission pack: KMZs, Google Earth KML with camera notes, GPX (take-off + ground-photo loop) for CoMaps, plan JSON. |

### Checks

`npm test` — 37 tests, including a byte-for-byte match of the Alter do Chão splat mission against the hand-planned reference file, structural KMZ validation, the auto-planner on the real castle footprint (ring sizes, headings, height offset, no clearance dangers, splitting, presets), the full upload sequence on a simulated controller, and the input parsers.

`npm run plan -- tests/fixtures/alter-project.json out` — plans a project file end to end and writes the pack.
