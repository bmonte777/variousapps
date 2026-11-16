# Recomp Hub

One app for my shift-worker recomp: **ShiftClock** (roster, sleep, naps, light, caffeine), **Kettle** (home workouts), **Recomp** (daily log + Shift Recomp Plan v7, from LucidField) and **Steep** (tea), plus a recipe generator so the weekly meals never get boring. Android (Xiaomi / Redmi / POCO phone and Xiaomi Pad 7) and Windows 11. English and Portuguese.

**Download:** the [recomp-hub-latest release](https://github.com/bmonte777/variousapps/releases/tag/recomp-hub-latest) — `RecompHub.apk` (Android), `RecompHub-Setup.exe` or `RecompHub.msi` (Windows). Every push to `recomp-hub/` rebuilds them. Hangar finds it on its own (release tag `recomp-hub-latest`, folder `recomp-hub/`).

The standalone apps stay installed and keep working: Recomp Hub uses the **same Gists, same files, same formats and same merge logic**, so a change in one shows up in the other.

## Status — Phase 0 (foundation)

- App shell: Today, Shifts, Workouts, Recomp, Meals, Tea (placeholder screens saying what each becomes, where it comes from, when it arrives and how it syncs). Tabs on the phone, a side panel on the tablet and Windows.
- Day / Night toggle in the header of every screen (Auto → Day → Night). Settings › Look has the hub's starter theme plus ShiftClock's five and Kettle's five themes as extra options. The new design directions are chosen from [`docs/design-directions.html`](docs/design-directions.html) and added in Phase 1.
- Settings › Language: English / Português.
- Settings › Sync: paste one GitHub token and tap **Connect**. Recomp Hub finds the ShiftClock, Kettle and LucidField Gists by their files (LucidField also by its "LucidField sync" description) and creates any that don't exist yet, empty and in that app's own format (the LucidField one is exactly what LucidField itself creates, so LucidField finds it too). Existing Gists are only read: it lists their files and confirms the expected ones — nothing inside a Gist is changed in this phase. Gist IDs, Find my Gists and the per-Gist checks are under **Advanced**.

| Gist | Files checked |
|---|---|
| ShiftClock | `shiftclock-sync.json`, `shiftclock-roster.json` (required), `shiftclock.json` |
| Kettle | `kettle.json` (required) and one file per kind once it has data: `equipment`, `exercises`, `templates`, `programmes`, `sessions`, `body`, `plans`, `walks` `.json` |
| LucidField | `lucidfield-sync.json` (required); lists which keys it holds. Recomp Hub will only ever touch `recomp-log-v1` and `recomp7-shop`; Notebook and Navios are always passed through untouched |

## Phases

| # | Phase | |
|---|---|---|
| 0 | Foundation: shell, themes, Day/Night, EN/PT, Sync check, signing key, build | ✅ |
| 1 | ShiftClock + Kettle modules (sync, alarms, notifications, roster import; roster read in memory and still written to `shiftclock-roster.json`) | |
| 2 | Recomp module (log, Plan v7, shopping list; LucidField three-way merge with Notebook/Navios pass-through tests) | |
| 3 | Steep module (94 teas, photos, timer, 5 themes; on the device only) | |
| 4 | Recipe library pipeline (TheMealDB + nutrition table; English + Portuguese) | |
| 5 | Weekly meal generator | |
| 6 | Discover (Spoonacular) + own recipes | |
| 7 | Today dashboard, polish, final release | |

Tea and recipes / meal plans never sync and no new Gist files are created.

## Development

Built from `kettle/`: Svelte 5 + Vite + TypeScript, Capacitor 8 for the APK, Tauri 2 for the Windows installer. Workflow `.github/workflows/recomp-hub.yml` → release `recomp-hub-latest`. The APK is signed with Recomp Hub's own key from the repository secrets `RECOMP_HUB_KEYSTORE_B64` and `RECOMP_HUB_KEYSTORE_PASSWORD` (alias `recomphub`); without them the Android build stops rather than publishing an APK that would not install over the next one.

`npm test` checks the Gist analysis with fixtures, that the expected file names still match Kettle's and ShiftClock's own code, that Phase 0 contains no write request to GitHub, that English and Portuguese have the same keys (and every key the screens use exists), and theme contrast in Day and Night.

App IDs: Android `pt.brunomonte.recomphub`, Windows `pt.brunomonte.recomphub` ("Recomp Hub").
