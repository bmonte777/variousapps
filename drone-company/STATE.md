# STATE — drone-company build

**Status:** IN_PROGRESS
**Last updated:** 2026-11-08T19:59Z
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
- Step 2: research saved in `research/`; decisions final.
- Deliverable 5: `deliverables/tools/Vectrotor_Quote_Calculator.xlsx` and `Vectrotor_Startup_and_Financial_Model.xlsx` built by `build/build_quote.py` and `build/build_finance.py` (recalc'd, zero errors).

## Exact next step
WordPress theme built and passed automated test (70 pages, Day/Night, desktop/phone). Next: zip theme and demo content in deliverables/wordpress, write installation guide, visual review of site, apply fixes, final checks of Guide/Manual/Excel, then mark COMPLETE and delete scheduled task trig_01YKqKVBr9b3bahaWwv8dsrL.

## Known limitation
.com availability checked by registry lookup: no record found for tessaero, prumair, alvaero, claraltura, lumaltura (2026-11-08). .pt availability could NOT be checked automatically: the .pt registry lookup refused the automated request, and the follow-up lookup page was refused. Do not work around this; Bruno must check .pt himself.

## Open [FILL] items
- Confirm vectrotor.pt is free (Bruno, whois search at pt.pt). vectrotor.com: no registration record found 2026-11-08.
