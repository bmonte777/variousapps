// Original line-figure illustrations, drawn from joint angles (forward kinematics) so every
// exercise uses the same proportions and line style. A figure is 2–3 poses; the animated SVG
// moves smoothly between them with SMIL, the static SVG shows one pose.

import type { Figure, JointRef, Pose, Prop } from './models.ts';

const TORSO = 32;
const NECK = 3;
const HEAD_R = 7;
const THIGH = 24;
const SHIN = 24;
const UPPER = 17;
const FORE = 16;
const GROUND = 112;
const VB = 120;

type P = [number, number];

interface Joints {
  hip: P;
  neck: P;
  shoulder: P;
  head: P;
  hipL: P;
  hipR: P;
  shL: P;
  shR: P;
  kneeL: P;
  kneeR: P;
  footL: P;
  footR: P;
  elbowL: P;
  elbowR: P;
  handL: P;
  handR: P;
  foreDirL: P;
  foreDirR: P;
}

const rad = (d: number) => (d * Math.PI) / 180;
const down = (p: P, a: number, len: number): P => [p[0] + len * Math.sin(rad(a)), p[1] + len * Math.cos(rad(a))];
const up = (p: P, a: number, len: number): P => [p[0] + len * Math.sin(rad(a)), p[1] - len * Math.cos(rad(a))];
const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

function solve(pose: Pose, front: boolean): Joints {
  const m = front ? -1 : 1; // front view: the left limbs mirror to the left of the picture
  const hip: P = [0, 0];
  const neck = up(hip, pose.torso, TORSO);
  const shoulder = up(hip, pose.torso, TORSO - 3);
  const head = up(neck, pose.torso + (pose.head || 0), NECK + HEAD_R);
  const thighR = pose.thighR ?? pose.thighL;
  const shinR = pose.shinR ?? pose.shinL;
  const armR = pose.armR ?? pose.armL;
  const foreR = pose.foreR ?? pose.foreL;
  // In front view the hips and shoulders have width; in profile they overlap.
  const perp: P = [Math.cos(rad(pose.torso)), Math.sin(rad(pose.torso))];
  const hw = front ? 5 : 0;
  const sw = front ? 8 : 0;
  const hipL: P = [hip[0] - perp[0] * hw, hip[1] - perp[1] * hw];
  const hipR: P = [hip[0] + perp[0] * hw, hip[1] + perp[1] * hw];
  const shL: P = [shoulder[0] - perp[0] * sw, shoulder[1] - perp[1] * sw];
  const shR: P = [shoulder[0] + perp[0] * sw, shoulder[1] + perp[1] * sw];
  const kneeL = down(hipL, m * pose.thighL, THIGH);
  const footL = down(kneeL, m * pose.shinL, SHIN);
  const kneeR = down(hipR, thighR, THIGH);
  const footR = down(kneeR, shinR, SHIN);
  const elbowL = down(shL, m * pose.armL, UPPER);
  const handL = down(elbowL, m * pose.foreL, FORE);
  const elbowR = down(shR, armR, UPPER);
  const handR = down(elbowR, foreR, FORE);
  const fd = (a: number): P => [Math.sin(rad(a)), Math.cos(rad(a))];
  return { hip, neck, shoulder, head, hipL, hipR, shL, shR, kneeL, kneeR, footL, footR, elbowL, elbowR, handL, handR, foreDirL: fd(m * pose.foreL), foreDirR: fd(foreR) };
}

function shift(j: Joints, dx: number, dy: number): Joints {
  const out = {} as Joints;
  for (const [k, v] of Object.entries(j) as [keyof Joints, P][]) out[k] = k.startsWith('foreDir') ? v : [v[0] + dx, v[1] + dy];
  return out;
}

function lowest(j: Joints): number {
  return Math.max(j.footL[1], j.footR[1], j.kneeL[1], j.kneeR[1], j.handL[1], j.handR[1], j.hip[1] + 2, j.elbowL[1], j.elbowR[1], j.head[1] + HEAD_R);
}

function ref(j: Joints, r: JointRef): P {
  switch (r) {
    case 'hands':
      return mid(j.handL, j.handR);
    case 'feet':
      return mid(j.footL, j.footR);
    default:
      return j[r];
  }
}

const ANCHORS: Record<string, P> = {
  anchorLow: [114, 100],
  anchorMid: [114, 66],
  anchorHigh: [114, 22],
  anchorBackMid: [6, 66],
  anchorBackHigh: [6, 22],
};

type Prim = { tag: 'line' | 'circle' | 'path'; cls: string; a: Record<string, number | string> };

const r1 = (n: number) => Math.round(n * 10) / 10;
const L = (cls: string, p: P, q: P): Prim => ({ tag: 'line', cls, a: { x1: r1(p[0]), y1: r1(p[1]), x2: r1(q[0]), y2: r1(q[1]) } });
const C = (cls: string, p: P, r: number): Prim => ({ tag: 'circle', cls, a: { cx: r1(p[0]), cy: r1(p[1]), r } });
const D = (cls: string, d: string): Prim => ({ tag: 'path', cls, a: { d } });
const pt = (p: P) => `${r1(p[0])} ${r1(p[1])}`;

function propPrims(j: Joints, prop: Prop, frame: number): Prim[] {
  switch (prop.type) {
    case 'kb': {
      const hands: [P, P][] = prop.at === 'both' ? [[mid(j.handL, j.handR), [(j.foreDirL[0] + j.foreDirR[0]) / 2, (j.foreDirL[1] + j.foreDirR[1]) / 2]]] : prop.at === 'L' ? [[j.handL, j.foreDirL]] : [[j.handR, j.foreDirR]];
      const out: Prim[] = [];
      for (const [h, dir] of hands) {
        const s = prop.size ?? 5.5;
        const n = Math.hypot(dir[0], dir[1]) || 1;
        const c: P = [h[0] + (dir[0] / n) * (s + 1.5), h[1] + (dir[1] / n) * (s + 1.5)];
        out.push(C('prop fill', c, s));
        out.push(L('prop', h, c));
      }
      return out;
    }
    case 'kbFloor': {
      const c: P = [j.hip[0] + prop.dx, GROUND - 5.5];
      return [C('prop fill', c, 5.5), D('prop', `M ${pt([c[0] - 3.5, c[1] - 4])} Q ${pt([c[0], c[1] - 11])} ${pt([c[0] + 3.5, c[1] - 4])}`)];
    }
    case 'db': {
      const list: [P, P][] = prop.at === 'both' ? [[j.handL, j.foreDirL], [j.handR, j.foreDirR]] : prop.at === 'L' ? [[j.handL, j.foreDirL]] : [[j.handR, j.foreDirR]];
      const out: Prim[] = [];
      for (const [h, dir] of list) {
        // the bar lies across the hand; in profile it points at the viewer, so draw it short
        const px: P = [-dir[1], dir[0]];
        const a: P = [h[0] + px[0] * 5, h[1] + px[1] * 5];
        const b: P = [h[0] - px[0] * 5, h[1] - px[1] * 5];
        out.push(L('prop', a, b), C('prop fill', a, 2.6), C('prop fill', b, 2.6));
      }
      return out;
    }
    case 'band': {
      const a = ref(j, prop.from);
      const b = typeof prop.to === 'string' && prop.to in ANCHORS ? ANCHORS[prop.to] : ref(j, prop.to as JointRef);
      return [L('prop band', a, b)];
    }
    case 'trx': {
      const anchor: P = prop.anchor === 'front' ? [104, 2] : [16, 2];
      const end = prop.hands === 'feet' ? mid(j.footL, j.footR) : prop.hands === 'L' ? j.handL : mid(j.handL, j.handR);
      // straps join a short way above the handles
      const v: P = [end[0] - anchor[0], end[1] - anchor[1]];
      const split: P = [anchor[0] + v[0] * 0.82, anchor[1] + v[1] * 0.82];
      return [L('prop', anchor, split), L('prop', split, end), C('prop fill', anchor, 2)];
    }
    case 'rope': {
      const ph = prop.phases[frame % prop.phases.length];
      const a = j.handL;
      const b = j.handR;
      if (ph === 'side') {
        const h = mid(a, b);
        return [D('prop rope', `M ${pt(h)} C ${pt([h[0] + 34, h[1] + 30])} ${pt([h[0] + 34, h[1] - 26])} ${pt([h[0] + 2, h[1] + 1])}`)];
      }
      const y = ph === 'under' ? GROUND + 18 : -24;
      return [D('prop rope', `M ${pt(a)} C ${pt([a[0] - 6, y])} ${pt([b[0] + 6, y])} ${pt(b)}`)];
    }
  }
}

function bodyPrims(j: Joints, front: boolean): Prim[] {
  const far = front ? 'body' : 'body far';
  return [
    L(far, j.hipR, j.kneeR),
    L(far, j.kneeR, j.footR),
    L(far, j.shR, j.elbowR),
    L(far, j.elbowR, j.handR),
    ...(front ? [L('body', j.hipL, j.hipR), L('body', j.shL, j.shR)] : []),
    L('body', j.hip, j.neck),
    C('body head', j.head, HEAD_R),
    L('body', j.hipL, j.kneeL),
    L('body', j.kneeL, j.footL),
    L('body', j.shL, j.elbowL),
    L('body', j.elbowL, j.handL),
  ];
}

/** Every frame as primitives, placed on the ground and centred as a group. */
function framesPrims(fig: Figure): Prim[][] {
  const front = !!fig.front;
  const solved = fig.frames.map((p) => solve(p, front));
  // ground each frame, then centre the union horizontally
  const grounded = solved.map((j, i) => shift(j, 0, GROUND - 1.5 - lowest(j) - (fig.frames[i].lift || 0)));
  let minX = Infinity;
  let maxX = -Infinity;
  for (const j of grounded)
    for (const [k, v] of Object.entries(j) as [string, P][]) {
      if (k.startsWith('foreDir')) continue;
      minX = Math.min(minX, v[0] - (k === 'head' ? HEAD_R : 0));
      maxX = Math.max(maxX, v[0] + (k === 'head' ? HEAD_R : 0));
    }
  const hasAnchorRight = (fig.props || []).some((p) => (p.type === 'band' && /^anchor(Low|Mid|High)$/.test(String(p.to))) || (p.type === 'trx' && p.anchor === 'front'));
  const hasAnchorLeft = (fig.props || []).some((p) => (p.type === 'band' && /^anchorBack/.test(String(p.to))) || (p.type === 'trx' && p.anchor === 'back'));
  let target = VB / 2;
  if (hasAnchorRight) target = 50;
  if (hasAnchorLeft) target = 70;
  const dx = target - (minX + maxX) / 2;
  return grounded.map((j0, i) => {
    const j = shift(j0, dx, 0);
    const props = (fig.props || []).flatMap((p) => propPrims(j, p, i));
    const behind = props.filter((p) => p.cls.includes('band') || p.cls.includes('rope'));
    const front2 = props.filter((p) => !behind.includes(p));
    return [...behind, ...bodyPrims(j, front), ...front2];
  });
}

const STYLE =
  '.kf-body{stroke:currentColor;stroke-width:3.4;stroke-linecap:round;fill:none}' +
  '.kf-far{opacity:.42}' +
  '.kf-head{fill:none}' +
  '.kf-prop{stroke:var(--fig-prop,currentColor);stroke-width:2.6;stroke-linecap:round;fill:none}' +
  '.kf-prop.kf-fill{fill:var(--fig-prop-fill,transparent)}' +
  '.kf-band{stroke-width:2.2;stroke-dasharray:4 2.5}' +
  '.kf-rope{stroke-width:1.8}' +
  '.kf-ground{stroke:currentColor;stroke-opacity:.22;stroke-width:2}';

const kc = (cls: string) => cls.split(' ').map((c) => 'kf-' + c).join(' ');

function attrs(a: Record<string, number | string>) {
  return Object.entries(a)
    .map(([k, v]) => `${k}="${v}"`)
    .join(' ');
}

export interface FigureOpts {
  animate?: boolean;
  frame?: number;
  label?: string;
  ground?: boolean;
  fit?: boolean; // crop to the figure (thumbnails and the player), square
}

function bounds(frames: Prim[][]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const take = (x: number, y: number, r = 0) => {
    x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r);
  };
  for (const f of frames)
    for (const p of f) {
      if (p.tag === 'line') { take(+p.a.x1, +p.a.y1); take(+p.a.x2, +p.a.y2); }
      else if (p.tag === 'circle') take(+p.a.cx, +p.a.cy, +p.a.r);
      else {
        const n = String(p.a.d).match(/-?[\d.]+/g)?.map(Number) || [];
        for (let i = 0; i + 1 < n.length; i += 2) take(Math.max(0, Math.min(VB, n[i])), Math.max(-10, Math.min(GROUND + 4, n[i + 1])));
      }
    }
  y1 = Math.max(y1, GROUND);
  return [x0, y0, x1, y1];
}

/** SVG markup for an exercise figure. */
export function figureSvg(fig: Figure, opts: FigureOpts = {}): string {
  const frames = framesPrims(fig);
  const label = (opts.label || 'Exercise illustration').replace(/[<>&"]/g, '');
  let vb = `0 0 ${VB} ${VB}`;
  let gx0 = 6, gx1 = VB - 6;
  if (opts.fit) {
    const [x0, y0, x1, y1] = bounds(frames);
    const size = Math.max(x1 - x0, y1 - y0) + 10;
    const cx = (x0 + x1) / 2;
    const top = Math.min(y0 - 5, y1 + 3 - size);
    vb = `${r1(cx - size / 2)} ${r1(top)} ${r1(size)} ${r1(size)}`;
    gx0 = cx - size / 2 + 3;
    gx1 = cx + size / 2 - 3;
  }
  const head = `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label}" class="kf"><style>${STYLE}</style>`;
  const ground = opts.ground === false ? '' : `<line class="kf-ground" x1="${r1(gx0)}" y1="${GROUND}" x2="${r1(gx1)}" y2="${GROUND}"/>`;
  const animate = opts.animate && frames.length > 1;
  if (!animate) {
    const f = frames[Math.min(opts.frame ?? 0, frames.length - 1)];
    return head + ground + f.map((p) => `<${p.tag} class="${kc(p.cls)}" ${attrs(p.a)}/>`).join('') + '</svg>';
  }
  const n = frames.length;
  const dur = fig.ms ?? (n === 2 ? 1800 : 2400);
  // hold each pose briefly, then ease to the next
  const times: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t0 = i / n;
    times.push(t0);
    idx.push(i % n);
    if (i < n) {
      times.push(t0 + 0.28 / n);
      idx.push(i % n);
    }
  }
  const keyTimes = times.map((t) => r1(t * 1000) / 1000).join(';');
  const splines = times
    .slice(1)
    .map((_, k) => (k % 2 === 0 ? '0 0 1 1' : '0.45 0 0.55 1'))
    .join(';');
  const body = frames[0]
    .map((p, k) => {
      const anims = Object.keys(p.a)
        .filter((key) => frames.some((f) => f[k] && f[k].a[key] !== p.a[key]))
        .map((key) => `<animate attributeName="${key}" dur="${dur}ms" repeatCount="indefinite" calcMode="spline" keyTimes="${keyTimes}" keySplines="${splines}" values="${idx.map((i) => frames[i][k]?.a[key] ?? p.a[key]).join(';')}"/>`)
        .join('');
      return anims ? `<${p.tag} class="${kc(p.cls)}" ${attrs(p.a)}>${anims}</${p.tag}>` : `<${p.tag} class="${kc(p.cls)}" ${attrs(p.a)}/>`;
    })
    .join('');
  return head + ground + body + '</svg>';
}

/** Checks a figure renders with the same structure in every frame (needed for animation). */
export function figureProblems(fig: Figure): string | null {
  if (!fig.frames.length) return 'no frames';
  if (fig.frames.length > 3) return 'more than 3 frames';
  const frames = framesPrims(fig);
  const shape = (f: Prim[]) => f.map((p) => p.tag + ':' + p.cls + ':' + (p.tag === 'path' ? String(p.a.d).replace(/[-\d. ]+/g, '#') : '')).join('|');
  const s0 = shape(frames[0]);
  for (const f of frames) if (shape(f) !== s0) return 'frames differ in structure';
  for (const f of frames)
    for (const p of f)
      for (const v of Object.values(p.a)) if (typeof v === 'number' && !Number.isFinite(v)) return 'non-finite coordinate';
  return null;
}
