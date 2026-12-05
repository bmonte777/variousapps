# MyMavic4

Personal subject-to-mission planner for the **DJI Mavic 4 Pro** (RC Pro 2, DJI Fly waypoints). Give it a subject — a name, coordinates or a map tap — and it plans the whole capture: Gaussian-splat rings sized to the real building, a 70 mm detail ring, golden-hour cinematic shots and a loading test, all checked against the surrounding buildings, corrected for the take-off ground height and split by battery and DJI Fly's 200-waypoint limit. It exports a ready mission pack and, on Windows, loads it onto the controller.

**Platforms:** Xiaomi Pad 7 (Android tablet) and Windows 11. Projects sync between them through a secret Gist. Maps and terrain from MapTiler.

## Status

| Phase | What | State |
|---|---|---|
| 1 | **Planning engine** (`src/lib/engine`) | ✅ built and tested |
| 2 | Windows app: subject / area / corridor planning, take-off, options, checks with one-click fixes, export | ✅ |
| 3 | Controller upload from Windows — USB debugging (bundled adb) or Windows file transfer (MTP) | ✅ built, to be tried on the real RC Pro 2 |
| 4 | Light & weather: sun times, 14-day verdicts, hour-by-hour wind strip | ✅ |
| 5 | Façade scan, area grid / crosshatch / oblique, corridor, extra video shots, terrain following, cold/wind battery splitting, resume-from-point, post-flight photo gap check | ✅ |
| 6 | Maps: Esri / DGT OrtoSat 2023 / MapTiler / OSM switcher, search via Esri + OSM + MapTiler, “Test connections” | ✅ |
| 7 | **LiDAR heights** from DGT's 2024 national survey (signed-in download, disk cache): measured buildings, unmapped trees/poles, subject walls/top/towers, 5 m ground grid | ✅ built, to be tried with a DGT account |
| 8 | **3D view** (Google photorealistic 3D via Maps JavaScript): flight paths in the air, orbit, drone's-eye view per waypoint | ✅ built, needs a Google key |
| 9 | **Android tablet build** (Tauri, same code; controller loading stays on Windows) | ✅ |
| 10 | Panoramas (line/spot super-resolution), camera modes, fly-through capture, target detail, exposure advisor, sun extras, wind go/no-go, wind-aligned grids, subject types, KML/KMZ import, sharpness check, spirals, chained flights, WebODM/Postshot/RealityScan settings, dji.go.v6 | ✅ |
| 11 | **Splat coverage check**: LiDAR (or outline) 3D model, every wall/roof point counted for views from distinct directions, weak zones, one-click gap-fill flight, after-flight check from real photos | ✅ |
| — | UI design | after the apps are finished (Bruno's design) |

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
| `patterns2.ts` | Façade scan (serpentine rows square-on to chosen sides), area grid / crosshatch / oblique 4 and 5, corridor passes, and the push-in, pull-out, truck, crane and arc video shots. |
| `areaplan.ts` | Area (mission A) and corridor (mission K) plans with terrain-following heights. |
| `terrain.ts` | Terrain grid around the flights; warns (with a raise fix) where a point gets too close to the ground. |
| `split.ts` | Battery budget shortened for cold and wind; splits long missions between ring/pass groups; resume-from-point copies. |
| `photos.ts` | Reads DJI photo metadata, matches photos to planned points, builds a re-fly mission for the gaps. |
| `lidar.ts` | PT-TM06 (EPSG:3763) projection, DGT MDS/MDT tiles as one surface, measured obstacle heights, unmapped trees/poles/cranes as new obstacles, subject wall/top/tall-part measurement, ground grid. |
| `camera.ts` | Camera modes (100/25 MP, 70 mm, 168 mm): interval, file size, detail (mm/px), height/distance for a wanted detail, blur limit, fly-through speed, storage. |
| `exposure.ts` | Exposure advisor: shutter, aperture, ISO, ND, CPL, white balance, format and focus from the sun, sky and kind of shot. |
| `pano.ts` | Super-resolution panoramas: line (slide sideways, rows per stop) and spot (columns on a tiny circle). |
| `presets.ts` | Subject types (castle, church, tower, statue, house, ruins, tree, façade, bridge, wall, village, quarry). |
| `kml.ts` | KML/KMZ outline import. |
| `sharpness.ts` | Laplacian sharpness and soft-photo detection for the gap check. |
| `processing.ts` | WebODM presets (16 GB RAM) and Postshot / RealityScan settings written into each pack. |
| `coverage.ts` | Splat coverage: height model (LiDAR or blocks), wall/roof samples, frustum + facing + detail + line-of-sight checks, distinct-direction tally, weak zones, greedy gap-fill viewpoints. |
| `summary.ts` | Plain-text summary written into every pack. |
| `export.ts` | Mission pack: KMZs, Google Earth KML with camera notes, GPX (take-off + ground-photo loop) for CoMaps, plan JSON. |

### Checks

`npm test` — 87 tests, including a byte-for-byte match of the Alter do Chão splat mission against the hand-planned reference file, structural KMZ validation, the auto-planner on the real castle footprint (ring sizes, headings, height offset, no clearance dangers, splitting, presets), the full upload sequence on a simulated controller, and the input parsers.

`npm run plan -- tests/fixtures/alter-project.json out` — plans a project file end to end and writes the pack.
