# ShiftClock

Personal planner for rotating day and night shifts: sleep, naps, light, caffeine, meals and the daily walk, worked out from the roster. Android (phone + Xiaomi Pad 7) and Windows 11.

**Download:** the [shiftclock-latest release](https://github.com/bmonte777/variousapps/releases/tag/shiftclock-latest) — `ShiftClock.apk` (Android), `ShiftClock-Setup.exe` or `ShiftClock.msi` (Windows). Every build replaces them.

## What it does

- **Roster in four ways** — spreadsheet import (.xlsx, .xls, .ods, .csv via SheetJS) with a mapping wizard for a *list* (one row per day) or a *month grid* (pick your row; start-hours row, end-hours row and notes row are picked up automatically); pasted cells from Excel / Google Sheets; manual (tap or paint days, rotation pattern generator, swap / overtime / holiday overrides); calendar files (.ics import and export). The mapping is remembered, so next month imports in one tap.
- **Shift types** — code, name, start, end, colour and kind (work / day off / on call), all editable.
- **Plan engine** — main sleep and an anchor sleep on days off; a 20-min or 90-min pre-night nap, whichever fits; sleep-in plus afternoon nap before a first night; one consistent day-sleep block across a night run; short recovery sleep then a normal bedtime after the last night; bright light in the first half of a night shift; sunglasses (or low light) on the way home; morning daylight on day shifts; caffeine cut-off before every main sleep; main meal before nights, a planned 01:00–02:00 snack, nothing heavy 00:00–06:00, a portion check at lunch on day shifts; a 90–120 min walk on the best days of each week, in daylight when possible. Every item says why in one line, and every number is editable in Settings.
- **Screens** — Today (24-hour body clock + next up + timeline), Week (7 days side by side, switch-over days highlighted), Month (roster calendar), Roster, Settings.
- **Alerts** — Android: exact alarms that fire with the app closed, with a full-screen alarm option (per alert type: off / notification / alarm), restored after a restart. Windows: tray icon, notifications while running, optional start with Windows.
- **Sync** — roster, shift types and plan rules through a secret Gist, shared with Recomp Hub. Settings › Sync: paste your GitHub token and tap **Connect** (it finds the Gist Recomp Hub created, or creates it; the Gist ID is under Advanced).
- **Five themes**, each with Day and Night: Melatonin, Gnomon, Hypnogram, Horologium, Lux. Fonts are bundled (fontsource).

Conventions: English, 24-hour time, dd/mm/yyyy, weeks start on Monday, sunrise/sunset for Lisbon (or the device's location).

## shiftclock-roster.json

Written to the sync Gist on every change, for other apps (Kettle reads it to plan lighter sessions after night shifts). UTF-8 JSON:

```json
{
  "format": "shiftclock-roster",
  "version": 1,
  "updated": "2026-11-05T12:00:00.000Z",
  "timezone": "Europe/Lisbon",
  "types": [
    { "code": "N", "name": "Night", "kind": "work", "start": "00:00", "end": "08:00", "color": "#5A4BC4" }
  ],
  "days": [
    {
      "date": "2026-11-10",
      "code": "N",
      "name": "Night",
      "kind": "work",
      "category": "night",
      "start": "2026-11-10T00:00",
      "end": "2026-11-10T08:00",
      "extra": null,
      "afterNight": true,
      "recovery": false,
      "flag": null,
      "note": ""
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `date` | Calendar day, `YYYY-MM-DD`. One entry per day that has a roster entry, sorted. |
| `code`, `name` | The shift type as shown in ShiftClock. |
| `kind` | `work`, `off` or `standby` (on call). |
| `category` | `night`, `late`, `early`, `day`, `off` or `standby`. A night shift is one with 2 h or more between 00:00 and 06:00 (or starting from 21:00). |
| `start`, `end` | Local date-time (`YYYY-MM-DDTHH:MM`, in `timezone`) of the shift; `end` may be the next day. `null` on days off. |
| `extra` | Overtime block `{ "start", "end" }` on top of the shift, or `null`. |
| `afterNight` | `true` if a night shift ended on this date — a day to train lighter. |
| `recovery` | `true` on the first day after a run of nights. |
| `flag` | `swap`, `overtime`, `holiday` or `null`. |
| `note` | Free text from the roster (e.g. `DS`, `Prev`). |

The Gist also holds `shiftclock-sync.json` (ShiftClock's own merge data — not meant for other apps) and `shiftclock.json` (last writer).

## Development

Svelte 5 + Vite + TypeScript; Capacitor 8 for the APK (with a small native `ShiftAlarm` plugin in `android/app/src/main/java/…` for exact and full-screen alarms); Tauri 2 for Windows (tray, notifications, autostart). Logic tests: `npm test` (roster import against `scripts/fixtures/roster-sample.csv`, pattern generator, .ics, plan engine). Screenshot mode: open the web build with `?demo=1&theme=lux&mode=night&view=week`.

GitHub Actions (`.github/workflows/shiftclock.yml`) runs the tests, then builds and uploads the APK (signed from `ANDROID_KEYSTORE_B64` / `ANDROID_KEYSTORE_PASSWORD`) and the Windows installers on every push to `shiftclock/`.

SheetJS is the npm `xlsx` 0.18.5 build (the newer builds are only on SheetJS's own CDN); it only ever reads your own roster files.
