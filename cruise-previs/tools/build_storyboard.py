#!/usr/bin/env python3
"""
build_storyboard.py — renders docs/storyboards/<ship>.md from src/data/ships/<ship>.json.

The storyboard is never edited by hand: every number in it is read from the ship's plan file,
which is also what the simulation loads. Change the plan in tools/generate_shots.py,
re-run both scripts, and the document and the simulation stay identical.
"""
import json, os, sys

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
D = json.load(open(os.path.join(ROOT, "src", "data", "ships", SHIP_ID + ".json"), encoding="utf-8"))

def mmss(s):
    s = int(round(s)); return f"{s // 60}:{s % 60:02d}"

def compass(h):
    names = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]
    return f"{h:.0f}° ({names[int((h % 360) / 22.5 + 0.5) % 16]})"

def rel(r):
    f, s = r["fwd"], r["right"]
    a = f"{abs(f)} m {'ahead of' if f >= 0 else 'behind'} the ship's centre"
    b = f"{abs(s)} m to {'starboard' if s >= 0 else 'port'}"
    return f"{a}, {b}"

def num(v, nd):
    t = f"{v:.{nd}f}"
    if float(t) == 0: t = t.lstrip("-")
    return t.replace("-", "−")

def rng(a, unit, nd=0):
    lo, hi = a
    sep = "" if unit == "°" else " "
    if abs(hi - lo) < 0.5: return f"{num(lo, nd)}{sep}{unit}"
    if lo < 0: return f"{num(lo, nd)}{sep}{unit} to {num(hi, nd)}{sep}{unit}"
    return f"{num(lo, nd)}–{num(hi, nd)}{sep}{unit}"

def rec_s():
    return sum(p["duration_s"] for f in D["flights"] for p in f["phases"] if p["type"] == "shot")

def cover_min(f):
    sh = [p for p in f["phases"] if p["type"] in ("shot", "stills")]
    return (sh[-1]["t_end"] - sh[0]["t_start"]) / 60

def summary():
    A, B = D["flights"]
    ship = D["ship"]
    b3 = next(p for p in B["phases"] if p["id"] == "B3")
    return "\n".join([
        "## Summary",
        "",
        f"Two flights from the Cacilhas pier cover one early-morning arrival. **Flight A** ({A['phases'][1]['clock_start']}–{A['phases'][-1]['clock_end']}, "
        f"{mmss(A['airborne_s'])} in the air) films the ship under way, from the 25 de Abril Bridge to Terreiro do Paço. "
        f"**Flight B** ({B['phases'][1]['clock_start']}–{B['phases'][-1]['clock_end']}, {mmss(B['airborne_s'])} in the air) films the berthing and the ship alongside Jardim do Tabaco. "
        f"Sunrise is {D['environment']['sunrise_local']}, so both flights shoot in low, warm light from the east-south-east.",
        "",
        "| Flight | Battery | Shots | Lenses | Farthest from home | Closest to the hull |",
        "| --- | --- | --- | --- | --- | --- |",
        *[f"| {f['id']} | {f['battery']} | {sum(1 for p in f['phases'] if p['type'] in ('shot', 'stills'))} | "
          f"{', '.join(sorted({p['camera']['lens'] for p in f['phases'] if p['camera'] and p['type'] in ('shot','stills')}))} | "
          f"{max(p['distance_to_home_m'][1] for p in f['phases'])/1000:.1f} km | "
          f"{min(p['min_hull_clearance_m'] for p in f['phases'] if p['min_hull_clearance_m'] is not None and p['type'] != 'preflight'):.0f} m |"
          for f in D["flights"]],
        "",
        "**Why the plan looks like this.**",
        "",
        "- **The south side of the ship is the lit side.** The ship runs east-north-east up the river with the sun rising in the east-south-east, so its starboard side and bow are front-lit. Every tracking shot on the moving ship sits on that side.",
        "- **The moving ship gets its own battery.** Flight A follows it for " + f"{cover_min(A):.0f}" + " minutes of coverage between the bridge and Terreiro do Paço. Flight B arrives as the tugs start pushing, so no battery is spent waiting.",
        "- **No flight over the decks, ever.** Rules are set aside as you asked: the plan uses heights up to 120 m and goes wherever the shots are best. One safety choice stays in, and you can overrule it. The aircraft keeps at least 40 m of horizontal clearance from the hull and never crosses over the ship. A failure then drops it into the water, not onto passengers. The steepest view (B3) is taken from " + f"{b3['min_hull_clearance_m']:.0f} m outboard of the rail at a {num(b3['gimbal_range_deg'][0], 0)}° gimbal angle, rather than a true top-down.",
        "- **One filter for the whole morning.** The ND8/PL stays on for both flights. At this sun height it leaves the cameras at ISO 100–200, f/2.8 and 1/120 s, the 180° shutter for 60 fps.",
        "",
        f"**Recording budget (derived):** about {rec_s()/60:.0f} minutes of 4K/60 video across both flights, roughly {rec_s()*150/1000:.0f} GB at the 1200 Mbps ALL-I maximum, inside the 512 GB model's ~460 GB of usable storage.",
        "",
        f"**Stand-ins until a real ship is chosen:** a {ship['length_m']:.0f} m × {ship['beam_m']:.0f} m ship with a {ship['funnel_top_m']:.0f} m air draft, arriving at "
        f"{ship['speed_profile_kn'][0]:.0f} kn and slowing to a stop off the berth. To plan a specific ship, change its size and AIS track in the generator and re-run it; the storyboard and the simulation update together.",
    ])

def timeline():
    rows = ["## Mission timeline", "",
            f"Times are local (WET) on a representative morning, {D['meta']['conventions']['t0_local'][:10]}. Ship times follow the assumed arrival profile.",
            "", "| Phase | Name | Start | Duration | Ship | Lens |", "| --- | --- | --- | --- | --- | --- |"]
    for f in D["flights"]:
        for p in f["phases"]:
            lens = p["camera"]["lens"] if p["camera"] and p["type"] in ("shot", "stills") else "—"
            kind = {"shot": "**Shot**", "stills": "**Stills**"}.get(p["type"], p["type"].capitalize())
            rows.append(f"| {p['id']} | {kind}: {p['name']} | {p['clock_start']} | {mmss(p['duration_s'])} | {p['ship']['activity']} ({p['ship']['speed_kn']} kn) | {lens} |")
    s = D["ship"]
    rows += ["", f"Key ship moments: under the bridge at {clock(s['t_bridge'])}, stopped off the berth at {clock(s['t_stopped'])}, alongside at {clock(s['t_berthed'])}."]
    return "\n".join(rows)

def clock(t):
    import datetime
    t0 = datetime.datetime.fromisoformat(D["meta"]["conventions"]["t0_local"])
    return (t0 + datetime.timedelta(seconds=t)).strftime("%H:%M:%S")

def pos_text(p, ds, de):
    world = f"({ds['x']:.0f}, {ds['y']:.0f}) → ({de['x']:.0f}, {de['y']:.0f}) m east/north of the take-off point"
    if p["type"] in ("shot", "reposition", "stills"):
        return f"Start {rel(p['drone_rel_start'])} → end {rel(p['drone_rel_end'])}. World {world}"
    return f"World {world}; {rng(p['distance_to_home_m'], 'm')} from home"

def card(p):
    out = [f"### {p['id']} — {p['name']}", "",
           f"**{p['clock_start']}–{p['clock_end']} ({mmss(p['duration_s'])}).** {p['purpose']}", ""]
    if p["type"] == "preflight":
        out += ["**Checklist**", ""] + [f"- [ ] {x}" for x in p["safety"]] + ["", "**Do not launch if**", ""] + [f"- {x}" for x in p["abort"]]
        return "\n".join(out)
    c = p["camera"]
    ds, de = p["drone_start"], p["drone_end"]
    rows = [
        ("Ship", f"{p['ship']['activity']}; {p['ship']['speed_kn']} kn, heading {compass(p['ship']['heading'])}"),
        ("Drone position", pos_text(p, ds, de)),
        ("Altitude above water", rng(p["altitude_range_m"], "m")),
        ("Ground speed", rng(p["speed_range_ms"], "m/s", 1)),
        ("Heading (camera direction)", f"{compass(ds['heading'])} → {compass(de['heading'])}"),
        ("Gimbal pitch", rng(p["gimbal_range_deg"], "°")),
        ("Distance to ship / closest to hull", f"{rng(p['distance_to_ship_m'], 'm')} / {p['min_hull_clearance_m']:.0f} m"),
        ("Flight mode", p["flight_mode"]),
        ("Lens", c["lens_label"]),
        ("Capture", c["resolution"] + (f" @ {c['fps']} fps" if c["fps"] else "")),
        ("Shutter / ISO / aperture", f"{c['shutter']} ({c['shutter_angle_deg']}°) / ISO {c['iso']} / {c['aperture']}"),
        ("ND filter", c["nd"]),
        ("White balance", c["white_balance"]),
        ("Colour profile", c["color_profile"]),
        ("Focus and exposure", p["focus_exposure"]),
    ]
    out += ["| Item | Value |", "| --- | --- |"] + [f"| {a} | {b} |" for a, b in rows]
    out += ["", "**Sticks (Mode 2)** — mean deflection over each part of the phase; left = throttle and yaw, right = pitch and roll.", "",
            "| Time | Left stick | Right stick |", "| --- | --- | --- |"]
    for s in p["sticks"]:
        out.append(f"| +{mmss(s['t_from'] - p['t_start'])} to +{mmss(s['t_to'] - p['t_start'])} | {s['left_stick']} | {s['right_stick']} |")
    out += ["", "**Safety**", ""] + [f"- {x}" for x in p["safety"]]
    specific = [a for a in p["abort"] if a not in COMMON]
    out += ["", "**Abort if**", ""] + [f"- {x}" for x in specific] + ["- Any item on the standard abort list (end of the document)"]
    return "\n".join(out)

COMMON = None

def flight_cards(f):
    head = f"## {f['name']}\n\nBattery {f['battery']}, filter {f['nd_filter']}, airborne {mmss(f['airborne_s'])}. Every number below is read from the ship's plan file."
    return head + "\n\n" + "\n\n".join(card(p) for p in f["phases"])

def method():
    a = D["aircraft"]; lim = a["flight_mode_limits"]["N"]
    return "\n".join([
        "## How the numbers are produced",
        "",
        "**One source.** `tools/generate_shots.py` defines the ship's track and every drone keyframe, and writes `src/data/ships/<ship>.json`. `tools/build_storyboard.py` writes this storyboard from that file, and the Phase 3 simulation loads the same file. Edit the plan in one place only. `tools/check_shots.py` re-checks the file: stick range, 120 m ceiling, 40 m hull clearance, phase continuity, and that every card in this document matches the JSON.",
        "",
        "**Paths.** Keyframes are joined by a quintic Hermite curve through time, so position, speed and acceleration are all continuous. Each interior key's velocity is (next − previous) / (time between them) and its acceleration is the second divided difference of its neighbours; the curve stops dead, with zero acceleration, at keys marked `stop`. Position, heading and gimbal all use this rule, and so does the ship. Shots that follow the ship were designed as offsets from the 300 m ship (metres ahead and to starboard), scaled with ship length for the other presets, and converted to world positions at generation time.",
        "",
        f"**Sticks.** The stick positions come from the motion, never the other way round. Throttle = vertical speed ÷ {lim['v_up']:.0f} m/s. Yaw = turn rate ÷ {lim['yaw_rate_max']:.0f}°/s. Pitch = forward speed ÷ {lim['v_h_max']:.0f} m/s. Roll = sideways speed ÷ {lim['v_h_max']:.0f} m/s. Forward and sideways are measured along the aircraft's own heading, which is also the camera's direction because the gimbal has no pan. The response is assumed linear; DJI Fly's EXP curves would soften small inputs. The generator rejects any phase that needs more than 100% stick.",
        "",
        "**Small yaw inputs.** Cinematic turns are slow: the orbit in B5 needs about 1°/s, which is under 2% stick at a 60°/s maximum. Lowering the yaw speed for filming in DJI Fly's control settings spreads those turns over more stick travel. If you do, scale the yaw percentages in the cards by the same factor.",
        "",
        "**Exposure.** Scene brightness is estimated from the computed sun height, using a photographic rule of thumb (not a measurement). It is then set against the base exposure of ISO 100, f/2.8 and 1/120 s, less the ND8/PL's 3 stops. The difference goes into ISO (or the Hasselblad's aperture) so the shutter stays at 1/120 s. Confirm on the histogram on the day.",
        "",
        "**Standard abort list** (applies to every airborne phase in addition to the phase's own list):",
        "",
        *[f"- {x}" for x in COMMON],
        "",
        "**Abort action:** Flight Pause (brake and hover), climb away from the ship, return at 120 m, land at Cacilhas.",
        "",
        "**Assumptions carried in the plan file**",
        "",
        *[f"- {x}" for x in D["meta"]["assumptions"]],
        "",
        "**The plan file at a glance**",
        "",
        "| Block | What it holds |",
        "| --- | --- |",
        "| meta | Conventions (axes, units, time base, interpolation rule) and assumptions |",
        "| aircraft | Mode 2 mapping, speed limits and their sources, attitude model, lenses, RTH settings |",
        "| environment | Sun elevation and azimuth every 5 minutes, sunrise, assumed wind |",
        "| geo | Landmarks, schematic river banks, bridge position and deck height |",
        "| ship | Dimensions, keyframes (time, x, y, heading), key times |",
        "| flights | Keyframes per flight, and phases with camera settings, stick summaries, safety and abort lists |",
        "| validation | Clearance rule and any issues found (currently none) |",
    ])

def main():
    global COMMON
    COMMON = D["standard_abort"]
    parts = {"summary": summary(), "timeline": timeline(), "flightA": flight_cards(D["flights"][0]),
             "flightB": flight_cards(D["flights"][1]), "method": method()}
    os.makedirs(os.path.join(ROOT, "docs", "storyboards"), exist_ok=True)
    full = f"# {D['meta']['title']}\n\n_{D['ship']['name']} · storyboard generated from src/data/ships/{SHIP_ID}.json v{D['meta']['version']}_\n\n" + "\n\n".join(parts.values()) + "\n"
    open(os.path.join(ROOT, "docs", "storyboards", SHIP_ID + ".md"), "w", encoding="utf-8").write(full)
    for k, v in parts.items():
        pass
    print(len(full), "chars")

if __name__ == "__main__":
    main()
