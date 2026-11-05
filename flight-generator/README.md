# Flight Generator

Random flight plans for MSFS 2024, X-Plane and any other sim. **Android + Windows**, built by GitHub Actions.

**Download:** [flight-generator-latest release](https://github.com/bmonte777/variousapps/releases/tag/flight-generator-latest) — `FlightGenerator.apk` (phone / Xiaomi Pad 7) or `FlightGenerator-Setup.exe` (Windows 11).

## What it does

- **Flight length** — Short (under 3 h), Medium (3–6 h), Long (over 6 h) or Mix, measured as time at cruise. Each aircraft only gets the lengths its range allows: a length it can't fly is greyed out with the reason (e.g. the Draco X tops out at 5 h 33 m, so no Long haul). Mix deals the available lengths out evenly across the set.
- **1 to 10 flights** per click, a route map of the whole set, and a detail page per flight (prev / next).
- **Route** — From / To continent or Anywhere (worldwide, spread evenly across continents), country, or a fixed departure / arrival airport (ICAO or IATA, with search by city or name).
- **Options** — major airports only (IATA-coded), lock departure, cargo hubs (cargo aircraft), distance limits.
- **Export PDF** — A4 report with aircraft performance, totals, itinerary table and one card per flight. Single-flight PDF from the detail page.
- **Passport** — the passport page from the desktop app, saved as HTML.
- **Next leg** — the arrival becomes the next departure.
- **History** — the last 80 sets, reopen any of them.
- **5 designs × Day / Night** — Boarding Pass, Glass Cockpit, Sectional, Clipper, Radar Scope (Settings).

Units: fuel kg, runways m, distances nm, speed kt / Mach, cruise altitude ft.

## Airports

`public/airports.json` is built by `scripts/build-airports.py`: an airport is kept only if its official ICAO code (OurAirports' `icao_code`, never the internal `ident`) is also in mwgg/Airports, both place it within 10 nm, it isn't closed and it has an open landplane runway — 7,547 airports. **Settings › Refresh database** runs the same cross-check on the device (`src/lib/engine/airports.ts`).

## Develop

```
npm ci
npm run dev        # browser preview
npm test           # engine tests (every aircraft × every flight length, filters, builder parity)
npm run build && npx cap sync android   # Android project
npx tauri build                          # Windows installer
```
