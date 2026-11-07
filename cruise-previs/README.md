# Cruise Pre-Vis

A 3D pre-visualisation and training simulator for filming a ~300 m cruise ship arriving in Lisbon with a **DJI Mavic 4 Pro** (RC Pro 2, Mode 2). You take off from Cacilhas and fly two batteries. It runs fully offline on Windows 11 and Android.

![Head-on pull-back, drone camera](screenshots/drone-A5-headon.png)

## What it shows

- **The world at 07:20–08:15 WET on a November morning.** Sun position comes from the NOAA algorithm, so the sky, the light colour and the shadows follow it. Also modelled:
  - the river, schematic Lisbon and Almada banks, and the city;
  - the 25 de Abril Bridge, Cristo Rei, the castle, Terreiro do Paço and the cruise terminal;
  - the Cacilhas take-off pad, with a pilot for scale.
- **A 300 × 38 m ship** with its draft, hull, stepped superstructure, bridge wings, funnel and lifeboats. It sails the arrival track at the planned speed, stops 100 m off the berth and is pushed alongside.
- **A Mavic 4 Pro-sized drone** with spinning props. The body tilts from acceleration and drag. The gimbal stays level and only pitches, because the Mavic 4 Pro cannot pan its camera, so the picture always points where the aircraft points.
- **Four views:**

  | View | What it is |
  |---|---|
  | Drone cam | The real lens field of view (28, 70 or 168 mm), with a 16:9 or 2.39:1 frame guide and a rule-of-thirds grid |
  | Chase | Wheel or pinch to change distance |
  | Map | North-up and auto-framed. Shows both flight paths, the current phase highlighted, the ship track, the lens field-of-view wedge and the 40 m hull-clearance box. Drag to pan |
  | Free orbit | Around the drone or the ship |

  Away from the drone cam, a picture-in-picture shows the drone camera.
- **HUD:**
  - phase name, purpose and focus/exposure plan;
  - camera settings: lens, resolution, fps, shutter, ISO, aperture, ND, white balance and colour profile, plus REC / PHOTO / STBY;
  - **both Mode 2 sticks, driven by the motion itself** (see below);
  - telemetry: DJI H and height above water, speed, vertical speed, distance to the ship and to the hull, distance home, heading, gimbal, yaw rate, tilt, and position relative to the ship;
  - safety notes and abort criteria for every phase.
- **Controls:** play/pause, a scrub bar coloured by phase type, jump to any phase, and speeds of 0.25×, 0.5×, 1×, 2× and 4×.
  - Keyboard: Space, ←/→ (Shift for 30 s), [ / ], 1–4, +/−, F, G and N.
  - Day / Night display toggle.

## Install

Download from the [cruise-previs-latest release](https://github.com/bmonte777/variousapps/releases/tag/cruise-previs-latest):

- **Windows 11:** open **CruisePrevis-Setup.exe** (recommended) or **CruisePrevis.msi** and finish the installer. Start it from the Start menu. If SmartScreen appears, choose *More info → Run anyway*.
- **Android phone or tablet:** tap **CruisePrevis.apk**, allow the installer when asked, then open **Cruise Pre-Vis**. Landscape works best. Tap **Phase** and **Telem** in the top bar to open the side panels.

Each build replaces the files on the same release page.

## Where the numbers come from

There is **one source of truth**. `tools/generate_shots.py` defines the ship track and every drone keyframe, and writes `src/data/shots.json`. The same file then feeds two things:

- The **storyboard** (`docs/storyboard.md`), written by `tools/build_storyboard.py`. It holds the phase cards with positions, lens, exposure, stick inputs, safety and abort criteria.
- The **simulator**. `src/lib/flight.ts` is a line-for-line port of the Python interpolation and stick maths.

Two checks run on every build and stop the release if either fails:

- `tools/check_shots.py` checks that sticks stay within range, altitude stays at or under 120 m, the gimbal stays within limits, the 40 m hull clearance holds, phases are continuous, and every storyboard card matches the JSON.
- `scripts/test-consistency.ts` re-flies every phase in the simulator and checks that its stick inputs match the storyboard's to within 0.1 %. All 360 stick averages currently match.

**Flight path.** Cubic Hermite through time-stamped keyframes. Each tangent is (p[i+1] − p[i−1]) / (t[i+1] − t[i−1]), set to zero at the ends and at "stop" keys. The same rule applies to x, y, z, yaw and gimbal, and to the ship's x, y and heading.

**Sticks (Mode 2, linear response assumed):**
- Left vertical = throttle = vertical speed ÷ 6 m/s.
- Left horizontal = yaw = turn rate ÷ 60 °/s.
- Right vertical = pitch = forward speed ÷ 15 m/s.
- Right horizontal = roll = sideways speed ÷ 15 m/s.

Forward and sideways are measured relative to the aircraft's heading.

**Attitude.** Tilt toward the acceleration (a = g·tan θ), plus a drag term of 20° at 15 m/s, capped at the spec 35°. Acceleration is averaged over a 0.8 s window, so playback and scrubbing give identical results.

**Exposure.** Scene EV comes from the sun elevation. The ND8/PL removes 3 stops. That gives ISO 200 in Flight A and ISO 100 in Flight B, both at f/2.8 and 1/120 s (180° at 60 fps).

## Sources

- DJI Mavic 4 Pro User Manual v1.2, for flight modes, speeds, gimbal range, cameras, recording modes and RTH: <https://dl.djicdn.com/downloads/mavic-4-pro/20250925/DJI_Mavic_4_Pro_User_Manual_v1.2_en.pdf>
- DJI Mavic 4 Pro specification sheet (retailer-hosted DJI PDF), for weight, dimensions, 35° max tilt, 6 m/s ascent/descent, 12 m/s wind resistance, the three cameras, FOV and apertures: <https://www.cliftoncameras.co.uk/uploads/specifications/DJI%20Mavic%204%20Pro%20Specification.pdf>
- DJI Mavic 4 Pro video and camera page: <https://www.dji.com/mavic-4-pro/video>
- NOAA solar position algorithm, for sunrise 07:14:24 and sun elevation/azimuth on 2026-11-07: <https://gml.noaa.gov/grad/solcalc/calcdetails.html>
- Lisbon Cruise Terminal location: <https://www.visitlisboa.com/pt-pt/locais/terminal-de-cruzeiros-de-lisboa>

## Assumptions (unverified)

- **Normal-mode limits:** maximum horizontal speed 15 m/s and maximum yaw rate 60 °/s. DJI does not publish these; yaw rate depends on the *Max Angular Velocity* setting in DJI Fly.
- **Sticks:** linear response; DJI Fly EXP curves are ignored.
- **Ship:** a generic 300 m vessel with stand-in proportions; superstructure, funnel and lifeboats are generic.
- **Track and speed:** the ship's track and its 10 kn → 0 arrival profile are assumed. Real tracks come from AIS.
- **Coastline and relief:** schematic. Lisbon's hills, the Almada cliffs and the city blocks are for orientation only.
- **Landmarks:**
  - Bridge: deck about 70 m, towers about 190 m, main span about 1013 m.
  - Cristo Rei: about 110 m tall.
- **Exposure and filter:** scene EV by sun elevation is a photographic rule of thumb, and the ND8/PL rating is assumed to include the polariser loss.
- **Wind:** 4 m/s from the north-west is drawn as ripple drift only. It does not push the aircraft.

## Limitations

- No battery, wind-drift, GPS or signal model. The aircraft flies the plan exactly, so the sticks show the *ideal* inputs that produce the planned motion.
- Obstacle sensing, ATTI behaviour and RTH are not simulated. Abort actions are written in the phase cards.
- Water is a reflective surface with procedural ripples; there are no waves or spray. The ship's wake is a simple fading V.
- Exposure is shown as settings; the rendered image is not a photometric match to the camera.

## Changing the plan

1. Edit the keyframes or timings in `tools/generate_shots.py`. Notepad or VS Code are fine.
2. Double-click **`Regenerate.bat`** in this folder. It rewrites `src/data/shots.json` and `docs/storyboard.md`, then runs the plan checks. Windows needs Python 3 for this; install it free from the Microsoft Store.
3. Upload the changed files to GitHub (GitHub Desktop, or *Add file → Upload files* on github.com). The build then publishes new installers to the release page.

---

Built by Bruno Monte as part of [variousapps](https://github.com/bmonte777/variousapps).
