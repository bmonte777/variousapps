# Spanlume Ops

The Spanlume field and office app for the DJI Matrice 5T business. **Android** (phone or tablet in the field) and **Windows 11** (office). One app with two modes:

- **Field** — today's jobs from the client portal, permission countdowns (e-AAN, interior, ENAIRE, owner), the OM-CL checklists one item at a time, flight timer and battery log, DJI flight-record import, conditions readings with limit warnings, site photos, and status (Captured) back to the website.
- **Office** — open the job's R-JPEGs, drag a box over a defect, read the temperatures with the DJI Thermal SDK (Windows), set severity on the 4-level scale with suggested ΔT bands, check the findings on a map, then build the delivery package: PDF report in PT, ES or EN plus CSV, KMZ, GeoPackage and GeoJSON in PT-TM06 or ETRS89/UTM, named `YYYYMMDD_Client_Site_Service_vNN`. Upload it to the portal (or add a link when it's big) and the job goes to Delivered.

Day / Night mode, English or Portuguese interface, works offline and syncs when there's signal.

## Install

| Where | File (from the [spanlume-ops-latest release](https://github.com/bmonte777/variousapps/releases/tag/spanlume-ops-latest)) | How |
|---|---|---|
| Android | `SpanlumeOps.apk` | Download it on the phone or tablet, open it, allow installs from the browser if asked, Install. |
| Windows 11 | `SpanlumeOps-Setup.exe` (or `SpanlumeOps.msi`) | Download, double-click, Next → Install. Start menu → Spanlume Ops. |
| Website | `spanlume-ops-bridge.zip` | WordPress → Plugins → Add New → Upload Plugin → Install Now → Activate. Then Tools → Spanlume Ops bridge. |

Every push to `spanlume-ops/` rebuilds these files (GitHub → Actions → "Spanlume Ops — Android + Windows"). To rebuild by hand: Actions → that workflow → Run workflow → Run workflow.

## First run

1. **Website**: install the bridge plugin, check its mapping page, then WordPress → Users → Profile → Application Passwords → "Spanlume Ops" → Add → copy it.
2. **App → Settings** (gear, top right):
   - Website: site address, WordPress user, Application Password → **Test and sync**.
   - Operator and report: operator name, ANAC operator number, remote pilot, thermographer.
   - DJI flight records: your DJI Open API App Key (developer.dji.com → Apps) → **Test key**. Needed for Pilot 2 records v13+.
   - Thermal (Windows): **Choose…** → `dji_irp.exe` inside the DJI Thermal SDK folder (enterprise.dji.com → Matrice 5T → Downloads → DJI Thermal SDK) → **Check**. Set default emissivity, distance, humidity, reflected temperature.
3. No website yet? Settings → **Add sample jobs** to try every screen with a solar job in Setúbal and an urban job in Badajoz.

User guide: [docs/user-guide.html](docs/user-guide.html).

## What's inside

| Folder | Contents |
|---|---|
| `src/ui/field` | Today, job file tabs (checklists, flights, conditions, photos, permissions, details), checklist console, batteries, permissions register |
| `src/ui/office` | Findings editor, map (MapLibre), package builder |
| `src/lib` | data store (IndexedDB), sync with the website, OM-CL checklists, permissions lead times, CRS (proj4), DJI flight-record reader, thermal read-out |
| `src/lib/export` | PDF report (jsPDF), CSV / KMZ / GeoJSON, GeoPackage (sql.js), package ZIP |
| `src-tauri` | Windows shell; runs `dji_irp.exe` for radiometric temperatures |
| `android` | Android shell (Capacitor), package `pt.spanlume.ops` |
| `wordpress/spanlume-ops-bridge` | WordPress plugin the app talks to |
| `scripts/test-core.ts` | checks run on every build: CRS, file naming, permission dates, checklists, GIS files, GeoPackage, PDF in PT/ES/EN |

Built with Svelte 5, Vite, Capacitor 8 (Android) and Tauri 2 (Windows). Spanlume Design System tokens and fonts (Manrope, IBM Plex — SIL OFL) are bundled.
