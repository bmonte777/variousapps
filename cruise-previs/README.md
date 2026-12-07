# Cruise Pre-Vis

A 3D pre-visualisation tool for filming ships arriving in Lisbon with a **DJI Mavic 4 Pro** (RC Pro 2, Mode 2), taking off from Cacilhas and flying two batteries. It is for working out **where to fly to get the best pictures**: it flies the plan for you and shows what the camera sees. It runs fully offline on Windows 11 and Android.

![Head-on pull-back, drone camera](screenshots/drone-A5-headon.png)

## What it shows

- **Nine ships**, chosen from a drop-down. The shot positions scale with the ship's length, and switching ship keeps you in the same phase.

  | Ship | Size |
  |---|---|
  | **Emerald Azzurra**, modelled in Blender from our own drone photos | 110 × 16 m |
  | **Queen Mary 2**, modelled in Blender from our own drone photos | 345 × 45 m (41 m hull, 45 m over the bridge wings) |
  | Cruise ships | 180, 250, 300 and 345 m |
  | LNG carrier with spherical (Moss) tanks | 290 m |
  | Membrane LNG carrier | 295 m |
  | Q-Max membrane LNG carrier | 345 m |

  Emerald Azzurra and Queen Mary 2 are real ships, modelled from photos. The others have a generated hull and superstructure. It sails the arrival track at the planned speed, stops 100 m off the berth and is pushed alongside by harbour tugs.
- **The real place, 07:20–08:15 WET on a November morning.**
  - Shoreline, quay walls, terrain and about 39,000 buildings come from OpenStreetMap and public terrain data.
  - The 25 de Abril Bridge, Cristo Rei, the castle and the cruise terminal are at their real positions. The berth lies along the real quay (bearing 39.6°).
  - Sun position comes from the NOAA algorithm, so the sky, the light colour and the shadows follow it.
  - The river has wind waves, the ship's wake and foam.
- **A Mavic 4 Pro-sized drone.** The body tilts from acceleration and drag. The gimbal stays level and only pitches, because the Mavic 4 Pro cannot pan its camera, so the picture always points where the aircraft points.
- **Four views:**

  | View | What it is |
  |---|---|
  | Drone cam | The real lens field of view (28, 70 or 168 mm), with a 16:9 or 2.39:1 frame guide and a rule-of-thirds grid |
  | Chase | Wheel or pinch to change distance |
  | Map | North-up and auto-framed. Shows both flight paths, the current phase highlighted, the ship track, the lens field-of-view wedge and the 40 m hull-clearance box. Drag to pan |
  | Free orbit | Around the drone or the ship |

  Away from the drone cam, a picture-in-picture shows the drone camera.
- **The camera's look**, on the drone picture only:

  | Button | Key | What it does |
  |---|---|---|
  | Graded / D-Log M | L | The graded picture, or the flat picture as recorded |
  | Motion blur | B | Blur at the planned shutter speed. A shot that tracks the ship keeps the ship sharp and smears the background |
  | Depth of field | D | Blur from the real focal length and aperture, focused on the ship. The camera panel shows the near and far sharp limits |
  | Polariser | P | The filter's effect on reflections off the water |

- **HUD:**
  - phase name, purpose and focus/exposure plan;
  - camera settings: lens, resolution, fps, shutter, ISO, aperture, ND, white balance and colour profile, plus REC / PHOTO / STBY;
  - **both Mode 2 sticks, driven by the motion itself** (see below);
  - telemetry: DJI H and height above water, speed, vertical speed, distance to the ship and to the hull, distance home, heading, gimbal, yaw rate, tilt, and position relative to the ship;
  - safety notes and abort criteria for every phase.
- **Controls:** play/pause, a scrub bar coloured by phase type, jump to any phase, and speeds of 0.25×, 0.5×, 1×, 2× and 4×.
  - Keyboard: Space, ←/→ (Shift for 30 s), [ / ], 1–4, +/−, F, G, N, L, B, D and P.
  - Day / Night display toggle.

## Export

The **Export** button in the top bar saves three kinds of file. On Windows you choose where to save; on Android the file goes to *Documents › CruisePrevis* and the share sheet opens.

| Export | What you get |
|---|---|
| **Printable storyboard (PDF)** | A4 landscape: a cover page with the phase list and a map of both flights, then one page per phase with the drone camera's picture, a map of the phase, the camera settings, the stick plan by thirds, and the safety and abort notes. The pictures use the camera look that is set when you export |
| **Animatic video** | The drone camera's picture of the current shot, or of all video shots, with the shot data burnt in. It records in real time, so keep the app in front. MP4 where the device can encode it, otherwise WebM |
| **Google Earth file (KML)** | Both flights at their real heights, a pin per phase with its settings, the ship's track, and time-stamped tracks for Google Earth's time slider |

## Install

Download from the [cruise-previs-latest release](https://github.com/bmonte777/variousapps/releases/tag/cruise-previs-latest):

- **Windows 11:** open **CruisePrevis-Setup.exe** (recommended) or **CruisePrevis.msi** and finish the installer. Start it from the Start menu. If SmartScreen appears, choose *More info → Run anyway*.
- **Android phone or tablet:** tap **CruisePrevis.apk**, allow the installer when asked, then open **Cruise Pre-Vis**. Landscape works best. Tap **Phase** and **Telem** in the top bar to open the side panels.

Each build replaces the files on the same release page.

## Where the numbers come from

There is **one source of truth**. `tools/generate_shots.py` defines the ships, the ship track and every drone keyframe, and writes one plan file per ship to `src/data/ships/<ship>.json`, plus `index.json`. Each plan file then feeds three things:

- The **storyboard** (`docs/storyboards/<ship>.md`), written by `tools/build_storyboard.py`. It holds the phase cards with positions, lens, exposure, stick inputs, safety and abort criteria.
- The **simulator**. `src/lib/flight.ts` is a line-for-line port of the Python interpolation and stick maths.
- The **exports**: the storyboard PDF, the animatic and the Google Earth file are all made in the app from the same plan.

Two checks run on every build and stop the release if either fails:

- `tools/check_shots.py --all` checks, for every ship, that sticks stay within range, altitude stays at or under 120 m, the gimbal stays within limits, the 40 m hull clearance holds, phases are continuous, and every storyboard card matches the JSON.
- `scripts/test-consistency.ts` re-flies every phase in the simulator and checks that its stick inputs match the storyboard's to within 0.1 %, for all nine ships.

**Flight path.** Quintic Hermite through time-stamped keyframes, so position, speed and acceleration are all continuous. The speed at each key is (p[i+1] − p[i−1]) / (t[i+1] − t[i−1]) and the acceleration is the second divided difference; both are zero at the ends and at "stop" keys. The same rule applies to x, y, z, yaw and gimbal, and to the ship's x, y and heading.

**Sticks (Mode 2, linear response assumed):**
- Left vertical = throttle = vertical speed ÷ 6 m/s.
- Left horizontal = yaw = turn rate ÷ 60 °/s.
- Right vertical = pitch = forward speed ÷ 15 m/s.
- Right horizontal = roll = sideways speed ÷ 15 m/s.

Forward and sideways are measured relative to the aircraft's heading.

**Attitude.** Tilt toward the acceleration (a = g·tan θ), plus a drag term of 20° at 15 m/s, capped at the spec 35°. The acceleration comes straight from the path, so playback and scrubbing give identical results.

**Exposure.** Scene EV comes from the sun elevation. The ND8/PL removes 3 stops. That gives ISO 200 in Flight A and ISO 100 in Flight B, both at f/2.8 and 1/120 s (180° at 60 fps).

## Sources

- DJI Mavic 4 Pro User Manual v1.2, for flight modes, speeds, gimbal range, cameras, recording modes and RTH: <https://dl.djicdn.com/downloads/mavic-4-pro/20250925/DJI_Mavic_4_Pro_User_Manual_v1.2_en.pdf>
- DJI Mavic 4 Pro specification sheet (retailer-hosted DJI PDF), for weight, dimensions, 35° max tilt, 6 m/s ascent/descent, 12 m/s wind resistance, the three cameras, FOV and apertures: <https://www.cliftoncameras.co.uk/uploads/specifications/DJI%20Mavic%204%20Pro%20Specification.pdf>
- DJI Mavic 4 Pro video and camera page: <https://www.dji.com/mavic-4-pro/video>
- NOAA solar position algorithm, for sunrise 07:14:24 and sun elevation/azimuth on 2026-11-07: <https://gml.noaa.gov/grad/solcalc/calcdetails.html>
- Lisbon Cruise Terminal location: <https://www.visitlisboa.com/pt-pt/locais/terminal-de-cruzeiros-de-lisboa>
- Shoreline, quays, docks, bridge and buildings: © OpenStreetMap contributors, through the Overpass API, downloaded 2026-11-10: <https://www.openstreetmap.org/copyright>
- Terrain: Mapzen Terrain Tiles on AWS (SRTM, EU-DEM and other public elevation data): <https://registry.opendata.aws/terrain-tiles/>

### Map data credit

The geography in this app contains information from [OpenStreetMap](https://www.openstreetmap.org/copyright), which is made available under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/). The processed map files (`src/data/geo/`) and the raw downloads (`tools/geo_raw/`) are derived from it and are shared under the same licence.

## Assumptions (unverified)

- **Normal-mode limits:** maximum horizontal speed 15 m/s and maximum yaw rate 60 °/s. DJI does not publish these; yaw rate depends on the *Max Angular Velocity* setting in DJI Fly.
- **Sticks:** linear response; DJI Fly EXP curves are ignored.
- **Ships:** apart from Emerald Azzurra and Queen Mary 2, generic vessels with stand-in proportions for their length and class, not specific ships. The two real ships' dimensions were measured on our Blender models, not taken from the builders' plans. Queen Mary 2 was photographed from starboard and ahead only: her port side mirrors the starboard side and her stern above the aft terraces is a best guess. Superstructures, funnels, lifeboats, LNG tanks and tugs are generic.
- **Track and speed:** the ship's track and its 10 kn → 0 arrival profile are assumed. Real tracks come from AIS.
- **Buildings:** each is drawn as a box with the same area as its real footprint; large or irregular ones keep their real outline. About a third (12,919 of 38,984) have a height recorded in the map. The rest get a typical height for their building type.
- **Shoreline and terrain:** the shoreline is accurate to a few metres. Terrain is on a 20 m grid in whole metres, so cliffs and quay edges are softened.
- **Landmarks:**
  - Bridge: deck about 70 m, towers about 190 m, main span about 1013 m.
  - Cristo Rei: about 110 m tall.
- **Exposure and filter:** scene EV by sun elevation is a photographic rule of thumb, and the ND8/PL rating is assumed to include the polariser loss.
- **Wind:** 4 m/s from the north-west is drawn as ripple drift only. It does not push the aircraft.

## Limitations

- No battery, wind-drift, GPS or signal model. The aircraft flies the plan exactly, so the sticks show the *ideal* inputs that produce the planned motion.
- Obstacle sensing, ATTI behaviour and RTH are not simulated. Abort actions are written in the phase cards.
- Water is a computed surface: wind waves, the ship's wake and foam follow the wind and the ship's speed, but there is no spray, tide or current.
- Exposure is shown as settings; the rendered image is not a photometric match to the camera. The D-Log M picture approximates the flat recorded look, because DJI does not publish the curve.
- Depth of field and motion blur are computed from the real focal lengths, aperture and shutter, but with a small number of samples, so strong blur looks coarser than on the real camera.
- No trees, vehicles, cranes or other ships; the map data is a snapshot from the download date.
- The animatic records in real time at 1280 × 720. Phones without a video encoder cannot record it; the Export menu says so.

## Changing the plan

1. Edit the keyframes or timings in `tools/generate_shots.py`. Notepad or VS Code are fine.
2. Double-click **`Regenerate.bat`** in this folder. It rewrites every ship's plan file and storyboard, then runs the plan checks for all ships. Windows needs Python 3 for this; install it free from the Microsoft Store.
3. Upload the changed files to GitHub (GitHub Desktop, or *Add file → Upload files* on github.com). The build then publishes new installers to the release page.

### Adding a ship modelled from photos

1. Model the ship in Blender at real size: 1 unit = 1 m, the waterline at height 0, the origin amidships and the bow toward +X. Keep boolean helper objects in a collection whose name ends in `_Cutters`; they are left out. Save it as `tools/ships/<name>.blend`.
2. Export it:
   `blender -b tools/ships/<name>.blend -P tools/ships/export_glb.py -- src/assets/ships/<name>.glb`
   This prints the model's measured length, beam, keel depth and highest point.
3. Add the ship to `SHIPS` in `tools/generate_shots.py` with `_modelled(...)`, using the measured numbers, as for `emerald_azzurra`.
4. Double-click **`Regenerate.bat`**. Upload the changed files as above.

If a model file is missing or cannot be read, the app shows the generated ship with the same dimensions instead.

### Refreshing the map

The map only needs rebuilding if the area changes or you want newer OpenStreetMap data.

1. On github.com, open the repository's **Actions** tab, choose **Cruise Pre-Vis geo data** and press **Run workflow**. It downloads fresh map and terrain data into `tools/geo_raw/`.
2. Double-click **`Regenerate.bat`** and answer **Y** when it asks about the map. It rebuilds `src/data/geo/` and a check picture, `docs/geo_check.png`. This step needs four extra Python packages; the script offers to install them.
3. Upload the changed files to GitHub as above.

---

Built by Bruno Monte as part of [variousapps](https://github.com/bmonte777/variousapps).
