# Prop-Blur Calc

Shutter speed for the propeller or rotor blur you want — a private, offline calculator for the Sony A7R V, built for Android and Windows 11.

## What it does

- Pick an aircraft preset or enter your own engine RPM, reduction-gear ratio and blade count.
- Choose a phase of flight, or type the RPM you actually see.
- Ask for a hint of blur (30°), a strong arc (90°), a half disc (180°), a full disc (one blade gap), or set any angle on a slider.
- Get the exact shutter time and the nearest A7R V 1/3-stop setting, with the blur angle that setting really gives.
- See every shutter from 1/1000 to 1/30 in a contact table, with the look at each one.
- Watch an animated, original-SVG propeller preview at the chosen shutter.
- Check how hard the pan will be for your focal length, with short airshow tips.
- Work out how many stops of ND you need for the light, aperture and ISO 100.

Everything is local. There is no account, no sync and no network request. Settings, the last setup and custom aircraft are stored on the device; a single JSON backup file moves them to the other device.

## Install

Download from the [prop-blur-latest release](https://github.com/bmonte777/variousapps/releases/tag/prop-blur-latest):

- **Android phone or Xiaomi Pad 7:** tap **PropBlur.apk**, allow the installer when asked, then open the app.
- **Windows 11:** open **PropBlur-Setup.exe** (recommended) or **PropBlur.msi**, finish the installer, then open Prop-Blur Calc from the Start menu.

Each build replaces the files on the same release page, and the APK is signed with the same key so it installs over the previous version.

## The five themes

Switch them in Settings. Each has a Day and a Night palette; Auto follows the system. Bright-sun mode removes textures and firms up small type.

1. **Prop Dial** — camera-lens rings, engraved scales, one orange index.
2. **Airshow** — screen-printed poster ink, condensed capitals, ticket-stub result.
3. **Pilot’s Notes** — aged manual paper, ink-blue rules, stamp-red warnings.
4. **Radium Gauge** — olive panel, machined bezels, radium-green needles.
5. **Rivet** — bare aluminium, rivet lines, stencilled numbers, hazard orange.

The design review boards are in [`docs/design`](docs/design), and the working app is captured for every theme in Day and Night in [`docs/screenshots`](docs/screenshots).

## Aircraft and sources

Presets cover warbirds, turboprops, piston GA and helicopters, including the Spitfire (Merlin and Griffon), Hurricane, P-51, P-47, F4U, B-17, B-25, DC-3/C-47, T-6, Chipmunk, Tiger Moth, Yak-52, Bf 109/Buchón, ATR 72, Dash 8-400, King Air 350, PC-12, C-130, A400M, Cessna 172, PA-28, Extra 330, H125, AW139 and Chinook.

Every preset carries a source link and a confidence label. Core RPM, ratio and rotor-speed figures are cited; phase RPMs are typical operating values and are marked as such. Where a ratio is representative rather than type-specific, the note says so. The **How it works** screen contains the full derivation, a worked Merlin example, the source list, and the panning and ND methods.

## Privacy

No analytics, no telemetry, no internet permission on Android. All data stays in the app’s local storage until you export a backup.

---

Built by Bruno Monte as part of [variousapps](https://github.com/bmonte777/variousapps).
