"""Alter do Chão castle — Mavic 4 Pro capture plan.
Builds waypoint lists, DJI Fly KMZ files (WPML as written by DJI Fly for the Mavic 4 Pro),
a Google Earth KML preview and a JSON summary for the dossier page."""
import math, json, zipfile, time, os

O_LAT, O_LON = 39.19901, -7.65870          # local frame origin (metres east/north)
KX = 111320 * math.cos(math.radians(O_LAT)); KY = 110574
T1_GROUND = 266                              # m ASL at take-off (Copernicus DEM)
H_OFF = 7                                    # heights designed for 273 m ground; +7 m keeps the same absolute clearances
OUT = '/home/claude/work/out'; os.makedirs(OUT, exist_ok=True)

def ll(x, y): return O_LAT + y / KY, O_LON + x / KX
def brg(ax, ay, bx, by):                      # compass bearing a->b, -180..180
    b = math.degrees(math.atan2(bx - ax, by - ay));  return (b + 180) % 360 - 180
def pol(cx, cy, r, b): return cx + r * math.sin(math.radians(b)), cy + r * math.cos(math.radians(b))

C0 = (2.0, 0.0)      # castle centre (POI for outer rings)
CC = (6.0, 1.0)      # courtyard centre (POI for inner ring / top-down)
T1 = ((-7.658732197689134 - O_LON) * KX, (39.19829306898158 - O_LAT) * KY)   # take-off chosen by Bruno, garden south of the castle
START = brg(*C0, *T1) % 360                   # rings start on the side facing T1

def ring(tag, centre, r, h, pitch, n, start, cw=True, poi=None, close=False):
    poi = poi or centre; pts = []
    for i in range(n + (1 if close else 0)):
        b = start + (360 / n) * i * (1 if cw else -1)
        x, y = pol(*centre, r, b)
        pts.append(dict(x=x, y=y, h=h + H_OFF, pitch=pitch, head=brg(x, y, *poi), tag=tag, act='photo'))
    return pts

# ---------------- missions ----------------
M = {}

cap = ring('Cap', C0, 15, 85, -75, 6, START, True) + [dict(x=C0[0], y=C0[1], h=85 + H_OFF, pitch=-90, head=0.0, tag='Cap', act='photo')]
M['S'] = dict(name='Splat — all rings, top cap and courtyard', kind='photo', speed=4, finish='goHome',
    wps=ring('R1', C0, 45, 27, -32, 36, START, True) + ring('R2', C0, 55, 40, -40, 36, START, False)
        + ring('R3', C0, 45, 58, -50, 30, START, True) + ring('R4', C0, 28, 75, -68, 24, START, False) + cap
        + ring('In', CC, 6, 40, -55, 12, START, True))
M['M3'] = dict(name='Detail ring — 70 mm camera (optional)', kind='photo', speed=4, finish='goHome',
    wps=ring('R5', C0, 70, 50, -35, 60, START, True))
orb = ring('C1', C0, 65, 40, -20, 24, START, False, close=True)
for p in orb: p['act'] = 'video'
M['C1'] = dict(name='Cinematic — golden-hour orbit', kind='video', speed=3.5, finish='goHome', wps=orb)
rev = []
for r, h, p in [(140, 20, -4), (95, 28, -12), (55, 45, -30)]:
    x, y = pol(*C0, r, 225); rev.append(dict(x=x, y=y, h=h + H_OFF, pitch=p, head=brg(x, y, *C0), tag='C2', act='video'))
M['C2'] = dict(name='Cinematic — rising reveal from the south-west', kind='video', speed=3, finish='goHome', wps=rev)
M['C3'] = dict(name='Cinematic — top-down rise and spin', kind='video', speed=2, finish='goHome', wps=[
    dict(x=CC[0], y=CC[1], h=55 + H_OFF, pitch=-90, head=0.0, tag='C3', act='video'),
    dict(x=CC[0] + 3, y=CC[1], h=110 + H_OFF, pitch=-90, head=90.0, tag='C3', act='video')])
test = []
for i, (dx, dy, p) in enumerate([(-14, 8, -30), (2, 8, -45), (2, -8, -60), (-14, -8, -90)]):
    x, y = T1[0] + dx, T1[1] + dy; test.append(dict(x=x, y=y, h=30, pitch=p, head=brg(x, y, *C0), tag='T', act='photo'))
M['T0'] = dict(name='Loading test — 4 waypoints over the take-off garden', kind='photo', speed=3, finish='noAction', wps=test)

FILES = {'T0': 'T0_Loading-test_4wp.kmz', 'S': 'S_Splat-all-rings_145wp.kmz',
         'M3': 'M3_Detail-70mm_60wp.kmz', 'C1': 'C1_Golden-orbit_video.kmz', 'C2': 'C2_Rising-reveal_video.kmz', 'C3': 'C3_Topdown-spin_video.kmz'}

# ---------------- timing model ----------------
def stats(m):
    w = m['wps']; v = m['speed']; dist = 0; t = 0
    d0 = math.dist(T1, (w[0]['x'], w[0]['y']))
    t += w[0]['h'] / 4 + d0 / 8                        # climb + fly to start
    for i in range(1, len(w)):
        d = math.sqrt((w[i]['x'] - w[i-1]['x'])**2 + (w[i]['y'] - w[i-1]['y'])**2 + (w[i]['h'] - w[i-1]['h'])**2)
        dist += d; t += d / v
        if m['kind'] == 'photo': t += 3                # brake / settle at each stop
    if m['kind'] == 'photo': t += len(w) * 2.5         # 1 s hover + photo write
    last = w[-1]; t += max(0, 67 - last['h']) / 4 + math.dist(T1, (last['x'], last['y'])) / 10 + 67 / 3   # RTH at 67 m
    return round(dist), round(t)

# ---------------- WPML / KMZ ----------------
NS = 'http://www.uav.com/wpmz/1.0.2'
def mission_config(finish):
    return f'''    <wpml:missionConfig>
      <wpml:flyToWaylineMode>safely</wpml:flyToWaylineMode>
      <wpml:finishAction>{finish}</wpml:finishAction>
      <wpml:exitOnRCLost>executeLostAction</wpml:exitOnRCLost>
      <wpml:executeRCLostAction>goBack</wpml:executeRCLostAction>
      <wpml:globalTransitionalSpeed>{M_SPEED}</wpml:globalTransitionalSpeed>
      <wpml:droneInfo>
        <wpml:droneEnumValue>68</wpml:droneEnumValue>
        <wpml:droneSubEnumValue>0</wpml:droneSubEnumValue>
      </wpml:droneInfo>
    </wpml:missionConfig>'''

def act(aid, func, params):
    inner = ''.join(f'\n              <wpml:{k}>{v}</wpml:{k}>' for k, v in params)
    return f'''
          <wpml:action>
            <wpml:actionId>{aid}</wpml:actionId>
            <wpml:actionActuatorFunc>{func}</wpml:actionActuatorFunc>
            <wpml:actionActuatorFuncParam>{inner}
            </wpml:actionActuatorFuncParam>
          </wpml:action>'''

def gimbal(aid, pitch):
    return act(aid, 'gimbalRotate', [('gimbalHeadingYawBase', 'aircraft'), ('gimbalRotateMode', 'absoluteAngle'),
        ('gimbalPitchRotateEnable', 1), ('gimbalPitchRotateAngle', f'{pitch:g}'), ('gimbalRollRotateEnable', 0),
        ('gimbalRollRotateAngle', 0), ('gimbalYawRotateEnable', 0), ('gimbalYawRotateAngle', 0),
        ('gimbalRotateTimeEnable', 0), ('gimbalRotateTime', 0), ('payloadPositionIndex', 0)])

def group(gid, s, e, actions):
    return f'''
        <wpml:actionGroup>
          <wpml:actionGroupId>{gid}</wpml:actionGroupId>
          <wpml:actionGroupStartIndex>{s}</wpml:actionGroupStartIndex>
          <wpml:actionGroupEndIndex>{e}</wpml:actionGroupEndIndex>
          <wpml:actionGroupMode>parallel</wpml:actionGroupMode>
          <wpml:actionTrigger>
            <wpml:actionTriggerType>reachPoint</wpml:actionTriggerType>
          </wpml:actionTrigger>{actions}
        </wpml:actionGroup>'''

def build_kmz(key, m):
    global M_SPEED; M_SPEED = m['speed']
    w = m['wps']; n = len(w); aid = 1; gid = 1; pms = []
    for i, p in enumerate(w):
        lat, lon = ll(p['x'], p['y'])
        video = m['kind'] == 'video'
        turn = 'toPointAndPassWithContinuityCurvature' if (video and 0 < i < n - 1) else 'toPointAndStopWithContinuityCurvature'
        acts = gimbal(aid, p['pitch']); aid += 1
        if not video:
            acts += act(aid, 'hover', [('hoverTime', 1)]); aid += 1
            acts += act(aid, 'takePhoto', [('payloadPositionIndex', 0), ('useGlobalPayloadLensIndex', 0)]); aid += 1
        elif i == 0:
            acts += act(aid, 'startRecord', [('payloadPositionIndex', 0), ('useGlobalPayloadLensIndex', 0)]); aid += 1
        elif i == n - 1:
            acts += act(aid, 'stopRecord', [('payloadPositionIndex', 0)]); aid += 1
        groups = group(gid, i, i, acts); gid += 1
        if video and i < n - 1 and w[i+1]['pitch'] != p['pitch']:
            groups += group(gid, i, i + 1, act(aid, 'gimbalEvenlyRotate', [('gimbalPitchRotateAngle', f"{w[i+1]['pitch']:g}"),
                ('gimbalRollRotateAngle', 0), ('payloadPositionIndex', 0)])); gid += 1; aid += 1
        pms.append(f'''      <Placemark>
        <Point>
          <coordinates>
            {lon:.9f},{lat:.8f}
          </coordinates>
        </Point>
        <wpml:index>{i}</wpml:index>
        <wpml:executeHeight>{p['h']:g}</wpml:executeHeight>
        <wpml:waypointSpeed>{m['speed']:g}</wpml:waypointSpeed>
        <wpml:waypointHeadingParam>
          <wpml:waypointHeadingMode>smoothTransition</wpml:waypointHeadingMode>
          <wpml:waypointHeadingAngle>{p['head']:.1f}</wpml:waypointHeadingAngle>
          <wpml:waypointPoiPoint>0.000000,0.000000,0.000000</wpml:waypointPoiPoint>
          <wpml:waypointHeadingAngleEnable>1</wpml:waypointHeadingAngleEnable>
          <wpml:waypointHeadingPathMode>followBadArc</wpml:waypointHeadingPathMode>
          <wpml:waypointHeadingPoiIndex>0</wpml:waypointHeadingPoiIndex>
        </wpml:waypointHeadingParam>
        <wpml:waypointTurnParam>
          <wpml:waypointTurnMode>{turn}</wpml:waypointTurnMode>
          <wpml:waypointTurnDampingDist>0</wpml:waypointTurnDampingDist>
        </wpml:waypointTurnParam>
        <wpml:useStraightLine>0</wpml:useStraightLine>{groups}
        <wpml:waypointGimbalHeadingParam>
          <wpml:waypointGimbalPitchAngle>0</wpml:waypointGimbalPitchAngle>
          <wpml:waypointGimbalYawAngle>0</wpml:waypointGimbalYawAngle>
        </wpml:waypointGimbalHeadingParam>
      </Placemark>''')
    dist, dur = stats(m)
    head = f'<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:wpml="{NS}">\n  <Document>\n'
    now = int(time.time() * 1000)
    template = head + f'    <wpml:author>fly</wpml:author>\n    <wpml:createTime>{now}</wpml:createTime>\n    <wpml:updateTime>{now}</wpml:updateTime>\n' \
        + mission_config(m['finish']) + '\n  </Document>\n</kml>\n'
    waylines = head + mission_config(m['finish']) + f'''
    <Folder>
      <wpml:templateId>0</wpml:templateId>
      <wpml:executeHeightMode>relativeToStartPoint</wpml:executeHeightMode>
      <wpml:waylineId>0</wpml:waylineId>
      <wpml:distance>{dist}</wpml:distance>
      <wpml:duration>{dur}</wpml:duration>
      <wpml:autoFlightSpeed>{m['speed']:g}</wpml:autoFlightSpeed>
''' + '\n'.join(pms) + '\n    </Folder>\n  </Document>\n</kml>\n'
    path = f'{OUT}/{FILES[key]}'
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_STORED) as z:
        for name, data in [('wpmz/template.kml', template), ('wpmz/waylines.wpml', waylines)]:
            zi = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0)); zi.compress_type = zipfile.ZIP_STORED
            z.writestr(zi, data.encode('utf-8'))
    return path, dist, dur

# ---------------- Google Earth KML ----------------
COL = {'T0': 'ff00a5ff', 'S': 'ff3c14dc', 'M3': 'ff2fb07a', 'C1': 'ff00d7ff', 'C2': 'ffc03cff', 'C3': 'ffffffff'}
CAM = {
 'T0': 'any camera settings. This flight only checks that the gimbal angles (-30/-45/-60/-90) and 4 photos work.',
 'S': 'Hasselblad 28 mm, 25 MP, JPEG+RAW, 4:3, manual exposure (clear: ISO 100, f/4, ~1/1000 s; overcast: ISO 100-200, f/4, ~1/500 s), white balance fixed 5200 K (6000 K overcast), manual focus at infinity, no HDR/Night/SmartPhoto. Keep identical for M3.',
 'M3': '70 mm medium tele, 48 MP, JPEG+RAW, same shutter, ISO and white balance as S (aperture fixed at f/2.8; adjust shutter/ISO to match brightness).',
 'C1': 'video 6K 25p (or 4K 50p), D-Log M 10-bit, shutter 1/50 s, ISO 100, white balance 5000 K; ND16 at ~15:50, ND8 at ~16:20, none after ~16:45.',
 'C2': 'same as C1.', 'C3': 'same as C1.'}
def build_kml():
    out = ['<?xml version="1.0" encoding="UTF-8"?>', '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>',
           '<name>Alter do Chão castle — Mavic 4 Pro missions</name>',
           '<description>Heights are absolute: take-off ground 273 m + mission height. Open in Google Earth (Pro or web) to see the paths in 3D.</description>']
    for k, c in COL.items():
        out.append(f'<Style id="{k}"><LineStyle><color>{c}</color><width>3</width></LineStyle><PolyStyle><color>33{c[2:]}</color></PolyStyle>'
                   f'<IconStyle><color>{c}</color><scale>0.5</scale><Icon><href>http://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon></IconStyle></Style>')
    la, lo = ll(*T1)
    out.append(f'<Placemark><name>T1 take-off (garden south of the castle)</name><Point><coordinates>{lo:.7f},{la:.7f},0</coordinates></Point></Placemark>')
    la, lo = ll(*C0)
    out.append(f'<Placemark><name>Castle centre (camera target)</name><Point><coordinates>{lo:.7f},{la:.7f},0</coordinates></Point></Placemark>')
    for k, m in M.items():
        out.append(f'<Folder><name>{k} · {m["name"]}</name><description>Set in DJI Fly before starting (not stored in the mission file): {CAM[k]}</description>')
        coords = ' '.join(f'{ll(p["x"], p["y"])[1]:.7f},{ll(p["x"], p["y"])[0]:.7f},{T1_GROUND + p["h"]}' for p in m['wps'])
        out.append(f'<Placemark><name>{k} path</name><styleUrl>#{k}</styleUrl><LineString><extrude>1</extrude><altitudeMode>absolute</altitudeMode><coordinates>{coords}</coordinates></LineString></Placemark>')
        for i, p in enumerate(m['wps']):
            la, lo = ll(p['x'], p['y'])
            out.append(f'<Placemark><name>{k}-{i+1:02d}</name><description>{p["tag"]} · height {p["h"]} m · gimbal {p["pitch"]}° · heading {p["head"]:.0f}°</description>'
                       f'<styleUrl>#{k}</styleUrl><Point><altitudeMode>absolute</altitudeMode><coordinates>{lo:.7f},{la:.7f},{T1_GROUND + p["h"]}</coordinates></Point></Placemark>')
        out.append('</Folder>')
    out.append('</Document></kml>')
    open(f'{OUT}/Alter-do-Chao_missions_GoogleEarth.kml', 'w').write('\n'.join(out))

# ---------------- clearance check against mapped features ----------------
def load_osm():
    feats = []
    for line in open('/home/claude/work/osm_local.txt', encoding='utf-8'):
        cls, name, g = line.rstrip('\n').split('|', 2)
        pts = [tuple(map(float, p.split(','))) for p in g.split()]
        feats.append(dict(cls=cls, name=name, pts=pts))
    return feats
def seg_d(p, a, b):
    ax, ay = a; bx, by = b; px, py = p; dx, dy = bx - ax, by - ay
    t = 0 if dx == dy == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - ax - t * dx, py - ay - t * dy)
def inside(p, poly):
    x, y = p; c = False
    for i in range(len(poly)):
        x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % len(poly)]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c
def poly_d(p, poly):
    return 0 if inside(p, poly) else min(seg_d(p, poly[i], poly[(i + 1) % len(poly)]) for i in range(len(poly)))

if __name__ == '__main__':
    feats = load_osm()
    keep = next(f for f in feats if f['name'].startswith('Torre de Menagem'))['pts']
    matriz = next(f for f in feats if f['name'].startswith('Igreja Matriz'))['pts']
    miser = next(f for f in feats if f['name'].startswith('Igreja e Antigo'))['pts']
    summary = {}
    for k, m in M.items():
        path, dist, dur = build_kmz(k, m)
        minkeep = min(poly_d((p['x'], p['y']), keep) for p in m['wps'] if p['h'] < 60) if any(p['h'] < 60 for p in m['wps']) else None
        minmat = min(poly_d((p['x'], p['y']), matriz) for p in m['wps'])
        minmis = min(poly_d((p['x'], p['y']), miser) for p in m['wps'])
        over_bld = sum(1 for p in m['wps'] if any(f['cls'] in ('bld', 'church') and inside((p['x'], p['y']), f['pts']) for f in feats))
        summary[k] = dict(name=m['name'], file=FILES[k], kind=m['kind'], n=len(m['wps']), speed=m['speed'], dist=dist, dur=dur,
            photos=sum(1 for p in m['wps'] if p['act'] == 'photo'), hmin=min(p['h'] for p in m['wps']), hmax=max(p['h'] for p in m['wps']),
            keep_clear=None if minkeep is None else round(minkeep), matriz_clear=round(minmat), miser_clear=round(minmis), over_buildings=over_bld,
            wps=[dict(x=round(p['x'], 1), y=round(p['y'], 1), h=p['h'], pitch=p['pitch'], head=round(p['head']), tag=p['tag'],
                      lat=round(ll(p['x'], p['y'])[0], 7), lon=round(ll(p['x'], p['y'])[1], 7)) for p in m['wps']])
        print(f"{k:3} {m['name'][:44]:44} wps {len(m['wps']):3} dist {dist:5} m  time {dur//60:2}:{dur%60:02d}  h {summary[k]['hmin']}-{summary[k]['hmax']}"
              f"  keep {summary[k]['keep_clear']}  matriz {round(minmat)}  miser {round(minmis)}  over bld {over_bld}")
    build_kml()
    la, lo = ll(*T1); cla, clo = ll(*C0)
    json.dump(dict(T1=dict(x=T1[0], y=T1[1], lat=round(la, 6), lon=round(lo, 6)), C0=dict(x=C0[0], y=C0[1], lat=round(cla, 6), lon=round(clo, 6)),
                   CC=dict(x=CC[0], y=CC[1]), start=round(START), missions=summary), open('/home/claude/work/summary.json', 'w'))
    print('T1', round(la, 6), round(lo, 6), ' C0', round(cla, 6), round(clo, 6), ' start bearing', round(START))
