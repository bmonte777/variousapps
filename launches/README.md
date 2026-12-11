# Launches

Worldwide rocket launches with estimated routes, satellite transits of the Sun and Moon, Starlink trains and, from 2.3, **reentry predictions**. **Android** (phone and Xiaomi Pad 7) and **Windows 11**. Day/Night mode.

## Tabs

- **Launches** — upcoming and recent launches (The Space Devs · Launch Library 2) with an estimated route map, NGA hazard areas and CelesTrak orbits.
- **Transits** — satellites and aircraft crossing the Sun or Moon from where you stand.
- **Trains** — fresh Starlink trains and their visible passes.
- **Reentries** (new in 2.3) — objects predicted to fall back into the atmosphere:
  - Rocket bodies and other large objects by default; *Everything* adds satellites and debris.
  - Predicted time in your time zone, the ± window, a countdown and a *Within 48 h* badge.
  - Each object: ground track over the window (CelesTrak orbit, satellite.js), the position at the predicted time, the Space-Track TIP point when there is one, and the times the track passes within 900 km of mainland Portugal, the Azores or Madeira.
  - **Alerts**: a notification once when a large object is due within 48 h. On Android the phone schedules them and checks the Aerospace list every 6 h even with the app closed; on Windows the app checks every hour while it is open.

### Reentry sources

| Source | Account | What it adds |
|---|---|---|
| The Aerospace Corporation, CORDS (aerospace.org/reentries) | none | Notable objects, predicted time with ± window |
| Space-Track.org (US Space Command) | free, e-mail + password in Settings | Long-range predictions for everything tracked (decay class), radar size, and TIP messages in the last 4 days (time, window, point) |

Space-Track is asked at most once an hour (TIP: once an hour, every 10 min in the last 12 h), with login and query in one request.

## Layout

- `www/` — the app (plain JavaScript, shared by both platforms). `reentries.js` is the data side, `reentry-ui.js` the screens.
- `src-tauri/` — Windows shell (Tauri 2, id `pt.brunomonte.launches`, so it updates the installed copy): HTTP for servers that refuse web pages, opening links, notifications.
- `android/` — Capacitor Android project (same id). `MainActivity` adds the `LaunchesNative` bridge; `ReentryAlerts` schedules alerts with WorkManager. Signed with the same key as Launches 2.2, so it installs over it.
- `scripts/test-reentries.mjs` — tests for the reentry parsing, merging, 48 h selection and ground track.

2.2 had no source in the repo; 2.3 was rebuilt from the installed Windows app and the 2.2 APK (identical web code), then extended.

## Builds

Every push to `main` that touches `launches/` builds both apps (`.github/workflows/launches.yml`) and puts them on the **launches-latest** release: `Launches.apk` and `Launches-Setup.exe`.
