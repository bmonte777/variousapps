// Real geography of the Tagus at Lisbon, built from src/data/geo (see tools/fetch_geo.py and
// tools/build_geo.py): OpenStreetMap coastline and buildings, and terrain-tile elevation.
//
//  - Shoreline: a signed distance field on a 10 m grid, interpolated per pixel. The land surface is
//    cut exactly where the distance is zero, and a quay wall is extruded along the same contour, so
//    the water's edge is smooth and accurate to a few metres.
//  - Terrain: 20 m elevation, eased down to a flat 2 m quay level within 80 m of the water (the
//    elevation source is too coarse to resolve quay heights; 2 m matches the take-off pad).
//  - Buildings: every OSM building as a rotated box with the area of its real footprint, or its real
//    outline when it is large or irregular. Heights from OSM tags where present, else a default by
//    building type. Colours are generic.
import * as THREE from 'three';
import meta from '../data/geo/geo.json';
import { SDF, DEM, BLD } from '../data/geo/geo-bin';

export const QUAY_Z = 2.0;

async function gunzipB64(b64: string): Promise<Uint8Array> {
  const bin = atob(b64); const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const ds = new DecompressionStream('gzip');
  const buf = await new Response(new Blob([u8]).stream().pipeThrough(ds)).arrayBuffer();
  return new Uint8Array(buf);
}
function hash01(n: number) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

export class Geography {
  group = new THREE.Group();
  ready: Promise<void>;
  bridge = meta.bridge as { south: { x: number; y: number }; north: { x: number; y: number }; south_tower_m?: number } | null;
  stats = meta.buildings;
  sources = meta.sources as string[];
  private sdf: Uint8Array = new Uint8Array(0); private dem: Uint8Array = new Uint8Array(0);
  private X0 = meta.extent.x0; private X1 = meta.extent.x1; private Y0 = meta.extent.y0; private Y1 = meta.extent.y1;

  constructor(private low: boolean) {
    this.ready = Promise.all([gunzipB64(SDF), gunzipB64(DEM), gunzipB64(BLD)]).then(([sdf, dem, bld]) => {
      this.sdf = sdf; this.dem = dem;
      const density = this.buildings(bld);
      this.terrain(density);
      this.quayWalls();
    });
  }

  private sample(a: Uint8Array, w: number, h: number, step: number, x: number, y: number, centred: boolean) {
    // grid row 0 = north. SDF cells are centred (cell i covers i·step … (i+1)·step); DEM samples sit on the nodes.
    let fx = (x - this.X0) / step - (centred ? 0.5 : 0), fy = (this.Y1 - y) / step - (centred ? 0.5 : 0);
    fx = Math.min(Math.max(fx, 0), w - 1.001); fy = Math.min(Math.max(fy, 0), h - 1.001);
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, o = j * w + i;
    return (a[o] * (1 - u) + a[o + 1] * u) * (1 - v) + (a[o + w] * (1 - u) + a[o + w + 1] * u) * v;
  }
  /** Signed distance to the shoreline in metres: + on land, − over water (clamped to about ±63 m). */
  shoreDistance(x: number, y: number) { return (this.sample(this.sdf, meta.sdf.width, meta.sdf.height, meta.sdf.step, x, y, true) - 128) / 2; }
  /** Ground height above the water in metres (quay level near the shore and over water). */
  heightAt(x: number, y: number) {
    const sd = this.shoreDistance(x, y);
    if (sd <= 15) return QUAY_Z;
    const h = this.sample(this.dem, meta.dem.width, meta.dem.height, meta.dem.step, x, y, false);
    return THREE.MathUtils.lerp(QUAY_Z, Math.max(h, QUAY_Z), THREE.MathUtils.smoothstep(sd, 15, 80));
  }

  // ------------------------------------------------------------------ terrain
  private terrain(density: (x: number, y: number) => number) {
    const step = this.low ? 60 : 30;
    const nx = Math.floor((this.X1 - this.X0) / step), ny = Math.floor((this.Y1 - this.Y0) / step);
    const pos = new Float32Array((nx + 1) * (ny + 1) * 3), col = new Float32Array((nx + 1) * (ny + 1) * 3);
    const land = new Uint8Array((nx + 1) * (ny + 1));
    const paved = new THREE.Color('#b3ab9c'), quay = new THREE.Color('#9c978b'), green = new THREE.Color('#5f6f47'), dry = new THREE.Color('#9a8f6c'), c = new THREE.Color();
    let k = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k++) {
      const x = this.X0 + i * step, y = this.Y0 + j * step, sd = this.shoreDistance(x, y), h = this.heightAt(x, y);
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = -y;
      land[k] = sd > -45 ? 1 : 0;
      const n = hash01(k), urb = Math.min(density(x, y), 1);
      c.copy(green).lerp(dry, 0.25 + 0.5 * n).lerp(paved, urb);
      if (sd < 30) c.lerp(quay, 1 - Math.max(sd, 0) / 30);
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
    }
    const idx: number[] = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1;
      if (!(land[a] || land[b] || land[d] || land[e])) continue;        // open water: no surface needed
      idx.push(a, b, d, b, e, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    // shoreline distance as a texture; the fragment shader discards the land surface over water
    const tex = new THREE.DataTexture(this.sdf, meta.sdf.width, meta.sdf.height, THREE.RedFormat, THREE.UnsignedByteType);
    tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.unpackAlignment = 1; tex.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    const uni = { uSdf: { value: tex }, uOrg: { value: new THREE.Vector2(this.X0, -this.Y1) }, uInv: { value: new THREE.Vector2(1 / (this.X1 - this.X0), 1 / (this.Y1 - this.Y0)) } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGeoUv; uniform vec2 uOrg, uInv;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGeoUv = ((modelMatrix * vec4(transformed, 1.0)).xz - uOrg) * uInv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGeoUv; uniform sampler2D uSdf;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (texture2D(uSdf, vGeoUv).r < 0.50196) discard;');
    };
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = 'terrain';
    this.group.add(mesh);
  }

  // ------------------------------------------------------------------ quay walls along the shoreline
  private quayWalls() {
    const w = meta.sdf.width, h = meta.sdf.height, st = meta.sdf.step, a = this.sdf, iso = 128;
    const v: number[] = [];
    const X = (i: number) => this.X0 + (i + 0.5) * st, Y = (j: number) => this.Y1 - (j + 0.5) * st;
    const seg = (x1: number, y1: number, x2: number, y2: number) => {
      v.push(x1, -4, -y1, x2, -4, -y2, x1, QUAY_Z, -y1, x1, QUAY_Z, -y1, x2, -4, -y2, x2, QUAY_Z, -y2);
    };
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
      const p00 = a[j * w + i], p10 = a[j * w + i + 1], p01 = a[(j + 1) * w + i], p11 = a[(j + 1) * w + i + 1];
      const code = (p00 >= iso ? 1 : 0) | (p10 >= iso ? 2 : 0) | (p11 >= iso ? 4 : 0) | (p01 >= iso ? 8 : 0);
      if (code === 0 || code === 15) continue;
      const t = (p: number, q: number) => (iso - p) / (q - p || 1);
      const top = [X(i) + t(p00, p10) * st, Y(j)], right = [X(i + 1), Y(j) - t(p10, p11) * st], bot = [X(i) + t(p01, p11) * st, Y(j + 1)], left = [X(i), Y(j) - t(p00, p01) * st];
      const E = (p: number[], q: number[]) => seg(p[0], p[1], q[0], q[1]);
      switch (code) {
        case 1: case 14: E(left, top); break; case 2: case 13: E(top, right); break; case 3: case 12: E(left, right); break;
        case 4: case 11: E(right, bot); break; case 6: case 9: E(top, bot); break; case 7: case 8: E(left, bot); break;
        case 5: E(left, top); E(right, bot); break; case 10: E(top, right); E(left, bot); break;
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#8b877c', roughness: 0.9, side: THREE.DoubleSide }));
    m.receiveShadow = true; m.name = 'quay';
    this.group.add(m);
  }

  // ------------------------------------------------------------------ buildings
  private buildings(b: Uint8Array) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const nBox = dv.getUint32(0, true), nPoly = dv.getUint32(4, true);
    const maxDist = this.low ? 45 : 255;                              // low detail: only within 900 m of the water
    // density grid for terrain colour
    const cs = 80, gw = Math.ceil((this.X1 - this.X0) / cs), gh = Math.ceil((this.Y1 - this.Y0) / cs), dens = new Float32Array(gw * gh);
    const walls = ['#ece6d8', '#f2ead0', '#e9d9a6', '#e6cdbb', '#dcd7cf', '#f4f1ea', '#d6bea0', '#e8c2aa', '#cfd9dd', '#e3b8a8'].map((c) => new THREE.Color(c));
    const roofTint = new THREE.Color(0.80, 0.50, 0.38);              // multiplies the wall colour → terracotta tones
    const flatTint = new THREE.Color(0.62, 0.62, 0.62);

    // unit box with its base at y = 0; the top face carries the roof tint as a vertex colour
    const bg = new THREE.BoxGeometry(1, 1, 1); bg.translate(0, 0.5, 0);
    const bc = new Float32Array(bg.attributes.position.count * 3); const bn = bg.attributes.normal;
    for (let i = 0; i < bn.count; i++) { const top = bn.getY(i) > 0.5; bc[i * 3] = top ? roofTint.r : 1; bc[i * 3 + 1] = top ? roofTint.g : 1; bc[i * 3 + 2] = top ? roofTint.b : 1; }
    bg.setAttribute('color', new THREE.BufferAttribute(bc, 3));
    let count = 0; let o = 8;
    for (let i = 0; i < nBox; i++, o += 10) if (b[o + 8] <= maxDist) count++;
    const inst = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }), count);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
    o = 8; let n = 0;
    for (let i = 0; i < nBox; i++, o += 10) {
      const x = dv.getInt16(o, true) / 2, y = dv.getInt16(o + 2, true) / 2, hl = b[o + 4] / 2, hw = b[o + 5] / 2, ang = b[o + 6] / 256 * Math.PI, hgt = b[o + 7] / 2, dist = b[o + 8], seed = b[o + 9];
      const gx = Math.floor((x - this.X0) / cs), gy = Math.floor((y - this.Y0) / cs);
      if (gx >= 0 && gy >= 0 && gx < gw && gy < gh) dens[gy * gw + gx] += (4 * hl * hw) / (cs * cs);
      if (dist > maxDist) continue;
      const base = this.heightAt(x, y) - 2.5;
      q.setFromAxisAngle(up, ang);
      M.compose(p.set(x, base, -y), q, s.set(hl * 2, hgt + 2.5, hw * 2));
      inst.setMatrixAt(n, M); inst.setColorAt(n, walls[seed % walls.length]); n++;
    }
    inst.name = 'buildings'; inst.receiveShadow = true;
    this.group.add(inst);

    // large or irregular buildings keep their real outline
    const P: number[] = [], C: number[] = [], I: number[] = [];
    for (let k = 0; k < nPoly; k++) {
      const np = b[o], hgt = b[o + 1] / 2, dist = b[o + 2], seed = b[o + 3]; o += 4;
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i < np; i++, o += 4) pts.push(new THREE.Vector2(dv.getInt16(o, true) / 2, dv.getInt16(o + 2, true) / 2));
      if (dist > maxDist && hgt < 25) continue;
      let cx = 0, cy = 0; for (const pt of pts) { cx += pt.x; cy += pt.y; } cx /= np; cy /= np;
      const base = this.heightAt(cx, cy) - 2.5, top = base + 2.5 + hgt;
      const wc = walls[seed % walls.length], rc = wc.clone().multiply(seed % 3 ? roofTint : flatTint);
      if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse();
      const v0 = P.length / 3;
      for (const pt of pts) { P.push(pt.x, top, -pt.y); C.push(rc.r, rc.g, rc.b); }
      for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) I.push(v0 + t[0], v0 + t[1], v0 + t[2]);
      for (let i = 0; i < np; i++) {
        const a = pts[i], c = pts[(i + 1) % np], w0 = P.length / 3;
        P.push(a.x, base, -a.y, c.x, base, -c.y, c.x, top, -c.y, a.x, top, -a.y);
        for (let r = 0; r < 4; r++) C.push(wc.r, wc.g, wc.b);
        I.push(w0, w0 + 1, w0 + 2, w0, w0 + 2, w0 + 3);
      }
    }
    if (I.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      g.setIndex(I); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })); m.name = 'large-buildings'; m.receiveShadow = true;
      this.group.add(m);
    }
    return (x: number, y: number) => {
      const gx = Math.floor((x - this.X0) / cs), gy = Math.floor((y - this.Y0) / cs);
      if (gx < 1 || gy < 1 || gx >= gw - 1 || gy >= gh - 1) return 0;
      let sum = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += dens[(gy + dy) * gw + gx + dx];
      return (sum / 9) * 3.2;                                           // ≈ 1 where a third of the ground is built on
    };
  }
}
