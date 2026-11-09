# Converter

Every unit, offline. One shared engine, shipped as an Android APK and a Windows 11 installer.

- `src/engine/`  exact-decimal conversion engine: unit tables (`data/`), dimension checks, sentence parser, number formatting
- `src/ui/`, `src/App.svelte`  Svelte 5 interface (Slide Rule look as the working default; Day/Night mode)
- `android/`  Capacitor project (signed APK)
- `src-tauri/`  Tauri 2 project (Windows installer)
- `scripts/test-engine.ts`  reference values, round trips for every unit pair, parsing and formatting checks

Builds run on GitHub Actions (workflow `converter.yml`): tests first, then the APK and the Windows installer are
attached to the `converter-latest` release.

## Status

Phase 0 (foundations) and the start of Phase 1: 13 categories, 186 units, type-and-go box, all-units view, show-the-math,
history, Day/Night mode, decimal comma/point setting. Next: the remaining categories, variants, special converters.
