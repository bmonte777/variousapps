// Tests for Framegrab's editor geometry, the PDF writer and the video edit logic (pure code, no browser needed).
//   node scripts/test-core.mjs
import assert from 'node:assert/strict';
import { emptyDoc, rotateDoc, flipDoc, orientedSize, viewRect, clampRect, distToSegment, parseDoc, isEmpty } from '../src/lib/editor/doc.ts';
import { jpegToPdf } from '../src/lib/editor/pdf.ts';
import { cleanCrop, keptRange, isTrimmed, parseVideoDoc, scaledSize, formatTime, isEmptyVideoDoc } from '../src/lib/video/vdoc.ts';

let passed = 0;
const t = (name, fn) => {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error(`✗ ${name}\n  ${e.message}`);
    process.exitCode = 1;
  }
};

const ann = (o) => ({ id: 'a', kind: 'rect', color: '#f00', width: 4, fill: false, x1: 0, y1: 0, x2: 0, y2: 0, ...o });

t('oriented size swaps on quarter turns', () => {
  assert.deepEqual(orientedSize(1920, 1080, 0), [1920, 1080]);
  assert.deepEqual(orientedSize(1920, 1080, 90), [1080, 1920]);
  assert.deepEqual(orientedSize(1920, 1080, 270), [1080, 1920]);
});

t('rotating clockwise moves the top-left corner to the top-right', () => {
  const d = { ...emptyDoc(), anns: [ann({ x1: 0, y1: 0, x2: 10, y2: 20 })] };
  const r = rotateDoc(d, 100, 50, 1);
  assert.equal(r.rot, 90);
  assert.equal(r.anns[0].x1, 50);
  assert.equal(r.anns[0].y1, 0);
  assert.equal(r.anns[0].x2, 30);
  assert.equal(r.anns[0].y2, 10);
});

t('four turns come back to the start', () => {
  let d = { ...emptyDoc(), crop: { x: 5, y: 7, w: 30, h: 11 }, anns: [ann({ kind: 'pen', x1: 1, y1: 2, x2: 3, y2: 4, pts: [1, 2, 3, 4, 9, 9] })] };
  let W = 100, H = 50;
  for (let i = 0; i < 4; i++) {
    d = rotateDoc(d, W, H, 1);
    [W, H] = [H, W];
  }
  assert.equal(d.rot, 0);
  assert.deepEqual(d.crop, { x: 5, y: 7, w: 30, h: 11 });
  assert.deepEqual(d.anns[0].pts, [1, 2, 3, 4, 9, 9]);
});

t('left then right turn cancel out', () => {
  const d = { ...emptyDoc(), crop: { x: 5, y: 7, w: 30, h: 11 } };
  const a = rotateDoc(d, 100, 50, -1);
  assert.equal(a.rot, 270);
  const b = rotateDoc(a, 50, 100, 1);
  assert.equal(b.rot, 0);
  assert.deepEqual(b.crop, d.crop);
});

t('a left-right flip after a quarter turn is a top-bottom flip of the original', () => {
  const d = { ...emptyDoc(), rot: 90 };
  const f = flipDoc(d, 50, 100, 'h');
  assert.equal(f.flipH, false);
  assert.equal(f.flipV, true);
  const g = flipDoc(emptyDoc(), 100, 50, 'h');
  assert.equal(g.flipH, true);
});

t('flipping mirrors marks but keeps text upright at a mirrored anchor', () => {
  const d = { ...emptyDoc(), anns: [ann({ x1: 10, y1: 5, x2: 30, y2: 15 }), ann({ kind: 'text', x1: 10, y1: 5, x2: 10, y2: 5, text: 'Hi' })] };
  const f = flipDoc(d, 100, 50, 'h');
  assert.equal(f.anns[0].x1, 90);
  assert.equal(f.anns[0].x2, 70);
  assert.equal(f.anns[1].x1, 90);
  assert.equal(f.anns[1].y1, 5);
});

t('view rect is the crop clamped to the picture', () => {
  assert.deepEqual(viewRect(emptyDoc(), 100, 50), { x: 0, y: 0, w: 100, h: 50 });
  assert.deepEqual(viewRect({ ...emptyDoc(), crop: { x: 90, y: 40, w: 50, h: 50 } }, 100, 50), { x: 90, y: 40, w: 10, h: 10 });
  assert.deepEqual(clampRect({ x: -5, y: -5, w: 10, h: 10 }, 100, 50), { x: 0, y: 0, w: 10, h: 10 });
});

t('distance to a segment', () => {
  assert.equal(distToSegment(5, 5, 0, 0, 10, 0), 5);
  assert.equal(distToSegment(-3, 4, 0, 0, 10, 0), 5);
});

t('edit documents parse safely', () => {
  assert.ok(isEmpty(parseDoc(null)));
  assert.ok(isEmpty(parseDoc('not json')));
  const d = parseDoc(JSON.stringify({ v: 1, rot: 90, flipH: false, flipV: false, crop: null, anns: [] }));
  assert.equal(d.rot, 90);
  assert.ok(!isEmpty(d));
});

t('PDF wrapper has a valid structure and cross-reference table', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
  const pdf = jpegToPdf(jpeg, 1920, 1080);
  const text = Buffer.from(pdf).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));
  assert.ok(text.includes('/MediaBox [0 0 1440 810]'));
  const startxref = Number(/startxref\n(\d+)/.exec(text)[1]);
  assert.equal(text.slice(startxref, startxref + 4), 'xref');
  // every object offset in the table points at "N 0 obj"
  const rows = text.slice(startxref).split('\n').slice(3, 9);
  rows.forEach((row, i) => {
    const off = Number(row.slice(0, 10));
    assert.equal(text.slice(off, off + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`);
  });
});

t('video trim range is clamped and a full-length trim counts as none', () => {
  const d = { ...parseVideoDoc(null), trim: [-2, 99] };
  assert.deepEqual(keptRange(d, 30), [0, 30]);
  assert.equal(isTrimmed(d, 30), false);
  assert.equal(isTrimmed({ ...d, trim: [1.5, 30] }, 30), true);
  assert.deepEqual(keptRange({ ...d, trim: [20, 10] }, 30), [20, 20]);
});

t('video crop is even, inside the picture, and dropped when it covers everything', () => {
  assert.equal(cleanCrop({ x: 0, y: 0, w: 1920, h: 1080 }, 1920, 1080), null);
  assert.deepEqual(cleanCrop({ x: 10.4, y: 20.6, w: 301, h: 199 }, 1920, 1080), { x: 10, y: 21, w: 300, h: 198 });
  assert.deepEqual(cleanCrop({ x: 1900, y: 1070, w: 500, h: 500 }, 1920, 1080), { x: 1900, y: 1070, w: 20, h: 10 });
});

t('video export sizes keep the shape and stay even', () => {
  assert.deepEqual(scaledSize(2560, 1440, 1080), [1920, 1080]);
  assert.deepEqual(scaledSize(1080, 2400, 720), [720, 1600]);
  assert.deepEqual(scaledSize(1280, 720, 1080), [1280, 720]);
  assert.deepEqual(scaledSize(1001, 563, 0), [1000, 562]);
});

t('video documents parse safely', () => {
  assert.ok(isEmptyVideoDoc(parseVideoDoc('nonsense')));
  const d = parseVideoDoc(JSON.stringify({ v: 1, kind: 'video', trim: [1, 4], crop: { x: 1, y: 2, w: 30, h: 40 }, mute: 1 }));
  assert.deepEqual(d.trim, [1, 4]);
  assert.deepEqual(d.crop, { x: 1, y: 2, w: 30, h: 40 });
  assert.equal(d.mute, true);
  assert.equal(parseVideoDoc(JSON.stringify({ v: 1, trim: ['a', 2] })).trim, null);
});

t('times read as minutes and seconds', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(83.4), '1:23');
  assert.equal(formatTime(83.46, true), '1:23.5');
  assert.equal(formatTime(3725), '1:02:05');
});

console.log(`${passed} passed`);
