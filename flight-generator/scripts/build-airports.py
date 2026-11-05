#!/usr/bin/env python3
"""
Builds public/airports.json — the airport list bundled inside the app.

Same cross-check the app runs when you press "Refresh database":
an airport is kept only if its official ICAO code (OurAirports' icao_code column,
never the internal ident) is a 4-letter code that is also in the mwgg/Airports
database, both put it within 10 nm of the same spot, it isn't closed, and it has
at least one open landplane runway.

Usage: python3 scripts/build-airports.py [folder with oa_airports.csv, oa_runways.csv, mwgg_airports.json]
Without a folder the three files are downloaded first.
"""
import csv, datetime, json, math, re, sys, urllib.request
from pathlib import Path

SOURCES = {
    "oa_airports.csv": "https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv",
    "oa_runways.csv": "https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/runways.csv",
    "mwgg_airports.json": "https://raw.githubusercontent.com/mwgg/Airports/master/airports.json",
}
VALID_TYPES = {"large_airport": 0, "medium_airport": 1, "small_airport": 2}
PAVED = ("ASP", "CON", "BIT", "PEM", "PAV", "MAC", "TAR", "SEAL", "HARD", "COP", "TARMAC", "CEMENT", "BET")
EXCLUDED = ("WATER", "ICE", "SNOW")
ICAO = re.compile(r"^[A-Z]{4}$")
COORD_MATCH_NM = 10
SMALL_FIELD_MAX_RW = 13000


def hav_nm(a, b, c, d):
    a, b, c, d = map(math.radians, (a, b, c, d))
    return 2 * 3440.065 * math.asin(math.sqrt(math.sin((c - a) / 2) ** 2 + math.cos(a) * math.cos(c) * math.sin((d - b) / 2) ** 2))


def main():
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent / ".cache"
    src.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        if not (src / name).exists():
            print("downloading", url)
            urllib.request.urlretrieve(url, src / name)

    icao_db = json.load(open(src / "mwgg_airports.json", encoding="utf-8"))
    any_rw, paved_rw = {}, {}
    for r in csv.DictReader(open(src / "oa_runways.csv", encoding="utf-8")):
        if (r.get("closed") or "0").strip() == "1":
            continue
        s = (r.get("surface") or "").strip().upper()
        if any(x in s for x in EXCLUDED):
            continue
        try:
            L = int(float(r.get("length_ft") or 0))
        except ValueError:
            L = 0
        ref = (r.get("airport_ref") or "").strip()
        if not ref or L <= 0:
            continue
        any_rw[ref] = max(any_rw.get(ref, 0), L)
        if s.startswith(PAVED):
            paved_rw[ref] = max(paved_rw.get(ref, 0), L)

    out, seen = [], set()
    stats = dict(candidates=0, no_icao=0, not_in_icao_db=0, position_mismatch=0, closed=0, no_runway=0)
    for r in csv.DictReader(open(src / "oa_airports.csv", encoding="utf-8")):
        if r.get("type") not in VALID_TYPES:
            continue
        stats["candidates"] += 1
        icao = (r.get("icao_code") or "").strip().upper()
        if not ICAO.match(icao) or icao in seen:
            stats["no_icao"] += 1
            continue
        ref = icao_db.get(icao)
        if not ref:
            stats["not_in_icao_db"] += 1
            continue
        try:
            lat, lon = float(r["latitude_deg"]), float(r["longitude_deg"])
            d = hav_nm(lat, lon, float(ref["lat"]), float(ref["lon"]))
        except (TypeError, ValueError, KeyError):
            stats["position_mismatch"] += 1
            continue
        if d > COORD_MATCH_NM:
            stats["position_mismatch"] += 1
            continue
        name = (r.get("name") or "").strip()
        if re.search(r"\bclosed\b|abandoned|\(duplicate\)", name, re.I):
            stats["closed"] += 1
            continue
        aid = (r.get("id") or "").strip()
        rw, pv = any_rw.get(aid, 0), paved_rw.get(aid, 0)
        if r["type"] == "small_airport" and rw > SMALL_FIELD_MAX_RW:
            rw = pv = 0
        if rw <= 0:
            stats["no_runway"] += 1
            continue
        iata = (r.get("iata_code") or "").strip().upper()
        if not re.match(r"^[A-Z]{3}$", iata):
            iata = ""
        seen.add(icao)
        out.append([icao, iata, name, (r.get("municipality") or "").strip(), (r.get("iso_country") or "").strip(),
                    (r.get("continent") or "").strip(), VALID_TYPES[r["type"]], round(lat, 5), round(lon, 5), rw, pv])

    stats["kept"] = len(out)
    out.sort(key=lambda a: a[0])
    doc = {
        "version": 2,
        "built": datetime.date.today().isoformat(),
        "source": "OurAirports (CC0) cross-checked with mwgg/Airports (MIT)",
        "stats": stats,
        "fields": ["icao", "iata", "name", "city", "country", "continent", "type", "lat", "lon", "runwayFt", "pavedFt"],
        "airports": out,
    }
    dest = Path(__file__).resolve().parent.parent / "public" / "airports.json"
    dest.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(out):,} airports → {dest} ({dest.stat().st_size / 1e6:.2f} MB)", stats)


if __name__ == "__main__":
    main()
