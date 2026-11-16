# Kettle

Personal home-workout app built around my own equipment — resistance bands, dumbbells, a kettlebell, a TRX and jump ropes. Android (Xiaomi / Redmi / POCO phone and Xiaomi Pad 7) and Windows 11. English UI, kg, 24-hour time, dd/mm/yyyy.

**Download:** the [kettle-latest release](https://github.com/bmonte777/variousapps/releases/tag/kettle-latest) — `Kettle.apk` (Android), `Kettle-Setup.exe` or `Kettle.msi` (Windows). Every push to `kettle/` rebuilds them.

## What it does

- **Equipment first.** On first run you enter exactly what you own: bands (colour, resistance, type), dumbbells (fixed pairs or an adjustable range), kettlebells, TRX anchor points (home / outdoors), jump ropes by weight. Each item has a “take outdoors” switch — outdoor sessions only use what you carry.
- **Library of 95 exercises** across kettlebell, dumbbells, bands, TRX, jump rope and bodyweight, tagged by equipment, movement pattern (push, pull, hinge, squat, lunge, carry, core, conditioning) and muscles. Each has 3–4 form cues, common mistakes, easier and harder variations, and an original line-figure illustration drawn from joint angles (2–3 poses, animated). Add your own exercises.
- **Session builder:** goal (strength, fat-loss circuit, intervals, mobility/recovery), 15–60 min, home or outdoors, today's energy (low / normal / high) → a balanced session with warm-up and cool-down. Shuffle, swap or remove exercises before starting.
- **Templates and programmes:** save any session as a template; build programmes such as “3 days a week full body, 8 weeks” that progress automatically (more sets / rounds / work time through each block, a deload every 4th week).
- **Shift-aware:** with ShiftClock's Gist ID in Settings, Kettle reads `shiftclock-roster.json`. After a night shift it suggests a shorter, lighter session or mobility; on switch-over days a shorter, easier one. **Week plan** fits sessions and 90–120 min walks around shifts (no training in the 3 h before a night, sleep after nights).
- **Workout player:** huge numbers readable from 2–3 m on the tablet, interval and rest timers, sets/reps, screen kept on, voice cues (Android TTS, Windows voices): “Next: kettlebell swings, 40 seconds… 3, 2, 1, go”, halfway and last-10-seconds calls, rest countdowns. One-tap set logging prefilled from last time; skip or swap mid-session; summary at the end.
- **Progressive overload:** “too easy / just right / too hard” after each exercise drives the next weight, band, rope, reps or time (rules in `src/lib/progression.ts`).
- **Progress:** sessions per week, volume, personal best per exercise, day and week streaks, calendar; **body log** with weekly weight and waist and a trend line against the 0.5 kg/week goal; CSV export of every set.
- **Sync** of equipment, custom exercises, templates, programmes, history, body log and plans through a secret Gist, shared with Recomp Hub. Settings › Sync: paste your GitHub token and tap **Connect** (it finds the Gist Recomp Hub created, or creates it, and fills in ShiftClock's Gist for the roster; the Gist IDs are under Advanced). **Reminders** for planned sessions and walks — on Android they fire with the app closed.
- **Five themes**, each with Day and Night (Auto follows the system): Chalk, Tartan, Plates, Riso, Split Time. Fonts are bundled with fontsource. Tabs on the phone, a side panel on the tablet and Windows; touch targets 44 px and up, bigger in the player.

## Screenshots

All five themes in Day and Night, tablet and phone, are in [`docs/screenshots`](docs/screenshots).

| Player · Chalk Night | Today · Tartan Day | Player · Split Time Night |
|---|---|---|
| ![](docs/screenshots/chalk-night-tablet-player.webp) | ![](docs/screenshots/tartan-day-tablet-today.webp) | ![](docs/screenshots/split-night-tablet-player.webp) |

| Phone · Plates Day | Phone · Riso Night | Phone · Chalk Day |
|---|---|---|
| ![](docs/screenshots/plates-day-phone-today.webp) | ![](docs/screenshots/riso-night-phone-player.webp) | ![](docs/screenshots/chalk-day-phone-preview.webp) |

## ShiftClock roster

Kettle reads the documented `shiftclock-roster.json` written by ShiftClock (see `shiftclock/README.md`). A sample used by the tests is in `tests/shiftclock-roster.sample.json`.

## Development

Same stack and build as `drone-logbook/`: Svelte 5 + Vite + TypeScript, Capacitor 8 for the APK, Tauri 2 for the Windows installer, GitHub Actions (`.github/workflows/kettle.yml`) publishing to the `kettle-latest` release, APK signed with the `ANDROID_KEYSTORE_B64` / `ANDROID_KEYSTORE_PASSWORD` secrets.

`npm test` runs the engine tests: session generation for every goal × five equipment sets × home/outdoors × 15–60 min × energy, the progression rules, programmes, the ShiftClock roster reader and weekly plan with the sample file, stats/CSV, and contrast checks for every theme (Day and Night, including the player).
