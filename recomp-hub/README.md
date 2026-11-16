# Recomp Hub

One app for my shift-worker recomp: **ShiftClock** (roster, sleep, naps, light, caffeine), **Kettle** (home workouts), **Recomp** (daily log + Shift Recomp Plan v7, from LucidField) and **Steep** (tea), plus a recipe generator so the weekly meals never get boring. Android (Xiaomi / Redmi / POCO phone and Xiaomi Pad 7) and Windows 11. English and Portuguese.

**Download:** the [recomp-hub-latest release](https://github.com/bmonte777/variousapps/releases/tag/recomp-hub-latest) — `RecompHub.apk` (Android), `RecompHub-Setup.exe` or `RecompHub.msi` (Windows). Every push to `recomp-hub/` rebuilds them. Hangar finds it on its own (release tag `recomp-hub-latest`, folder `recomp-hub/`).

The standalone apps stay installed and keep working: Recomp Hub uses the **same Gists, same files, same formats and same merge logic**, so a change in one shows up in the other.

## Status — Phase 1 (Shifts + Workouts)

- **Look: Circadian** (the default; Settings › Look). The sky behind each screen's header follows the real time of day at your place — dawn, daytime blue, dusk, or a starry night with the moon — with the sun or moon where it actually is. Frosted cards, Unbounded titles and Manrope text, a gold accent at night. The body clock is drawn as the sun's path: the upper arc from today's sunrise to sunset, the night under the horizon, with sleep, naps, the shift, the workout, walks, meals and the caffeine cut-off placed along it. The Hub starter, ShiftClock's 5 and Kettle's 5 themes stay as options.
- **Shifts** = ShiftClock, every screen: Today (plan + body clock), Week, Month (paint days), Roster (Excel/CSV import wizard, paste cells, rotation pattern, .ics in and out, shift types), Settings (every plan number, alarms per kind, location). It is the hub's clock: Today and Workouts read the roster and plan straight from it, in memory.
- **Workouts** = Kettle, every screen: Today, Week plan (around your shifts), Train (builder, programmes, templates), Library (95 exercises + your own), voice-cued player, Progress, Body log, Equipment, Settings. Lighter sessions after nights come from the roster in Shifts.
- **Today**: the real day — sleep and nap windows, caffeine cut-off, the shift, meal times, today's workout (start it in one tap) — on the sun-path clock.
- **Portuguese** for every screen of both modules, the exercise library, the plan lines and the spoken workout cues (Settings › Language).
- **Sync** (Settings › Sync): the one **Connect** button, then status and **Sync now**. Shifts syncs the ShiftClock Gist and Workouts the Kettle Gist with the standalone apps' own files, formats and merge code. A new device always pulls first, and writes nothing until it has something of its own. Every write goes through a guard: only the app's own files, never shrinking or emptying one, never deleting anything, nothing to LucidField (Recomp comes in Phase 2).
- **Standalone ShiftClock and Kettle** got the same one-tap **Connect** (token, then Connect; the Gist ID is under Advanced). That brings their data, which was only on the devices, into the shared Gists — and into Recomp Hub.
- **Alarms and reminders** (decided 16 Nov 2026): while the standalone ShiftClock (or Kettle) is installed on a device, it rings its alarms (reminders) there and Recomp Hub stays quiet. Uninstall it and Recomp Hub takes over by itself. Settings › Alarms and reminders shows which app rings on each device.
- **Android**: ShiftClock's exact alarms, full-screen alarm over the lock screen, snooze/dismiss and restore after a restart, ported to `pt.brunomonte.recomphub`; Kettle's reminders, text-to-speech and keep-awake. **Windows**: tray icon (closing the window keeps reminders coming), start with Windows, a second launch just shows the window.

### Set up on each device (once)

1. **Recomp Hub** › Settings › Sync: paste your GitHub token, tap **Connect**.
2. **Standalone ShiftClock** › Settings › Sync: paste the same token, tap **Connect**.
3. **Standalone Kettle** › Settings › Sync: paste the same token, tap **Connect**.

Do it first on the device that has your roster and workouts. After that, everything shows up in Recomp Hub on every device.

| Gist | Files (the standalone apps' own) | Written by Recomp Hub |
|---|---|---|
| ShiftClock | `shiftclock-sync.json` (roster, shift types, plan rules, alarm choices — merged per record), `shiftclock-roster.json` (public roster the standalone Kettle reads), `shiftclock.json` | Shifts |
| Kettle | one file per kind — `equipment`, `exercises`, `templates`, `programmes`, `sessions`, `body`, `plans`, `walks` `.json` (newest change wins, deletions as tombstones) — and `kettle.json` | Workouts |
| LucidField | `lucidfield-sync.json` | Not yet: only checked (Phase 2 touches only `recomp-log-v1` and `recomp7-shop`) |

## Phases

| # | Phase | |
|---|---|---|
| 0 | Foundation: shell, themes, Day/Night, EN/PT, Sync check, signing key, build | ✅ |
| 1 | ShiftClock + Kettle modules, Circadian look, one-tap Connect in the standalone apps | ✅ |
| 2 | Recomp module (log, Plan v7, shopping list; LucidField three-way merge with Notebook/Navios pass-through tests) | |
| 3 | Steep module (94 teas, photos, timer, 5 themes; on the device only) | |
| 4 | Recipe library pipeline (TheMealDB + nutrition table; English + Portuguese) | |
| 5 | Weekly meal generator | |
| 6 | Discover (Spoonacular) + own recipes | |
| 7 | Today dashboard, polish, final release | |

Tea and recipes / meal plans never sync and no new Gist files are created.

## Development

Built from `kettle/`: Svelte 5 + Vite + TypeScript, Capacitor 8 for the APK, Tauri 2 for the Windows installer. Workflow `.github/workflows/recomp-hub.yml` → release `recomp-hub-latest`. The APK is signed with Recomp Hub's own key from the repository secrets `RECOMP_HUB_KEYSTORE_B64` and `RECOMP_HUB_KEYSTORE_PASSWORD` (alias `recomphub`); without them the Android build stops rather than publishing an APK that would not install over the next one.

Layout: `src/modules/shiftclock` and `src/modules/kettle` hold the two apps' code (lib + screens), moved in from `shiftclock/src` and `kettle/src`; `src/lib` is the hub (themes, sky, the shared clock store `clock.svelte.ts`, Gist access `gistio.ts` + `guard.ts`, Connect, translations). The sync decisions of both apps are pure code (`syncplan.ts` in each module), so the app and the tests run the same thing.

`npm test` runs, in CI before every build:
- the Gist check (fixtures), and that the file names still match Kettle's and ShiftClock's own code;
- **round trips** of every real Gist format (`tests/fixtures/`, made with the standalone apps' own code by `scripts/make-fixtures.ts`): read → edit → write → the standalone ShiftClock's planner and the standalone Kettle's roster parser, stats and programme code still accept what was written;
- **a fresh install never empties or overwrites a file** (new device, empty Gist from Connect, customised shift types, unreadable files), and the write guard (no new files, no shrinking, no LucidField);
- the **ShiftClock and Kettle engine tests** (`scripts/shiftclock-engine.test.ts`, `scripts/kettle-engine.test.ts`), run inside recomp-hub;
- English and Portuguese: same keys, every phrase of both modules, every exercise and every line the planners write has Portuguese, nothing left over;
- themes: Circadian's tokens and fonts, contrast in Day and Night, readable header text on every sky.

Demo for screenshots (browser only): `?demo=1&now=2026-11-16T15:10&lang=pt&mod=shifts&view=week`.

App IDs: Android `pt.brunomonte.recomphub`, Windows `pt.brunomonte.recomphub` ("Recomp Hub").
