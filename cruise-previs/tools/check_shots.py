#!/usr/bin/env python3
"""check_shots.py — independent checks on src/data/ships/<ship>.json and docs/storyboards/<ship>.md.

Re-samples every flight with the interpolation rule declared in meta.conventions and
checks the plan's own limits. Exit code 0 = all checks pass.
"""
import json, math, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

if "--all" in sys.argv:
    import subprocess
    _idx = json.load(open(os.path.join(ROOT, "src", "data", "ships", "index.json"), encoding="utf-8"))
    _bad = 0
    for _s in _idx["ships"]:
        _r = subprocess.run([sys.executable, os.path.abspath(__file__)], env=dict(os.environ, SHIP=_s["id"]), capture_output=True, text=True, encoding="utf-8")
        print(f"{_s['id']:18} " + " | ".join((_r.stdout + _r.stderr).strip().splitlines()[-3:]))
        _bad += _r.returncode != 0
    sys.exit(1 if _bad else 0)
SHIP_ID = os.environ.get("SHIP", "cruise_300")
sys.path.insert(0, os.path.join(ROOT, "tools"))
import generate_shots as G   # reuse the exact interpolation and stick functions

D = json.load(open(os.path.join(ROOT, "src", "data", "ships", SHIP_ID + ".json"), encoding="utf-8"))
lim = D["aircraft"]["flight_mode_limits"]["N"]
errors = []

def err(m): errors.append(m)

ship = G.Track(D["ship"]["keyframes"], ["x", "y", "heading"])
for f in D["flights"]:
    k = f["keyframes"]
    if any(b["t"] <= a["t"] for a, b in zip(k, k[1:])): err(f"{f['id']}: keyframe times not increasing")
    ph = f["phases"]
    for a, b in zip(ph, ph[1:]):
        if abs(a["t_end"] - b["t_start"]) > 0.05: err(f"{f['id']}: gap between {a['id']} and {b['id']}")
    tr = G.Track(k, ["x", "y", "z", "yaw", "gimbal"])
    t = k[0]["t"]
    while t <= k[-1]["t"]:
        s = G.sample(tr, t)
        for ax in ("throttle", "yaw", "pitch", "roll"):
            if abs(s[ax]) > 1.0 + 1e-6: err(f"{f['id']} t={t:.1f}: {ax} stick {s[ax]:.2f} > 100%")
        if s["z"] > 120.5: err(f"{f['id']} t={t:.1f}: altitude {s['z']:.1f} m > 120 m plan ceiling")
        if not -90.01 <= s["gimbal"] <= 70.01: err(f"{f['id']} t={t:.1f}: gimbal {s['gimbal']:.1f}° outside −90…70")
        airborne = s["z"] > 2.5
        if airborne and G.hull_clearance(t, s["x"], s["y"]) < D["validation"]["min_hull_clearance_rule_m"]:
            err(f"{f['id']} t={t:.1f}: hull clearance {G.hull_clearance(t, s['x'], s['y']):.1f} m")
        t += 0.5
    if f["airborne_s"] > 30 * 60: err(f"{f['id']}: airborne {f['airborne_s']} s exceeds the 30-min planning limit")

# the storyboard must quote the JSON, not drift from it
md = open(os.path.join(ROOT, "docs", "storyboards", SHIP_ID + ".md"), encoding="utf-8").read()
for f in D["flights"]:
    for p in f["phases"]:
        if f"### {p['id']} — {p['name']}" not in md: err(f"storyboard missing card {p['id']}")
        if f"**{p['clock_start']}–{p['clock_end']}" not in md: err(f"storyboard time mismatch {p['id']}")
        for s in p["sticks"]:
            if s["right_stick"] not in md: err(f"storyboard stick text mismatch {p['id']}")

n_phases = sum(len(f["phases"]) for f in D["flights"])
print(f"checked {len(D['flights'])} flights, {n_phases} phases")
if errors:
    print("\n".join(errors)); sys.exit(1)
print("all checks pass")
