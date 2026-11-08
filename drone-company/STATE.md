# STATE — drone-company build

**Status:** COMPLETE
**Last updated:** 2026-11-08T20:04Z
**Branch:** `drone-company` (all work is committed here, not on `main`)

## Decisions made (FINAL, 2026-11-08, from Bruno)
- Company name: **Vectrotor** (Bruno answered "no preference"; recommended option used).
- Logo direction: **B. Scan Frame** (targeting brackets around an X-frame, lowercase monospaced name). See `decisions/decision-sheet-2.png`.
- Website style: **1. Thermal Spectrum** (graphite with one accent from thermal imaging, Day/Night).
- Website languages: **English and European Portuguese**.
- Standing rule: it is a TECH company. NO Portuguese-themed names, motifs, tile patterns or colours anywhere.
- Rejected, do not reuse: Tessaero, Prumair, Alvaero, Claraltura, Lumaltura; Quadrant Tile, Plumb Drop, Contour Facade; Azulejo Modern, Survey Blueprint, Hi-Vis Industrial.
- Name, colours and fonts live in one central place: `brand/brand.json`.

## Finished items
- Step 1: repo attached, BRIEF.md saved word for word, STATE.md created, scheduled task created (trig_01YKqKVBr9b3bahaWwv8dsrL, auto-approved).
- Final checks 2026-11-08: Excel formulas recalculated and input-tested; theme installed by zip upload in WordPress 7.2 beta on SQLite; demo imported with WordPress Importer code; 70 URLs crawled, 280 Day/Night desktop/phone layout checks passed; forms, language switching, schema tested. PDFs reviewed as contact sheets plus readable samples.
- Step 2: research saved in `research/`; decisions final.
- Deliverable 5: `deliverables/tools/Vectrotor_Quote_Calculator.xlsx` and `Vectrotor_Startup_and_Financial_Model.xlsx` built by `build/build_quote.py` and `build/build_finance.py` (recalc'd, zero errors).

## Exact next step
None. Build complete. Remaining actions are Bruno's: the [FILL] items, .pt check and ANAC air-risk question.

## Known limitation
.com availability checked by registry lookup: no record found for tessaero, prumair, alvaero, claraltura, lumaltura (2026-11-08). .pt availability could NOT be checked automatically: the .pt registry lookup refused the automated request, and the follow-up lookup page was refused. Do not work around this; Bruno must check .pt himself.

## Open [FILL] items
- Confirm vectrotor.pt is free (Bruno, whois search at pt.pt). vectrotor.com: no registration record found 2026-11-08.
