# Converter

Every unit, offline. One shared engine, shipped as an Android APK and a Windows 11 installer.

- `src/engine/`  exact-decimal conversion engine: unit tables (`data/`), dimension checks, sentence parser, number formatting
- `src/ui/`, `src/App.svelte`  Svelte 5 interface (Slide Rule look as the working default; Day/Night mode)
- `android/`  Capacitor project (signed APK)
- `src-tauri/`  Tauri 2 project (Windows installer)
- `scripts/test-engine.ts`  reference values, round trips for every unit pair, parsing and formatting checks

Builds run on GitHub Actions (workflow `converter.yml`): tests first, then the APK and the Windows installer are
attached to the `converter-latest` release.

## What it does

- **57 unit categories, 571 units** (plus every SI prefix on the units that take them): everyday, physics and engineering,
  electricity, light and radiation, chemistry, digital, and regional/historical units (PT, JP, CN, IN, EN, RO).
  Exact decimal arithmetic, unit variants (US/UK/survey) are labelled, the working is shown.
- **Quick line**: type `26,2 mi to km`, `5 ft 3 in to cm`, `72 °F in °C`, `2 GN to kN` or `9.81 kg*m/s^2 to N`.
- **Split into mixed units**: 5 ft 11 in, 3 h 20 min 15 s, 12° 34′ 56″, st and lb, and more.
- **Batch mode**: one conversion per line, paste or drop a text/CSV file, copy as table or save as CSV.
- **Pinned** conversions and tools in the side rail; searchable.
- **57 special converters** (Tools): currencies and crypto (cached with a date), number bases, Roman numerals, words (EN/PT),
  fractions, notation, SI prefixes, epoch/ISO/Julian date, time zones, world calendars, date differences, clock time,
  colour (HEX/RGB/HSL/HSV/CMYK/Lab/LCH/OKLab/OKLCH), text encodings, Morse/NATO, coordinates (DD/DMS/UTM/Maidenhead/geohash/Plus Code),
  bearing and distance, slope, photography (EV, stops/ND, T-stop, crop factor, depth of field, print size), astronomy
  (magnitudes, angular size, RA/Dec, sidereal time, image scale, sky darkness), flying and sailing (altitude/ISA, QNH, Mach/TAS/CAS,
  fuel, Beaufort/Douglas), pace and cycling power, cooking, oven temperatures, shoe/ring sizes, paper sizes, screen/CSS units,
  AWG, battery, decibels, kVA, Ohm's law, ppm, pH, molarity, lab values.
- **Five looks**, each with Day and Night: Slide Rule, Calibration Sheet, Tile Atlas, Prompt Line, Dial.
- **Windows**: tray icon, global shortcut Ctrl+Alt+C, keep-on-top, convert clipboard, drop a text file to batch-convert.
- **Android**: "Convert" in the text selection menu and in Share forwards text to the quick line.

## Known limits

- Exchange rates need an internet connection once; they are mid-market reference rates cached on the device.
- Colour names: about 60 common names, not the full CSS list. CMYK is the naive formula, not an ICC conversion.
- Plus Code is encode-only; MGRS is not included. Shoe, ring and clothing sizes are approximate guides.
- Time zones and calendars depend on what the device's Intl support offers.
- No Android home-screen widget.

## Tests

`npm test` runs `scripts/test-engine.ts` (reference values, round trips for every unit pair, parsing and formatting) and
`scripts/test-tools.ts` (every tool runs with its defaults, plus checks against known values, including UTM against pyproj).
