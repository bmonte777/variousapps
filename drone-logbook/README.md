# Drone Logbook

Personal flight logbook for the DJI Mavic 4 Pro — Android (phone + Xiaomi Pad 7) and Windows 11.

- Import DJI Fly `FlightRecord` files (duplicates skipped); encrypted logs are decoded with
  [dji-log-parser](https://github.com/lvauvillier/dji-log-parser) and your DJI developer key (Settings).
- Map replay with height strip, track coloured by height or speed, battery health per pack,
  weather from Open-Meteo, media matched by time and GPS, fleet, reminders, checklist, gear.
- Sync through a secret Gist plus a private data repo; GPX / KML / CSV / PDF / backup export;
  sites to Mytravels as GeoJSON.
- Five themes (Altimeter, Contour, Flight Strip, Blueprint, Golden Hour), each with Day and Night.

Stack: Svelte 5 + Vite + TypeScript, Capacitor (Android), Tauri 2 (Windows), MapLibre with CARTO basemaps.
Builds: `.github/workflows/drone-logbook.yml` → release **drone-logbook-latest**
(`DroneLogbook.apk`, `DroneLogbook-Setup.exe`, `DroneLogbook.msi`).
