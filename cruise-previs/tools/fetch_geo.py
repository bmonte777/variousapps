"""Downloads the raw map data the simulator's geography is built from (needs internet; run by the
'Cruise Pre-Vis geo data' workflow on GitHub, not on the build machine):
  - OpenStreetMap (Overpass API): coastline, water areas, piers, buildings, the bridge, landmarks
  - Mapzen/AWS Terrain Tiles (terrarium, zoom 13, ~15 m): elevation
Writes tools/geo_raw/*.  tools/build_geo.py turns these into the app's data files (no internet needed).
"""
import gzip, io, json, math, os, sys, time, urllib.parse, urllib.request
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "geo_raw")
os.makedirs(OUT, exist_ok=True)
BBOX = dict(s=38.630, w=-9.270, n=38.760, e=-9.070)           # coastline + elevation
BLD = dict(s=38.664, w=-9.230, n=38.738, e=-9.090)            # buildings
ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter",
             "https://overpass.kumi.systems/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]
UA = {"User-Agent": "cruise-previs-geo/1.0"}

def overpass(q, tries=8):
    last = None
    for i in range(tries):
        url = ENDPOINTS[i % len(ENDPOINTS)]
        try:
            req = urllib.request.Request(url, data=urllib.parse.urlencode({"data": q}).encode(), headers=UA)
            with urllib.request.urlopen(req, timeout=300) as r:
                d = json.loads(r.read())
            if "elements" in d:
                return d["elements"]
            last = "no elements"
        except Exception as ex:  # noqa
            last = repr(ex)
        print("  retry", i + 1, url, last, flush=True)
        time.sleep(10 + 10 * i)
    raise SystemExit("Overpass failed: " + str(last))

def geom(el):
    """List of rings [[lon,lat],...] for a way or a multipolygon relation (outer members)."""
    if el["type"] == "way" and "geometry" in el:
        return [[[round(p["lon"], 6), round(p["lat"], 6)] for p in el["geometry"]]]
    if el["type"] == "relation":
        return [[[round(p["lon"], 6), round(p["lat"], 6)] for p in m["geometry"]]
                for m in el.get("members", []) if m.get("type") == "way" and m.get("role") in ("outer", "") and "geometry" in m]
    return []

bb = "{s},{w},{n},{e}".format(**BBOX)
print("coastline, water, piers", flush=True)
els = overpass(f"""[out:json][timeout:240];
(way["natural"="coastline"]({bb});
 way["natural"="water"]({bb}); relation["natural"="water"]({bb});
 way["man_made"~"pier|breakwater|groyne|quay"]({bb});
 way["waterway"~"dock|riverbank"]({bb});
 way["landuse"="basin"]({bb});
 way["bridge"]["highway"~"motorway|trunk"]["name"~"25 de Abril"]({bb});
 way["man_made"="bridge"]({bb});
 nwr["name"~"Cristo Rei|Castelo de São Jorge|Panteão Nacional|Terminal de Cruzeiros|Praça do Comércio|Torre de Belém|Padrão dos Descobrimentos|MAAT"]({bb});
);
out tags geom;""")
keep = []
for e in els:
    t = e.get("tags", {})
    item = {"type": e["type"], "id": e["id"], "tags": {k: t[k] for k in t if k in ("natural", "man_made", "waterway", "landuse", "bridge", "name", "water", "area", "building", "height", "historic", "tourism", "highway", "layer")}}
    if e["type"] == "node":
        item["pt"] = [round(e["lon"], 6), round(e["lat"], 6)]
    else:
        item["rings"] = geom(e)
    keep.append(item)
json.dump(keep, gzip.open(os.path.join(OUT, "features.json.gz"), "wt", encoding="utf-8"))
print("  features:", len(keep), flush=True)

print("buildings", flush=True)
NX, NY = 4, 3
seen, out = set(), []
for iy in range(NY):
    for ix in range(NX):
        s = BLD["s"] + (BLD["n"] - BLD["s"]) * iy / NY; n = BLD["s"] + (BLD["n"] - BLD["s"]) * (iy + 1) / NY
        w = BLD["w"] + (BLD["e"] - BLD["w"]) * ix / NX; e = BLD["w"] + (BLD["e"] - BLD["w"]) * (ix + 1) / NX
        els = overpass(f"""[out:json][timeout:240];
(way["building"]({s},{w},{n},{e}); relation["building"]({s},{w},{n},{e}); way["building:part"]({s},{w},{n},{e}););
out tags geom;""")
        for el in els:
            key = (el["type"], el["id"])
            if key in seen: continue
            seen.add(key)
            t = el.get("tags", {})
            for ring in geom(el):
                if len(ring) < 4: continue
                out.append({"h": t.get("height"), "lv": t.get("building:levels"), "mh": t.get("min_height"), "k": t.get("building") or t.get("building:part"),
                            "part": 1 if "building:part" in t else 0, "nm": t.get("name"), "p": ring})
        print(f"  cell {ix},{iy}: {len(els)} elements, total {len(out)}", flush=True)
        time.sleep(3)
with gzip.open(os.path.join(OUT, "buildings.json.gz"), "wt", encoding="utf-8") as f:
    json.dump(out, f, separators=(",", ":"))

print("elevation tiles", flush=True)
Z = 13
def tx(lon): return (lon + 180) / 360 * 2 ** Z
def ty(lat): return (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** Z
x0, x1 = int(tx(BBOX["w"])), int(tx(BBOX["e"])); y0, y1 = int(ty(BBOX["n"])), int(ty(BBOX["s"]))
W, H = (x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256
dem = Image.new("I;16", (W, H))
for x in range(x0, x1 + 1):
    for y in range(y0, y1 + 1):
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png"
        for i in range(5):
            try:
                data = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read(); break
            except Exception as ex:  # noqa
                print("  retry", url, ex, flush=True); time.sleep(5)
        else:
            raise SystemExit("tile failed " + url)
        im = Image.open(io.BytesIO(data)).convert("RGB")
        px = im.load(); tile = Image.new("I;16", (256, 256)); tp = tile.load()
        for j in range(256):
            for i in range(256):
                r, g, b = px[i, j]
                h = (r * 256 + g + b / 256) - 32768           # metres
                tp[i, j] = max(0, min(65535, int(round((h + 500) * 10))))   # decimetres, +500 m offset
        dem.paste(tile, ((x - x0) * 256, (y - y0) * 256))
dem.save(os.path.join(OUT, "dem_z13.png"))
json.dump({"z": Z, "x0": x0, "y0": y0, "width": W, "height": H, "encoding": "uint16 = (metres + 500) * 10", "bbox": BBOX, "buildings_bbox": BLD,
           "fetched_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
           "sources": ["OpenStreetMap contributors (ODbL) via Overpass API", "Mapzen Terrain Tiles on AWS (terrarium): SRTM / EU-DEM and others"]},
          open(os.path.join(OUT, "meta.json"), "w"), indent=1)
print("done", {f: os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)})
