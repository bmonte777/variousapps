#!/usr/bin/env python3
"""
generate_shots.py — single source of truth for the cruise-ship drone pre-visualisation.

Builds data/shots.json (drives the 3D simulation) and docs/storyboard.md (the readable
storyboard) from the same numbers, so the two can never disagree.

Conventions (repeated in shots.json -> meta.conventions):
  * World frame: local ENU in metres, origin = take-off point at Cacilhas.
    x = east, y = north, z = height above the water surface.
  * The take-off pad is assumed 2 m above the water; DJI Fly's "H" = z - 2.
  * Headings are compass degrees (0 = north, 90 = east, clockwise).
  * Gimbal pitch in degrees, negative = down.
  * Time t in seconds from T0 = 07:20:00 local (WET = UTC+0 in November).
  * Interpolation: cubic Hermite through time-stamped keyframes with
    Catmull-Rom tangents m_i = (p_{i+1} - p_{i-1}) / (t_{i+1} - t_{i-1}),
    zero tangent at the first/last key of a flight and at keys flagged "stop".
    The simulation implements exactly the same function.
  * Mode 2 sticks, linear mapping (assumption), each in [-1, 1]:
      throttle = v_up / V_UP (or v_down / V_DOWN when descending)
      yaw      = yaw_rate / YAW_RATE_MAX
      pitch    = v_forward / V_H_MAX   (forward along aircraft heading)
      roll     = v_right   / V_H_MAX   (to the aircraft's right)
"""
import json, math, datetime, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ----------------------------------------------------------------------------- constants
ORIGIN = (38.6880, -9.1490)          # take-off point, Cacilhas (approx., unverified)
T0_LOCAL = datetime.datetime(2026, 11, 7, 7, 20, 0)   # representative early-November morning
UTC_OFFSET_H = 0                     # WET in November
PAD_Z = 2.0

MODE_N = dict(v_h_max=15.0, v_up=6.0, v_down=6.0, yaw_rate_max=60.0)
MODE_N_SOURCES = dict(
    v_h_max="ASSUMED (unverified): DJI does not publish the Normal-mode horizontal limit",
    v_up="DJI spec sheet: 6 m/s Normal mode",
    v_down="DJI spec sheet: 6 m/s Normal mode",
    yaw_rate_max="ASSUMED (unverified): depends on DJI Fly 'Max Angular Velocity' setting",
)

SHIP = dict(
    name="Generic 300 m cruise ship (stand-in)",
    length_m=300.0, beam_m=38.0, draft_m=8.5,
    hull_deck_m=18.0,          # main hull top above water
    superstructure_top_m=55.0,
    funnel_top_m=65.0,         # air draft
    superstructure_fwd_m=120.0,  # from centre, superstructure spans fwd..aft
    superstructure_aft_m=-125.0,
    funnel_x_m=-70.0,          # funnel position along the hull from centre
    bridge_x_m=118.0,
    note="Proportions typical of a ~300 m cruise ship; replace per ship (unverified stand-in).",
)

MIN_HULL_CLEARANCE_M = 40.0     # plan-wide safety standoff from the hull outline (horizontal)
ND_FILTER = "ND8/PL"

# ----------------------------------------------------------------------------- geo helpers
lat0, lon0 = ORIGIN
M_LAT = 111132.92 - 559.82 * math.cos(2 * math.radians(lat0)) + 1.175 * math.cos(4 * math.radians(lat0))
M_LON = 111412.84 * math.cos(math.radians(lat0)) - 93.5 * math.cos(3 * math.radians(lat0))

def ll2xy(lat, lon):
    return ((lon - lon0) * M_LON, (lat - lat0) * M_LAT)

def xy2ll(x, y):
    return (lat0 + y / M_LAT, lon0 + x / M_LON)

def bearing(dx, dy):
    return math.degrees(math.atan2(dx, dy)) % 360

def unwrap(prev, ang):
    while ang - prev > 180: ang -= 360
    while ang - prev < -180: ang += 360
    return ang

# ----------------------------------------------------------------------------- sun (NOAA)
def sun_position(dt_local):
    dt = dt_local - datetime.timedelta(hours=UTC_OFFSET_H)
    jd = (dt - datetime.datetime(2000, 1, 1, 12)).total_seconds() / 86400 + 2451545.0
    T = (jd - 2451545) / 36525
    L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360
    M = 357.52911 + T * (35999.05029 - 0.0001537 * T)
    e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T)
    Mr = math.radians(M)
    C = (math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) + math.sin(2 * Mr) * (0.019993 - 0.000101 * T)
         + math.sin(3 * Mr) * 0.000289)
    om = 125.04 - 1934.136 * T
    lam = L0 + C - 0.00569 - 0.00478 * math.sin(math.radians(om))
    eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * math.cos(math.radians(om))
    dec = math.degrees(math.asin(math.sin(math.radians(eps)) * math.sin(math.radians(lam))))
    y = math.tan(math.radians(eps / 2)) ** 2
    L0r = math.radians(L0)
    eqt = 4 * math.degrees(y * math.sin(2 * L0r) - 2 * e * math.sin(Mr) + 4 * e * y * math.sin(Mr) * math.cos(2 * L0r)
                           - 0.5 * y * y * math.sin(4 * L0r) - 1.25 * e * e * math.sin(2 * Mr))
    mins = dt.hour * 60 + dt.minute + dt.second / 60
    ha = ((mins + eqt + 4 * lon0) % 1440) / 4 - 180
    lr, dr, har = map(math.radians, (lat0, dec, ha))
    el = 90 - math.degrees(math.acos(math.sin(lr) * math.sin(dr) + math.cos(lr) * math.cos(dr) * math.cos(har)))
    az = (math.degrees(math.atan2(math.sin(har), math.cos(har) * math.sin(lr) - math.tan(dr) * math.cos(lr))) + 180) % 360
    return el, az

def clock(t):
    return (T0_LOCAL + datetime.timedelta(seconds=t)).strftime("%H:%M:%S")

# ----------------------------------------------------------------------------- Hermite interpolation
def tangents(keys, field):
    """Catmull-Rom tangents on non-uniform time; zero at ends and at 'stop' keys."""
    n = len(keys); m = []
    for i in range(n):
        if i == 0 or i == n - 1 or keys[i].get("stop"):
            m.append(0.0); continue
        p0, p1 = keys[i - 1], keys[i + 1]
        m.append((p1[field] - p0[field]) / (p1["t"] - p0["t"]))
    return m

def hermite(keys, field, t, tans=None):
    if tans is None: tans = tangents(keys, field)
    if t <= keys[0]["t"]: return keys[0][field], 0.0
    if t >= keys[-1]["t"]: return keys[-1][field], 0.0
    for i in range(len(keys) - 1):
        a, b = keys[i], keys[i + 1]
        if a["t"] <= t <= b["t"]:
            h = b["t"] - a["t"]; s = (t - a["t"]) / h
            p0, p1, m0, m1 = a[field], b[field], tans[i] * h, tans[i + 1] * h
            h00 = 2*s**3 - 3*s**2 + 1; h10 = s**3 - 2*s**2 + s; h01 = -2*s**3 + 3*s**2; h11 = s**3 - s**2
            d00 = 6*s**2 - 6*s; d10 = 3*s**2 - 4*s + 1; d01 = -6*s**2 + 6*s; d11 = 3*s**2 - 2*s
            val = h00*p0 + h10*m0 + h01*p1 + h11*m1
            der = (d00*p0 + d10*m0 + d01*p1 + d11*m1) / h
            return val, der
    raise ValueError(t)

class Track:
    def __init__(self, keys, fields):
        self.keys = keys
        self.tans = {f: tangents(keys, f) for f in fields}
    def at(self, t, f):
        return hermite(self.keys, f, t, self.tans[f])

# ----------------------------------------------------------------------------- ship track
# Track points along the Tagus (approximate, unverified). Speeds are the assumed arrival profile.
SHIP_POINTS = [
    ("off Algés",                       38.6830, -9.2470, 5.1),
    ("off Belém",                       38.6858, -9.2230, 5.1),
    ("the bridge approach",             38.6880, -9.2000, 5.1),
    ("the 25 de Abril Bridge",          38.6915, -9.1772, 5.1),
    ("Santos",                          38.6970, -9.1600, 4.6),
    ("Cacilhas",                         38.6995, -9.1480, 3.8),
    ("Terreiro do Paço",                38.7025, -9.1360, 3.0),
    ("Jardim do Tabaco (approach)",     38.7058, -9.1275, 2.0),
    ("the berth (stopped 100 m off)",   38.7094, -9.1233, 0.0),
    ("the berth (alongside)",           38.7101, -9.1241, 0.0),
]
BERTH_HEADING = 48.5   # quay orientation (approx.)
PUSH_SPEED = 0.2       # tug push, m/s (assumed)

def build_ship():
    keys = []; t = 0.0; prev = None
    for i, (name, la, lo, v) in enumerate(SHIP_POINTS):
        x, y = ll2xy(la, lo)
        if prev is not None:
            d = math.hypot(x - prev[0], y - prev[1])
            if i == len(SHIP_POINTS) - 1:
                t += d / PUSH_SPEED
            else:
                vavg = max((v + prev[2]) / 2, 0.5)
                t += d / vavg
        keys.append(dict(t=round(t, 1), x=x, y=y, name=name))
        prev = (x, y, v)
    # headings: track tangent, berth heading for the last two keys
    for i, k in enumerate(keys):
        if i >= len(keys) - 2:
            h = BERTH_HEADING
        else:
            a = keys[max(i - 1, 0)]; b = keys[i + 1]
            h = bearing(b["x"] - a["x"], b["y"] - a["y"])
        k["heading"] = h
    # unwrap headings
    for i in range(1, len(keys)):
        keys[i]["heading"] = unwrap(keys[i - 1]["heading"], keys[i]["heading"])
    keys[-2]["stop"] = True   # ship stops before the lateral push
    shift = keys[2]["t"]      # T0 = ship passing the point west of the bridge
    for k in keys: k["t"] = round(k["t"] - shift, 1)
    for k in keys: k["z"] = 0.0
    return keys

SHIP_KEYS = build_ship()
SHIP_TRACK = Track(SHIP_KEYS, ["x", "y", "heading"])
T_SHIP_BRIDGE = SHIP_KEYS[3]["t"]
T_SHIP_STOP = SHIP_KEYS[-2]["t"]
T_SHIP_BERTHED = SHIP_KEYS[-1]["t"]

def ship_state(t):
    x, vx = SHIP_TRACK.at(t, "x"); y, vy = SHIP_TRACK.at(t, "y"); h, _ = SHIP_TRACK.at(t, "heading")
    return x, y, h % 360, math.hypot(vx, vy)

def ship_to_world(t, fwd, right, up):
    sx, sy, h, _ = ship_state(t)
    hr = math.radians(h)
    fx, fy = math.sin(hr), math.cos(hr)
    rx, ry = math.cos(hr), -math.sin(hr)
    return sx + fwd * fx + right * rx, sy + fwd * fy + right * ry, up

def world_to_ship(t, x, y):
    sx, sy, h, _ = ship_state(t)
    hr = math.radians(h)
    dx, dy = x - sx, y - sy
    return dx * math.sin(hr) + dy * math.cos(hr), dx * math.cos(hr) - dy * math.sin(hr)

def hull_clearance(t, x, y):
    """Horizontal distance from (x,y) to the hull rectangle; negative = over the ship."""
    f, r = world_to_ship(t, x, y)
    L2, B2 = SHIP["length_m"] / 2, SHIP["beam_m"] / 2
    df, dr = abs(f) - L2, abs(r) - B2
    if df <= 0 and dr <= 0: return max(df, dr)
    return math.hypot(max(df, 0), max(dr, 0))

# ----------------------------------------------------------------------------- landmarks (schematic)
LANDMARKS = {
    "takeoff_cacilhas": (38.6880, -9.1490),
    "bridge_25_abril_mid": (38.6915, -9.1772),
    "cristo_rei": (38.6786, -9.1714),
    "cais_do_sodre": (38.7055, -9.1440),
    "terreiro_do_paco": (38.7072, -9.1365),
    "castelo_sao_jorge": (38.7139, -9.1334),
    "lisbon_cruise_terminal": (38.7110, -9.1225),
    "panteao_nacional": (38.7149, -9.1250),
}
NORTH_BANK = [(38.6990, -9.2500), (38.6965, -9.2330), (38.6935, -9.2160), (38.6990, -9.2050), (38.6990, -9.1900), (38.7010, -9.1780), (38.7035, -9.1650), (38.7055, -9.1520),
              (38.7055, -9.1440), (38.7068, -9.1365), (38.7080, -9.1300), (38.7082, -9.1272), (38.7127, -9.1208),
              (38.7160, -9.1160), (38.7230, -9.1080)]
SOUTH_BANK = [(38.6640, -9.2600), (38.6730, -9.2350), (38.6770, -9.2120), (38.6820, -9.2050), (38.6830, -9.1900), (38.6840, -9.1780), (38.6845, -9.1650), (38.6860, -9.1560),
              (38.6878, -9.1500), (38.6890, -9.1470), (38.6875, -9.1420), (38.6840, -9.1370), (38.6780, -9.1300),
              (38.6720, -9.1200), (38.6700, -9.1080)]

# ----------------------------------------------------------------------------- exposure model
EV_BASE = math.log2(2.8 ** 2 * 120)    # ISO100, f/2.8, 1/120 s  -> 9.88

def scene_ev(sun_el):
    """Assumed front-lit scene EV100 by sun elevation (photographic rule of thumb, unverified)."""
    if sun_el < -4: return 8.0
    if sun_el < 0: return 10.0
    if sun_el < 5: return 12.0
    if sun_el < 10: return 13.0
    if sun_el < 20: return 14.0
    return 15.0

ND_STOPS = {"ND8/PL": 3, "ND16/PL": 4, "ND32/PL": 5, "ND64/PL": 6}
THIRD_ISO = [100, 125, 160, 200, 250, 320, 400, 500, 640, 800]
APERTURES = [2.8, 3.2, 3.5, 4.0, 4.5, 5.0, 5.6, 6.3, 7.1, 8.0]

def round_iso(v):
    return min(THIRD_ISO, key=lambda i: abs(math.log2(i / v)))

def exposure(lens, sun_el):
    need = scene_ev(sun_el) - EV_BASE - ND_STOPS[ND_FILTER]    # stops still to remove (+) or add (-)
    shutter_den = 120; iso = 100; ap = 2.8
    if lens == "wide":
        if need >= 0:
            ap = min(APERTURES, key=lambda a: abs(2 * math.log2(a / 2.8) - min(need, 3)))
            rest = need - 2 * math.log2(ap / 2.8)
            if rest > 0.15: shutter_den = int(round(120 * 2 ** rest / 10) * 10)
        else:
            iso = round_iso(100 * 2 ** (-need))
    else:
        if need > 0.15:
            shutter_den = int(round(120 * 2 ** need / 10) * 10)
        elif need < 0:
            iso = round_iso(100 * 2 ** (-need))
    return dict(iso=iso, aperture=f"f/{ap:.1f}", shutter=f"1/{shutter_den} s",
                shutter_angle_deg=round(360 * 60 / shutter_den), ev_scene=scene_ev(sun_el),
                stops_after_nd=round(need, 2))

LENSES = {
    "wide": dict(label="Wide — Hasselblad 28 mm eq., 4/3 CMOS", hfov_deg=65.5, vfov_deg=39.6),
    "medium": dict(label="Medium tele — 70 mm eq., 1/1.3-in CMOS", hfov_deg=28.8, vfov_deg=16.4),
    "tele": dict(label="Tele — 168 mm eq., 1/1.5-in CMOS", hfov_deg=12.2, vfov_deg=6.9),
}

# ----------------------------------------------------------------------------- shot definitions
# Each keyframe is either absolute ("abs": (x,y,z)) or ship-relative ("rel": (fwd, right, up)).
# "aim" is a ship-relative point (fwd, right, up) or "abs" point the camera looks at.
AIM_CENTRE = ("ship", 0, 0, 30)
AIM_BOW = ("ship", 135, 0, 22)
AIM_BRIDGE_WINGS = ("ship", 110, 0, 40)

def K(t, pos, aim=None, stop=False, yaw=None, gimbal=None):
    return dict(t=t, pos=pos, aim=aim, stop=stop, yaw=yaw, gimbal=gimbal)

def leg(t0, p0, t1, p1, n, yaw, gimbal, ramp=0.15):
    """Interior keys of a straight leg (the caller supplies the two end keys, both 'stop').
    Trapezoidal profile: accelerate for ramp*T, cruise at v = D / (T*(1-ramp)), brake for
    ramp*T. Keys are placed in the cruise part only, so the Hermite curve reproduces the
    profile and the peak speed stays close to v."""
    out = []
    T = t1 - t0
    for i in range(n + 1):
        tau = ramp * T + (1 - 2 * ramp) * T * i / n          # time since t0, inside the cruise part
        f = (tau - ramp * T / 2) / (T * (1 - ramp))            # fraction of the distance covered
        out.append(K(t0 + tau, ("abs", tuple(a + (b - a) * f for a, b in zip(p0, p1))), yaw=yaw, gimbal=gimbal))
    return out

home = (0.0, 0.0, PAD_Z)

# Flight A anchor points
xb, yb = ll2xy(*LANDMARKS["bridge_25_abril_mid"])

def shipxy(t, f=0, r=0, u=0):
    return ship_to_world(t, f, r, u)

FLIGHTS = []

# ---- Flight A: the moving ship
tele_A_t0 = T_SHIP_BRIDGE - 75
tele_pos = ship_to_world(T_SHIP_BRIDGE, 750, 220, 50)    # ahead of the ship's track, to starboard (sun side)
tA = tele_A_t0 - 200                                     # take-off time

A = dict(id="A", name="Flight A — Arrival of the moving ship", battery=1, nd=ND_FILTER, phases=[])
A["phases"] = [
    dict(id="A0", type="preflight", name="Pre-flight checks", t0=tA - 420, t1=tA, lens=None, keys=[K(tA - 420, ("abs", home), yaw=60, gimbal=0), K(tA, ("abs", home), stop=True, yaw=60, gimbal=0)]),
    dict(id="A1", type="takeoff", name="Take-off and hover check", t0=tA, t1=tA + 40, lens="wide",
         keys=[K(tA, ("abs", home), stop=True, yaw=60, gimbal=0), K(tA + 14, ("abs", (0, 0, 10)), stop=True, yaw=60, gimbal=0),
               K(tA + 24, ("abs", (0, 0, 10)), stop=True, yaw=60, gimbal=0), K(tA + 40, ("abs", (0, 0, 30)), stop=True, yaw=285, gimbal=0)]),
    dict(id="A2", type="transit", name="Transit west to the tele position", t0=tA + 40, t1=tele_A_t0, lens="wide",
         keys=[K(tA + 40, ("abs", (0, 0, 30)), stop=True, yaw=285, gimbal=0)]
              + leg(tA + 40, (0, 0, 30), tele_A_t0, tele_pos, 4, 275, -5)
              + [K(tele_A_t0, ("abs", tele_pos), stop=True, aim=AIM_BOW)]),
    dict(id="A3", type="shot", name="Tele hold — ship under the 25 de Abril Bridge", t0=tele_A_t0, t1=T_SHIP_BRIDGE + 15, lens="tele",
         purpose="Compressed opener: bow emerging from under the bridge with Cristo Rei behind; hover, yaw only.",
         keys=[K(tele_A_t0, ("abs", tele_pos), stop=True, aim=AIM_BOW),
               K(T_SHIP_BRIDGE + 15, ("abs", tele_pos), stop=True, aim=AIM_BOW)]),
]
t = T_SHIP_BRIDGE + 15
A["phases"] += [
    dict(id="A4", type="reposition", name="Slide into the head-on slot", t0=t, t1=t + 45, lens="wide",
         keys=[K(t, ("abs", tele_pos), stop=True, aim=AIM_BOW), K(t + 45, ("rel", (300, 40, 25)), aim=AIM_BOW)]),
    dict(id="A5", type="shot", name="Head-on pull-back", t0=t + 45, t1=t + 95, lens="wide",
         purpose="Bow-on power shot: the ship bears down on camera while the drone flies backwards at ship speed, 150 m ahead of the bow.",
         keys=[K(t + 45, ("rel", (300, 40, 25)), aim=AIM_BOW), K(t + 70, ("rel", (295, 40, 24)), aim=AIM_BOW),
               K(t + 95, ("rel", (290, 40, 22)), aim=AIM_BOW)]),
]
t += 95
r34 = 420; a34 = math.radians(35)
p34 = (r34 * math.cos(a34), r34 * math.sin(a34), 40)
A["phases"] += [
    dict(id="A6", type="reposition", name="Swing out to the 3/4-bow slot", t0=t, t1=t + 30, lens="medium",
         keys=[K(t, ("rel", (290, 40, 22)), aim=AIM_BOW), K(t + 30, ("rel", p34), aim=AIM_BRIDGE_WINGS)]),
    dict(id="A7", type="shot", name="3/4-bow tracking, starboard (sun side)", t0=t + 30, t1=t + 90, lens="medium",
         purpose="The brochure angle: front-lit starboard side and bow at 35° off the bow, matched speed, slight drift aft.",
         keys=[K(t + 30, ("rel", p34), aim=AIM_BRIDGE_WINGS), K(t + 60, ("rel", (p34[0] - 25, p34[1] + 5, 40)), aim=AIM_BRIDGE_WINGS),
               K(t + 90, ("rel", (p34[0] - 50, p34[1] + 10, 40)), aim=AIM_BRIDGE_WINGS)]),
]
t += 90
A["phases"] += [
    dict(id="A8", type="reposition", name="Drop to the low broadside slot", t0=t, t1=t + 40, lens="wide",
         keys=[K(t, ("rel", (p34[0] - 50, p34[1] + 10, 40)), aim=AIM_BRIDGE_WINGS), K(t + 28, ("rel", (110, 95, 16)), aim=AIM_CENTRE),
               K(t + 40, ("rel", (70, 80, 12)), aim=AIM_CENTRE)]),
    dict(id="A9", type="shot", name="Low broadside slide", t0=t + 40, t1=t + 100, lens="wide",
         purpose="Scale shot 12 m above the water, 61 m off the hull: the drone runs slightly slower than the ship so the hull slides past from bow to stern.",
         keys=[K(t + 40, ("rel", (70, 80, 12)), aim=AIM_CENTRE), K(t + 70, ("rel", (0, 80, 12)), aim=AIM_CENTRE),
               K(t + 100, ("rel", (-70, 80, 12)), aim=AIM_CENTRE)]),
    dict(id="A10", type="shot", name="Rising crane reveal", t0=t + 100, t1=t + 145, lens="wide",
         purpose="Climb out of the broadside to reveal Lisbon's waterfront over the ship's decks.",
         keys=[K(t + 100, ("rel", (-70, 80, 12)), aim=AIM_CENTRE), K(t + 108, ("rel", (-64, 86, 14)), aim=AIM_CENTRE),
               K(t + 125, ("rel", (-45, 115, 55)), aim=AIM_CENTRE),
               K(t + 145, ("rel", (-20, 150, 95)), aim=("ship", 40, -200, 20))]),
]
t += 145
A["phases"] += [
    dict(id="A11", type="reposition", name="Run ahead for the bow crossing", t0=t, t1=t + 40, lens="wide",
         keys=[K(t, ("rel", (-20, 150, 95)), aim=("ship", 40, -200, 20)), K(t + 40, ("rel", (270, 130, 25)), aim=AIM_BOW)]),
    dict(id="A12", type="shot", name="Bow crossing (Spotlight on the bow)", t0=t + 40, t1=t + 80, lens="wide",
         purpose="Cross the ship's path 120 m ahead of the bow, starboard to port, camera locked on the bow (FocusTrack Spotlight).",
         keys=[K(t + 40, ("rel", (270, 130, 25)), aim=AIM_BOW), K(t + 60, ("rel", (270, 0, 25)), aim=AIM_BOW),
               K(t + 80, ("rel", (270, -130, 25)), aim=AIM_BOW)]),
]
t += 80
A["phases"] += [
    dict(id="A13", type="reposition", name="Climb and drop back behind the stern", t0=t, t1=t + 85, lens="wide",
         keys=[K(t, ("rel", (270, -130, 25)), aim=AIM_BOW), K(t + 28, ("rel", (130, -240, 60)), aim=AIM_CENTRE),
               K(t + 55, ("rel", (-150, -250, 90)), aim=AIM_CENTRE),
               K(t + 85, ("rel", (-420, -60, 100)), aim=("ship", 200, 0, 20))]),
    dict(id="A14", type="shot", name="High stern follow — wake into the city", t0=t + 85, t1=t + 135, lens="wide",
         purpose="Contre-jour from behind and above: the sunlit wake leads the eye along the ship toward Terreiro do Paço and Alfama.",
         keys=[K(t + 85, ("rel", (-420, -60, 100)), aim=("ship", 200, 0, 20)), K(t + 110, ("rel", (-410, -40, 105)), aim=("ship", 220, 0, 20)),
               K(t + 135, ("rel", (-400, -20, 110)), aim=("ship", 240, 0, 20))]),
]
t += 135
# stills hover: absolute point over the river south-east of the ship at that time
ts = t + 105
sx, sy, sh, _ = ship_state(ts + 30)
stills_pos = ship_to_world(ts + 30, -60, 480, 120)
A["phases"] += [
    dict(id="A15", type="reposition", name="Move to the stills hover", t0=t, t1=ts, lens="wide",
         keys=[K(t, ("rel", (-400, -20, 110)), aim=("ship", 240, 0, 20)), K(t + 55, ("rel", (-260, 300, 116)), aim=AIM_CENTRE),
               K(ts, ("abs", stills_pos), stop=True, aim=AIM_CENTRE)]),
    dict(id="A16", type="stills", name="Stills — ship passing Terreiro do Paço", t0=ts, t1=ts + 60, lens="wide",
         purpose="100 MP DNG from a steady hover: the ship against Baixa and the castle; AEB 5 frames at 0.7 EV.",
         keys=[K(ts, ("abs", stills_pos), stop=True, aim=AIM_CENTRE), K(ts + 60, ("abs", stills_pos), stop=True, aim=AIM_CENTRE)]),
]
t = ts + 60
rth_alt = 120
A["phases"] += [
    dict(id="A17", type="return", name="Return to Cacilhas", t0=t, t1=t + 140, lens="wide",
         keys=[K(t, ("abs", stills_pos), stop=True, aim=AIM_CENTRE)] + leg(t, stills_pos, t + 120, (0, 0, 40), 4, 200, -20)
              + [K(t + 120, ("abs", (0, 0, 40)), stop=True, yaw=200, gimbal=-30), K(t + 140, ("abs", (0, 0, 15)), stop=True, yaw=200, gimbal=-90)]),
    dict(id="A18", type="landing", name="Landing", t0=t + 140, t1=t + 165, lens="wide",
         keys=[K(t + 140, ("abs", (0, 0, 15)), stop=True, yaw=200, gimbal=-90), K(t + 165, ("abs", home), stop=True, yaw=200, gimbal=-90)]),
]
A_END = t + 165
FLIGHTS.append(A)

# ---- Flight B: berthing and the berthed ship
B = dict(id="B", name="Flight B — Berthing and the ship alongside", battery=2, nd=ND_FILTER, phases=[])
t_berth_shot = T_SHIP_STOP + 10
tb0 = t_berth_shot - 40 - 340   # take-off time: transit planned at about 10 m/s
t_trn = tb0 + 40
p_berth = (0, 85, 120)
B["phases"] = [
    dict(id="B0", type="preflight", name="Battery swap and pre-flight", t0=A_END, t1=tb0, lens=None,
         keys=[K(A_END, ("abs", home), stop=True), K(tb0, ("abs", home), stop=True)]),
    dict(id="B1", type="takeoff", name="Take-off and hover check", t0=tb0, t1=t_trn, lens="wide",
         keys=[K(tb0, ("abs", home), stop=True, yaw=40, gimbal=0), K(tb0 + 14, ("abs", (0, 0, 10)), stop=True, yaw=40, gimbal=0),
               K(tb0 + 24, ("abs", (0, 0, 10)), stop=True, yaw=40, gimbal=0), K(t_trn, ("abs", (0, 0, 60)), stop=True, yaw=40, gimbal=0)]),
    dict(id="B2", type="transit", name="Transit to the berth", t0=t_trn, t1=t_berth_shot, lens="wide",
         keys=[K(t_trn, ("abs", (0, 0, 60)), stop=True, yaw=40, gimbal=0)]
              + leg(t_trn, (0, 0, 60), t_berth_shot - 40, ship_to_world(t_berth_shot, -40, 200, 110), 6, 40, -10)
              + [K(t_berth_shot - 40, ("abs", ship_to_world(t_berth_shot, -40, 200, 110)), stop=True, yaw=10, gimbal=-30),
                 K(t_berth_shot, ("rel", p_berth), stop=True, aim=AIM_CENTRE)]),
    dict(id="B3", type="shot", name="Near-vertical — tugs push the ship alongside", t0=t_berth_shot, t1=t_berth_shot + 90, lens="wide",
         purpose="High, steep view from outboard of the starboard rail: tugs, the closing gap and the quay. Drone stays over water, never over the decks.",
         keys=[K(t_berth_shot, ("rel", p_berth), stop=True, aim=AIM_CENTRE), K(t_berth_shot + 90, ("rel", p_berth), stop=True, aim=AIM_CENTRE)]),
]
t = t_berth_shot + 90
R = 230
def arc(deg, z=55): return (R * math.cos(math.radians(deg)), R * math.sin(math.radians(deg)), z)
B["phases"] += [
    dict(id="B4", type="reposition", name="Drop to the arc start off the bow", t0=t, t1=t + 40, lens="wide",
         keys=[K(t, ("rel", p_berth), stop=True, aim=AIM_CENTRE), K(t + 40, ("rel", arc(20)), aim=AIM_CENTRE)]),
    dict(id="B5", type="shot", name="River-side arc, bow to stern", t0=t + 40, t1=t + 180, lens="wide",
         purpose="140° arc at 230 m radius around the ship on the river side, camera on the ship's centre; background turns from Alfama to the Baixa.",
         keys=[K(t + 40, ("rel", arc(20)), aim=AIM_CENTRE), K(t + 75, ("rel", arc(55)), aim=AIM_CENTRE),
               K(t + 110, ("rel", arc(90)), aim=AIM_CENTRE), K(t + 145, ("rel", arc(125)), aim=AIM_CENTRE),
               K(t + 180, ("rel", arc(160)), aim=AIM_CENTRE)]),
]
t += 180
# tele position: 900 m out on the bearing opposite the castle so ship stacks on Alfama/castle
cx, cy = ll2xy(*LANDMARKS["castelo_sao_jorge"])
sxb, syb, _, _ = ship_state(T_SHIP_BERTHED)
brg_castle = bearing(cx - sxb, cy - syb)
brg_out = (brg_castle + 180) % 360
tele_B = (sxb + 900 * math.sin(math.radians(brg_out)), syb + 900 * math.cos(math.radians(brg_out)), 40)
B["phases"] += [
    dict(id="B6", type="reposition", name="Run out to the tele position", t0=t, t1=t + 85, lens="tele",
         keys=[K(t, ("rel", arc(160)), aim=AIM_CENTRE), K(t + 85, ("abs", tele_B), stop=True, aim=AIM_CENTRE)]),
    dict(id="B7", type="shot", name="Tele compression — ship stacked on Alfama and the castle", t0=t + 85, t1=t + 175, lens="tele",
         purpose="168 mm from 900 m: the ship's superstructure layered against Alfama with São Jorge castle above; video then 50 MP stills.",
         keys=[K(t + 85, ("abs", tele_B), stop=True, aim=AIM_CENTRE), K(t + 175, ("abs", tele_B), stop=True, aim=AIM_CENTRE)]),
]
t += 175
t_rev0 = max(t + 100, T_SHIP_BERTHED + 10)
far = (sxb + 460 * math.sin(math.radians(brg_out)), syb + 460 * math.cos(math.radians(brg_out)), 110)
near_rel_t = t_rev0
B["phases"] += [
    dict(id="B8", type="reposition", name="Close in beside the berthed ship", t0=t, t1=t_rev0, lens="wide",
         keys=[K(t, ("abs", tele_B), stop=True, aim=AIM_CENTRE), K(t_rev0, ("rel", (10, 75, 20)), stop=True, aim=("abs", (cx, cy, 90)))]),
    dict(id="B9", type="shot", name="Pull-back reveal to São Jorge castle", t0=t_rev0, t1=t_rev0 + 75, lens="wide",
         purpose="Start low beside the hull, pull back and climb away from the castle bearing: the ship, then Alfama, then the castle fill the frame.",
         keys=[K(t_rev0, ("rel", (10, 75, 20)), stop=True, aim=("abs", (cx, cy, 90))),
               K(t_rev0 + 40, ("abs", ((ship_to_world(t_rev0, 10, 75, 0)[0] + far[0]) / 2, (ship_to_world(t_rev0, 10, 75, 0)[1] + far[1]) / 2, 65)), aim=("abs", (cx, cy, 90))),
               K(t_rev0 + 75, ("abs", far), stop=True, aim=("abs", (cx, cy, 90)))]),
    dict(id="B10", type="stills", name="Stills — berthed ship, Alfama and castle", t0=t_rev0 + 75, t1=t_rev0 + 125, lens="wide",
         purpose="100 MP DNG AEB 5 at 0.7 EV from the reveal's end point; then 48 MP on the 70 mm.",
         keys=[K(t_rev0 + 75, ("abs", far), stop=True, aim=AIM_CENTRE), K(t_rev0 + 125, ("abs", far), stop=True, aim=AIM_CENTRE)]),
]
t = t_rev0 + 125
B["phases"] += [
    dict(id="B11", type="return", name="Return to Cacilhas", t0=t, t1=t + 360, lens="wide",
         keys=[K(t, ("abs", far), stop=True, aim=AIM_CENTRE), K(t + 30, ("abs", (far[0] - 60, far[1] - 60, rth_alt)), stop=True, yaw=220, gimbal=0)]
              + leg(t + 30, (far[0] - 60, far[1] - 60, rth_alt), t + 330, (0, 0, 40), 6, 220, -10)
              + [K(t + 330, ("abs", (0, 0, 40)), stop=True, yaw=220, gimbal=-30), K(t + 360, ("abs", (0, 0, 15)), stop=True, yaw=220, gimbal=-90)]),
    dict(id="B12", type="landing", name="Landing", t0=t + 360, t1=t + 385, lens="wide",
         keys=[K(t + 360, ("abs", (0, 0, 15)), stop=True, yaw=220, gimbal=-90), K(t + 385, ("abs", home), stop=True, yaw=220, gimbal=-90)]),
]
FLIGHTS.append(B)

# ----------------------------------------------------------------------------- resolve keyframes
def resolve_point(t, spec):
    kind, v = spec
    if kind == "abs": return tuple(v)
    return ship_to_world(t, *v)

def aim_point(t, aim):
    if aim[0] == "ship": return ship_to_world(t, aim[1], aim[2], aim[3])
    return aim[1]

def look(t, x, y, z, aim):
    ax, ay, az = aim_point(t, aim)
    d = math.hypot(ax - x, ay - y)
    return bearing(ax - x, ay - y), math.degrees(math.atan2(az - z, d))

def resolve_flight(fl):
    keys = []
    for ph in fl["phases"]:
        for k in ph["keys"]:
            x, y, z = resolve_point(k["t"], k["pos"])
            if k["aim"] is not None:
                yaw, gp = look(k["t"], x, y, z, k["aim"])
            else:
                yaw = k["yaw"] if k["yaw"] is not None else (keys[-1]["yaw"] if keys else 60.0)
                gp = k["gimbal"] if k["gimbal"] is not None else (keys[-1]["gimbal"] if keys else 0.0)
            rk = dict(t=round(k["t"], 2), x=round(x, 2), y=round(y, 2), z=round(z, 2), yaw=round(yaw, 2),
                      gimbal=round(max(-90, min(30, gp)), 2), stop=bool(k["stop"]), phase=ph["id"])
            if keys and abs(keys[-1]["t"] - rk["t"]) < 1e-6:
                # shared boundary key: keep one, keep 'stop' if either had it
                rk["stop"] = rk["stop"] or keys[-1]["stop"]
                rk["phase"] = keys[-1]["phase"]
                keys[-1] = rk
            else:
                keys.append(rk)
    for i in range(1, len(keys)):
        keys[i]["yaw"] = round(unwrap(keys[i - 1]["yaw"], keys[i]["yaw"]), 2)
    return keys

# ----------------------------------------------------------------------------- sampling and sticks
def sticks_from(vx, vy, vz, yaw_deg, yaw_rate):
    yr = math.radians(yaw_deg)
    v_fwd = vx * math.sin(yr) + vy * math.cos(yr)
    v_right = vx * math.cos(yr) - vy * math.sin(yr)
    thr = vz / (MODE_N["v_up"] if vz >= 0 else MODE_N["v_down"])
    return dict(throttle=thr, yaw=yaw_rate / MODE_N["yaw_rate_max"], pitch=v_fwd / MODE_N["v_h_max"],
                roll=v_right / MODE_N["v_h_max"], v_fwd=v_fwd, v_right=v_right)

def sample(track, t):
    x, vx = track.at(t, "x"); y, vy = track.at(t, "y"); z, vz = track.at(t, "z")
    yaw, yr = track.at(t, "yaw"); g, gr = track.at(t, "gimbal")
    s = sticks_from(vx, vy, vz, yaw, yr)
    return dict(t=t, x=x, y=y, z=z, vx=vx, vy=vy, vz=vz, heading=yaw % 360, yaw_rate=yr, gimbal=g, gimbal_rate=gr,
                speed=math.hypot(vx, vy), **s)

# ----------------------------------------------------------------------------- per-phase metadata
WB = "5600 K, fixed, identical on all three cameras"
PROFILE = "D-Log M, 10-bit 4:2:2, H.264 ALL-I (Creator Combo)"

COMMON_ABORT = [
    "Sustained wind at height above 8 m/s, or gusts the aircraft cannot hold (wind warning in DJI Fly)",
    "Battery below the planned return reserve for this phase (see phase card)",
    "Video link weaker than 2 bars or any loss-of-signal warning",
    "Compass or IMU warning, or ATTI mode",
    "Any aircraft, helicopter or bird flock converging",
]

PHASE_TEXT = {
    "A0": dict(
        purpose="Set the aircraft, cameras and safety settings once, before the ship appears.",
        focus_exposure="Set Pro mode on all three cameras; lock white balance; zebras on; histogram on.",
        safety=["Fit ND8/PL with the props off and the aircraft powered down; set the polariser for the sun in the ESE (about 90° from the sun gives the strongest glare cut)",
                "Calibrate the compass on the pier away from steel bollards and cars if DJI Fly asks",
                "Set RTH altitude 120 m (above the 65 m funnel), Advanced RTH = Preset, Signal-lost action = Hover",
                "Obstacle avoidance = Brake; expect it to be blind over water and near the white hull",
                "Check the ship's AIS position and ETA at the bridge; brief the spotter on the ferry timetable",
                "Fresh battery ≥ 95 %; 512 GB internal storage formatted; RC Pro 2 charged"],
        abort=["Rain, fog or visibility under 2 km", "Wind at the pier above 8 m/s", "Ship ETA uncertain or ship delayed beyond the battery window"]),
    "A1": dict(purpose="Lift off, climb vertically to 10 m (at least 7 m is needed for precision landing), confirm a stable hover and the Home Point.",
               focus_exposure="Not recording.",
               safety=["Climb at least 7 m vertically before moving sideways (needed for precision landing)", "Wait for the Home Point voice prompt"],
               abort=["Hover drift or any warning in the first 10 s: land and check"]),
    "A2": dict(purpose="Fly west along the south side of the channel to the tele position ahead of and starboard of the incoming ship.",
               focus_exposure="Not recording; set the tele camera: manual focus at infinity, check with focus peaking.",
               safety=["Stay south of the ship's track; ferries cross the river here", "Keep 30–50 m height to stay clear of masts and the ferry traffic"],
               abort=["Ship's position or speed differs from plan: hold at a safe point and re-time"]),
    "A3": dict(purpose=None, focus_exposure="Manual focus at infinity (peaking). Expose for the white bow: highlights just below clipping.",
               safety=["You are ahead of the ship's track and offset 220 m to starboard: do not drift toward the track", "The bridge deck (about 70 m up) is 750 m away: no conflict at 50 m"],
               abort=["Ship closer than 600 m before the shot ends: start A4 early"]),
    "A4": dict(purpose="Move from the tele position into the head-on slot, 150 m ahead of the bow and 40 m to starboard.",
               focus_exposure="Switch to the wide camera; start recording before A5.",
               safety=["Never cross the ship's track in front of the bow during this move"], abort=["Ship turns toward you: climb and move further to starboard"]),
    "A5": dict(purpose=None, focus_exposure="Continuous AF on the bow; exposure locked; hull highlights at the top of the histogram.",
               safety=["You are flying backwards with blind sensors: the spotter calls ferries and buoys behind the aircraft",
                       "Escape route: right stick to the left (roll left) and climb. Facing west, the aircraft's left is south, away from the ship's track"],
               abort=["Gap to the bow below 120 m", "Any vessel behind the aircraft within 150 m"]),
    "A6": dict(purpose="Swing out to the 3/4-bow slot on the starboard side.", focus_exposure="Switch to the 70 mm; AF on the bridge wings.",
               safety=["Stay ahead of the bow while moving outboard"], abort=["Battery below 65 %: skip A7 and go to A9"]),
    "A7": dict(purpose=None, focus_exposure="Continuous AF on the bridge wings; Cruise Control locked once the speed matches.",
               safety=["Keep at least 300 m from the ship's centre; you are on the sun side, so check the screen for glare"],
               abort=["Ship changes course toward you"]),
    "A8": dict(purpose="Descend to 12 m and move in to 61 m off the hull for the low broadside.",
               focus_exposure="Switch to the wide camera.",
               safety=["Descend over open water only; check for buoys and small craft before going below 20 m"],
               abort=["Any small craft within 50 m of the low slot"]),
    "A9": dict(purpose=None, focus_exposure="Continuous AF on the hull; watch the zebras on the white hull.",
               safety=["12 m is low over moving water: no automatic height-hold from the vision system, so keep a hand on the throttle",
                       "Stay outside the bow wave and away from the side: hull clearance is planned at ≥ 40 m"],
               abort=["Height below 8 m", "Clearance to the hull below 40 m"]),
    "A10": dict(purpose=None, focus_exposure="Exposure locked; the background brightens as the city appears, so allow it to rise.",
                safety=["Turbulence possible as you climb past the superstructure top (55–65 m): keep 150 m off the centreline"],
                abort=["Aircraft drifts toward the ship in turbulence"]),
    "A11": dict(purpose="Run ahead of the ship for the crossing.", focus_exposure="Wide camera; Spotlight ready on the bow.",
                safety=["Stay starboard of the track until the crossing starts"], abort=["Battery below 50 %: skip A12–A14 and go to A15"]),
    "A12": dict(purpose=None, focus_exposure="FocusTrack Spotlight on the bow; AF on the bow.",
                safety=["Cross 120 m ahead of the bow, never closer", "Look left and right along the river for ferries before crossing"],
                abort=["Gap to the bow below 100 m at the start of the cross"]),
    "A13": dict(purpose="Climb and drop back behind the stern on the port side.", focus_exposure="Exposure check: the camera now looks east-north-east, about 37° left of the low sun; flare and glitter on the wake are expected.",
                safety=["Stay out of the area just downwind of the funnel (exhaust plume)"], abort=["Smell or haze of exhaust on the video: move upwind"]),
    "A14": dict(purpose=None, focus_exposure="Exposure locked; AF on the ship's centre.",
                safety=["Ferries cross the wake: keep 110 m height"], abort=["Battery below 40 %: go straight to A17"]),
    "A15": dict(purpose="Move to the stills hover over the river south-east of the ship.", focus_exposure="Switch to Photo, 100 MP DNG, AEB 5 × 0.7 EV.",
                safety=["Settle for 5 s before the first frame"], abort=[]),
    "A16": dict(purpose=None, focus_exposure="AF on the ship; manual exposure; AEB brackets the hull and the city.",
                safety=["Hover only; the ship moves through the frame"], abort=["Hover unstable (wind): use 25 MP bursts instead"]),
    "A17": dict(purpose="Return at height and descend over the pier.", focus_exposure="Not recording.",
                safety=["Return at 40–120 m; descend only over the landing spot", "Check that the landing spot is clear of people"],
                abort=["Low-battery RTH prompt: accept it"]),
    "A18": dict(purpose="Land on the take-off spot.", focus_exposure="Not recording.",
                safety=["Hand-land only if the landing spot is unusable"], abort=["Landing spot blocked: hold at 15 m and choose an alternate"]),
    "B0": dict(purpose="Swap battery, check footage and settings, keep ND8/PL fitted.", focus_exposure="Review Flight A clips on the RC Pro 2; re-check WB and focus settings.",
               safety=["Check props for nicks; reseat the battery until it clicks", "Re-confirm the ship's berthing time"],
               abort=["Battery below 95 %", "Footage from Flight A shows a fault"]),
    "B1": dict(purpose="Lift off and climb to 60 m.", focus_exposure="Not recording.",
               safety=["Same as A1"], abort=["Any warning in the first 10 s"]),
    "B2": dict(purpose="Transit north-east across the river to the berth.", focus_exposure="Not recording; wide camera ready.",
               safety=["Cross the ferry route at 60 m or higher", "Watch for cranes and masts near the quay"],
               abort=["Battery below 85 % on arrival: shorten the plan (skip B6–B7)"]),
    "B3": dict(purpose=None, focus_exposure="Exposure locked; AF on the deck edge; record video, add 100 MP stills at the end.",
               safety=["Hold 85 m outboard of the ship's centreline (about 65 m from the rail): the aircraft is over water, not over the decks",
                       "Tugs manoeuvre fast: stay at 120 m, above their masts"],
               abort=["Drift toward the ship above 5 m in gusts"]),
    "B4": dict(purpose="Descend to 55 m and move to the arc start off the bow.", focus_exposure="Wide camera.",
               safety=["Stay over water"], abort=[]),
    "B5": dict(purpose=None, focus_exposure="AF on the ship's centre; exposure locked (the sun side changes along the arc).",
               safety=["Hold the radius: use roll and yaw together (the classic orbit input)", "Arc stays on the river side only"],
               abort=["Radius below 200 m", "Battery below 55 %: skip B6–B7"]),
    "B6": dict(purpose="Run out over the river to the tele position.", focus_exposure="Switch to the tele camera, manual focus at infinity.",
               safety=["Ferry route crossing: keep 40 m or higher"], abort=[]),
    "B7": dict(purpose=None, focus_exposure="Manual focus with peaking; 4K/60 video, then 50 MP stills from the same hover.",
               safety=["Hover only"], abort=["Haze or shimmer makes the tele soft: shorten"]),
    "B8": dict(purpose="Return to a low slot beside the hull for the reveal.", focus_exposure="Wide camera.",
               safety=["Final approach to 56 m off the hull at walking pace"], abort=["Clearance below 40 m"]),
    "B9": dict(purpose=None, focus_exposure="AF on the hull, then on the castle as it appears (or MF at infinity after 10 s); exposure locked.",
               safety=["Flying backwards and climbing: the spotter watches behind", "Pull-back stays over water"],
               abort=["Any obstacle call from the spotter"]),
    "B10": dict(purpose=None, focus_exposure="Photo mode, 100 MP DNG AEB 5 × 0.7 EV; then 70 mm 48 MP singles.",
                safety=["Hover only"], abort=["Battery below 35 %: stop and return"]),
    "B11": dict(purpose="Return at 120 m across the river to Cacilhas.", focus_exposure="Not recording.",
                safety=["Longest leg of the mission (about 3 km): watch the headwind estimate in DJI Fly"],
                abort=["Battery projection below 20 % at landing: land at an alternate on the north bank only if it is safe and clear"]),
    "B12": dict(purpose="Land on the take-off spot.", focus_exposure="Not recording.",
                safety=["Same as A18"], abort=["Same as A18"]),
}

def phase_camera(ph, t_mid):
    if ph["lens"] is None or ph["type"] in ("preflight",):
        return None
    el, az = sun_position(T0_LOCAL + datetime.timedelta(seconds=t_mid))
    exp = exposure(ph["lens"], el)
    rec = ph["type"] in ("shot",)
    stills = ph["type"] == "stills"
    lens = ph["lens"]
    if stills:
        res = {"wide": "100 MP DNG (12288×8192), AEB 5 × 0.7 EV",
               "medium": "48 MP DNG, AEB 5 × 0.7 EV", "tele": "50 MP DNG, AEB 5 × 0.7 EV"}[lens]
        fps = None
    elif rec:
        res = "4K UHD 3840×2160"; fps = 60
    else:
        res = "standby (not recording)"; fps = None
    return dict(lens=lens, lens_label=LENSES[lens]["label"], recording=rec, stills=stills, resolution=res, fps=fps,
                shutter=exp["shutter"], shutter_angle_deg=exp["shutter_angle_deg"], iso=exp["iso"], aperture=exp["aperture"],
                nd=ND_FILTER, white_balance=WB, color_profile=PROFILE if (rec or not stills) else "DNG (RAW)",
                scene_ev100=exp["ev_scene"], sun_elevation_deg=round(el, 1), sun_azimuth_deg=round(az, 1))

def describe_axis(name, v):
    a = abs(v)
    words = {
        "throttle": ("up (climb)", "down (descend)"),
        "yaw": ("right (yaw right)", "left (yaw left)"),
        "pitch": ("forward", "back (fly backwards)"),
        "roll": ("right (slide right)", "left (slide left)"),
    }[name]
    if name == "yaw":
        # cinematic yaw is slow: report small inputs too, with the turn rate they produce
        if a < 0.004: return None
        rate = a * MODE_N["yaw_rate_max"]
        pct = f"{a * 100:.0f}%" if a >= 0.095 else f"{a * 100:.1f}%"
        return f"{words[0] if v > 0 else words[1]} {pct} (≈{rate:.1f}°/s)"
    if a < 0.03: return None
    return f"{words[0] if v > 0 else words[1]} {int(round(a * 100))}%"

def stick_segments(samples, n=3):
    if not samples: return []
    t0, t1 = samples[0]["t"], samples[-1]["t"]
    if t1 - t0 < 15: n = 1
    segs = []
    for i in range(n):
        a = t0 + (t1 - t0) * i / n; b = t0 + (t1 - t0) * (i + 1) / n
        ss = [s for s in samples if a <= s["t"] <= b] or samples
        mean = {k: sum(s[k] for s in ss) / len(ss) for k in ("throttle", "yaw", "pitch", "roll")}
        peak = {k: max(ss, key=lambda s: abs(s[k]))[k] for k in ("throttle", "yaw", "pitch", "roll")}
        left = [d for d in (describe_axis("throttle", mean["throttle"]), describe_axis("yaw", mean["yaw"])) if d]
        right = [d for d in (describe_axis("pitch", mean["pitch"]), describe_axis("roll", mean["roll"])) if d]
        segs.append(dict(t_from=round(a, 1), t_to=round(b, 1),
                         mean={k: round(v, 3) for k, v in mean.items()}, peak={k: round(v, 3) for k, v in peak.items()},
                         left_stick=", ".join(left) if left else "centred",
                         right_stick=", ".join(right) if right else "centred"))
    return segs

def build():
    out_flights = []; checks = []
    all_samples = {}
    for fl in FLIGHTS:
        keys = resolve_flight(fl)
        track = Track(keys, ["x", "y", "z", "yaw", "gimbal"])
        phases = []
        for ph in fl["phases"]:
            ts = []
            t = ph["t0"]
            while t <= ph["t1"] + 1e-6:
                ts.append(t); t += 0.5
            smp = [sample(track, tt) for tt in ts]
            all_samples[ph["id"]] = smp
            meta = PHASE_TEXT[ph["id"]]
            cam = phase_camera(ph, (ph["t0"] + ph["t1"]) / 2)
            s0, s1 = smp[0], smp[-1]
            clear = min(hull_clearance(s["t"], s["x"], s["y"]) for s in smp) if ph["t1"] > 0 else None
            vmax = max(s["speed"] for s in smp)
            stick_peak = max(max(abs(s["throttle"]), abs(s["yaw"]), abs(s["pitch"]), abs(s["roll"])) for s in smp)
            sx, sy, sh, sv = ship_state((ph["t0"] + ph["t1"]) / 2)
            dist_ship = [math.hypot(s["x"] - ship_state(s["t"])[0], s["y"] - ship_state(s["t"])[1]) for s in smp]
            dist_home = [math.hypot(s["x"], s["y"]) for s in smp]
            ship_desc = ship_activity((ph["t0"] + ph["t1"]) / 2)
            phases.append(dict(
                id=ph["id"], type=ph["type"], name=ph["name"],
                t_start=round(ph["t0"], 1), t_end=round(ph["t1"], 1), duration_s=round(ph["t1"] - ph["t0"], 1),
                clock_start=clock(ph["t0"]), clock_end=clock(ph["t1"]),
                purpose=ph.get("purpose") or meta["purpose"],
                flight_mode="N (Normal)" if ph["type"] not in ("preflight",) else None,
                drone_start=dict(x=round(s0["x"], 1), y=round(s0["y"], 1), z=round(s0["z"], 1), heading=round(s0["heading"], 1), gimbal=round(s0["gimbal"], 1)),
                drone_end=dict(x=round(s1["x"], 1), y=round(s1["y"], 1), z=round(s1["z"], 1), heading=round(s1["heading"], 1), gimbal=round(s1["gimbal"], 1)),
                drone_rel_start=dict(zip(("fwd", "right"), (round(v) for v in world_to_ship(s0["t"], s0["x"], s0["y"])))),
                drone_rel_end=dict(zip(("fwd", "right"), (round(v) for v in world_to_ship(s1["t"], s1["x"], s1["y"])))),
                altitude_range_m=[round(min(s["z"] for s in smp), 1), round(max(s["z"] for s in smp), 1)],
                speed_range_ms=[round(min(s["speed"] for s in smp), 1), round(vmax, 1)],
                gimbal_range_deg=[round(min(s["gimbal"] for s in smp), 1), round(max(s["gimbal"] for s in smp), 1)],
                distance_to_ship_m=[round(min(dist_ship)), round(max(dist_ship))],
                distance_to_home_m=[round(min(dist_home)), round(max(dist_home))],
                min_hull_clearance_m=None if clear is None else round(clear, 1),
                ship=dict(activity=ship_desc, speed_ms=round(sv, 2), speed_kn=round(sv / 0.514444, 1), heading=round(sh, 1)),
                camera=cam,
                focus_exposure=meta["focus_exposure"],
                sticks=stick_segments(smp) if ph["type"] != "preflight" else [],
                stick_peak=round(stick_peak, 3),
                safety=meta["safety"],
                abort=meta["abort"] + ([] if ph["type"] in ("preflight",) else COMMON_ABORT),
                abort_action="Flight Pause (brake and hover), then climb away from the ship and return at 120 m; land at Cacilhas.",
            ))
            # checks
            if ph["type"] not in ("preflight",):
                if clear is not None and clear < MIN_HULL_CLEARANCE_M:
                    checks.append(f"{ph['id']}: hull clearance {clear:.1f} m < {MIN_HULL_CLEARANCE_M} m")
                if stick_peak > 1.0:
                    checks.append(f"{ph['id']}: stick saturation {stick_peak:.2f}")
                if min(s['z'] for s in smp) < 1.9:
                    checks.append(f"{ph['id']}: below pad height")
                if ph["type"] not in ("takeoff", "landing") and min(s["z"] for s in smp[2:-2] or smp) < 8:
                    checks.append(f"{ph['id']}: below 8 m in flight")
        airborne = [p for p in phases if p["type"] not in ("preflight",)]
        out_flights.append(dict(id=fl["id"], name=fl["name"], battery=fl["battery"], nd_filter=fl["nd"],
                                t_takeoff=airborne[0]["t_start"], t_landed=airborne[-1]["t_end"],
                                airborne_s=round(airborne[-1]["t_end"] - airborne[0]["t_start"], 1),
                                keyframes=keys, phases=phases))
    return out_flights, checks, all_samples

def ship_activity(t):
    k = SHIP_KEYS
    if t >= T_SHIP_BERTHED: return "Alongside at Jardim do Tabaco"
    if t >= T_SHIP_STOP: return "Tugs pushing it sideways onto the quay"
    for i in range(len(k) - 1):
        if k[i]["t"] <= t < k[i + 1]["t"]:
            mid = (k[i]["t"] + k[i + 1]["t"]) / 2
            if i + 1 == len(k) - 2:
                return "Slowing to a stop off the berth"
            return f"Under way, past {k[i]['name']}" if t < mid else f"Under way, nearing {k[i + 1]['name']}"
    return "Inbound in the Tagus"

def main():
    flights, checks, samples = build()
    sun_rows = []
    for t in range(-600, int(flights[-1]["t_landed"]) + 1, 300):
        el, az = sun_position(T0_LOCAL + datetime.timedelta(seconds=t))
        sun_rows.append(dict(t=t, clock=clock(t), elevation_deg=round(el, 2), azimuth_deg=round(az, 1)))
    # sunrise (geometric, el=0) by bisection
    lo, hi = -1800, 1800
    for _ in range(40):
        mid = (lo + hi) / 2
        if sun_position(T0_LOCAL + datetime.timedelta(seconds=mid))[0] < 0: lo = mid
        else: hi = mid
    sunrise = clock(hi)

    data = dict(
        meta=dict(
            title="Cruise ship arrival — Lisbon — DJI Mavic 4 Pro pre-visualisation",
            version="2.0.0", generated=datetime.date.today().isoformat(), phase="Phase 2 — storyboard and shot list",
            generator="tools/generate_shots.py",
            scenario="Generic early-morning arrival; reusable for any ship by editing SHIP and SHIP_POINTS and re-running the generator.",
            conventions=dict(
                frame="Local ENU metres; origin = take-off point at Cacilhas; x east, y north, z above water surface",
                origin_latlon=list(ORIGIN), m_per_deg_lat=round(M_LAT, 3), m_per_deg_lon=round(M_LON, 3),
                takeoff_pad_height_m=PAD_Z, dji_height_note="DJI Fly 'H' = z - takeoff_pad_height_m",
                heading="compass degrees, 0 = north, clockwise", gimbal="degrees, negative = down",
                time="seconds from T0", t0_local=T0_LOCAL.isoformat(), timezone="WET (UTC+0)",
                interpolation="Cubic Hermite through keyframes; tangent m_i = (p[i+1]-p[i-1])/(t[i+1]-t[i-1]); zero at first/last key of each flight and at keys with stop=true. Same rule for x, y, z, yaw (unwrapped), gimbal and the ship's x, y, heading.",
                ship_frame="fwd along ship heading, right = starboard; ship-relative offsets were converted to world keyframes at generation time",
            ),
            assumptions=[
                "Representative date 2026-11-07, T0 07:20 WET; sunrise " + sunrise + " (computed, NOAA algorithm)",
                "Generic 300 m ship; proportions in 'ship' are a stand-in (unverified)",
                "Ship track and arrival speed profile 10 kn → 0 are assumed (unverified); real tracks come from AIS",
                "Normal-mode max horizontal speed 15 m/s and max yaw rate 60°/s are assumptions (unverified)",
                "Linear stick response (DJI Fly EXP curves ignored)",
                "Scene EV by sun elevation is a photographic rule of thumb (unverified); confirm exposure on the histogram",
                "ND8/PL rating assumed to include the polariser's light loss (unverified)",
                "No regulatory constraints applied, at the operator's instruction; physical safety margins kept (≥ 40 m hull clearance, no flight over the decks)",
                "Coastlines are schematic (approximate lat/lon points), for orientation only",
            ],
        ),
        aircraft=dict(
            model="DJI Mavic 4 Pro 512GB (Creator Combo)", controller="DJI RC Pro 2", stick_mode=2,
            stick_mapping=dict(left_stick=dict(vertical="throttle (vertical speed)", horizontal="yaw (turn rate)"),
                               right_stick=dict(vertical="pitch (forward/back speed)", horizontal="roll (left/right speed)"),
                               response="linear (assumed)"),
            flight_mode_limits=dict(N=MODE_N), flight_mode_limit_sources=MODE_N_SOURCES,
            attitude_model=dict(type="tilt from acceleration plus drag", max_tilt_deg=35,
                                max_tilt_source="DJI spec sheet: max pitch angle 35°",
                                drag_tilt_at_vmax_deg=20, drag_tilt_note="assumed (unverified): tilt needed to hold 15 m/s"),
            dimensions_m=dict(length=0.3287, width=0.3905, height=0.1352),
            gimbal=dict(tilt_range=[-90, 70], pan="none controllable (aircraft yaw points the camera)", roll_range=[-40, 400]),
            lenses=LENSES,
            rth=dict(altitude_m=120, mode="Advanced RTH, Preset", signal_lost="Hover"),
        ),
        environment=dict(
            sun=sun_rows, sunrise_local=sunrise,
            wind=dict(assumed_ms=4, direction_from_deg=330, note="Light north-westerly typical of a clear morning (assumed, unverified)"),
            water_level_z=0.0,
        ),
        geo=dict(
            landmarks={k: dict(lat=v[0], lon=v[1], x=round(ll2xy(*v)[0], 1), y=round(ll2xy(*v)[1], 1)) for k, v in LANDMARKS.items()},
            north_bank=[dict(x=round(ll2xy(*p)[0], 1), y=round(ll2xy(*p)[1], 1)) for p in NORTH_BANK],
            south_bank=[dict(x=round(ll2xy(*p)[0], 1), y=round(ll2xy(*p)[1], 1)) for p in SOUTH_BANK],
            bridge=dict(deck_height_m=70, note="25 de Abril Bridge deck height approx. 70 m (unverified)",
                        south=dict(x=round(ll2xy(38.6830, -9.1770)[0], 1), y=round(ll2xy(38.6830, -9.1770)[1], 1)),
                        north=dict(x=round(ll2xy(38.7000, -9.1774)[0], 1), y=round(ll2xy(38.7000, -9.1774)[1], 1))),
            note="Schematic coastline for orientation only (approximate, unverified).",
        ),
        ship=dict(**SHIP, keyframes=[dict(t=k["t"], x=round(k["x"], 2), y=round(k["y"], 2), heading=round(k["heading"], 2),
                                         stop=bool(k.get("stop")), name=k["name"]) for k in SHIP_KEYS],
                  t_bridge=T_SHIP_BRIDGE, t_stopped=T_SHIP_STOP, t_berthed=T_SHIP_BERTHED,
                  speed_profile_kn=[round(p[3] / 0.514444, 1) for p in SHIP_POINTS]),
        flights=flights,
        standard_abort=COMMON_ABORT,
        standard_abort_action="Flight Pause (brake and hover), then climb away from the ship and return at 120 m; land at Cacilhas.",
        validation=dict(min_hull_clearance_rule_m=MIN_HULL_CLEARANCE_M, issues=checks),
    )
    os.makedirs(os.path.join(ROOT, "src", "data"), exist_ok=True)
    with open(os.path.join(ROOT, "src", "data", "shots.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1)
    return data, checks

if __name__ == "__main__":
    data, checks = main()
    print("issues:", checks)
    for fl in data["flights"]:
        print(fl["id"], "airborne", fl["airborne_s"], "s")
        for p in fl["phases"]:
            print(f"  {p['id']:4} {p['clock_start']} {p['duration_s']:6.0f}s z{p['altitude_range_m']} v{p['speed_range_ms']} "
                  f"clr={p['min_hull_clearance_m']} ship={p['distance_to_ship_m']} home={p['distance_to_home_m']} peak={p['stick_peak']} "
                  f"cam={(p['camera'] or {}).get('iso')},{(p['camera'] or {}).get('aperture')},{(p['camera'] or {}).get('shutter')}")
    print("ship times", data["ship"]["t_bridge"], data["ship"]["t_stopped"], data["ship"]["t_berthed"])
