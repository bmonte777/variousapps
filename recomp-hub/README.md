# Recomp Hub

One app for my shift-worker recomp: **ShiftClock** (roster, sleep, naps, light, caffeine), **Kettle** (home workouts), **Recomp** (daily log + Shift Recomp Plan v7, from LucidField) and **Steep** (tea), plus a recipe generator so the weekly meals never get boring. Android (Xiaomi / Redmi / POCO phone and Xiaomi Pad 7) and Windows 11. English and Portuguese.

**Download:** the [recomp-hub-latest release](https://github.com/bmonte777/variousapps/releases/tag/recomp-hub-latest) — `RecompHub.apk` (Android), `RecompHub-Setup.exe` or `RecompHub.msi` (Windows). Every push to `recomp-hub/` rebuilds them. Hangar finds it on its own (release tag `recomp-hub-latest`, folder `recomp-hub/`).

The standalone apps stay installed and keep working: Recomp Hub uses the **same Gists, same files, same formats and same merge logic**, so a change in one shows up in the other.

## Status — Phase 3 (Shifts + Workouts + Recomp + Tea)

- **Look: Circadian** (the default; Settings › Look). The sky behind each screen's header follows the real time of day at your place — dawn, daytime blue, dusk, or a starry night with the moon — with the sun or moon where it actually is. Frosted cards, Unbounded titles and Manrope text, a gold accent at night. The body clock is drawn as the sun's path: the upper arc from today's sunrise to sunset, the night under the horizon, with sleep, naps, the shift, the workout, walks, meals and the caffeine cut-off placed along it. The Hub starter, ShiftClock's 5 and Kettle's 5 themes stay as options.
- **Shifts** = ShiftClock, every screen: Today (plan + body clock), Week, Month (paint days), Roster (Excel/CSV import wizard, paste cells, rotation pattern, .ics in and out, shift types), Settings (every plan number, alarms per kind, location). It is the hub's clock: Today and Workouts read the roster and plan straight from it, in memory.
- **Workouts** = Kettle, every screen: Today, Week plan (around your shifts), Train (builder, programmes, templates), Library (95 exercises + your own), voice-cued player, Progress, Body log, Equipment, Settings. Lighter sessions after nights come from the roster in Shifts.
- **Recomp** = LucidField's Recomp, every screen: the **Daily log** (weight, waist, walks, workouts, the week's stats, the weight trend with its 7-day average, the month calendar, targets, back up / restore / CSV), **Targets** (v7's calculator, with today's calories adjusted by the scale from your 7-day average and the plan's adjustment table), the **7-day menu**, the **19 recipes**, the **shopping list** (58 items, ticks synced) and the whole **Plan v7** (all 18 sections). Same data as LucidField: `recomp-log-v1` and `recomp7-shop`, same shape. Sessions and walks from Workouts (Kettle) are shown next to the log, never copied into it, so nothing is counted twice.
- **Tea** = Steep, every feature: the **94 teas** straight from Steep's own `tea/web/teas.json` (leaf in grams and teaspoons for your cup, water, temperature in °C with the 40–100° bar, steep time, re-steeps, benefits, how to brew, photos with credits), **search**, the **type chips** (All, ★ Favourites, Green, White, Yellow, Oolong, Black, Dark & Pu-erh, Herbal), the four **sorts**, **favourites**, **cup size** (150–500 ml; matcha keeps its 70 ml bowl) and Steep's **brewing timer** (infusion n of max, ±15 s, pause/resume, Reset, Next infusion with Steep's longer steep per type). The timer is shared by the whole hub: it keeps running when you leave the tea's screen (chip **Timer**), with Steep's chime, notification and keep-awake. **Android**: the notification is scheduled for the end of the brew, so it rings with the app in the background or closed. **Windows**: a native timer shows the notification even with the window closed to the tray, and the tray tooltip says when the tea is ready. The alert follows the language. Same saved data as Steep (`steep`: favourites, cup, sort, filter, sound, notify, awake, skin, mode), written only when you change something; **no sync**, no Gist files. Steep stays installed side by side: it is a separate app with its own timer and notifications, so each one only rings for the brews started in it.
- **Today**: the real day — sleep and nap windows, caffeine cut-off, the shift, today's workout (start it in one tap) — on the sun-path clock; **weight and walk quick-log** straight into the Recomp log; **today's targets**; **today's Plan v7 meals at the meal times from Shifts** (the plan's own clock fills the slots Shifts has no time for). **Tea for now**: a one-tap timer for a tea that fits the moment — the plan's green tea before ShiftClock's caffeine cut-off, only caffeine-free teas after it, and Plan v7's craving teas (hibiscus, nettle) after dinner and on night breaks; favourites first. Plan v7's tea table (section 07) links Green tea, Hibiscus and Nettle to the Tea module.
- **Portuguese** for every screen of the four modules, all 94 teas (names, how to brew, benefits, origins, types), the exercise library, the plan lines, the spoken workout cues, the whole of Plan v7 and its 19 recipes, menu and shopping list (Settings › Language).
- **Looks**: Circadian stays the default (Recomp's screens use its sky band, frosted cards and sun-path); **Recomp** and **Recomp Night shift** (LucidField's colours, Fraunces and Syne) are extra options under Settings › Look, and so are **Steep's five themes** under “From Steep” (Chashitsu, Assay Lab, Liquor, Tea Tin, Hourglass — Steep's colours and fonts, with each skin's own touches on the Tea screens: the seal, the spec sheet, the liquor ring timer, the tin label, the hourglass).
- **Sync** (Settings › Sync): the one **Connect** button, then status and **Sync now**. Shifts syncs the ShiftClock Gist, Workouts the Kettle Gist and **Recomp the LucidField Gist**, each with the standalone app's own files, formats and merge code (for Recomp: LucidField's three-way merge from `www/shared/sync.js`, copied unchanged, including its re-merge when another device saves at the same moment). A new device always pulls first, and writes nothing until it has something of its own. Every write goes through a guard: only the app's own files, never shrinking or emptying one, never deleting anything. In the LucidField Gist only `recomp-log-v1` and `recomp7-shop` can change — **Notebook, Navios and every other entry stay byte-for-byte**; the log never loses a day or entry unless you deleted it on that device; the shopping list is never emptied unless you tapped *Clear all ticks* (which, unlike in LucidField, now reaches your other devices).
- **Standalone ShiftClock and Kettle** got the same one-tap **Connect** (token, then Connect; the Gist ID is under Advanced). That brings their data, which was only on the devices, into the shared Gists — and into Recomp Hub.
- **Alarms and reminders** (decided 16 Nov 2026): while the standalone ShiftClock (or Kettle) is installed on a device, it rings its alarms (reminders) there and Recomp Hub stays quiet. Uninstall it and Recomp Hub takes over by itself. Settings › Alarms and reminders shows which app rings on each device.
- **Android**: ShiftClock's exact alarms, full-screen alarm over the lock screen, snooze/dismiss and restore after a restart, ported to `pt.brunomonte.recomphub`; Kettle's reminders, text-to-speech and keep-awake. **Windows**: tray icon (closing the window keeps reminders coming), start with Windows, a second launch just shows the window.

### Set up on each device (once)

1. **Recomp Hub** › Settings › Sync: paste your GitHub token, tap **Connect**.
2. **Standalone ShiftClock** › Settings › Sync: paste the same token, tap **Connect**.
3. **Standalone Kettle** › Settings › Sync: paste the same token, tap **Connect**.

Do it first on the device that has your roster and workouts. After that, everything shows up in Recomp Hub on every device.

**LucidField needs nothing new**: it already syncs through the LucidField Gist that Connect found. Update Recomp Hub and your Recomp log and shopping list appear by themselves (or tap **Sync now** in Settings › Sync).

| Gist | Files (the standalone apps' own) | Written by Recomp Hub |
|---|---|---|
| ShiftClock | `shiftclock-sync.json` (roster, shift types, plan rules, alarm choices — merged per record), `shiftclock-roster.json` (public roster the standalone Kettle reads), `shiftclock.json` | Shifts |
| Kettle | one file per kind — `equipment`, `exercises`, `templates`, `programmes`, `sessions`, `body`, `plans`, `walks` `.json` (newest change wins, deletions as tombstones) — and `kettle.json` | Workouts |
| LucidField | `lucidfield-sync.json` (`{ version: 1, keys: { <key>: { value, t, by } } }`: Notebook, Navios and Recomp) | Recomp — only the `recomp-log-v1` and `recomp7-shop` entries; everything else is passed through untouched |

## Phases

| # | Phase | |
|---|---|---|
| 0 | Foundation: shell, themes, Day/Night, EN/PT, Sync check, signing key, build | ✅ |
| 1 | ShiftClock + Kettle modules, Circadian look, one-tap Connect in the standalone apps | ✅ |
| 2 | Recomp module (log, Plan v7, shopping list; LucidField three-way merge with Notebook/Navios pass-through tests) | ✅ |
| 3 | Steep module (94 teas, photos, timer, 5 themes; on the device only) | ✅ |
| 4 | Recipe library pipeline (TheMealDB + nutrition table; English + Portuguese) | |
| 5 | Weekly meal generator | |
| 6 | Discover (Spoonacular) + own recipes | |
| 7 | Today dashboard, polish, final release | |

Tea and recipes / meal plans never sync and no new Gist files are created.

## Development

Built from `kettle/`: Svelte 5 + Vite + TypeScript, Capacitor 8 for the APK, Tauri 2 for the Windows installer. Workflow `.github/workflows/recomp-hub.yml` → release `recomp-hub-latest`. The APK is signed with Recomp Hub's own key from the repository secrets `RECOMP_HUB_KEYSTORE_B64` and `RECOMP_HUB_KEYSTORE_PASSWORD` (alias `recomphub`); without them the Android build stops rather than publishing an APK that would not install over the next one.

Layout: `src/modules/tea` is Steep rewritten in Svelte (`lib/teas.ts` = app.js's numbers on Steep's own `tea/web/teas.json`, `lib/timer.ts` = its timer, `lib/steepdata.ts` = its saved data, `lib/brew.svelte.ts` = the shared timer, `lib/native.ts` = the alerts, `lib/suggest.ts` = Today's tea, `lib/skins.ts` = Steep's five skins; photos are fetched at build time by `scripts/tea-photos.mjs` into `public/tea/img`, cached in CI). `src/modules/shiftclock` and `src/modules/kettle` hold the two apps' code (lib + screens), moved in from `shiftclock/src` and `kettle/src`; `src/modules/recomp` is LucidField's Recomp rewritten in Svelte (`lib/log.ts` = recomp.html's rules, `lib/plan.ts` = v7's calculator and meal clock, `lib/plandata.ts` = recipes, menu, shopping list, `content/en|pt/*.html` = the plan's sections, `lib/syncplan.ts` = sync.js's merge and round); `src/lib` is the hub (themes, sky, the shared clock store `clock.svelte.ts`, Gist access `gistio.ts` + `guard.ts`, Connect, translations). The sync decisions of all three are pure code (`syncplan.ts` in each module), so the app and the tests run the same thing. `tests/lucidfield/` holds copies of LucidField's `sync.js`, `recomp.html`, `recomp-plan.html`, `notebook.html` and `navios.html` (field-suite-android `www/`, commit 1527302) so CI can run LucidField's own code.

`npm test` runs, in CI before every build:
- the Gist check (fixtures), and that the file names still match Kettle's and ShiftClock's own code;
- **round trips** of every real Gist format (`tests/fixtures/`, made with the standalone apps' own code by `scripts/make-fixtures.ts`): read → edit → write → the standalone ShiftClock's planner and the standalone Kettle's roster parser, stats and programme code still accept what was written;
- **a fresh install never empties or overwrites a file** (new device, empty Gist from Connect, customised shift types, unreadable files), and the write guard (no new files, no shrinking, no LucidField);
- the **ShiftClock and Kettle engine tests** (`scripts/shiftclock-engine.test.ts`, `scripts/kettle-engine.test.ts`), run inside recomp-hub;
- English and Portuguese: same keys, every phrase of both modules, every exercise and every line the planners write has Portuguese, nothing left over;
- themes: Circadian's tokens and fonts, contrast in Day and Night, readable header text on every sky;
- **Tea and Steep** (`scripts/tea.test.ts`): Steep's own `index.html`, `app.js` and `teas.json` run in jsdom next to the hub — the 94 teas and every number on every tea's screen for all 6 cup sizes, the list rows, every type chip × sort × search, favourites, 1,500 random timer steps (start, pause, ±15 s, reset, next infusion, running out) showing the same clock, labels and buttons; Steep's saved `steep` data round-trips byte for byte and Steep reads what the hub writes; Steep's five themes use only Steep's colours (checked against `app.css`), fonts bundled, readable; EN/PT for every tea and phrase with nothing left in English or left over; Today's suggestions respect the caffeine cut-off; Plan v7's tea links; the Android notification id and the Windows native timer and tray.
- **Recomp and LucidField** (`scripts/recomp.test.ts`): a fixture made entirely by LucidField's own pages and `sync.js` (`scripts/make-lucid-fixtures.ts` → `tests/fixtures/lucidfield-sync.json`, with Recomp, Notebook and Navios data); the merge against `sync.js` (named cases and 3,000 random edits); round trips (read → edit → write → LucidField's `sync.js`, `recomp.html` and `recomp-plan.html` accept it, every non-Recomp entry byte-for-byte the same); a whole sync round against `sync.js`'s, including another device saving at the same moment; fresh installs never empty or overwrite; the guard refuses any other change; the log rules, calculator, recipes, menu and shopping list checked against LucidField's pages; EN/PT for every screen, section, recipe, menu day and item; LucidField's colours in the Recomp themes.

Demo for screenshots (browser only): `?demo=1&now=2026-11-16T15:10&lang=pt&mod=shifts&view=week` (`mod=recomp`, `hubtheme=rc-std` for Recomp; `mod=tea&tea=sencha`, `teaview=timer`, `hubtheme=st-c` for Tea).

App IDs: Android `pt.brunomonte.recomphub`, Windows `pt.brunomonte.recomphub` ("Recomp Hub").
