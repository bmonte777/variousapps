# Product

<!-- impeccable:product-schema 1 -->

Scope: the whole `variousapps` collection. This file holds what is true across every app. An app that needs its own product record gets a `PRODUCT.md` in its folder, which adds to this one rather than replacing it.

## Platform

web

Most apps are one web UI (Svelte 5 + Vite + TypeScript) wrapped by Capacitor for Android and Tauri 2 for Windows 11, so their design language is web, not native Material or Fluent. Exceptions with a native UI: `hdmi-viewer/` and `pdf-viewer/` (Kotlin, Android), `mediaplayer/` (WinUI 3, Windows). `tea/` uses Electron for Windows and `notebook/` is plain HTML pages.

## Users

One person: Bruno, who builds and uses every app himself. Nobody else uses them or is meant to. His devices are a Xiaomi / Redmi / POCO phone, a Xiaomi Pad 7 tablet and a Windows 11 PC; most apps target both Android and Windows, and the tablet is a first-class layout, not a stretched phone.

His interests and work set the subjects: drone filming (DJI Mavic 4 Pro, RC Pro 2) and a Matrice 5T inspection business, aviation and flight simulation (MSFS 2024, X-Plane), photography (Sony A7R V, sprites, airshows), rotating day/night shift work, home training, tea, and his own PC and Android tooling.

## Product Purpose

Personal tools that do one job well for exactly one person's real routines, kit and devices. Each app exists because a generic product did not fit: it knows his equipment, his roster, his aircraft, his camera, his location (Lisbon by default). Success is an app he actually reaches for every day or every flight, that stays installed and up to date without effort.

## Positioning

Built for one known user, so apps can be specific where commercial products must stay generic: presets for his exact gear, his shift pattern, his units and his locale, and integrations between his own apps (ShiftClock's roster drives Kettle and Recomp Hub; Hangar keeps every app updated). No account, no backend, no audience to please.

## Operating Context

- Used at home on the PC, on the phone and tablet in the field (flying, filming, on shift), and on the tablet across a room (e.g. Kettle's workout player is read from 2–3 m).
- Builds run on GitHub Actions per app; each app publishes an APK and Windows installer to a `<app>-latest` release. Hangar discovers those releases and installs updates on every device.
- Some apps produce documents that leave the app: PDF reports, receipts, flight plans, GPX/KML/GeoJSON exports.
- Sync between devices goes through a private GitHub Gist per app (some apps share a Gist on purpose, e.g. Recomp Hub with the standalone ShiftClock, Kettle and Steep).

## Capabilities and Constraints

- Default stack for new apps: Svelte 5 + Vite + TypeScript, Capacitor (Android), Tauri 2 (Windows), MapLibre where a map is needed. Native Kotlin or WinUI only when the job needs hardware or OS access the web stack can't reach.
- Locale: English UI by default; many apps also ship Portuguese (EN/PT). Metric units, kg, °C, 24-hour time, dd/mm/yyyy, weeks start on Monday.
- Every app is self-contained in its own folder with its own README, icons and workflow.
- Working offline is common but is not a rule for every app; apps that need forecasts, portals or websites use the network.

## Brand Commitments

These are house rules every app follows:

- **Day / Night mode** in every app, with a toggle (often also Auto, following the system).
- **Several named themes**, usually about five, each with its own Day and Night. Each app's themes are drawn from its own subject (e.g. Steep: Chashitsu, Assay Lab, Liquor, Tea Tin, Hourglass; Drone Logbook: Altimeter, Contour, Flight Strip, Blueprint, Golden Hour).
- **Sync through a private GitHub Gist, no accounts.** No sign-up and no third-party backend; the user pastes a token with only the `gist` scope.

## Evidence on Hand

- Per-app READMEs and, for some apps, user guides (`recomp-hub/docs/user-guide.html`, `spanlume-ops/docs/user-guide.html`) and screenshots (`hangar/screenshots/`, `cruise-previs/screenshots/`, `kettle/docs/screenshots`).
- Each app's existing themes are working visual references for that app.
- There are no other users, testimonials or public reviews; future work must not invent them.

## Product Principles

1. **Fit the one user exactly.** Prefer his real gear, roster, units and places over generic settings.
2. **One job per app, done fully.** An app earns its place by replacing a workaround he actually had.
3. **His apps talk to each other.** Reuse shared Gists, file formats and data from sibling apps instead of asking him to re-enter anything.
4. **Every app gets a real visual identity.** Several subject-born themes in Day and Night, not one generic skin.
5. **No accounts, no lock-in.** Data lives on his devices and his own GitHub.
