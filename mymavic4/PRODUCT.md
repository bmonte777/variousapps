# Product

<!-- impeccable:product-schema 1 -->

Scope: MyMavic4 only. This file adds to the collection-wide `../PRODUCT.md` (one user, house rules, Gist sync, locale, devices) and does not repeat it. Where the two differ, this file wins for MyMavic4.

## Platform

web

One Svelte 5 + Vite + TypeScript UI, wrapped by **Tauri 2 for both Windows 11 and Android** (the Xiaomi Pad 7), not Capacitor. The design language is web. Loading missions onto the controller works only on Windows (bundled adb or MTP), so the Android build hides the Controller page.

## Users

Bruno, flying his DJI Mavic 4 Pro with the RC Pro 2 and DJI Fly. He plans at the PC first, often the evening before a flight: he picks the subject, sets the take-off point, reviews the checks, exports the pack and loads it onto the controller. On site, the Pad 7 is for confirming weather, light and clearance, making small changes, and running the after-flight photo gap check.

## Product Purpose

MyMavic4 turns a subject into a complete DJI Fly waypoint capture. Give it a name, coordinates or a map tap, and it plans everything: Gaussian-splat rings sized to the real building, a 70 mm detail ring, golden-hour cinematic shots and a loading test. It checks all of it against the surrounding buildings and terrain, splits it by battery and DJI Fly's 200-waypoint limit, and exports a mission pack. On Windows it also loads that pack onto the controller.

Captures serve three ends, all confirmed:

- his own Gaussian splats and cinematic film of heritage subjects;
- paid or client work, where a mission produces a deliverable for someone else;
- practice and rehearsal before an important flight.

Success means arriving on site with a plan that flies first time, has no clearance surprises, and comes home with enough distinct views for a clean splat. If it doesn't, the gap check produces a re-fly mission for what was missed, so the subject never needs a second trip.

## Positioning

It plans from the subject outward, using measured geometry. Ring radius and height come from the real footprint and wall heights (OSM, then DGT 2024 LiDAR). Obstacles come from the town around the subject. Ground height comes from terrain data. The output is byte-exact to the KMZ that DJI Fly writes for the Mavic 4 Pro (WPML 1.0.2, drone enum 68), so it loads straight into the controller's own app with no conversion and no third-party flight app. Generic waypoint planners draw paths on a map. MyMavic4 knows the drone, the camera modes, the processing tools downstream, and Portugal's national LiDAR survey.

## Operating Context

- **Flow:** Projects → Plan (map, subject, take-off, options, checks with one-click fixes) → 3D view → Missions → Controller (Windows) → fly → after-flight gap check from the real photos. A separate Light & weather page gives sun times, 14-day verdicts and an hour-by-hour wind strip.
- **Pages today:** Projects, Plan, 3D view, Missions, Controller, Light & weather, Settings. Plan and 3D view are full-bleed maps with the controls floating over them.
- **Places:** Portuguese heritage sites (the Alter do Chão castle is the reference project). The LiDAR, ortho imagery and projection (PT-TM06 / EPSG:3763) are Portugal-specific.
- **What leaves the app:** the mission pack, which holds DJI Fly KMZs, a Google Earth KML with camera notes, a GPX (take-off point and ground-photo loop) for CoMaps, the plan as JSON, a plain-text summary, and WebODM / Postshot / RealityScan settings. Missions on the controller live in `Android/data/dji.go.v5/files/waypoint/<UUID>/<UUID>.kmz`, written over placeholder missions created in DJI Fly.
- **Sibling apps:** Drone Logbook (flight log for the same drone), HDMI Viewer (RC Pro 2 feed on the Pad 7), Cruise Pre-Vis (Mavic 4 Pro shot rehearsal). None of them exchanges data with MyMavic4 yet.

## Capabilities and Constraints

- **Engine** (`src/lib/engine`): no UI and no platform code, so it runs in the app and in Node tests. `npm test` runs 87 tests, including a byte-for-byte match against a hand-planned reference mission.
- **Mission types:** splat rings (S, split into S1/S2/…), detail ring (D), façade scan (F), cinematic shots (C1 golden-hour orbit, C2 rising reveal, C3 top-down rise and spin), loading test (T0), area grid / crosshatch / oblique (A), corridor (K), plus push-in, pull-out, truck, crane, arc, spirals, panoramas and fly-throughs. Planning presets: quick, standard, high, maximum.
- **Subject types:** castle / fort, church / chapel, tower / lighthouse, statue / monument, house / villa, ruins, tree, façade, bridge / viaduct, city wall / aqueduct, village / site map, quarry / round site.
- **Checks:** clearance for every waypoint, leg, climb-out and return home; terrain proximity; battery budget shortened for cold and wind; the 200-waypoint limit; splat coverage (distinct-direction tally per wall and roof point, weak zones, one-click gap-fill flight); wind go/no-go; sharpness of real photos.
- **Advice:** camera modes (100/25 MP, 70 mm, 168 mm), detail in mm/px, exposure (shutter, aperture, ISO, ND, CPL, white balance) from his own filter kit and video frame rate.
- **Services, all optional and degrading:** MapTiler (maps, terrain, search; key), Esri / DGT OrtoSat 2023 / OSM imagery, Overpass, Open-Meteo, Nominatim, DGT LiDAR (account sign-in, disk cache), Google photorealistic 3D (key). Settings has a "Test connections" check.
- **Terminology to keep:** subject, take-off, mission, mission pack, ring, waypoint (wp), loading test, splat, gap check, placeholder mission.
- **Status:** controller upload and DGT LiDAR are built but not yet tried on the real RC Pro 2 and a real DGT account. The UI design phase comes next.

## Brand Commitments

- The name is **MyMavic4**, written that way.
- The collection house rules apply in full, including **about five named themes drawn from the app's subject, each with Day and Night**. Today's single look (frosted glass over a full-bleed map, orange accent, Barlow) is a working placeholder, not a commitment. The themes are designed in the UI design phase.
- **Visual world: the drone-app category standard, played straight** (chosen 2026-12-05, over subject-born alternatives). The bar is the craft of **DJI FlightHub 2 / Pilot 2**: map-first, precise, information-dense mission planning that reads instantly as a professional drone tool. No novelty world, no irony, no smuggled quirk. The themes vary within that standard.
- **Layout:** Plan and 3D view keep the full-bleed map, with controls floating over it.
- Each mission ID has a fixed colour on the map (`src/lib/colors.ts`). Treat that as a data encoding to keep consistent, not as a palette.

## Evidence on Hand

- `README.md`: the phase table and the role of each engine file.
- `tests/fixtures/`: the Alter do Chão reference project (`alter-project.json`), real DJI Fly KMZs (loading test, rising reveal, 145-waypoint splat mission), local OSM data and the reference planning script.
- The current UI in `src/ui/` shows the working flow and page set.
- No screenshots, no user guide and no client case studies exist yet. Paid work is a confirmed use, but there are no named clients, deliverables or testimonials. Future work must not invent them.

## Product Principles

1. **Plan from the real subject.** Use measured footprints, heights, terrain and obstacles before estimates, and say plainly when a value is an estimate.
2. **What it exports must fly.** Write exactly the format DJI Fly expects, verify it after writing, and keep the loading test first.
3. **Warn with a fix attached.** Every check that finds a problem offers the change that solves it.
4. **One visit per subject.** Battery splits, resume-from-point, coverage checks and the photo gap check all exist so a capture gets finished in the field.
5. **Desk for depth, tablet for the field.** The full planning depth lives at the PC. The Pad 7 makes on-site confirmation and quick changes easy.
