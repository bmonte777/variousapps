# Sprite Watch

Forecasts the conditions in which **red sprites** (and other transient luminous events) are likely to be photographable — it cannot predict a single flash, but it finds the nights when a large organised thunderstorm is in range and the sky lets you watch it.

Android only. Svelte 5 + Vite + TypeScript, Capacitor for the APK, MapLibre for the map.

## What it does

- **Tonight** — best window in the next 24–96 hours, hour-by-hour chart, storm / view / overall scores, a plain-words reason for each, compass direction and elevation to aim at, live compass, sun and moon.
- **Map** — storm cells and rain shields around you for every forecast hour (slider and play button), range rings, tappable storm systems.
- **Hours** — good windows and a row for every hour.
- **Guide** — what sprites are, how the score works, shooting tips, honest limits.
- **Settings** — five designs (Ionosphere, Radar Room, Field Log, Stormfront, Mesosphere), each with Day and Night, auto or manual; map style; range; hours ahead; weather model; units.
- Saved observing sites, GPS, and place-name search.

## How the score works

Forecast values (CAPE, lifted index, rain, cloud layers) come from [Open-Meteo](https://open-meteo.com) on a grid of about 160 points around the site. Storm cells are joined into systems; each is scored on size, intensity, steady-rain shield and high cloud (**storm potential**). The **view** score combines darkness, moon, clear sky towards the storm and distance. **Overall** is the storm potential, scaled down when the view is poor and zero when there is none. Sun and moon are computed on the device. The logic lives in `src/lib` and is covered by `tests/`.

## Build

GitHub Actions (`.github/workflows/sprite-watch.yml`) runs the tests, type check, and builds a signed `SpriteWatch.apk`, published to the `sprite-watch-latest` release. Locally: `npm ci`, `npm test`, `npm run build`, `npx cap sync android`.

`scripts/make-icons.sh` regenerates the launcher icons and splash screens from `assets/icon.svg`.
