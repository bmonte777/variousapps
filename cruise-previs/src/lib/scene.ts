// 3D world: sky and sun for the time of day, the river (water.ts), real geography (geo.ts), the
// 25 de Abril Bridge, Cristo Rei, the castle, the Cacilhas departure pad, the selected ship (ships.ts)
// and a Mavic 4 Pro-sized drone. All positions come from the plan file (local ENU metres).
//
// Axis mapping: three X = east, three Y = up, three Z = −north.  Models face −Z (bow / nose),
// starboard / right is +X.  Heading h (compass) → rotation.y = −h.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { DEG, type Model, type ShotsData } from './flight';
import { Geography } from './geo';
import { buildShip, buildTug, disposeGroup, hasShipModel, loadShipModel, planShape } from './ships';
import { Water } from './water';

export const MAP_LAYER = 1; // objects only the top-down map camera sees
export const LOCATOR_LAYER = 2; // drone locator ring for the chase and orbit cameras

export const enu = (x: number, y: number, z = 0) => new THREE.Vector3(x, z, -y);
export function sunVector(el: number, az: number) {
  const e = el * DEG, a = az * DEG;
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

// deterministic RNG so the city looks the same every run
function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// --------------------------------------------------------------------------- landmarks
function mat(c: string, r = 0.8, m = 0) { return new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); }

function bridge(d: ShotsData, T: Geography) {
  const g = new THREE.Group();
  const S = T.bridge?.south ?? d.geo.bridge.south, N = T.bridge?.north ?? d.geo.bridge.north, deck = d.geo.bridge.deck_height_m;
  const dx = N.x - S.x, dy = N.y - S.y, full = Math.hypot(dx, dy);
  const ux = dx / full, uy = dy / full; // along the bridge, south → north
  const px = uy, py = -ux; // perpendicular (to the east side)
  // main span: between the towers (south tower footing from the OSM shoreline; 1013 m span, 483 m side spans — published figures)
  const HALF = 506.5, SIDE = 483, len = 2 * (HALF + SIDE);
  const sMid = (T.bridge?.south_tower_m ?? full / 2 - HALF) + HALF; // metres from the south end to mid-span
  const mid = { x: S.x + ux * sMid, y: S.y + uy * sMid };
  const red = mat('#a8432f', 0.7, 0.2);
  const at = (s: number, o = 0) => ({ x: mid.x + ux * s + px * o, y: mid.y + uy * s + py * o });
  const yaw = Math.atan2(ux, uy); // compass of the bridge axis
  // deck truss (approx. 21 m wide, 10 m deep — unverified)
  const deckM = new THREE.Mesh(new THREE.BoxGeometry(21, 9, full), red);
  deckM.position.copy(enu((S.x + N.x) / 2, (S.y + N.y) / 2, deck - 4.5)); deckM.rotation.y = -yaw; deckM.castShadow = true;
  g.add(deckM);
  // towers ~190 m (approximate, unverified)
  const TOWER = 190;
  for (const s of [-HALF, HALF]) {
    for (const o of [-12, 12]) {
      const c = at(s, o);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(6, TOWER, 8), red);
      leg.position.copy(enu(c.x, c.y, TOWER / 2)); leg.rotation.y = -yaw; leg.castShadow = true; g.add(leg);
    }
    for (const z of [deck - 10, 120, TOWER - 4]) {
      const c = at(s, 0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(30, 5, 5), red);
      beam.position.copy(enu(c.x, c.y, z)); beam.rotation.y = -yaw; g.add(beam);
    }
    const c = at(s, 0);
    const pier = new THREE.Mesh(new THREE.BoxGeometry(40, 14, 22), mat('#9c978c'));
    pier.position.copy(enu(c.x, c.y, 1)); pier.rotation.y = -yaw; g.add(pier);
  }
  // main cables: parabola between towers, straight-ish back spans to the ends
  const cableM = new THREE.MeshStandardMaterial({ color: '#8c3b2b', roughness: 0.6 });
  for (const o of [-12, 12]) {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 40; k++) { const s = -len / 2 + (len / 2 - HALF) * k / 40; const u = (s + len / 2) / (len / 2 - HALF); const c = at(s, o); pts.push(enu(c.x, c.y, deck + 2 + (TOWER - deck - 2) * u * u * 0.9 + (TOWER - deck - 2) * 0.1 * u)); }
    for (let k = 1; k <= 80; k++) { const s = -HALF + 2 * HALF * k / 80; const u = s / HALF; const c = at(s, o); pts.push(enu(c.x, c.y, deck + 4 + (TOWER - deck - 4) * u * u)); }
    for (let k = 1; k <= 40; k++) { const s = HALF + (len / 2 - HALF) * k / 40; const u = 1 - (s - HALF) / (len / 2 - HALF); const c = at(s, o); pts.push(enu(c.x, c.y, deck + 2 + (TOWER - deck - 2) * u * u * 0.9 + (TOWER - deck - 2) * 0.1 * u)); }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 320, 0.9, 6), cableM);
    g.add(tube);
    // hangers every 25 m on the main span
    const hv: number[] = [];
    for (let s = -HALF + 25; s < HALF; s += 25) { const u = s / HALF; const c = at(s, o); const top = deck + 4 + (TOWER - deck - 4) * u * u; hv.push(c.x, deck, -c.y, c.x, top, -c.y); }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hv, 3));
    g.add(new THREE.LineSegments(hg, new THREE.LineBasicMaterial({ color: '#7a3527' })));
  }
  // approach viaduct piers every 70 m over land
  for (let s = -sMid; s <= full - sMid; s += 70) {
    if (Math.abs(s) < len / 2 + 20) continue;
    const c = at(s, 0), gnd = Math.max(T.heightAt(c.x, c.y), 0);
    if (gnd > deck - 8) continue;
    const p = new THREE.Mesh(new THREE.BoxGeometry(16, deck - gnd, 6), mat('#a69f92'));
    p.position.copy(enu(c.x, c.y, gnd + (deck - gnd) / 2 - 4)); p.rotation.y = -yaw; g.add(p);
  }
  // anchorages at the ends of the side spans
  for (const s of [-len / 2, len / 2]) { const c = at(s, 0); const a = new THREE.Mesh(new THREE.BoxGeometry(34, deck, 40), mat('#a69f92')); a.position.copy(enu(c.x, c.y, deck / 2 - 2)); a.rotation.y = -yaw; g.add(a); }
  return g;
}

function cristoRei(d: ShotsData, T: Geography) {
  // Monument ~110 m: pedestal ~82 m, statue ~28 m (approximate, unverified)
  const L = d.geo.landmarks.cristo_rei, gnd = T.heightAt(L.x, L.y);
  const g = new THREE.Group(); const stone = mat('#d9d3c7', 0.9);
  const legs = [-1, 1].map((s) => { const b = new THREE.Mesh(new THREE.BoxGeometry(9, 75, 16), stone); b.position.set(s * 10, 37.5, 0); return b; });
  const top = new THREE.Mesh(new THREE.BoxGeometry(30, 7, 18), stone); top.position.y = 78.5;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(3, 4.8, 22, 12), stone); body.position.y = 93;
  const arms = new THREE.Mesh(new THREE.BoxGeometry(28, 2.6, 2.6), stone); arms.position.y = 100;
  const head = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 8), stone); head.position.y = 106.5;
  g.add(...legs, top, body, arms, head);
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true; });
  g.position.copy(enu(L.x, L.y, gnd - 1)); g.rotation.y = -20 * DEG; // faces the city (approx.)
  return g;
}

function castle(d: ShotsData, T: Geography) {
  const L = d.geo.landmarks.castelo_sao_jorge, gnd = T.heightAt(L.x, L.y);
  const g = new THREE.Group(); const stone = mat('#c9b48f', 0.95); const r = rng(3);
  const W = 150, D = 90;
  const wall = (w: number, dd: number, x: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 12, dd), stone); m.position.set(x, 6, z); g.add(m); };
  wall(W, 4, 0, -D / 2); wall(W, 4, 0, D / 2); wall(4, D, -W / 2, 0); wall(4, D, W / 2, 0);
  for (let i = 0; i < 10; i++) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(10, 18 + r() * 6, 10), stone);
    const side = i % 4; const u = (r() - 0.5);
    t.position.set(side < 2 ? u * W : (side === 2 ? -W / 2 : W / 2), 10, side < 2 ? (side === 0 ? -D / 2 : D / 2) : u * D);
    g.add(t);
  }
  g.position.copy(enu(L.x, L.y, gnd - 2)); g.rotation.y = -30 * DEG;
  return g;
}

function pantheon(d: ShotsData, T: Geography) {
  const L = d.geo.landmarks.panteao_nacional, gnd = T.heightAt(L.x, L.y);
  const g = new THREE.Group(); const white = mat('#ece8df', 0.7);
  const base = new THREE.Mesh(new THREE.BoxGeometry(50, 30, 50), white); base.position.y = 15;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 14, 24), white); drum.position.y = 37;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(14, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), white); dome.position.y = 44;
  g.add(base, drum, dome); g.position.copy(enu(L.x, L.y, gnd - 1));
  return g;
}


function departurePad(d: ShotsData, T: Geography) {
  const L = d.geo.landmarks.takeoff_cacilhas; const g = new THREE.Group();
  const pier = new THREE.Mesh(new THREE.BoxGeometry(60, 5, 60), mat('#9a958a')); pier.position.y = -0.5; pier.receiveShadow = true;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!;
  x.fillStyle = '#2b2f33'; x.beginPath(); x.arc(128, 128, 124, 0, 7); x.fill();
  x.strokeStyle = '#f2c230'; x.lineWidth = 14; x.beginPath(); x.arc(128, 128, 100, 0, 7); x.stroke();
  x.fillStyle = '#f2f2f2'; x.font = 'bold 150px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('H', 128, 136);
  const padTex = new THREE.CanvasTexture(c); padTex.colorSpace = THREE.SRGBColorSpace;
  const pad = new THREE.Mesh(new THREE.CircleGeometry(0.75, 32), new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.9 }));
  pad.rotation.x = -Math.PI / 2; pad.position.y = 2.01;
  // pilot (1.75 m) for scale
  const pilot = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.3, 4, 8), mat('#2d4a6b')); pilot.position.set(-2.2, 2.87, 1.2); pilot.castShadow = true;
  g.add(pier, pad, pilot);
  g.position.copy(enu(L.x, L.y, 0));
  return g;
}

// --------------------------------------------------------------------------- the drone
export interface DroneRig { root: THREE.Group; body: THREE.Group; gimbal: THREE.Group; props: THREE.Object3D[]; discs: THREE.Mesh[] }
export function buildDrone(d: ShotsData): DroneRig {
  // Mavic 4 Pro unfolded ≈ 0.329 × 0.391 × 0.135 m (DJI spec); detail is generic.
  const dim = d.aircraft.dimensions_m;
  const root = new THREE.Group(); root.name = 'drone';
  const body = new THREE.Group(); root.add(body);
  const grey = mat('#5d6166', 0.5, 0.2), dark = mat('#26292c', 0.6, 0.1);
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.2), grey); fuselage.position.y = 0.02;
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), grey); top.scale.set(0.8, 0.6, 1.7); top.position.y = 0.055;
  const batt = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.11), dark); batt.position.set(0, 0.075, 0.04);
  body.add(fuselage, top, batt);
  const props: THREE.Object3D[] = []; const discs: THREE.Mesh[] = [];
  const hx = dim.width / 2 - 0.09, hz = dim.length / 2 - 0.08;
  const bladeGeo = new THREE.BoxGeometry(0.24, 0.003, 0.022);
  const discMat = new THREE.MeshBasicMaterial({ color: '#cfd3d6', transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
  for (const [sx, sz, h] of [[1, -1, 0.045], [-1, -1, 0.045], [1, 1, 0.025], [-1, 1, 0.025]] as const) {
    const ax = sx * hx, az = sz * hz;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, Math.hypot(ax, az)), grey);
    arm.position.set(ax / 2, 0.02, az / 2); arm.rotation.y = Math.atan2(ax, az); body.add(arm);
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 12), dark); motor.position.set(ax, h + 0.005, az); body.add(motor);
    const prop = new THREE.Group(); prop.position.set(ax, h + 0.025, az);
    const b1 = new THREE.Mesh(bladeGeo, dark); prop.add(b1);
    const b2 = b1.clone(); b2.rotation.y = Math.PI / 2; prop.add(b2);
    prop.userData.dir = sx * sz > 0 ? 1 : -1;
    body.add(prop); props.push(prop);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), discMat); disc.rotation.x = -Math.PI / 2; disc.position.copy(prop.position); body.add(disc); discs.push(disc);
    if (sz < 0) { const led = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 4), new THREE.MeshBasicMaterial({ color: sx > 0 ? '#21ff5a' : '#ff2a2a' })); led.position.set(ax, h - 0.01, az); body.add(led); }
  }
  // 3-axis gimbal under the nose — kept horizon-level (child of the yaw frame, not of the tilting body)
  const gimbal = new THREE.Group(); gimbal.position.set(0, -0.02, -0.12); root.add(gimbal);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.034, 16, 12), dark); gimbal.add(ball);
  const lensG = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.02, 16), mat('#111', 0.2, 0.5)); lensG.rotation.x = Math.PI / 2; lensG.position.z = -0.032; gimbal.add(lensG);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh && !((o as THREE.Mesh).material as THREE.Material).transparent) (o as THREE.Mesh).castShadow = true; });
  return { root, body, gimbal, props, discs };
}

// --------------------------------------------------------------------------- map overlays (layer 1)
function fatLine(points: THREE.Vector3[], color: string, width: number, dashed = false) {
  const geo = new LineGeometry(); geo.setPositions(points.flatMap((p) => [p.x, p.y, p.z]));
  const m = new LineMaterial({ color, linewidth: width, dashed, dashSize: 30, gapSize: 20, transparent: true, opacity: 0.95, depthTest: false });
  const l = new Line2(geo, m); l.computeLineDistances(); l.layers.set(MAP_LAYER); l.renderOrder = 10;
  return l;
}

// --------------------------------------------------------------------------- world
export class World {
  scene = new THREE.Scene();
  model!: Model; data: ShotsData; geo: Geography;
  sky: Sky; sun = new THREE.DirectionalLight('#ffd2a0', 2); hemi = new THREE.HemisphereLight('#9fbad0', '#4a4035', 0.35);
  ship = new THREE.Group(); drone: DroneRig; tugs: THREE.Group[] = [];
  /** Resolves once the current ship's model is in the scene (modelled ships load asynchronously). */
  shipReady: Promise<void> = Promise.resolve(); private shipToken = 0;
  water: Water;
  pmrem: THREE.PMREMGenerator; skyScene = new THREE.Scene(); skyForEnv: Sky; envRT: THREE.WebGLRenderTarget | null = null; envSunEl = -99;
  mapGroup = new THREE.Group(); planGroup = new THREE.Group(); lineMats: LineMaterial[] = []; currentPhaseLine: Line2 | null = null;
  mapDrone: THREE.Mesh; mapShip!: THREE.Mesh; mapWedge: THREE.Mesh; mapHome: THREE.Mesh; mapClear!: THREE.Line;
  sunDir = new THREE.Vector3();
  locator: THREE.Sprite;
  ready: Promise<void>;

  constructor(data: ShotsData, renderer: THREE.WebGLRenderer, lowDetail: boolean) {
    this.data = data;
    const d = data, s = this.scene;
    s.fog = new THREE.FogExp2('#c9d3d9', 0.000045);

    // sky (one copy for the view, one for the environment map)
    this.sky = new Sky(); this.sky.scale.setScalar(20000); this.sky.renderOrder = -1; s.add(this.sky);
    this.skyForEnv = new Sky(); this.skyForEnv.scale.setScalar(50); this.skyScene.add(this.skyForEnv);
    for (const sk of [this.sky, this.skyForEnv]) {
      const u = sk.material.uniforms; u.turbidity.value = 3.2; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82;
    }
    this.skyForEnv.material.uniforms.showSunDisc.value = false;
    this.pmrem = new THREE.PMREMGenerator(renderer);

    s.add(this.hemi);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera; sc.left = -280; sc.right = 280; sc.top = 280; sc.bottom = -280; sc.near = 10; sc.far = 8000;
    this.sun.shadow.mapSize.set(lowDetail ? 1024 : 2048, lowDetail ? 1024 : 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.6;
    s.add(this.sun, this.sun.target);

    this.water = new Water(d.environment.wind.direction_from_deg, d.environment.wind.assumed_ms); s.add(this.water.mesh);

    // real geography (coastline, terrain, buildings), then the landmark models that sit on it
    this.geo = new Geography(lowDetail); s.add(this.geo.group);
    this.ready = this.geo.ready.then(() => {
      s.add(bridge(d, this.geo), cristoRei(d, this.geo), castle(d, this.geo), pantheon(d, this.geo), departurePad(d, this.geo));
    });

    s.add(this.ship);
    for (let i = 0; i < 2; i++) { const t = buildTug(); t.visible = false; this.tugs.push(t); s.add(t); }
    this.drone = buildDrone(d); s.add(this.drone.root);
    // constant-size locator ring so the 33 cm aircraft can be found from far away
    const rc = document.createElement('canvas'); rc.width = rc.height = 64; const rx = rc.getContext('2d')!;
    rx.strokeStyle = '#ffffff'; rx.lineWidth = 4; rx.beginPath(); rx.arc(32, 32, 26, 0, 7); rx.stroke();
    this.locator = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(rc), sizeAttenuation: false, depthTest: false, transparent: true }));
    this.locator.scale.setScalar(0.035); this.locator.layers.set(LOCATOR_LAYER); this.locator.renderOrder = 20; s.add(this.locator);

    // ---- map markers that do not depend on the ship
    const arrow = new THREE.Shape(); arrow.moveTo(0, 1.4); arrow.lineTo(0.9, -1); arrow.lineTo(0, -0.45); arrow.lineTo(-0.9, -1); arrow.closePath();
    const ag = new THREE.ShapeGeometry(arrow); ag.rotateX(-Math.PI / 2);
    this.mapDrone = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false })); this.mapDrone.layers.set(MAP_LAYER); this.mapDrone.renderOrder = 14; this.mapDrone.userData.mapScale = 9;
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
    this.mapWedge = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.16, depthTest: false, side: THREE.DoubleSide })); this.mapWedge.layers.set(MAP_LAYER); this.mapWedge.renderOrder = 9; this.mapWedge.frustumCulled = false;
    const hg = new THREE.RingGeometry(0.7, 1, 24); hg.rotateX(-Math.PI / 2);
    this.mapHome = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false })); this.mapHome.position.copy(enu(0, 0, 310)); this.mapHome.layers.set(MAP_LAYER); this.mapHome.renderOrder = 13; this.mapHome.userData.mapScale = 8;
    this.mapGroup.add(this.mapDrone, this.mapWedge, this.mapHome, this.planGroup);
    s.add(this.mapGroup);
  }

  /** Load a ship's plan: rebuild the ship model and every overlay that depends on the plan. */
  setModel(model: Model) {
    this.model = model; this.data = model.data;
    const d = model.data;
    // ship
    for (const c of [...this.ship.children]) { this.ship.remove(c); disposeGroup(c); }
    const token = ++this.shipToken;
    const procedural = () => { this.ship.add(...buildShip(d).children); };
    if (hasShipModel(d.ship.model)) {
      // modelled ship: the hull stays empty for the moment the .glb takes to load; if it cannot be
      // read, the procedural stand-in built from the same dimensions takes its place
      this.shipReady = loadShipModel(d.ship.model).then(
        (g) => { if (token === this.shipToken) this.ship.add(...g.children); else disposeGroup(g); },
        (e) => { console.warn('Ship model failed to load; using the generic model', e); if (token === this.shipToken) procedural(); });
    } else {
      procedural(); this.shipReady = Promise.resolve();
    }
    this.water.setShip(d.ship.length_m, d.ship.beam_m);
    // plan overlays
    for (const c of [...this.planGroup.children]) { this.planGroup.remove(c); (c as THREE.Mesh).geometry?.dispose(); }
    this.lineMats = []; this.currentPhaseLine = null; this.lastPhase = '';
    // the interface draws in white and greys only (yellow and red are kept for clearance warnings):
    // flight A light grey, flight B darker grey, the current phase in full white on top
    const flightCols = ['#b4b4b4', '#767676'];
    model.flights.forEach((_, i) => {
      const pts = model.pathSamples(i, 2).filter((p) => p.z > 2.05).map((p) => enu(p.x, p.y, 300));
      const l = fatLine(pts, flightCols[i], 2.2); this.planGroup.add(l); this.lineMats.push(l.material);
    });
    const shipPts: THREE.Vector3[] = [];
    for (let t = d.ship.keyframes[0].t; t <= d.ship.t_berthed; t += 10) { const st = model.shipState(t); shipPts.push(enu(st.x, st.y, 290)); }
    const sl = fatLine(shipPts, '#e5e5e5', 1.4, true); this.planGroup.add(sl); this.lineMats.push(sl.material);
    const dotGeo = new THREE.CircleGeometry(1, 16); dotGeo.rotateX(-Math.PI / 2);
    const dotMat = new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false });
    for (const p of model.phases) {
      const fl = model.flights.find((f) => f.flight.id === p.flightId)!;
      const k = model.kin(p.t_start, fl.track); if (k.z <= 2.05) continue;
      const dot = new THREE.Mesh(dotGeo, dotMat); dot.position.copy(enu(k.x, k.y, 305)); dot.userData.mapScale = 4; dot.layers.set(MAP_LAYER); dot.renderOrder = 11; this.planGroup.add(dot);
    }
    const sg = new THREE.ShapeGeometry(planShape(d.ship, 0, -d.ship.length_m / 2, d.ship.length_m / 2)); sg.rotateX(-Math.PI / 2);
    this.mapShip = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true, opacity: 0.9 })); this.mapShip.layers.set(MAP_LAYER); this.mapShip.renderOrder = 12;
    const c = d.validation.min_hull_clearance_rule_m, L2 = d.ship.length_m / 2 + c, B2 = d.ship.beam_m / 2 + c;
    const cpts: THREE.Vector3[] = [];
    for (let i = 0; i < 48; i++) { // rounded rectangle = every point exactly c from the hull box
      const a = i / 48 * Math.PI * 2, cx = Math.sign(Math.cos(a)) * (B2 - c), cz = Math.sign(Math.sin(a)) * (L2 - c);
      cpts.push(new THREE.Vector3(cx + Math.cos(a) * c, 0, cz + Math.sin(a) * c));
    }
    const cg = new THREE.BufferGeometry().setFromPoints(cpts);
    this.mapClear = new THREE.LineLoop(cg, new THREE.LineDashedMaterial({ color: '#d8d8d8', dashSize: 8, gapSize: 6, depthTest: false })); this.mapClear.computeLineDistances(); this.mapClear.layers.set(MAP_LAYER); this.mapClear.renderOrder = 12;
    this.planGroup.add(this.mapShip, this.mapClear);
  }

  setLineResolution(w: number, h: number) { for (const m of this.lineMats) m.resolution.set(w, h); if (this.currentPhaseLine) this.currentPhaseLine.material.resolution.set(w, h); }

  private lastPhase = '';
  /** Highlight the current phase's path segment on the map. */
  setPhaseLine(phaseId: string, w: number, h: number) {
    if (phaseId === this.lastPhase) return; this.lastPhase = phaseId;
    if (this.currentPhaseLine) { this.planGroup.remove(this.currentPhaseLine); this.currentPhaseLine.geometry.dispose(); }
    this.currentPhaseLine = null;
    const p = this.model.phases.find((q) => q.id === phaseId); if (!p) return;
    const fl = this.model.flights.find((f) => f.flight.id === p.flightId)!;
    const pts: THREE.Vector3[] = [];
    for (let t = p.t_start; t <= p.t_end; t += 1) { const k = this.model.kin(t, fl.track); pts.push(enu(k.x, k.y, 302)); }
    if (pts.length < 2) return;
    this.currentPhaseLine = fatLine(pts, '#ffffff', 4.5); this.currentPhaseLine.material.resolution.set(w, h);
    this.planGroup.add(this.currentPhaseLine);
  }

  updateSun(t: number) {
    const { el, az } = this.model.sunAt(t);
    this.sunDir.copy(sunVector(el, az));
    for (const sk of [this.sky, this.skyForEnv]) sk.material.uniforms.sunPosition.value.copy(this.sunDir);
    // warm, weak light at sunrise; whiter and stronger as the sun climbs (photographic approximation)
    const k = THREE.MathUtils.clamp((el + 1) / 16, 0, 1);
    this.sun.color.setHSL(0.075 + 0.04 * k, 0.9 - 0.45 * k, 0.62 + 0.18 * k);
    this.sun.intensity = 0.4 + 2.6 * THREE.MathUtils.smoothstep(el, -1.5, 12);
    this.hemi.intensity = 0.25 + 0.35 * k;
    (this.scene.fog as THREE.FogExp2).color.setHSL(0.56 - 0.47 * (1 - k) * 0.5, 0.25, 0.62 + 0.12 * k);
    if (Math.abs(el - this.envSunEl) > 0.3) {
      this.envSunEl = el;
      const rt = this.pmrem.fromScene(this.skyScene, 0, 1, 200);
      if (this.envRT) this.envRT.dispose();
      this.envRT = rt; this.scene.environment = rt.texture;
      this.water.material.envMap = rt.texture;
    }
  }

  /** Ship world matrix at time t (used for the motion-blur re-projection). */
  shipMatrix(t: number, out = new THREE.Matrix4()) {
    const ss = this.model.shipState(t);
    return out.compose(enu(ss.x, ss.y, 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -ss.heading * DEG), new THREE.Vector3(1, 1, 1));
  }

  update(t: number, wall: number) {
    const m = this.model, d = this.data;
    // ship
    const ss = m.shipState(t);
    this.ship.position.copy(enu(ss.x, ss.y, 0)); this.ship.rotation.y = -ss.heading * DEG;
    this.water.update(t, ss.x, ss.y, ss.heading, ss.speed);
    // tugs: close on the starboard (river) side as the ship stops, push until it is alongside
    const tIn = d.ship.t_stopped - 150, tOut = d.ship.t_berthed + 90;
    const h = ss.heading * DEG, B2 = d.ship.beam_m / 2;
    this.tugs.forEach((tg, i) => {
      tg.visible = t > tIn && t < tOut;
      if (!tg.visible) return;
      const gap = 14.5 + 70 * (1 - THREE.MathUtils.smoothstep(t, tIn, d.ship.t_stopped)) + 60 * THREE.MathUtils.smoothstep(t, d.ship.t_berthed + 20, tOut);
      const f = (i ? -0.27 : 0.27) * d.ship.length_m, r = B2 + gap;
      tg.position.copy(enu(ss.x + f * Math.sin(h) + r * Math.cos(h), ss.y + f * Math.cos(h) - r * Math.sin(h), 0));
      tg.rotation.y = -(ss.heading - 90) * DEG;               // bow toward the ship's side
    });
    // shadow frustum follows the ship
    this.sun.target.position.copy(this.ship.position);
    this.sun.position.copy(this.ship.position).addScaledVector(this.sunDir, 3000);
    // drone
    const st = m.state(t);
    const r = this.drone;
    r.root.position.copy(enu(st.x, st.y, st.z + 0.07));
    this.locator.position.copy(r.root.position);
    r.root.rotation.order = 'YXZ'; r.root.rotation.set(0, -st.heading * DEG, 0);
    r.body.rotation.order = 'XZY'; r.body.rotation.set(-st.tiltFwd * DEG, 0, -st.tiltRight * DEG);
    r.gimbal.rotation.x = st.gimbal * DEG;
    const spinning = st.airborne || (st.phase?.type === 'takeoff') || (st.phase?.type === 'landing' && st.z > 2.01);
    for (const p of r.props) p.rotation.y = spinning ? p.userData.dir * wall * 78 : 0;
    for (const dsc of r.discs) dsc.visible = spinning;
    // map
    this.mapDrone.position.copy(enu(st.x, st.y, 330)); this.mapDrone.rotation.y = -st.heading * DEG;
    this.mapShip.position.copy(enu(ss.x, ss.y, 295)); this.mapShip.rotation.y = -ss.heading * DEG;
    this.mapClear.position.copy(enu(ss.x, ss.y, 296)); this.mapClear.rotation.y = -ss.heading * DEG;
    // the clearance ring takes the same colours as the hull-clearance readout: yellow under 60 m, red under the 40 m abort limit
    (this.mapClear.material as THREE.LineDashedMaterial).color.set(st.hullClearance < 40 ? '#ff453a' : st.hullClearance < 60 ? '#ffd60a' : '#d8d8d8');
    return { st, ss };
  }

  /** FOV wedge on the map: the lens's horizontal field from the drone out to `range` metres. */
  setWedge(x: number, y: number, heading: number, hfov: number, range: number) {
    const a = (heading - hfov / 2) * DEG, b = (heading + hfov / 2) * DEG;
    const p = this.mapWedge.geometry.getAttribute('position') as THREE.BufferAttribute;
    p.setXYZ(0, x, 299, -y);
    p.setXYZ(1, x + Math.sin(a) * range, 299, -(y + Math.cos(a) * range));
    p.setXYZ(2, x + Math.sin(b) * range, 299, -(y + Math.cos(b) * range));
    p.needsUpdate = true;
  }

  /** Keep map markers a constant size on screen. */
  scaleMapMarkers(metresPerPixel: number) {
    this.mapGroup.traverse((o) => { if (o.userData.mapScale) o.scale.setScalar(o.userData.mapScale * metresPerPixel); });
  }
}
