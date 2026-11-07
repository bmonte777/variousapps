import { GLYPHS } from './glyphs.ts';

const SIZE = 512;

/**
 * Draws a stack's icon (coloured rounded square with its symbol) and returns it as base64 PNG,
 * ready for a taskbar shortcut. Used by the taskbar pins; the dock draws the same look in CSS.
 */
export function renderStackPng(color: string, glyph: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas is not available');

  const radius = SIZE * 0.24;
  ctx.beginPath();
  ctx.roundRect(0, 0, SIZE, SIZE, radius);
  const grad = ctx.createLinearGradient(0, 0, 0, SIZE);
  grad.addColorStop(0, lighten(color, 0.18));
  grad.addColorStop(1, darken(color, 0.12));
  ctx.fillStyle = grad;
  ctx.fill();

  // A soft shine across the top half.
  const shine = ctx.createLinearGradient(0, 0, 0, SIZE * 0.5);
  shine.addColorStop(0, 'rgba(255,255,255,0.22)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = shine;
  ctx.fill();

  // The symbol: 24-unit stroke icon, drawn at 56% of the icon width and centred.
  const box = SIZE * 0.56;
  const k = box / 24;
  const offset = (SIZE - box) / 2;
  ctx.save();
  ctx.translate(offset, offset);
  ctx.scale(k, k);
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.stroke(new Path2D(GLYPHS[glyph] ?? GLYPHS.folder));
  ctx.restore();

  return canvas.toDataURL('image/png').split(',')[1];
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(hex: string, target: number, amount: number): string {
  const [r, g, b] = rgb(hex).map((c) => Math.round(c + (target - c) * amount));
  return `rgb(${r},${g},${b})`;
}

const lighten = (hex: string, a: number) => mix(hex, 255, a);
const darken = (hex: string, a: number) => mix(hex, 0, a);
