// Drawing: the oriented base picture, the blur / pixelate effects and every mark.

import { EFFECTS, normRect, orientedSize, viewRect, type Ann, type Doc, type Rect } from './doc';

export const TEXT_FONT = "'Manrope Variable', 'Segoe UI', system-ui, sans-serif";

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** The original picture with the doc's flip and rotation applied. */
export function orientedBase(img: CanvasImageSource & { width: number; height: number }, d: Doc): HTMLCanvasElement {
  const [W, H] = orientedSize(img.width, img.height, d.rot);
  const c = makeCanvas(W, H);
  const g = c.getContext('2d')!;
  g.translate(W / 2, H / 2);
  g.rotate((d.rot * Math.PI) / 180);
  g.scale(d.flipH ? -1 : 1, d.flipV ? -1 : 1);
  g.drawImage(img, -img.width / 2, -img.height / 2);
  return c;
}

const filterSupported = (() => {
  try {
    const g = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D & { filter?: string };
    return typeof g.filter === 'string';
  } catch {
    return false;
  }
})();

/** Applies blur and pixelate areas onto a copy of the base. */
export function applyEffects(base: HTMLCanvasElement, anns: Ann[]): HTMLCanvasElement {
  const fx = anns.filter((a) => EFFECTS.includes(a.kind));
  if (!fx.length) return base;
  const out = makeCanvas(base.width, base.height);
  const g = out.getContext('2d')!;
  g.drawImage(base, 0, 0);
  for (const a of fx) {
    const r = normRect(a.x1, a.y1, a.x2, a.y2);
    if (r.w < 2 || r.h < 2) continue;
    if (a.kind === 'pixelate') pixelate(g, out, r, Math.max(4, Math.round(a.width * 3)));
    else blur(g, out, r, Math.max(3, a.width * 2.5));
  }
  return out;
}

function pixelate(g: CanvasRenderingContext2D, src: HTMLCanvasElement, r: Rect, block: number) {
  const sw = Math.max(1, Math.round(r.w / block));
  const sh = Math.max(1, Math.round(r.h / block));
  const t = makeCanvas(sw, sh);
  const tg = t.getContext('2d')!;
  tg.imageSmoothingEnabled = true;
  tg.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, sw, sh);
  g.save();
  g.imageSmoothingEnabled = false;
  g.drawImage(t, 0, 0, sw, sh, r.x, r.y, r.w, r.h);
  g.restore();
}

function blur(g: CanvasRenderingContext2D, src: HTMLCanvasElement, r: Rect, radius: number) {
  // Take a margin around the area so the edges blur into real pixels, not transparency.
  const m = Math.ceil(radius * 2);
  const sx = Math.max(0, Math.floor(r.x - m));
  const sy = Math.max(0, Math.floor(r.y - m));
  const ex = Math.min(src.width, Math.ceil(r.x + r.w + m));
  const ey = Math.min(src.height, Math.ceil(r.y + r.h + m));
  const t = makeCanvas(ex - sx, ey - sy);
  const tg = t.getContext('2d')! as CanvasRenderingContext2D & { filter: string };
  if (filterSupported) {
    tg.filter = `blur(${radius}px)`;
    tg.drawImage(src, sx, sy, t.width, t.height, 0, 0, t.width, t.height);
    // a second, lighter pass hides any text completely
    const t2 = makeCanvas(t.width, t.height);
    const g2 = t2.getContext('2d')! as CanvasRenderingContext2D & { filter: string };
    g2.filter = `blur(${radius * 0.6}px)`;
    g2.drawImage(t, 0, 0);
    tg.filter = 'none';
    tg.clearRect(0, 0, t.width, t.height);
    tg.drawImage(t2, 0, 0);
  } else {
    const k = Math.max(2, radius / 2);
    const s = makeCanvas(t.width / k, t.height / k);
    s.getContext('2d')!.drawImage(src, sx, sy, t.width, t.height, 0, 0, s.width, s.height);
    tg.imageSmoothingEnabled = true;
    tg.drawImage(s, 0, 0, t.width, t.height);
  }
  g.save();
  g.beginPath();
  g.rect(r.x, r.y, r.w, r.h);
  g.clip();
  g.drawImage(t, sx, sy);
  g.restore();
}

// ---------------------------------------------------------------- marks
function smoothPath(g: CanvasRenderingContext2D, pts: number[]) {
  g.beginPath();
  if (pts.length < 4) {
    g.moveTo(pts[0], pts[1]);
    g.lineTo(pts[0] + 0.01, pts[1]);
    return;
  }
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length - 2; i += 2) {
    const mx = (pts[i] + pts[i + 2]) / 2;
    const my = (pts[i + 1] + pts[i + 3]) / 2;
    g.quadraticCurveTo(pts[i], pts[i + 1], mx, my);
  }
  g.lineTo(pts[pts.length - 2], pts[pts.length - 1]);
}

export function contrastInk(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#ffffff';
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const gg = (n >> 8) & 255;
  const b = n & 255;
  const lum = (0.2126 * r + 0.7152 * gg + 0.0722 * b) / 255;
  return lum > 0.6 ? '#141414' : '#ffffff';
}

function withAlpha(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function textLines(a: Ann): string[] {
  return (a.text || '').split('\n');
}

let measureCtx: CanvasRenderingContext2D | null = null;
/** Box of a text mark: x1,y1 is its top-left corner. */
export function textBox(a: Ann): Rect {
  measureCtx ||= makeCanvas(4, 4).getContext('2d')!;
  const size = a.size || 24;
  measureCtx.font = `700 ${size}px ${TEXT_FONT}`;
  const lines = textLines(a);
  const w = Math.max(size * 0.6, ...lines.map((l) => measureCtx!.measureText(l || ' ').width));
  const pad = a.fill ? size * 0.35 : 0;
  return { x: a.x1 - pad, y: a.y1 - pad, w: w + pad * 2, h: lines.length * size * 1.22 + pad * 2 };
}

export function stepRadius(a: Ann): number {
  return Math.max(10, (a.size || 24) * 0.75);
}

function arrowHead(g: CanvasRenderingContext2D, a: Ann) {
  const ang = Math.atan2(a.y2 - a.y1, a.x2 - a.x1);
  const len = Math.max(12, a.width * 4.2);
  const spread = Math.PI / 7;
  g.beginPath();
  g.moveTo(a.x2, a.y2);
  g.lineTo(a.x2 - len * Math.cos(ang - spread), a.y2 - len * Math.sin(ang - spread));
  g.lineTo(a.x2 - len * Math.cos(ang + spread), a.y2 - len * Math.sin(ang + spread));
  g.closePath();
  g.fill();
}

export function drawAnn(g: CanvasRenderingContext2D, a: Ann, W: number, H: number) {
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = a.color;
  g.fillStyle = a.color;
  g.lineWidth = a.width;
  switch (a.kind) {
    case 'pen':
      smoothPath(g, a.pts || [a.x1, a.y1]);
      g.stroke();
      break;
    case 'highlight':
      g.globalCompositeOperation = 'multiply';
      g.strokeStyle = withAlpha(a.color, 0.42);
      g.lineCap = 'butt';
      g.lineWidth = a.width * 4;
      smoothPath(g, a.pts || [a.x1, a.y1]);
      g.stroke();
      break;
    case 'line':
      g.beginPath();
      g.moveTo(a.x1, a.y1);
      g.lineTo(a.x2, a.y2);
      g.stroke();
      break;
    case 'arrow': {
      const ang = Math.atan2(a.y2 - a.y1, a.x2 - a.x1);
      const back = Math.max(12, a.width * 4.2) * 0.8;
      g.beginPath();
      g.moveTo(a.x1, a.y1);
      g.lineTo(a.x2 - back * Math.cos(ang), a.y2 - back * Math.sin(ang));
      g.stroke();
      arrowHead(g, a);
      break;
    }
    case 'rect': {
      const r = normRect(a.x1, a.y1, a.x2, a.y2);
      if (a.fill) g.fillRect(r.x, r.y, r.w, r.h);
      else g.strokeRect(r.x, r.y, r.w, r.h);
      break;
    }
    case 'ellipse': {
      const r = normRect(a.x1, a.y1, a.x2, a.y2);
      g.beginPath();
      g.ellipse(r.x + r.w / 2, r.y + r.h / 2, Math.max(0.5, r.w / 2), Math.max(0.5, r.h / 2), 0, 0, Math.PI * 2);
      if (a.fill) g.fill();
      else g.stroke();
      break;
    }
    case 'spotlight': {
      const r = normRect(a.x1, a.y1, a.x2, a.y2);
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.beginPath();
      g.rect(0, 0, W, H);
      g.rect(r.x, r.y, r.w, r.h);
      g.fill('evenodd');
      break;
    }
    case 'text': {
      const size = a.size || 24;
      g.font = `700 ${size}px ${TEXT_FONT}`;
      g.textBaseline = 'top';
      const lines = textLines(a);
      if (a.fill) {
        const b = textBox(a);
        const rr = size * 0.25;
        g.beginPath();
        g.roundRect(b.x, b.y, b.w, b.h, rr);
        g.fill();
        g.fillStyle = contrastInk(a.color);
      } else {
        // a thin contrasting outline keeps plain text readable on any background
        g.strokeStyle = contrastInk(a.color) === '#ffffff' ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.7)';
        g.lineWidth = Math.max(2, size / 9);
        lines.forEach((l, i) => g.strokeText(l, a.x1, a.y1 + i * size * 1.22 + size * 0.08));
        g.fillStyle = a.color;
      }
      lines.forEach((l, i) => g.fillText(l, a.x1, a.y1 + i * size * 1.22 + size * 0.08));
      break;
    }
    case 'step': {
      const r = stepRadius(a);
      g.beginPath();
      g.arc(a.x1, a.y1, r, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = Math.max(2, r * 0.12);
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.stroke();
      g.fillStyle = contrastInk(a.color);
      g.font = `800 ${Math.round(r * 1.15)}px ${TEXT_FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(a.n ?? 1), a.x1, a.y1 + r * 0.06);
      break;
    }
    default:
      break;
  }
  g.restore();
}

/** Draws every mark that is not an effect (effects live in the base copy). */
export function drawMarks(g: CanvasRenderingContext2D, anns: Ann[], W: number, H: number, skipId?: string) {
  // spotlights first so the marks inside them stay bright
  for (const a of anns) if (a.kind === 'spotlight' && a.id !== skipId) drawAnn(g, a, W, H);
  for (const a of anns) if (!EFFECTS.includes(a.kind) && a.kind !== 'spotlight' && a.id !== skipId) drawAnn(g, a, W, H);
}

/** The finished picture: crop applied, scaled by `scale`, optionally flattened on white for JPEG/PDF. */
export function renderFinal(base: HTMLCanvasElement, d: Doc, scale = 1, matte?: string): HTMLCanvasElement {
  const W = base.width;
  const H = base.height;
  const v = viewRect(d, W, H);
  const fx = applyEffects(base, d.anns);
  const c = makeCanvas(v.w * scale, v.h * scale);
  const g = c.getContext('2d')!;
  if (matte) {
    g.fillStyle = matte;
    g.fillRect(0, 0, c.width, c.height);
  }
  g.imageSmoothingQuality = 'high';
  g.scale(c.width / v.w, c.height / v.h);
  g.translate(-v.x, -v.y);
  g.drawImage(fx, 0, 0);
  drawMarks(g, d.anns, W, H);
  return c;
}

export function canvasToBlob(c: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode the picture'))), type, quality));
}

/** Small JPEG for the library grid. */
export async function thumbnail(base: HTMLCanvasElement, d: Doc): Promise<Blob> {
  const v = viewRect(d, base.width, base.height);
  const k = Math.min(1, 420 / Math.max(v.w, v.h));
  const c = renderFinal(base, d, k, '#ffffff');
  return canvasToBlob(c, 'image/jpeg', 0.82);
}
