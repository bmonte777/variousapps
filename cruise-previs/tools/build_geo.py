"""Turns the raw map data in tools/geo_raw (see fetch_geo.py) into the simulator's geography files.
No internet needed.  Writes:
  src/data/geo/geo.json    grid description, bridge and landmark positions, statistics, sources
  src/data/geo/geo-bin.ts  three gzip+base64 blobs: shoreline distance field, elevation, buildings
  docs/geo_check.png       a picture of the result with the ship track and berth, for checking

Everything is in the plan's local ENU metres (origin = take-off point, x east, y north).
  - Shoreline: OSM coastline ways are drawn on a 5 m raster and the river is flood-filled from a
    point in mid-channel; docks close to the river are added as water, piers and breakwaters as land.
    The app gets a signed distance to the shoreline on a 10 m grid (0.5 m steps, ±63 m), which it
    interpolates, so the shoreline is smooth and accurate to a few metres.
  - Elevation: terrain tiles (zoom 13, ~15 m) resampled to a 20 m grid, whole metres.
  - Buildings: every OSM building as its minimum-area rectangle (same area as the real footprint);
    large or irregular ones keep their real outline. Heights from the OSM height / levels tags where
    present, otherwise a default by building type (assumed).
"""
import base64, gzip, hashlib, json, math, os, struct, sys
import numpy as np, cv2
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "tools", "geo_raw")
sys.path.insert(0, os.path.join(ROOT, "tools"))
import generate_shots as G

X0, X1, Y0, Y1 = -10400.0, 6800.0, -6400.0, 7900.0
FINE = 5.0                                    # working raster
W, H = int((X1 - X0) / FINE), int((Y1 - Y0) / FINE)
def px(x, y): return (x - X0) / FINE, (Y1 - y) / FINE             # row 0 = north
def ring_xy(ring): return np.array([G.ll2xy(lat, lon) for lon, lat in ring], dtype=np.float64)
def ring_px(ring):
    xy = ring_xy(ring); return np.stack([(xy[:, 0] - X0) / FINE, (Y1 - xy[:, 1]) / FINE], axis=1)

meta_raw = json.load(open(os.path.join(RAW, "meta.json")))
F = json.load(gzip.open(os.path.join(RAW, "features.json.gz"), "rt", encoding="utf-8"))

# ---------------------------------------------------------------- water mask
lines = np.zeros((H, W), np.uint8)
for f in F:
    if f["tags"].get("natural") == "coastline":
        for r in f.get("rings", []):
            cv2.polylines(lines, [np.round(ring_px(r)).astype(np.int32)], False, 255, 1, cv2.LINE_8)
seed = tuple(int(round(v)) for v in px(*G.ll2xy(38.7000, -9.1400)))
fill = lines.copy(); mask = np.zeros((H + 2, W + 2), np.uint8)
cv2.floodFill(fill, mask, seed, 128, flags=4)
water = fill == 128
# docks and basins mapped as water areas, if they touch the river
near = ndimage.binary_dilation(water, iterations=int(60 / FINE))
for f in F:
    t = f["tags"]
    if t.get("natural") == "water" or t.get("waterway") in ("dock", "riverbank") or t.get("landuse") == "basin":
        for r in f.get("rings", []):
            if len(r) < 4: continue
            poly = np.zeros((H, W), np.uint8); cv2.fillPoly(poly, [np.round(ring_px(r)).astype(np.int32)], 1)
            if (poly.astype(bool) & near).any() and poly.sum() * FINE * FINE < 4e5: water |= poly.astype(bool)
# piers, breakwaters and quays are land
for f in F:
    if f["tags"].get("man_made") in ("pier", "breakwater", "groyne", "quay"):
        for r in f.get("rings", []):
            p = np.round(ring_px(r)).astype(np.int32)
            if len(r) >= 4 and r[0] == r[-1]: cv2.fillPoly(lines := np.zeros((H, W), np.uint8), [p], 1)
            else: cv2.polylines(lines := np.zeros((H, W), np.uint8), [p], False, 1, max(1, int(round(6 / FINE))))
            water &= ~lines.astype(bool)
water = ndimage.binary_opening(water, iterations=1) | (water & ~ndimage.binary_dilation(~water, iterations=1))
print("water fraction", round(float(water.mean()), 3))

d_out = ndimage.distance_transform_edt(~water) * FINE      # on land: distance to water
d_in = ndimage.distance_transform_edt(water) * FINE        # in water: distance to land
sdf = np.where(water, -(d_in - FINE / 2), d_out - FINE / 2)  # + on land, metres

SDF_STEP = 10.0
k = int(SDF_STEP / FINE)
sdf10 = sdf.reshape(H // k, k, W // k, k).mean(axis=(1, 3))
sdf_q = np.clip(np.round(sdf10 * 2) + 128, 0, 255).astype(np.uint8)

# ---------------------------------------------------------------- elevation
dem_img = np.asarray(Image.open(os.path.join(RAW, "dem_z13.png"))).astype(np.float64) / 10.0 - 500.0
Z = meta_raw["z"]; n = 2 ** Z
DEM_STEP = 20.0
dw, dh = int((X1 - X0) / DEM_STEP) + 1, int((Y1 - Y0) / DEM_STEP) + 1
gx = X0 + np.arange(dw) * DEM_STEP; gy = Y1 - np.arange(dh) * DEM_STEP
lat = G.ORIGIN[0] + gy / G.M_LAT; lon = G.ORIGIN[1] + gx / G.M_LON
tx = (lon + 180) / 360 * n * 256 - meta_raw["x0"] * 256 - 0.5
ty = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n * 256 - meta_raw["y0"] * 256 - 0.5
TX, TY = np.meshgrid(tx, ty)
dem = ndimage.map_coordinates(dem_img, [TY, TX], order=1, mode="nearest")
dem = ndimage.gaussian_filter(dem, 0.6)
dem_q = np.clip(np.round(dem), 0, 255).astype(np.uint8)
def height_at(x, y):
    i = min(max(int(round((x - X0) / DEM_STEP)), 0), dw - 1); j = min(max(int(round((Y1 - y) / DEM_STEP)), 0), dh - 1)
    return float(dem[j, i])
def sdf_at(x, y):
    i = min(max(int((x - X0) / FINE), 0), W - 1); j = min(max(int((Y1 - y) / FINE), 0), H - 1)
    return float(sdf[j, i])

# ---------------------------------------------------------------- buildings
B = json.load(gzip.open(os.path.join(RAW, "buildings.json.gz"), "rt", encoding="utf-8"))
DEFAULT_H = dict(apartments=16, residential=14, house=7, detached=7, terrace=8, semidetached_house=7, industrial=9, warehouse=9, shed=3.5, garage=3,
                 garages=3, roof=5, church=20, cathedral=26, chapel=10, commercial=15, office=20, hotel=20, retail=8, school=10, university=14,
                 hospital=18, public=14, civic=14, train_station=12, kiosk=3, hut=3, service=4, greenhouse=4, stadium=22, ruins=6)
def num(v):
    try: return float(str(v).replace(",", ".").split()[0])
    except Exception: return None
boxes = bytearray(); polys = bytearray(); n_box = n_poly = n_tag = 0
for b in B:
    if b["part"]: continue
    xy = ring_xy(b["p"]).astype(np.float32)
    area = abs(cv2.contourArea(xy))
    if area < 20: continue
    cx, cy = float(xy[:, 0].mean()), float(xy[:, 1].mean())
    if not (X0 + 50 < cx < X1 - 50 and Y0 + 50 < cy < Y1 - 50): continue
    h = num(b["h"]); lv = num(b["lv"])
    if h is None and lv is not None: h = lv * 3.1 + 1.5
    tagged = h is not None
    seed = hashlib.md5(f"{cx:.1f},{cy:.1f}".encode()).digest()
    if h is None: h = DEFAULT_H.get(b["k"], 12.5) * (0.8 + 0.4 * seed[0] / 255)
    h = max(2.5, min(127.0, h)); n_tag += tagged
    dist = max(0.0, sdf_at(cx, cy))
    (rcx, rcy), (rw, rh), ang = cv2.minAreaRect(xy)
    fillr = area / max(rw * rh, 1e-6)
    if (area >= 1500 and fillr < 0.82) or area >= 6000 or max(rw, rh) / 2 > 120:
        ap = cv2.approxPolyDP(xy.reshape(-1, 1, 2), 1.2, True).reshape(-1, 2)
        if len(ap) > 250: ap = cv2.approxPolyDP(xy.reshape(-1, 1, 2), 4.0, True).reshape(-1, 2)
        if len(ap) >= 3 and len(ap) <= 255:
            polys += struct.pack("<BBBB", len(ap), int(round(h * 2)), min(255, int(dist / 20)), seed[1])
            for x, y in ap: polys += struct.pack("<hh", int(round(x * 2)), int(round(y * 2)))
            n_poly += 1; continue
    s = math.sqrt(min(1.0, fillr))               # same area as the real footprint
    if rw < rh: rw, rh, ang = rh, rw, ang + 90   # rw = long side; ang = direction of the long side (image coords)
    hl, hw = rw * s / 2, rh * s / 2
    # minAreaRect was run on (x east, y north): ang is counter-clockwise from +x
    a = (ang % 180.0) / 180.0 * 256.0
    boxes += struct.pack("<hhBBBBBB", int(round(rcx * 2)), int(round(rcy * 2)), min(255, int(round(hl * 2))), min(255, int(round(hw * 2))),
                         int(a) % 256, int(round(h * 2)), min(255, int(dist / 20)), seed[1])
    n_box += 1
bld = struct.pack("<II", n_box, n_poly) + bytes(boxes) + bytes(polys)
print("buildings:", n_box, "boxes +", n_poly, "outlines;", n_tag, "with a tagged height")

# ---------------------------------------------------------------- landmarks from OSM
def named(name, pred=lambda f: True):
    return [f for f in F if f["tags"].get("name") == name and pred(f)]
bridge = None
for f in named("Ponte 25 de Abril", lambda f: f["tags"].get("man_made") == "bridge"):
    xy = ring_xy(f["rings"][0]); c = xy.mean(axis=0)
    u, s_, vt = np.linalg.svd(xy - c); ax = vt[0]; proj = (xy - c) @ ax
    a, b_ = c + ax * proj.min(), c + ax * proj.max()
    south, north = (a, b_) if a[1] < b_[1] else (b_, a)
    bridge = dict(south=dict(x=round(float(south[0]), 1), y=round(float(south[1]), 1)), north=dict(x=round(float(north[0]), 1), y=round(float(north[1]), 1)),
                  length_m=round(float(np.hypot(*(north - south))), 1))
def centre(name, pred=lambda f: True):
    fs = [f for f in named(name, pred) if f.get("rings")]
    if not fs: return None
    xy = ring_xy(max(fs, key=lambda f: len(f["rings"][0]))["rings"][0]); return [round(float(v), 1) for v in xy.mean(axis=0)]
lm = dict(cristo_rei=centre("Cristo Rei", lambda f: f["tags"].get("building")), castelo_sao_jorge=centre("Castelo de São Jorge"),
          panteao_nacional=centre("Panteão Nacional"), cruise_terminal=centre("Terminal de Cruzeiros de Lisboa"))
# tower foundations: islands of land on the bridge axis inside the water crossing
if bridge:
    S_ = np.array([bridge["south"]["x"], bridge["south"]["y"]]); N_ = np.array([bridge["north"]["x"], bridge["north"]["y"]]); u_ = (N_ - S_) / np.linalg.norm(N_ - S_)
    prof = [(d, sdf_at(*(S_ + u_ * d))) for d in np.arange(0, bridge["length_m"], 2.5)]
    wet = [d for d, v in prof if v < 0]; w0, w1 = wet[0], wet[-1]
    isl = []; run = []
    for d, v in prof:
        if w0 < d < w1 and v >= 0: run.append(d)
        elif run: isl.append((run[0] + run[-1]) / 2); run = []
    bridge.update(water_from_m=float(w0), water_to_m=float(w1), islands_m=[float(v) for v in isl])
    # the first island is the south tower's footing; the main span is 1013 m (published figure)
    if isl: bridge.update(south_tower_m=float(isl[0]), north_tower_m=float(isl[0]) + 1013.0, main_span_m=1013.0)
print("bridge", bridge); print("landmarks", lm)

# ---------------------------------------------------------------- outputs
out = os.path.join(ROOT, "src", "data", "geo"); os.makedirs(out, exist_ok=True)
def b64(a): return base64.b64encode(gzip.compress(bytes(a), 9, mtime=0)).decode()
blobs = dict(SDF=b64(sdf_q.tobytes()), DEM=b64(dem_q.tobytes()), BLD=b64(bld))
with open(os.path.join(out, "geo-bin.ts"), "w") as f:
    f.write("// Generated by tools/build_geo.py — do not edit. gzip + base64.\n")
    for k_, v in blobs.items(): f.write(f"export const {k_} = '{v}';\n")
json.dump(dict(
    extent=dict(x0=X0, x1=X1, y0=Y0, y1=Y1),
    sdf=dict(step=SDF_STEP, width=sdf_q.shape[1], height=sdf_q.shape[0], encoding="uint8 = metres*2 + 128, + on land; row 0 = north"),
    dem=dict(step=DEM_STEP, width=dw, height=dh, encoding="uint8 metres; row 0 = north"),
    buildings=dict(boxes=n_box, outlines=n_poly, tagged_height=n_tag,
                   box_record="int16 cx*2, int16 cy*2, uint8 halfLength*2, uint8 halfWidth*2, uint8 angle*256/180 (ccw from east), uint8 height*2, uint8 distToWater/20, uint8 seed",
                   outline_record="uint8 n, uint8 height*2, uint8 distToWater/20, uint8 seed, then n × (int16 x*2, int16 y*2)"),
    bridge=bridge, landmarks=lm, fetched_utc=meta_raw["fetched_utc"], sources=meta_raw["sources"],
), open(os.path.join(out, "geo.json"), "w"), indent=1)
print({k_: len(v) for k_, v in blobs.items()})

# ---------------------------------------------------------------- check picture + plan validation
S = 4; img = np.zeros((H // S, W // S, 3), np.uint8)
wl = water[::S, ::S]; img[wl] = (120, 70, 30); img[~wl] = (150, 170, 160)
hh = cv2.resize(dem, (W // S, H // S)); img[~wl] = np.clip(img[~wl].astype(np.float32) - hh[~wl][:, None] * 0.6, 40, 255).astype(np.uint8)
def P(x, y): return int((x - X0) / FINE / S), int((Y1 - y) / FINE / S)
worst = 1e9; bad = []
for t in np.arange(G.SHIP_KEYS[0]["t"], G.T_SHIP_BERTHED + 1, 5.0):
    x, y, hd, v = G.ship_state(float(t)); cv2.circle(img, P(x, y), 1, (255, 255, 255), -1)
    for fwd in (-G.L2_, 0, G.L2_):
        for r in (-G.B2_, G.B2_):
            wx, wy, _ = G.ship_to_world(float(t), fwd, r, 0); s_ = sdf_at(wx, wy)
            if s_ > worst * -1: pass
            if s_ > -3 and t < G.T_SHIP_STOP: bad.append((round(float(t)), round(s_, 1)))
            worst = min(worst, -s_)
x, y, hd, v = G.ship_state(G.T_SHIP_BERTHED + 5)
corners = [G.ship_to_world(G.T_SHIP_BERTHED + 5, f, r, 0) for f, r in ((G.L2_, G.B2_), (G.L2_, -G.B2_), (-G.L2_, -G.B2_), (-G.L2_, G.B2_))]
cv2.polylines(img, [np.array([P(c[0], c[1]) for c in corners], np.int32)], True, (0, 255, 255), 1)
port = [sdf_at(*G.ship_to_world(G.T_SHIP_BERTHED + 5, f, -G.B2_, 0)[:2]) for f in np.linspace(-G.L2_ * 0.8, G.L2_ * 0.8, 9)]
print("ship", G.SHIP_ID, "| track points on/near land before stopping:", bad[:6], "| berthed port side distance to the quay (m, − = water):", [round(v, 1) for v in port])
print("take-off point: shoreline distance", round(sdf_at(0, 0), 1), "m (+ = on land), ground", round(height_at(0, 0), 1), "m")
cv2.circle(img, P(0, 0), 4, (0, 0, 255), -1)
if bridge: cv2.line(img, P(bridge["south"]["x"], bridge["south"]["y"]), P(bridge["north"]["x"], bridge["north"]["y"]), (0, 0, 200), 2)
for k_, v in lm.items():
    if v: cv2.circle(img, P(*v), 5, (0, 200, 255), 1)
os.makedirs(os.path.join(ROOT, "docs"), exist_ok=True)
cv2.imwrite(os.path.join(ROOT, "docs", "geo_check.png"), img)
x0, y0 = P(1200, 3400); cv2.imwrite(os.path.join(ROOT, "docs", "geo_check_berth.png"), cv2.resize(img[y0:y0 + 220, x0:x0 + 320], None, fx=3, fy=3, interpolation=cv2.INTER_NEAREST))

# ---------------------------------------------------------------- quay line at the berth (for the generator's QUAY_FACE / BERTH_HEADING)
pts = []
hd = math.radians(G.BERTH_HEADING); qx, qy = G.ll2xy(*G.QUAY_FACE)
for f in np.linspace(-170, 170, 35):
    bx, by = qx + f * math.sin(hd), qy + f * math.cos(hd)
    for r in np.arange(120, -120, -1.0):                      # from the river toward the land
        x_, y_ = bx + r * math.cos(hd), by - r * math.sin(hd)
        if sdf_at(x_, y_) > 0: pts.append((x_, y_)); break
pts = np.array(pts); c = pts.mean(axis=0); u, s_, vt = np.linalg.svd(pts - c); ax = vt[0]
if ax[0] < 0: ax = -ax
brg = math.degrees(math.atan2(ax[0], ax[1])) % 360
res = (pts - c) @ np.array([ax[1], -ax[0]])
print(f"quay fit: bearing {brg:.1f}°, centre lat/lon {G.xy2ll(float(c[0]), float(c[1]))}, straightness rms {res.std():.1f} m, max {abs(res).max():.1f} m over {len(pts)} points")
cx_, cy_ = px(float(c[0]), float(c[1])); cx_, cy_ = int(cx_), int(cy_)
crop = np.zeros((240, 320, 3), np.uint8); sub = water[cy_ - 120:cy_ + 120, cx_ - 160:cx_ + 160]; crop[sub] = (120, 70, 30); crop[~sub] = (150, 170, 160)
for c2 in [corners]:
    cv2.polylines(crop, [np.array([(int(px(p[0], p[1])[0]) - cx_ + 160, int(px(p[0], p[1])[1]) - cy_ + 120) for p in c2], np.int32)], True, (0, 255, 255), 1)
cv2.imwrite(os.path.join(ROOT, "docs", "geo_check_berth.png"), cv2.resize(crop, None, fx=3, fy=3, interpolation=cv2.INTER_NEAREST))
best = None
for off in range(-300, 701, 50):
    ctr = c + ax * off; P2 = []
    for f in np.linspace(-190, 190, 39):
        bx, by = ctr[0] + f * ax[0], ctr[1] + f * ax[1]
        for r in np.arange(150, -150, -1.0):
            x_, y_ = bx + r * ax[1], by - r * ax[0]
            if sdf_at(x_, y_) > 0: P2.append((x_, y_)); break
    P2 = np.array(P2)
    if len(P2) < 35: continue
    c2 = P2.mean(axis=0); _, _, vt2 = np.linalg.svd(P2 - c2); a2 = vt2[0] if vt2[0][0] > 0 else -vt2[0]
    r2 = (P2 - c2) @ np.array([a2[1], -a2[0]])
    # the quay face = the most riverward line: shift the fitted line out by the largest residual
    face = c2 + np.array([a2[1], -a2[0]]) * r2.max()
    row = (float(abs(r2).max()), off, math.degrees(math.atan2(a2[0], a2[1])) % 360, G.xy2ll(float(face[0]), float(face[1])))
    print("  window %+4d m: max dev %.1f m, bearing %.1f°, face %.5f, %.5f" % (row[1], row[0], row[2], row[3][0], row[3][1]))
