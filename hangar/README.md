# Hangar

Keeps Bruno's self-built apps up to date — Android (Xiaomi / Redmi / POCO phone and Xiaomi Pad 7) and Windows 11.

- **Apps**: finds every repo release that carries an `.apk`, `.exe` or `.msi` (standalone repos and each app in
  `variousapps`), reads each app's `capacitor.config`, Gradle `applicationId` and `src-tauri/tauri.conf.json` to
  recognise it once installed, compares the installed build (Android `versionCode` / Windows `DisplayVersion`) with
  the latest build, shows the build date, the last build's status, the repo icon and the commit messages since the
  installed build. Update / Install downloads through the GitHub API (private repos too) and opens the Android
  installer or runs `-Setup.exe`. Pin and hide per device.
- **Builds**: public/private switch per repo, a warning for repos marked “should be private” that are left public,
  Actions minutes used and left this month (enhanced billing API, `usage/summary`), recent runs with
  Re-run failed, Run build now and Open the log.
- **Quota**: API keys, free tiers and renewals — names, limits and dates only, never key values. The GitHub token's
  expiry is read from GitHub's `github-authentication-token-expiration` header. Reminders 30 / 7 / 1 days before
  (per entry), and a Due soon list on the home screen.
- **Background**: Android checks about every 3 hours with WorkManager and posts “New build: Mytravels 1.0.57”;
  Windows checks every 30 minutes while running, from a tray icon.
- **Sync**: Quota, pins, hidden apps and settings through one secret Gist (`hangar.json`). The GitHub token is never
  synced: it lives in the Android Keystore / Windows Credential Manager.
- **Five themes**, each with Day and Night: Shadow Board, Bay Floor, Tagged, Departures, Data Plate (see `screenshots/`).

Stack: Svelte 5 + Vite + TypeScript, Capacitor (Android) with a native plugin (`android/app/src/main/java/pt/brunomonte/hangar`),
Tauri 2 (Windows, native TLS, registry + Credential Manager in `src-tauri/src/lib.rs`). Fonts bundled with fontsource.
Core logic in `src/lib/core` is platform-neutral and tested by `scripts/test-core.mjs` (`--live` runs it read-only
against real repos).

Builds: `.github/workflows/hangar.yml` → release **hangar-latest** (`Hangar.apk`, `Hangar-Setup.exe`, `Hangar.msi`).
