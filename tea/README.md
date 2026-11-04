# Steep — tea brewing guide

94 teas and tisanes with leaf per cup (grams and teaspoons), water temperature in °C, steep time, re-steeps and a brewing timer.
Five switchable themes (Chashitsu, Assay Lab, Liquor, Tea Tin, Hourglass), each with Day and Night modes.

- `web/` — the app itself (shared by both platforms). `web/teas.json` is the tea database.
- `android/` — Capacitor Android project.
- `desktop/` — Electron shell for Windows.
- Photos come from Wikimedia Commons and are downloaded at build time; credits are listed in the app (Settings → Photo credits).

Every push to `tea/` builds an Android APK and a Windows installer + portable exe, published under **Releases**.
