# Drawer

A personal file manager for Android and Windows. Browse Documents, Downloads, SD cards and USB drives, open zip / 7z / rar / tar files like folders, and reach pCloud and MEGA.

## What it does
- **Storage**: internal storage, SD card, USB drives plugged into the phone, Documents, Downloads, Camera, Pictures, Music, Movies (Android); every drive and the usual user folders (Windows).
- **Everyday file work**: copy, move, rename, new folder, delete, bin with restore, search in the current folder tree, properties, share / open with, list or grid with previews for pictures, videos, PDFs and APKs.
- **Archives**: browse inside zip, 7z, rar, tar, tar.gz / .bz2 / .xz and single .gz / .bz2 / .xz; extract everything or just the selection; create zip (optional AES password), 7z or tar.gz. RAR is read-only.
- **pCloud**: sign in with email and password (or paste an access token); browse, download, upload, copy, move, rename, delete.
- **MEGA**: sign in with email and password (and the authenticator code if two-factor is on); browse, download, upload, copy, move, rename, new folder, delete to MEGA's Rubbish Bin. Files are decrypted on the device as they download.
- **Five designs, each with Day and Night**: Manifest, Tideline, Phosphor, Riso, Kiln.
- **Settings sync** through a secret GitHub Gist (theme, view, sort, bookmarks; never passwords).

## Android permission
Drawer asks for **All files access** once (Settings > Apps > Drawer > Permissions). It cannot see `Android/data` and `Android/obb` on Android 13 and newer; that is an Android rule for every file manager.

## Layout
- `src/` Svelte 5 + TypeScript interface, shared by both platforms; `src/lib/engine.ts` talks to the native side.
- `android/` Capacitor project; the file engine is Java in `android/app/src/main/java/pt/brunomonte/drawer/`.
- `src-tauri/` Windows app (Tauri); `src-tauri/core/` is the Rust file engine, tested with `cargo test`.
- `scripts/test-core.mjs` tests for paths, formatting, archive folders and theme contrast (`npm test`).

## Builds
GitHub Actions (`.github/workflows/drawer.yml`) tests, builds and publishes `Drawer.apk`, `Drawer-Setup.exe` and `Drawer.msi` to the `drawer-latest` release.
