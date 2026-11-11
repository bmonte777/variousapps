// Ship models. Every model is built from the dimensions in the plan file (length, beam, draft, deck
// and top heights), so the picture and the 40 m clearance box always agree. Detail is generic for the
// class — these are stand-ins, not specific vessels, and carry no branding.
//
// Model axes: bow toward −Z, starboard +X, up +Y, origin at the waterline amidships.
import * as THREE from 'three';
import type { ShotsData } from './flight';

type Ship = ShotsData['ship'];
const std = (c: string, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

// ----------------------------------------------------------------------------- hull form
/** Half-breadth of the deck edge at station x (x forward from amidships). */
export function deckHalfBreadth(s: Ship, x: number): number {
  const L2 = s.length_m / 2, B2 = s.beam_m / 2;
  const tanker = s.type !== 'cruise';
  const bowLen = (tanker ? 0.16 : 0.27) * s.length_m;      // length of the bow taper
  const sternLen = (tanker ? 0.10 : 0.12) * s.length_m;
  const transom = tanker ? 0.78 : 0.86;                     // transom width as a fraction of beam
  if (x > L2 || x < -L2) return 0;
  if (x > L2 - bowLen) {
    const u = (L2 - x) / bowLen;                            // 0 at the stem, 1 where the taper ends
    return B2 * Math.pow(Math.sin(u * Math.PI / 2), tanker ? 0.5 : 0.72);
  }
  if (x < -L2 + sternLen) {
    const u = (x + L2) / sternLen;
    return B2 * (transom + (1 - transom) * Math.sin(u * Math.PI / 2));
  }
  return B2;
}

/** Hull surface: half-breadth at station x and height z (z = 0 at the waterline). */
function hullHalfBreadth(s: Ship, x: number, z: number): number {
  const L2 = s.length_m / 2, deck = s.hull_deck_m, T = s.draft_m;
  const tanker = s.type !== 'cruise';
  const zn = THREE.MathUtils.clamp((z + T) / (deck + T), 0, 1);
  // how V-shaped the section is: full (box) amidships, fine at the ends
  const fwd = THREE.MathUtils.smoothstep(x, L2 - (tanker ? 0.2 : 0.34) * s.length_m, L2);
  const aft = THREE.MathUtils.smoothstep(-x, L2 - 0.22 * s.length_m, L2);
  const fine = Math.max(fwd, aft * 0.8);
  const p = THREE.MathUtils.lerp(9, tanker ? 1.6 : 1.15, fine);
  const section = 1 - Math.pow(1 - zn, p);
  // flare: the bow is wider at the deck than at the waterline, so the stem rakes forward with height
  const rake = (tanker ? 0.018 : 0.045) * s.length_m * (1 - THREE.MathUtils.clamp(z / deck, -0.4, 1));
  const xs = x + rake * fwd;
  return deckHalfBreadth(s, Math.min(xs, L2)) * section;
}
/** Keel line: flat bottom, rising to the stern (cut-away run) and up the stem. */
function keelZ(s: Ship, x: number): number {
  const L2 = s.length_m / 2, T = s.draft_m;
  const aft = THREE.MathUtils.smoothstep(-x, L2 - 0.2 * s.length_m, L2);
  const fwd = THREE.MathUtils.smoothstep(x, L2 - 0.03 * s.length_m, L2);
  return -T + aft * aft * (T + 0.3) * 0.93 + fwd * (T * 0.6);
}

function hullMesh(s: Ship, bands: { z0: number; z1: number; color: string; rows: number }[], sideMap: THREE.Texture | null) {
  const L = s.length_m, L2 = L / 2, NX = 96;
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
  const c = new THREE.Color();
  const xAt = (i: number) => { const u = i / NX; return -L2 + L * (0.5 - 0.5 * Math.cos(u * Math.PI)) * 0.35 + L * u * 0.65; }; // denser at the ends
  for (const side of [1, -1]) {
    for (const b of bands) {
      const base = pos.length / 3;
      c.set(b.color);
      for (let j = 0; j <= b.rows; j++) {
        const zb = b.z0 + (b.z1 - b.z0) * j / b.rows;
        for (let i = 0; i <= NX; i++) {
          const x = xAt(i);
          const zk = keelZ(s, x);
          const z = Math.max(zb, zk);                         // below the keel line the surface closes on the keel
          const hb = z <= zk + 1e-6 && zb < zk ? 0 : hullHalfBreadth(s, x, z);
          pos.push(side * hb, z, -x); col.push(c.r, c.g, c.b); uv.push((x + L2) / 3.2, z / s.hull_deck_m);
        }
      }
      for (let j = 0; j < b.rows; j++) for (let i = 0; i < NX; i++) {
        const a = base + j * (NX + 1) + i, d = a + 1, e = a + NX + 1, f = e + 1;
        if (side > 0) idx.push(a, e, d, d, e, f); else idx.push(a, d, e, d, f, e);
      }
    }
  }
  // transom
  const tb = pos.length / 3; c.set(bands[bands.length - 1].color);
  const zk = keelZ(s, -L2), NT = 8;
  for (let j = 0; j <= NT; j++) {
    const z = zk + (s.hull_deck_m - zk) * j / NT, hb = hullHalfBreadth(s, -L2, z);
    c.set(z < 0 ? bands[0].color : bands[bands.length - 1].color);
    pos.push(hb, z, L2, -hb, z, L2); col.push(c.r, c.g, c.b, c.r, c.g, c.b); uv.push(0, 0, 0, 0);
  }
  for (let j = 0; j < NT; j++) { const a = tb + j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, map: sideMap, side: THREE.DoubleSide }));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/** Plan outline (x starboard, y forward) of the hull's deck edge inset by `inset`, between aft and fwd. */
export function planShape(s: Ship, inset: number, aft: number, fwd: number, noseRound = 0.0): THREE.Shape {
  const N = 48, pts: THREE.Vector2[] = [];
  const hb = (x: number) => {
    let w = Math.max(deckHalfBreadth(s, x) - inset, 0.5);
    if (noseRound > 0 && x > fwd - noseRound) w *= Math.sqrt(Math.max(1 - ((x - (fwd - noseRound)) / noseRound) ** 2, 0.02)) * 0.35 + 0.65;
    return w;
  };
  for (let i = 0; i <= N; i++) { const x = aft + (fwd - aft) * i / N; pts.push(new THREE.Vector2(hb(x), x)); }
  for (let i = N; i >= 0; i--) { const x = aft + (fwd - aft) * i / N; pts.push(new THREE.Vector2(-hb(x), x)); }
  return new THREE.Shape(pts);
}
function extrude(shape: THREE.Shape, z0: number, z1: number, mats: THREE.Material | THREE.Material[]) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false, curveSegments: 8 });
  g.rotateX(-Math.PI / 2); g.translate(0, z0, 0);
  const m = new THREE.Mesh(g, mats); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function box(w: number, h: number, d: number, x: number, y: number, fwdPos: number, m: THREE.Material) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, -fwdPos); b.castShadow = true; b.receiveShadow = true; return b;
}

// ----------------------------------------------------------------------------- textures
function rowsTexture(rows: number, glass = false, dividers = true) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d')!;
  x.fillStyle = '#f4f4f1'; x.fillRect(0, 0, 64, 64);
  const h = 64 / rows;
  for (let i = 0; i < rows; i++) { x.fillStyle = glass ? '#2c3a44' : '#5b6b74'; x.fillRect(0, i * h + h * 0.35, 64, h * 0.42); }
  if (dividers) { x.fillStyle = '#e9e9e6'; for (let k = 0; k < 64; k += 8) x.fillRect(k, 0, 1.5, 64); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
/** Porthole rows for a cruise hull: u repeats every 3.2 m, v spans waterline → deck. */
function portholeTexture(deck: number) {
  const c = document.createElement('canvas'); c.width = 32; c.height = 256; const x = c.getContext('2d')!;
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 32, 256);
  x.fillStyle = '#3d4b55';
  for (let z = 7.2; z < deck - 2; z += 3.1) { const y = 256 - (z / deck) * 256; x.beginPath(); x.arc(16, y, 4.2, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// ----------------------------------------------------------------------------- cruise ship
function cruise(s: Ship, g: THREE.Group) {
  const L = s.length_m, B2 = s.beam_m / 2, deck = s.hull_deck_m, top = s.superstructure_top_m;
  const white = std('#f3f3f0', 0.55), navy = std('#1d2a3d', 0.6), wood = std('#9b8a73', 0.9);
  g.add(hullMesh(s, [
    { z0: -s.draft_m, z1: 0.3, color: '#7a2a22', rows: 6 },
    { z0: 0.3, z1: 0.3 + 0.22 * deck, color: '#1d2a3d', rows: 2 },
    { z0: 0.3 + 0.22 * deck, z1: deck, color: '#f3f3f0', rows: 5 },
  ], portholeTexture(deck)));
  // foredeck and main deck cap
  g.add(extrude(planShape(s, 0.4, -L / 2 + 0.5, L / 2 - 2), deck - 0.4, deck, wood));
  // stepped superstructure following the hull's plan form; aft terraces step down toward the stern
  const fwd = s.superstructure_fwd_m, aft = s.superstructure_aft_m, H = top - deck;
  const tiers = [
    { a: 0.0, b: 0.36, inset: 0.6, f: fwd, k: aft },
    { a: 0.36, b: 0.68, inset: 1.6, f: fwd - 0.02 * L, k: aft + 0.03 * L },
    { a: 0.68, b: 0.89, inset: 3.4, f: fwd - 0.05 * L, k: aft + 0.08 * L },
    { a: 0.89, b: 1.0, inset: 6.5, f: fwd - 0.14 * L, k: aft + 0.17 * L },
  ];
  for (const t of tiers) {
    const z0 = deck + H * t.a, z1 = deck + H * t.b;
    const tex = rowsTexture(Math.max(1, Math.round((z1 - z0) / 3))); tex.repeat.set(1 / 24, 1 / (z1 - z0));
    g.add(extrude(planShape(s, t.inset, t.k, t.f, 0.06 * L), z0, z1, [wood, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 })]));
  }
  // navigation bridge with wings, a little wider than the hull
  const bx = s.bridge_x_m, bz = s.hero_z_m ?? deck + H * 0.6;
  const glass = rowsTexture(1, true, true); glass.repeat.set(1 / 8, 1 / 4);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2 * B2 + 3, 4, 0.04 * L), [white, white, white, white, new THREE.MeshStandardMaterial({ map: glass, roughness: 0.3 }), white]);
  wing.position.set(0, bz + 1, -(bx - 0.012 * L)); wing.castShadow = true; g.add(wing);
  // mast and radar
  const mastX = bx - 0.06 * L;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.0, s.funnel_top_m - top + 4, 8), white); mast.position.set(0, top + (s.funnel_top_m - top + 4) / 2 - 2, -mastX); g.add(mast);
  g.add(box(8, 0.5, 0.9, 0, s.funnel_top_m + 1, mastX, std('#333')));
  // funnel: swept, with a dark top band
  const fx = s.funnel_x_m, fl = 0.05 * L;
  const fsh = new THREE.Shape(); fsh.absellipse(0, fx, B2 * 0.3, fl, 0, Math.PI * 2);
  g.add(extrude(fsh, top - 1, s.funnel_top_m - 3, white), extrude(fsh, s.funnel_top_m - 3, s.funnel_top_m, navy));
  // lifeboats under the promenade, both sides
  const n = Math.max(4, Math.round(L / 23)), boatGeo = new THREE.CapsuleGeometry(1.7, 7, 4, 10); boatGeo.rotateX(Math.PI / 2);
  const boats = new THREE.InstancedMesh(boatGeo, std('#e8742a', 0.6), n * 2); let k = 0; const m = new THREE.Matrix4();
  const bz0 = deck + H * 0.17, span = 0.5 * L;
  for (const side of [-1, 1]) for (let i = 0; i < n; i++) { const x = 0.24 * L - span * i / (n - 1); m.makeTranslation(side * (deckHalfBreadth(s, x) - 0.2), bz0, -x); boats.setMatrixAt(k++, m); }
  boats.castShadow = true; g.add(boats);
  // pool deck
  g.add(box(B2 * 0.5, 0.3, 0.07 * L, 0, top + 0.2, 0.03 * L, std('#3e9fc0', 0.15)));
}

// ----------------------------------------------------------------------------- LNG carriers
function accommodation(s: Ship, g: THREE.Group) {
  const L = s.length_m, B = s.beam_m, deck = s.hull_deck_m, top = s.superstructure_top_m;
  const white = std('#eeeeea', 0.6);
  const f = s.superstructure_fwd_m, a = s.superstructure_aft_m, mid = (f + a) / 2, len = f - a;
  const tex = rowsTexture(Math.max(2, Math.round((top - deck - 4) / 3)), true, false); tex.repeat.set(1 / 6, 1);
  const house = new THREE.Mesh(new THREE.BoxGeometry(B * 0.62, top - deck - 4, len), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
  house.position.set(0, deck + (top - deck - 4) / 2, -mid); house.castShadow = true; house.receiveShadow = true; g.add(house);
  // bridge deck with wings out to the ship's side
  const glass = rowsTexture(1, true, true); glass.repeat.set(1 / 8, 1 / 4);
  const br = new THREE.Mesh(new THREE.BoxGeometry(B + 1.5, 4, len * 0.55), [white, white, white, white, new THREE.MeshStandardMaterial({ map: glass, roughness: 0.3 }), white]);
  br.position.set(0, top - 2, -(f - len * 0.3)); br.castShadow = true; g.add(br);
  g.add(box(1.2, 9, 1.2, 0, top + 4.5, mid, white), box(7, 0.5, 0.8, 0, top + 8, mid, std('#333')));
  // funnel aft of the house
  const fx = s.funnel_x_m;
  g.add(box(B * 0.22, s.funnel_top_m - deck - 3, 0.035 * L, 0, deck + (s.funnel_top_m - deck - 3) / 2, fx, std('#e9e7e0', 0.6)), box(B * 0.22 + 0.2, 3, 0.035 * L + 0.2, 0, s.funnel_top_m - 1.5, fx, std('#20262b', 0.7)));
  // free-fall lifeboat on the stern and a forward mast
  g.add(box(3.2, 3, 11, 0, deck + 6, -L / 2 + 6, std('#e8742a', 0.6)));
  g.add(box(0.8, 14, 0.8, 0, deck + 7, L / 2 - 0.05 * L, white));
}

function lngHull(s: Ship, g: THREE.Group) {
  const L = s.length_m, deck = s.hull_deck_m;
  g.add(hullMesh(s, [
    { z0: -s.draft_m, z1: 0.6, color: '#7a2a22', rows: 6 },
    { z0: 0.6, z1: deck, color: '#16324a', rows: 5 },
  ], null));
  g.add(extrude(planShape(s, 0.3, -L / 2 + 0.5, L / 2 - 1.5), deck - 0.4, deck, std('#7d4a3c', 0.9))); // red-oxide deck
}

function lngMoss(s: Ship, g: THREE.Group) {
  lngHull(s, g);
  const n = s.tanks ?? 5, f = s.tank_fwd_m ?? 0.37 * s.length_m, a = s.tank_aft_m ?? -0.3 * s.length_m, deck = s.hull_deck_m, top = s.tank_top_m ?? deck + 25;
  const pitch = (f - a) / n, r = Math.min(s.beam_m * 0.43, pitch * 0.485);
  const cover = std('#e8e6df', 0.5), skirt = std('#cfcdc6', 0.7), steel = std('#8a8f93', 0.6, 0.3);
  const dome = new THREE.SphereGeometry(r, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.62);
  for (let i = 0; i < n; i++) {
    const x = a + pitch * (i + 0.5);
    const d = new THREE.Mesh(dome, cover); d.position.set(0, top - r, -x); d.castShadow = true; d.receiveShadow = true; g.add(d);
    const sk = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.97, r * 0.97, Math.max(top - r - deck, 1) + r * 0.35, 40, 1, true), skirt);
    sk.position.set(0, deck + (Math.max(top - r - deck, 1) + r * 0.35) / 2, -x); sk.castShadow = true; g.add(sk);
    g.add(box(2.2, 2.5, 2.2, 0, top + 1.2, x, steel));                         // tank dome housing
  }
  // catwalk and cargo pipes over the tank tops; manifold amidships
  g.add(box(2.4, 0.8, f - a, 0, top + 0.5, (f + a) / 2, steel));
  g.add(box(s.beam_m * 0.96, 2.2, 9, 0, deck + 1.5, (f + a) / 2 + pitch / 2 - pitch * Math.floor(n / 2) + pitch * (n % 2 ? 0.5 : 0), steel));
  accommodation(s, g);
}

function lngMembrane(s: Ship, g: THREE.Group) {
  lngHull(s, g);
  const f = s.tank_fwd_m ?? 0.37 * s.length_m, a = s.tank_aft_m ?? -0.3 * s.length_m, deck = s.hull_deck_m, top = s.tank_top_m ?? deck + 9;
  const n = s.tanks ?? 4, B = s.beam_m;
  // trunk deck: a long raised box with sloped (chamfered) sides
  const h = top - deck, w0 = B * 0.46, w1 = B * 0.33;
  const sec = new THREE.Shape([new THREE.Vector2(-w0, 0), new THREE.Vector2(w0, 0), new THREE.Vector2(w1, h), new THREE.Vector2(-w1, h)]);
  const tg = new THREE.ExtrudeGeometry(sec, { depth: f - a, bevelEnabled: false }); tg.translate(0, deck, -f);
  const trunk = new THREE.Mesh(tg, std('#b9553f', 0.8)); trunk.castShadow = true; trunk.receiveShadow = true; g.add(trunk);
  const steel = std('#8a8f93', 0.6, 0.3), pale = std('#d9d6cc', 0.7);
  // cofferdam gaps between tanks, tank domes, pipe rack, manifold
  for (let i = 1; i < n; i++) g.add(box(2 * w1 + 0.4, 0.5, 2.5, 0, top + 0.1, a + (f - a) * i / n, std('#5d2e24', 0.9)));
  for (let i = 0; i < n; i++) { const x = a + (f - a) * (i + 0.5) / n; g.add(box(5, 3, 5, 0, top + 1.5, x - (f - a) / n * 0.3, pale), box(3, 4.5, 3, 0, top + 2.2, x + (f - a) / n * 0.3, pale)); }
  g.add(box(3.5, 1.6, f - a, -w1 * 0.45, top + 0.8, (f + a) / 2, steel));
  g.add(box(B * 0.98, 3, 12, 0, deck + 2, (f + a) / 2, steel));
  // forecastle
  g.add(extrude(planShape(s, 0.5, f + 0.02 * s.length_m, s.length_m / 2 - 2), deck, deck + 3, std('#16324a', 0.6)));
  accommodation(s, g);
}

// ----------------------------------------------------------------------------- harbour tug
export function buildTug(): THREE.Group {
  // ~30 × 11 m harbour tug (generic): pushes on the ship's side during berthing
  const g = new THREE.Group();
  const sh = new THREE.Shape(); sh.absellipse(0, 0, 5.5, 15, 0, Math.PI * 2);
  const hull = extrude(sh, -0.5, 3.2, std('#1b1f24', 0.7)); g.add(hull);
  g.add(extrude(sh, 3.2, 3.6, std('#8a3a2c', 0.9)));
  g.add(box(6, 4.5, 9, 0, 5.8, 3, std('#e9e7e0', 0.6)), box(4.2, 2.6, 5, 0, 9.3, 4, std('#e9e7e0', 0.6)), box(1.4, 4, 1.4, 0, 9, -3, std('#c9502e', 0.6)));
  const fender = new THREE.Mesh(new THREE.TorusGeometry(4.2, 1.0, 8, 16, Math.PI), std('#111', 0.95)); fender.rotation.x = -Math.PI / 2; fender.position.set(0, 3, -11.5); g.add(fender);
  return g;
}

// ----------------------------------------------------------------------------- entry
export function buildShip(d: ShotsData): THREE.Group {
  const s = d.ship; const g = new THREE.Group(); g.name = 'ship';
  if (s.type === 'lng_moss') lngMoss(s, g); else if (s.type === 'lng_membrane') lngMembrane(s, g); else cruise(s, g);
  // bulbous bow (below the waterline; visible from above in clear light)
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), std('#7a2a22', 0.8));
  bulb.scale.set(s.beam_m * 0.07, s.draft_m * 0.3, s.length_m * 0.03); bulb.position.set(0, -s.draft_m * 0.55, -(s.length_m / 2 - 0.004 * s.length_m)); g.add(bulb);
  return g;
}

export function disposeGroup(g: THREE.Object3D) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mt of mats) { const mm = mt as THREE.MeshStandardMaterial; mm.map?.dispose(); mm.dispose(); }
  });
}
