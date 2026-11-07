// The edit document saved next to each capture (<id>.json). Edits never touch the original
// pixels: rotation/flip, the crop and every mark are re-applied when the picture is shown or exported.
//
// Coordinates are in "oriented" space: the original image after flip, then rotation.

export type Kind = 'pen' | 'highlight' | 'line' | 'arrow' | 'rect' | 'ellipse' | 'text' | 'step' | 'blur' | 'pixelate' | 'spotlight';

export interface Ann {
  id: string;
  kind: Kind;
  color: string;
  width: number;
  fill: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  pts?: number[];
  text?: string;
  size?: number;
  n?: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Doc {
  v: 1;
  rot: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  crop: Rect | null;
  anns: Ann[];
}

export const EFFECTS: Kind[] = ['blur', 'pixelate'];
export const BOXES: Kind[] = ['rect', 'ellipse', 'blur', 'pixelate', 'spotlight'];
export const TWO_POINT: Kind[] = ['line', 'arrow', 'rect', 'ellipse', 'blur', 'pixelate', 'spotlight'];

export function emptyDoc(): Doc {
  return { v: 1, rot: 0, flipH: false, flipV: false, crop: null, anns: [] };
}

export function isEmpty(d: Doc): boolean {
  return d.rot === 0 && !d.flipH && !d.flipV && !d.crop && d.anns.length === 0;
}

export function parseDoc(text: string | null): Doc {
  if (!text) return emptyDoc();
  try {
    const d = JSON.parse(text);
    if (d && d.v === 1 && Array.isArray(d.anns)) return { ...emptyDoc(), ...d };
  } catch {
    /* fall through */
  }
  return emptyDoc();
}

let seq = 0;
export function newId(): string {
  seq = (seq + 1) % 1e6;
  return `${Date.now().toString(36)}${seq.toString(36)}`;
}

/** Size of the oriented image. */
export function orientedSize(w: number, h: number, rot: number): [number, number] {
  return rot % 180 === 0 ? [w, h] : [h, w];
}

export function normRect(x1: number, y1: number, x2: number, y2: number): Rect {
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
}

function mapAnn(a: Ann, f: (x: number, y: number) => [number, number]): Ann {
  const [x1, y1] = f(a.x1, a.y1);
  const [x2, y2] = f(a.x2, a.y2);
  const out: Ann = { ...a, x1, y1, x2, y2 };
  if (a.pts) {
    const pts: number[] = [];
    for (let i = 0; i < a.pts.length; i += 2) {
      const [x, y] = f(a.pts[i], a.pts[i + 1]);
      pts.push(x, y);
    }
    out.pts = pts;
  }
  return out;
}

function mapRect(r: Rect | null, f: (x: number, y: number) => [number, number]): Rect | null {
  if (!r) return null;
  const [ax, ay] = f(r.x, r.y);
  const [bx, by] = f(r.x + r.w, r.y + r.h);
  return normRect(ax, ay, bx, by);
}

/**
 * Turns the picture a quarter turn (dir 1 = clockwise) and moves every mark and the crop with it.
 * W,H are the current oriented size. Text and step markers stay upright (only their anchor moves).
 */
export function rotateDoc(d: Doc, W: number, H: number, dir: 1 | -1): Doc {
  const f = dir === 1 ? (x: number, y: number): [number, number] => [H - y, x] : (x: number, y: number): [number, number] => [y, W - x];
  const rot = (((d.rot + dir * 90) % 360) + 360) % 360 as Doc['rot'];
  const anns = d.anns.map((a) => {
    const m = mapAnn(a, f);
    if (a.kind === 'text' || a.kind === 'step') {
      // keep the anchor as the top-left / centre of an upright label
      const [x, y] = f(a.x1, a.y1);
      m.x1 = x;
      m.y1 = y;
      m.x2 = x;
      m.y2 = y;
    }
    return m;
  });
  return { ...d, rot, anns, crop: mapRect(d.crop, f) };
}

/** Mirrors the picture left-right (axis 'h') or top-bottom ('v') as it is seen now. */
export function flipDoc(d: Doc, W: number, H: number, axis: 'h' | 'v'): Doc {
  const f = axis === 'h' ? (x: number, y: number): [number, number] => [W - x, y] : (x: number, y: number): [number, number] => [x, H - y];
  // A flip seen after a quarter turn is the other flip before it.
  const sideways = d.rot % 180 !== 0;
  const toggleH = (axis === 'h') !== sideways;
  const anns = d.anns.map((a) => {
    if (a.kind === 'text' || a.kind === 'step') {
      const [x, y] = f(a.x1, a.y1);
      return { ...a, x1: x, y1: y, x2: x, y2: y };
    }
    return mapAnn(a, f);
  });
  return {
    ...d,
    flipH: toggleH ? !d.flipH : d.flipH,
    flipV: toggleH ? d.flipV : !d.flipV,
    anns,
    crop: mapRect(d.crop, f),
  };
}

/** The visible area: the crop, or the whole oriented picture. */
export function viewRect(d: Doc, W: number, H: number): Rect {
  return d.crop ? clampRect(d.crop, W, H) : { x: 0, y: 0, w: W, h: H };
}

export function clampRect(r: Rect, W: number, H: number): Rect {
  const x = Math.max(0, Math.min(W - 1, r.x));
  const y = Math.max(0, Math.min(H - 1, r.y));
  return { x, y, w: Math.max(1, Math.min(W - x, r.w)), h: Math.max(1, Math.min(H - y, r.h)) };
}

export function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** Default stroke for a picture of this size: about 4 px on a 1600 px wide screenshot. */
export function defaultWidth(W: number, H: number): number {
  return Math.max(2, Math.round(Math.max(W, H) / 400));
}

export function defaultTextSize(W: number, H: number): number {
  return Math.max(14, Math.round(Math.max(W, H) / 48));
}
