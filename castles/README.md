# Castles of Portugal and Spain

Map and searchable list of 3,363 castles, towers, walls and forts (3,138 in Spain, 225 in Portugal). On phones the map fills the screen with the list in a pull-up sheet; tap a castle for Directions (opens your maps app), OpenStreetMap, Wikidata and Share. Filters by country, region and province/district, CSV export, System/Light/Dark mode. The map uses Esri satellite imagery (default) or Esri street maps, no API key needed; offline it falls back to built-in Natural Earth country outlines.

- `web/` — the app itself (shared by both platforms). `web/data/castles.json` is the castle database; `web/data/geo.json` holds the country outlines.
- `android/` — Capacitor Android project.
- `desktop/` — Electron shell for Windows.
- `scripts/build-data.mjs` wraps the JSON as scripts so the page also runs from `file://` on Windows.

Each record in `castles.json` is `[name, local name, lat, lon, country (PT/ES), province/district, autonomous community, municipality, Wikidata ID]`. Data comes from Wikidata; missing towns and provinces were filled by reverse-geocoding the coordinates with OpenStreetMap (Nominatim) — see `data-cleanup.md`.

Every push to `castles/` builds an Android APK and a Windows installer + portable exe, published under **Releases**.
