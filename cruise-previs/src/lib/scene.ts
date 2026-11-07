// 3D world: water, sky and sun for the time of day, schematic Lisbon/Almada banks, the 25 de Abril
// Bridge, Cristo Rei, the castle, the Cacilhas departure pad, a proportional 300 m cruise ship and a
// Mavic 4 Pro-sized drone. All positions come from shots.json (local ENU metres).
//
// Axis mapping: three X = east, three Y = up, three Z = −north.  Models face −Z (bow / nose),
// starboard / right is +X.  Heading h (compass) → rotation.y = −h.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { DEG, type Model, type ShotsData } from './flight';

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

// --------------------------------------------------------------------------- banks and terrain
type P = { x: number; y: number };
function polyY(pts: P[], x: number) {
  if (x <= pts[0].x) return pts[0].y;
  for (let i = 0; i < pts.length - 1; i++) {
    if (x <= pts[i + 1].x) { const u = (x - pts[i].x) / (pts[i + 1].x - pts[i].x); return pts[i].y + u * (pts[i + 1].y - pts[i].y); }
  }
  return pts[pts.length - 1].y;
}

export class Terrain {
  north: P[]; south: P[];
  hills: { x: number; y: number; a: number; s: number }[];
  constructor(d: ShotsData) {
    this.north = d.geo.north_bank; this.south = d.geo.south_bank;
    const L = d.geo.landmarks;
    // Schematic relief (approximate, unverified): Lisbon's hills and the Almada cliffs.
    this.hills = [
      { x: L.castelo_sao_jorge.x, y: L.castelo_sao_jorge.y, a: 62, s: 230 }, // castle hill ~110 m
      { x: L.castelo_sao_jorge.x + 450, y: L.castelo_sao_jorge.y + 350, a: 40, s: 300 }, // Graça
      { x: -300, y: 2700, a: 35, s: 420 }, // Bairro Alto / Estrela
      { x: -1900, y: 2600, a: 30, s: 500 }, // Lapa / Alcântara slopes
      { x: -5600, y: 3600, a: 110, s: 1300 }, // Monsanto
      { x: L.cristo_rei.x, y: L.cristo_rei.y - 150, a: 12, s: 400 }, // Pragal plateau
    ];
  }
  /** + inland north, + inland south, both negative = water */
  sides(x: number, y: number) { return { dN: y - polyY(this.north, x), dS: polyY(this.south, x) - y }; }
  height(x: number, y: number) {
    const { dN, dS } = this.sides(x, y);
    let h: number;
    if (dN > 0) h = 3 + 55 * (1 - Math.exp(-dN / 650));
    else if (dS > 0) {
      // Almada: cliffs west of Cacilhas, low waterfront at Cacilhas itself
      const cliff = THREE.MathUtils.smoothstep(-x, 250, 900);
      h = 3 + (8 + 62 * cliff) * (1 - Math.exp(-dS / (60 + 240 * (1 - cliff))));
    } else return Math.max(dN, dS) < -60 ? -12 : -12 + (Math.max(dN, dS) + 60) / 60 * 9; // shelf under water
    for (const k of this.hills) {
      const r2 = (x - k.x) ** 2 + (y - k.y) ** 2;
      h += k.a * Math.exp(-r2 / (2 * k.s * k.s)) * THREE.MathUtils.smoothstep(Math.max(dN, dS), 0, 200);
    }
    return h;
  }
  isLand(x: number, y: number) { const { dN, dS } = this.sides(x, y); return dN > 0 || dS > 0; }
}

function terrainMesh(T: Terrain) {
  const X0 = -11000, X1 = 6000, Y0 = -5000, Y1 = 7000, step = 40;
  const nx = Math.round((X1 - X0) / step), ny = Math.round((Y1 - Y0) / step);
  const pos = new Float32Array((nx + 1) * (ny + 1) * 3), col = new Float32Array((nx + 1) * (ny + 1) * 3);
  const r = rng(7);
  const roof = new THREE.Color('#b8846a'), wall = new THREE.Color('#d8cfbf'), green = new THREE.Color('#5d6e45'), dry = new THREE.Color('#a39472');
  const c = new THREE.Color();
  let i = 0;
  for (let j = 0; j <= ny; j++) for (let k = 0; k <= nx; k++, i++) {
    const x = X0 + k * step, y = Y0 + j * step, h = T.height(x, y);
    pos[i * 3] = x; pos[i * 3 + 1] = h; pos[i * 3 + 2] = -y;
    const n = r();
    const mon = Math.exp(-((x + 5600) ** 2 + (y - 3600) ** 2) / (2 * 1100 ** 2)); // Monsanto forest
    if (mon > 0.35) c.copy(green).lerp(dry, n * 0.3);
    else c.copy(wall).lerp(roof, 0.35 + n * 0.5).lerp(green, n > 0.86 ? 0.6 : 0);
    if (h < 2) c.set('#6d6a5c');
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  const idx: number[] = [];
  for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) {
    const a = j * (nx + 1) + k, b = a + 1, cI = a + nx + 1, d = cI + 1;
    idx.push(a, b, cI, b, d, cI); // counter-clockwise seen from above
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  m.receiveShadow = true;
  return m;
}

/** Stone quay wall along a bank polyline: crisp shoreline the coarse terrain grid cannot draw. */
function quayRibbon(pts: P[], landSign: 1 | -1, T: Terrain) {
  const dense: P[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 40);
    for (let k = 0; k < n; k++) dense.push({ x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n });
  }
  dense.push(pts[pts.length - 1]);
  const v: number[] = [], idx: number[] = [];
  dense.forEach((p, i) => {
    const q = dense[Math.min(i + 1, dense.length - 1)], o = dense[Math.max(i - 1, 0)];
    let tx = q.x - o.x, ty = q.y - o.y; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    // normal toward land: north bank land is +y side
    let nx = -ty, ny = tx; if (ny * landSign < 0) { nx = -nx; ny = -ny; }
    const inl = 30, top = 3.2;
    const hIn = Math.max(top, T.height(p.x + nx * inl, p.y + ny * inl));
    v.push(p.x, -3, -p.y, p.x, top, -p.y, p.x + nx * inl, hIn + 0.3, -(p.y + ny * inl));
    if (i < dense.length - 1) {
      const b = i * 3, c = b + 3;
      idx.push(b, c, b + 1, b + 1, c, c + 1, b + 1, c + 1, b + 2, b + 2, c + 1, c + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#8f8a7e', roughness: 0.9, side: THREE.DoubleSide }));
  m.receiveShadow = true;
  return m;
}

function city(T: Terrain, d: ShotsData) {
  const r = rng(42);
  const boxes: { x: number; y: number; w: number; l: number; h: number; rot: number; c: THREE.Color }[] = [];
  const palette = ['#e8e1d3', '#efe6cf', '#e9d7a8', '#e3c9b8', '#d9d4cc', '#f2efe8', '#cfb79a', '#e6b9a0'].map((c) => new THREE.Color(c));
  const L = d.geo.landmarks;
  const avoid = [L.takeoff_cacilhas, L.cristo_rei, L.castelo_sao_jorge, L.terreiro_do_paco, L.panteao_nacional, L.lisbon_cruise_terminal];
  let tries = 0;
  // Density falls off with distance from the waterfront: pick a point on a bank, walk inland.
  while (boxes.length < 9000 && tries < 90000) {
    tries++;
    const north = r() < 0.62;
    const bank = north ? T.north : T.south;
    const bx = bank[0].x + r() * (bank[bank.length - 1].x - bank[0].x);
    const inland0 = 40 + -Math.log(1 - r() * 0.999) * (north ? 650 : 420);
    const x = bx + (r() - 0.5) * 60, y = polyY(bank, bx) + (north ? inland0 : -inland0);
    const { dN, dS } = T.sides(x, y);
    const inland = north ? dN : dS;
    if (inland < 40) continue;
    if (Math.exp(-((x + 5600) ** 2 + (y - 3600) ** 2) / (2 * 1100 ** 2)) > 0.3) continue; // Monsanto park
    if (avoid.some((p) => Math.hypot(p.x - x, p.y - y) < 110)) continue;
    if (!north && x < -1200 && x > -2700 && inland < 300) continue; // Almada cliffs: little at the edge
    const near = Math.exp(-inland / 900);
    const district = Math.floor(x / 700) * 31 + Math.floor(y / 700) * 17;
    boxes.push({ x, y, w: 12 + r() * 20, l: 14 + r() * 26, h: 8 + r() * (8 + 12 * near) + (r() > 0.985 ? 30 : 0), rot: ((district % 7) - 3) * 0.12 + (r() - 0.5) * 0.08, c: palette[Math.floor(r() * palette.length)] });
  }
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.85 }), boxes.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  boxes.forEach((b, i) => {
    const gy = T.height(b.x, b.y) - 2;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.rot);
    m.compose(p.set(b.x, gy, -b.y), q, s.set(b.w, b.h + 2, b.l));
    mesh.setMatrixAt(i, m); mesh.setColorAt(i, b.c);
  });
  mesh.castShadow = false; mesh.receiveShadow = true;
  return mesh;
}

// --------------------------------------------------------------------------- landmarks
function mat(c: string, r = 0.8, m = 0) { return new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); }

function bridge(d: ShotsData) {
  const g = new THREE.Group();
  const S = d.geo.bridge.south, N = d.geo.bridge.north, deck = d.geo.bridge.deck_height_m;
  const dx = N.x - S.x, dy = N.y - S.y, len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len; // along the bridge, south → north
  const px = uy, py = -ux; // perpendicular (to the east side)
  const mid = { x: (S.x + N.x) / 2, y: (S.y + N.y) / 2 };
  const red = mat('#a8432f', 0.7, 0.2);
  const at = (s: number, o = 0) => ({ x: mid.x + ux * s + px * o, y: mid.y + uy * s + py * o });
  const yaw = Math.atan2(ux, uy); // compass of the bridge axis
  // deck truss (approx. 21 m wide, 10 m deep — unverified)
  const deckM = new THREE.Mesh(new THREE.BoxGeometry(21, 9, len), red);
  deckM.position.copy(enu(mid.x, mid.y, deck - 4.5)); deckM.rotation.y = -yaw; deckM.castShadow = true;
  g.add(deckM);
  // towers ~190 m, main span ~1013 m (approximate, unverified)
  const TOWER = 190, HALF = 506.5;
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
  for (let s = -len / 2; s <= len / 2; s += 70) {
    if (Math.abs(s) < HALF + 30) continue;
    const c = at(s, 0);
    const p = new THREE.Mesh(new THREE.BoxGeometry(16, deck, 6), mat('#a69f92'));
    p.position.copy(enu(c.x, c.y, deck / 2 - 4)); p.rotation.y = -yaw; g.add(p);
  }
  return g;
}

function cristoRei(d: ShotsData, T: Terrain) {
  // Monument ~110 m: pedestal ~82 m, statue ~28 m (approximate, unverified)
  const L = d.geo.landmarks.cristo_rei, gnd = T.height(L.x, L.y);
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

function castle(d: ShotsData, T: Terrain) {
  const L = d.geo.landmarks.castelo_sao_jorge, gnd = T.height(L.x, L.y);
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

function pantheon(d: ShotsData, T: Terrain) {
  const L = d.geo.landmarks.panteao_nacional, gnd = T.height(L.x, L.y);
  const g = new THREE.Group(); const white = mat('#ece8df', 0.7);
  const base = new THREE.Mesh(new THREE.BoxGeometry(50, 30, 50), white); base.position.y = 15;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 14, 24), white); drum.position.y = 37;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(14, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), white); dome.position.y = 44;
  g.add(base, drum, dome); g.position.copy(enu(L.x, L.y, gnd - 1));
  return g;
}

function terreiroDoPaco(d: ShotsData) {
  // Yellow arcaded U around the square, open to the river (approx. 180 m)
  const L = d.geo.landmarks.terreiro_do_paco; const g = new THREE.Group(); const y = mat('#d9b44a', 0.8);
  const mk = (w: number, dd: number, x: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 20, dd), y); m.position.set(x, 10, z); g.add(m); };
  mk(190, 25, 0, -175); mk(25, 175, -95, -90); mk(25, 175, 95, -90);
  const arch = new THREE.Mesh(new THREE.BoxGeometry(18, 30, 26), mat('#e6dccb')); arch.position.set(0, 15, -175); g.add(arch);
  g.position.copy(enu(L.x, L.y - 40, 3)); g.rotation.y = 5 * DEG;
  return g;
}

function cruiseTerminal(d: ShotsData) {
  const L = d.geo.landmarks.lisbon_cruise_terminal;
  const m = new THREE.Mesh(new THREE.BoxGeometry(45, 14, 200), mat('#8b8e8f', 0.6, 0.1));
  m.position.copy(enu(L.x, L.y, 10)); m.rotation.y = -48.5 * DEG; m.castShadow = true; m.receiveShadow = true;
  return m;
}

function departurePad(d: ShotsData) {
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

// --------------------------------------------------------------------------- the ship
function deckShape(halfW: number, fwd: number, aft: number, bow: 'point' | 'round' | 'square', corner = 6) {
  // plan coordinates: x = starboard, y = forward
  const s = new THREE.Shape();
  s.moveTo(-halfW + corner, aft);
  s.lineTo(halfW - corner, aft);
  s.quadraticCurveTo(halfW, aft, halfW, aft + corner);
  if (bow === 'point') {
    const startCurve = fwd - 95;
    s.lineTo(halfW, startCurve);
    s.bezierCurveTo(halfW, startCurve + 55, halfW * 0.45, fwd - 8, 0, fwd);
    s.bezierCurveTo(-halfW * 0.45, fwd - 8, -halfW, startCurve + 55, -halfW, startCurve);
  } else if (bow === 'round') {
    s.lineTo(halfW, fwd - halfW * 0.9);
    s.bezierCurveTo(halfW, fwd - halfW * 0.2, halfW * 0.5, fwd, 0, fwd);
    s.bezierCurveTo(-halfW * 0.5, fwd, -halfW, fwd - halfW * 0.2, -halfW, fwd - halfW * 0.9);
  } else {
    s.lineTo(halfW, fwd - corner); s.quadraticCurveTo(halfW, fwd, halfW - corner, fwd);
    s.lineTo(-halfW + corner, fwd); s.quadraticCurveTo(-halfW, fwd, -halfW, fwd - corner);
  }
  s.lineTo(-halfW, aft + corner);
  s.quadraticCurveTo(-halfW, aft, -halfW + corner, aft);
  return s;
}
function extrudeDeck(shape: THREE.Shape, z0: number, z1: number, mats: THREE.Material | THREE.Material[]) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false, curveSegments: 16 });
  g.rotateX(-Math.PI / 2); // shape (x, fwd) → (x, −Z); extrusion → +Y
  g.translate(0, z0, 0);
  const m = new THREE.Mesh(g, mats); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function stripeTexture(rowsPerTex: number, glass = false) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d')!;
  x.fillStyle = '#f4f4f1'; x.fillRect(0, 0, 64, 64);
  const h = 64 / rowsPerTex;
  for (let i = 0; i < rowsPerTex; i++) { x.fillStyle = glass ? '#2c3a44' : '#5b6b74'; x.fillRect(0, i * h + h * 0.35, 64, h * 0.42); }
  if (!glass) { x.fillStyle = '#e9e9e6'; for (let k = 0; k < 64; k += 8) x.fillRect(k, 0, 1.5, 64); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function buildShip(d: ShotsData) {
  const S = d.ship; const g = new THREE.Group(); g.name = 'ship';
  const L2 = S.length_m / 2, B2 = S.beam_m / 2;
  const white = mat('#f3f3f0', 0.55), navy = mat('#1d2a3d', 0.6), red = mat('#7a2a22', 0.8), deckWood = mat('#9b8a73', 0.9), teak = mat('#b9b2a4', 0.9);
  const hullShape = deckShape(B2, L2, -L2, 'point', 5);
  g.add(extrudeDeck(hullShape, -S.draft_m, 0.2, red));
  g.add(extrudeDeck(hullShape, 0.2, 4.5, navy));
  // white hull with a row of portholes / balconies
  const hullTex = stripeTexture(1); hullTex.repeat.set(1 / 6, 1 / 13.5); hullTex.offset.y = -0.1;
  g.add(extrudeDeck(hullShape, 4.5, S.hull_deck_m, [teak, new THREE.MeshStandardMaterial({ map: hullTex, roughness: 0.5 })]));
  // superstructure tiers, stepped back toward the top (generic proportions, unverified)
  const fwd = S.superstructure_fwd_m, aft = S.superstructure_aft_m;
  const tiers = [
    { z0: S.hull_deck_m, z1: 31, inset: 0.6, f: fwd, a: aft },
    { z0: 31, z1: 43, inset: 1.6, f: fwd - 6, a: aft + 6 },
    { z0: 43, z1: 51, inset: 3.5, f: fwd - 14, a: aft + 18 },
    { z0: 51, z1: S.superstructure_top_m, inset: 7, f: fwd - 40, a: aft + 45 },
  ];
  for (const tr of tiers) {
    const tex = stripeTexture(4); tex.repeat.set(1 / 24, 1 / 12); // one balcony row every 3 m, dividers every 3 m
    const side = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 });
    g.add(extrudeDeck(deckShape(B2 - tr.inset, tr.f, tr.a, 'round', 4), tr.z0, tr.z1, [deckWood, side]));
  }
  // navigation bridge with wings, slightly wider than the hull
  const bx = S.bridge_x_m;
  const glassTex = stripeTexture(1, true); glassTex.repeat.set(1 / 8, 1 / 5);
  const bridgeDeck = extrudeDeck(deckShape(B2 + 1.2, bx + 3, bx - 10, 'square', 1), 40, 45, [white, new THREE.MeshStandardMaterial({ map: glassTex, roughness: 0.3 })]);
  g.add(bridgeDeck);
  // mast with radar above the bridge
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 16, 8), white); mast.position.set(0, 59, -(bx - 18)); g.add(mast);
  const radar = new THREE.Mesh(new THREE.BoxGeometry(7, 0.5, 0.8), mat('#333')); radar.position.set(0, 66, -(bx - 18)); g.add(radar);
  // funnel (generic white with a dark top band — no branding)
  const fx = S.funnel_x_m;
  const fShape = deckShape(6, fx + 14, fx - 14, 'round', 5);
  g.add(extrudeDeck(fShape, S.superstructure_top_m - 1, S.funnel_top_m - 3, white));
  g.add(extrudeDeck(fShape, S.funnel_top_m - 3, S.funnel_top_m, navy));
  // lifeboats along both sides on the lower promenade (orange, ~10 m)
  const boatGeo = new THREE.CapsuleGeometry(1.7, 7, 4, 10); boatGeo.rotateX(Math.PI / 2);
  const boats = new THREE.InstancedMesh(boatGeo, mat('#e8742a', 0.6), 26);
  let n = 0; const mm = new THREE.Matrix4();
  for (const side of [-1, 1]) for (let k = 0; k < 13; k++) { mm.makeTranslation(side * (B2 - 0.4), 24.5, -(70 - k * 11.5)); boats.setMatrixAt(n++, mm); }
  boats.castShadow = true; g.add(boats);
  // pool deck details
  const pool = new THREE.Mesh(new THREE.BoxGeometry(10, 0.3, 22), mat('#3e9fc0', 0.15)); pool.position.set(0, S.superstructure_top_m + 0.2, -10); g.add(pool);
  // wake and bow wave (opacity follows ship speed)
  const wakeMat = new THREE.MeshBasicMaterial({ map: wakeTexture(), transparent: true, depthWrite: false, opacity: 0 });
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(120, 900), wakeMat);
  wake.rotation.x = -Math.PI / 2; wake.position.set(0, 0.15, L2 + 440); wake.name = 'wake'; g.add(wake);
  g.userData.wakeMat = wakeMat;
  return g;
}
function wakeTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const x = c.getContext('2d')!;
  const grd = x.createLinearGradient(0, 0, 0, 512); grd.addColorStop(0, 'rgba(255,255,255,0.85)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = grd;
  x.beginPath(); x.moveTo(52, 0); x.lineTo(76, 0); x.lineTo(128, 512); x.lineTo(0, 512); x.closePath(); x.globalAlpha = 0.35; x.fill();
  x.globalAlpha = 1; x.beginPath(); x.moveTo(56, 0); x.lineTo(72, 0); x.lineTo(80, 512); x.lineTo(48, 512); x.closePath(); x.fill();
  const t = new THREE.CanvasTexture(c); return t;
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

// --------------------------------------------------------------------------- water
function waterNormalMap() {
  // Tileable sum of integer-frequency waves → height → normals.
  const N = 256, h = new Float32Array(N * N);
  const waves = [[3, 1, 1.0], [1, 4, 0.8], [5, -2, 0.5], [-7, 3, 0.35], [9, 8, 0.25], [13, -11, 0.15], [-17, 6, 0.12], [21, 19, 0.08]];
  const r = rng(11); const ph = waves.map(() => r() * Math.PI * 2);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let v = 0; waves.forEach(([a, b, amp], k) => { v += amp * Math.sin(2 * Math.PI * (a * i + b * j) / N + ph[k]); }); h[j * N + i] = v;
  }
  const data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const dx = h[j * N + ((i + 1) % N)] - h[j * N + ((i - 1 + N) % N)];
    const dy = h[((j + 1) % N) * N + i] - h[((j - 1 + N) % N) * N + i];
    const n = new THREE.Vector3(-dx * 1.2, -dy * 1.2, 1).normalize();
    const o = (j * N + i) * 4; data[o] = (n.x * 0.5 + 0.5) * 255; data[o + 1] = (n.y * 0.5 + 0.5) * 255; data[o + 2] = (n.z * 0.5 + 0.5) * 255; data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return t;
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
  model: Model; data: ShotsData; terrain: Terrain;
  sky: Sky; sun = new THREE.DirectionalLight('#ffd2a0', 2); hemi = new THREE.HemisphereLight('#9fbad0', '#4a4035', 0.35);
  ship: THREE.Group; drone: DroneRig;
  water: THREE.Mesh; waterNormal: THREE.Texture;
  pmrem: THREE.PMREMGenerator; skyScene = new THREE.Scene(); skyForEnv: Sky; envRT: THREE.WebGLRenderTarget | null = null; envSunEl = -99;
  mapGroup = new THREE.Group(); lineMats: LineMaterial[] = []; currentPhaseLine: Line2 | null = null;
  mapDrone: THREE.Mesh; mapShip: THREE.Mesh; mapWedge: THREE.Mesh; mapHome: THREE.Mesh; mapClear: THREE.Line;
  sunDir = new THREE.Vector3();
  locator: THREE.Sprite;

  constructor(model: Model, renderer: THREE.WebGLRenderer) {
    this.model = model; this.data = model.data; this.terrain = new Terrain(this.data);
    const d = this.data, s = this.scene;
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
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera; sc.left = -260; sc.right = 260; sc.top = 260; sc.bottom = -260; sc.near = 10; sc.far = 8000;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.6;
    s.add(this.sun, this.sun.target);

    // water
    this.waterNormal = waterNormalMap(); this.waterNormal.repeat.set(700, 700);
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), new THREE.MeshStandardMaterial({ color: '#244652', roughness: 0.16, metalness: 0.0, normalMap: this.waterNormal, normalScale: new THREE.Vector2(0.2, 0.2), envMapIntensity: 1.0 }));
    this.water.rotation.x = -Math.PI / 2; this.water.receiveShadow = true; s.add(this.water);

    // land and landmarks
    s.add(terrainMesh(this.terrain));
    s.add(quayRibbon(d.geo.north_bank, 1, this.terrain), quayRibbon(d.geo.south_bank, -1, this.terrain));
    s.add(city(this.terrain, d), bridge(d), cristoRei(d, this.terrain), castle(d, this.terrain), pantheon(d, this.terrain), terreiroDoPaco(d), cruiseTerminal(d), departurePad(d));

    this.ship = buildShip(d); s.add(this.ship);
    this.drone = buildDrone(d); s.add(this.drone.root);
    // constant-size locator ring so the 33 cm aircraft can be found from far away
    const rc = document.createElement('canvas'); rc.width = rc.height = 64; const rx = rc.getContext('2d')!;
    rx.strokeStyle = '#ff3b30'; rx.lineWidth = 4; rx.beginPath(); rx.arc(32, 32, 26, 0, 7); rx.stroke();
    this.locator = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(rc), sizeAttenuation: false, depthTest: false, transparent: true }));
    this.locator.scale.setScalar(0.035); this.locator.layers.set(LOCATOR_LAYER); this.locator.renderOrder = 20; s.add(this.locator);

    // ---- map overlays
    const flightCols = ['#ff9f1c', '#2ec4b6'];
    model.flights.forEach((_, i) => {
      const pts = model.pathSamples(i, 2).filter((p) => p.z > 2.05).map((p) => enu(p.x, p.y, 200));
      const l = fatLine(pts, flightCols[i], 2.2); this.mapGroup.add(l); this.lineMats.push(l.material);
    });
    const shipPts: THREE.Vector3[] = [];
    for (let t = d.ship.keyframes[0].t; t <= d.ship.t_berthed; t += 10) { const st = model.shipState(t); shipPts.push(enu(st.x, st.y, 190)); }
    const sl = fatLine(shipPts, '#e5e5e5', 1.4, true); this.mapGroup.add(sl); this.lineMats.push(sl.material);
    // phase start dots
    const dotGeo = new THREE.CircleGeometry(1, 16); dotGeo.rotateX(-Math.PI / 2);
    const dotMat = new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false });
    for (const p of model.phases) {
      const fl = model.flights.find((f) => f.flight.id === p.flightId)!;
      const k = model.kin(p.t_start, fl.track); if (k.z <= 2.05) continue;
      const dot = new THREE.Mesh(dotGeo, dotMat); dot.position.copy(enu(k.x, k.y, 205)); dot.userData.mapScale = 4; dot.layers.set(MAP_LAYER); dot.renderOrder = 11; this.mapGroup.add(dot);
    }
    // drone marker (arrow), ship footprint, FOV wedge, home, clearance outline
    const arrow = new THREE.Shape(); arrow.moveTo(0, 1.4); arrow.lineTo(0.9, -1); arrow.lineTo(0, -0.45); arrow.lineTo(-0.9, -1); arrow.closePath();
    const ag = new THREE.ShapeGeometry(arrow); ag.rotateX(-Math.PI / 2);
    this.mapDrone = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: '#ff3b30', depthTest: false })); this.mapDrone.layers.set(MAP_LAYER); this.mapDrone.renderOrder = 14; this.mapDrone.userData.mapScale = 9;
    const sg = new THREE.ShapeGeometry(deckShape(d.ship.beam_m / 2, d.ship.length_m / 2, -d.ship.length_m / 2, 'point', 5)); sg.rotateX(-Math.PI / 2);
    this.mapShip = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true, opacity: 0.9 })); this.mapShip.layers.set(MAP_LAYER); this.mapShip.renderOrder = 12;
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
    this.mapWedge = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.22, depthTest: false, side: THREE.DoubleSide })); this.mapWedge.layers.set(MAP_LAYER); this.mapWedge.renderOrder = 9;
    const hg = new THREE.RingGeometry(0.7, 1, 24); hg.rotateX(-Math.PI / 2);
    this.mapHome = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ color: '#f2c230', depthTest: false })); this.mapHome.position.copy(enu(0, 0, 210)); this.mapHome.layers.set(MAP_LAYER); this.mapHome.renderOrder = 13; this.mapHome.userData.mapScale = 8;
    const cpts = deckShape(d.ship.beam_m / 2 + d.validation.min_hull_clearance_rule_m, d.ship.length_m / 2 + d.validation.min_hull_clearance_rule_m, -d.ship.length_m / 2 - d.validation.min_hull_clearance_rule_m, 'square', d.validation.min_hull_clearance_rule_m).getPoints(12);
    const cg = new THREE.BufferGeometry().setFromPoints(cpts.map((p) => new THREE.Vector3(p.x, 0, -p.y)));
    this.mapClear = new THREE.LineLoop(cg, new THREE.LineDashedMaterial({ color: '#ff6b6b', dashSize: 8, gapSize: 6, depthTest: false })); this.mapClear.computeLineDistances(); this.mapClear.layers.set(MAP_LAYER); this.mapClear.renderOrder = 12;
    this.mapGroup.add(this.mapDrone, this.mapShip, this.mapWedge, this.mapHome, this.mapClear);
    s.add(this.mapGroup);
  }

  setLineResolution(w: number, h: number) { for (const m of this.lineMats) m.resolution.set(w, h); if (this.currentPhaseLine) this.currentPhaseLine.material.resolution.set(w, h); }

  private lastPhase = '';
  /** Highlight the current phase's path segment on the map. */
  setPhaseLine(phaseId: string, w: number, h: number) {
    if (phaseId === this.lastPhase) return; this.lastPhase = phaseId;
    if (this.currentPhaseLine) { this.mapGroup.remove(this.currentPhaseLine); this.currentPhaseLine.geometry.dispose(); }
    this.currentPhaseLine = null;
    const p = this.model.phases.find((q) => q.id === phaseId); if (!p) return;
    const fl = this.model.flights.find((f) => f.flight.id === p.flightId)!;
    const pts: THREE.Vector3[] = [];
    for (let t = p.t_start; t <= p.t_end; t += 1) { const k = this.model.kin(t, fl.track); pts.push(enu(k.x, k.y, 202)); }
    if (pts.length < 2) return;
    this.currentPhaseLine = fatLine(pts, '#ffffff', 4.5); this.currentPhaseLine.material.resolution.set(w, h);
    this.mapGroup.add(this.currentPhaseLine);
  }

  updateSun(t: number, renderer: THREE.WebGLRenderer) {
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
      (this.water.material as THREE.MeshStandardMaterial).envMap = rt.texture;
    }
  }

  update(t: number, wall: number) {
    const m = this.model, d = this.data;
    // ship
    const ss = m.shipState(t);
    this.ship.position.copy(enu(ss.x, ss.y, 0)); this.ship.rotation.y = -ss.heading * DEG;
    (this.ship.userData.wakeMat as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.clamp(ss.speed / 5, 0, 1) * 0.75;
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
    for (const p of r.props) p.rotation.y += spinning ? p.userData.dir * 1.3 : 0;
    for (const dsc of r.discs) dsc.visible = spinning;
    // water ripples drift with the assumed NW wind
    const wd = d.environment.wind.direction_from_deg * DEG;
    this.waterNormal.offset.set(-Math.sin(wd) * wall * 0.004, Math.cos(wd) * wall * 0.004);
    // map
    this.mapDrone.position.copy(enu(st.x, st.y, 230)); this.mapDrone.rotation.y = -st.heading * DEG;
    this.mapShip.position.copy(enu(ss.x, ss.y, 195)); this.mapShip.rotation.y = -ss.heading * DEG;
    this.mapClear.position.copy(enu(ss.x, ss.y, 196)); this.mapClear.rotation.y = -ss.heading * DEG;
    return { st, ss };
  }

  /** FOV wedge on the map: the lens's horizontal field from the drone out to `range` metres. */
  setWedge(x: number, y: number, heading: number, hfov: number, range: number) {
    const a = (heading - hfov / 2) * DEG, b = (heading + hfov / 2) * DEG;
    const p = this.mapWedge.geometry.getAttribute('position') as THREE.BufferAttribute;
    p.setXYZ(0, x, 199, -y);
    p.setXYZ(1, x + Math.sin(a) * range, 199, -(y + Math.cos(a) * range));
    p.setXYZ(2, x + Math.sin(b) * range, 199, -(y + Math.cos(b) * range));
    p.needsUpdate = true; this.mapWedge.geometry.computeBoundingSphere();
  }

  /** Keep map markers a constant size on screen. */
  scaleMapMarkers(metresPerPixel: number) {
    this.mapGroup.traverse((o) => { if (o.userData.mapScale) o.scale.setScalar(o.userData.mapScale * metresPerPixel); });
  }
}
