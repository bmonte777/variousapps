# Castles of Portugal and Spain

Map and searchable list of 3,363 castles, towers, walls and forts (3,138 in Spain, 225 in Portugal), with filters by country, autonomous community and province/district, Google Maps and OpenStreetMap links, CSV export and Day/Night mode. Works offline: the map uses built-in Natural Earth outlines, no tile server.

- `web/` — the app itself (shared by both platforms). `web/data/castles.json` is the castle database; `web/data/geo.json` holds the country outlines.
- `android/` — Capacitor Android project.
- `desktop/` — Electron shell for Windows.
- `scripts/build-data.mjs` wraps the JSON as scripts so the page also runs from `file://` on Windows.

Each record in `castles.json` is `[name, local name, lat, lon, country (PT/ES), province/district, autonomous community, municipality, Wikidata ID]`. Data comes from Wikidata; missing towns and provinces were filled by reverse-geocoding the coordinates with OpenStreetMap (Nominatim) — see `data-cleanup.md`.

Every push to `castles/` builds an Android APK and a Windows installer + portable exe, published under **Releases**.
