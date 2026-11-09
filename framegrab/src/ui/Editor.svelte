<script lang="ts">
  import { onMount, tick } from 'svelte';
  import Icon from './Icon.svelte';
  import ExportSheet from './ExportSheet.svelte';
  import { loadCaptureImage, readDoc, writeDoc, writeThumb, copyImage, type CaptureEntry } from '../lib/native';
  import {
    BOXES,
    EFFECTS,
    TWO_POINT,
    clampRect,
    defaultTextSize,
    defaultWidth,
    distToSegment,
    flipDoc,
    isEmpty,
    newId,
    normRect,
    parseDoc,
    rotateDoc,
    viewRect,
    type Ann,
    type Doc,
    type Kind,
    type Rect,
  } from '../lib/editor/doc';
  import { applyEffects, canvasToBlob, drawAnn, drawMarks, orientedBase, renderFinal, stepRadius, textBox, thumbnail, TEXT_FONT } from '../lib/editor/render';
  import { settings, saveSettings, idDate } from '../lib/settings.svelte';
  import { platform } from '../lib/platform';
  import { toast, errText, refreshLibrary } from '../lib/ui.svelte';

  let { entry, onClose }: { entry: CaptureEntry; onClose: () => void } = $props();

  type Tool = 'select' | Kind | 'crop';
  const TOOLS: { id: Tool; icon: string; label: string; key: string }[] = [
    { id: 'select', icon: 'select', label: 'Select and move', key: 'v' },
    { id: 'pen', icon: 'pen', label: 'Pen', key: 'p' },
    { id: 'highlight', icon: 'highlight', label: 'Highlighter', key: 'h' },
    { id: 'arrow', icon: 'arrow', label: 'Arrow', key: 'a' },
    { id: 'line', icon: 'line', label: 'Line', key: 'l' },
    { id: 'rect', icon: 'rect', label: 'Rectangle', key: 'r' },
    { id: 'ellipse', icon: 'ellipse', label: 'Ellipse', key: 'e' },
    { id: 'text', icon: 'text', label: 'Text', key: 't' },
    { id: 'step', icon: 'step', label: 'Numbered step', key: 'n' },
    { id: 'blur', icon: 'blur', label: 'Blur', key: 'b' },
    { id: 'pixelate', icon: 'pixelate', label: 'Pixelate', key: 'x' },
    { id: 'spotlight', icon: 'spotlight', label: 'Spotlight', key: 's' },
    { id: 'crop', icon: 'crop', label: 'Crop and rotate', key: 'c' },
  ];
  const COLORS = ['#E5322D', '#FF8A00', '#FFD60A', '#2BB673', '#1E88E5', '#8E44AD', '#FFFFFF', '#1A1A1A'];
  const ASPECTS: { id: string; label: string; r: number | null }[] = [
    { id: 'free', label: 'Free', r: null },
    { id: '1:1', label: '1:1', r: 1 },
    { id: '4:3', label: '4:3', r: 4 / 3 },
    { id: '16:9', label: '16:9', r: 16 / 9 },
    { id: '9:16', label: '9:16', r: 9 / 16 },
  ];

  // ---------------------------------------------------------------- state
  let loading = $state(true);
  let failed = $state('');
  let img: HTMLImageElement | null = null;
  let base = $state<HTMLCanvasElement | null>(null);
  let fx: HTMLCanvasElement | null = null;
  let doc = $state<Doc>(parseDoc(null));
  let W = $state(1);
  let H = $state(1);
  let tool = $state<Tool>('arrow');
  let selectedId = $state<string | null>(null);
  let draft: Ann | null = null;
  let cropDraft = $state<Rect | null>(null);
  let aspect = $state('free');
  let exportOpen = $state(false);
  let history: string[] = [];
  let hIndex = $state(0);
  let hLen = $state(1);
  let version = $state(0);

  let color = $state(settings.color || COLORS[0]);
  let width = $state(4);
  let fill = $state(settings.fill);
  let textSize = $state(28);

  // view
  let wrap = $state<HTMLDivElement | undefined>();
  let canvas = $state<HTMLCanvasElement | undefined>();
  let cw = $state(0);
  let ch = $state(0);
  let k = 1;
  let panX = 0;
  let panY = 0;
  let zoomPct = $state(100);
  let canvasBg = '#888';

  // text editing
  let textEdit: { id: string; left: number; top: number; size: number; value: string; color: string; fill: boolean } | null = $state(null);
  let textArea = $state<HTMLTextAreaElement | undefined>();

  const selected = $derived(doc.anns.find((a) => a.id === selectedId) || null);
  const activeKind = $derived<Kind | null>(selected ? selected.kind : tool === 'select' || tool === 'crop' ? null : (tool as Kind));
  const showWidth = $derived(activeKind != null && !['text', 'step', 'spotlight'].includes(activeKind));
  const showFill = $derived(activeKind != null && ['rect', 'ellipse', 'text'].includes(activeKind));
  const showSize = $derived(activeKind != null && ['text', 'step'].includes(activeKind));
  const showColor = $derived(activeKind != null && !['blur', 'pixelate', 'spotlight'].includes(activeKind));
  const isEffect = $derived(activeKind != null && EFFECTS.includes(activeKind));
  const title = $derived.by(() => {
    const d = idDate(entry.id);
    return d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  });
  const viewSize = $derived.by(() => {
    void version;
    const v = viewRect(doc, W, H);
    return `${Math.round(v.w)} × ${Math.round(v.h)}`;
  });

  // ---------------------------------------------------------------- loading
  onMount(() => {
    let alive = true;
    (async () => {
      try {
        const [image, text] = await Promise.all([loadCaptureImage(entry), readDoc(entry.id)]);
        if (!alive) return;
        img = image;
        doc = parseDoc(text);
        try {
          await document.fonts.load(`700 24px ${TEXT_FONT}`);
        } catch {
          /* fonts are optional */
        }
        rebuildBase();
        width = settings.width || defaultWidth(W, H);
        textSize = settings.textSize || defaultTextSize(W, H);
        history = [JSON.stringify(doc)];
        hIndex = 0;
        hLen = 1;
        loading = false;
        await tick();
        readCanvasBg();
        fit();
      } catch (e) {
        failed = errText(e);
        loading = false;
      }
    })();
    const onKey = (e: KeyboardEvent) => key(e);
    window.addEventListener('keydown', onKey);
    return () => {
      alive = false;
      window.removeEventListener('keydown', onKey);
      flushSave();
    };
  });

  function readCanvasBg() {
    canvasBg = getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim() || '#888';
  }

  function rebuildBase() {
    if (!img) return;
    base = orientedBase(img, doc);
    W = base.width;
    H = base.height;
    rebuildFx();
  }

  function rebuildFx() {
    if (!base) return;
    fx = applyEffects(base, doc.anns);
    redraw();
  }

  // ---------------------------------------------------------------- history and saving
  function commit(fxChanged = false) {
    const s = JSON.stringify(doc);
    if (s === history[hIndex]) return;
    history = history.slice(0, hIndex + 1);
    history.push(s);
    if (history.length > 200) history.shift();
    hIndex = history.length - 1;
    hLen = history.length;
    version++;
    if (fxChanged) rebuildFx();
    else redraw();
    scheduleSave();
  }

  function restore(i: number) {
    const before = doc;
    doc = JSON.parse(history[i]);
    hIndex = i;
    selectedId = null;
    if (before.rot !== doc.rot || before.flipH !== doc.flipH || before.flipV !== doc.flipV) rebuildBase();
    else rebuildFx();
    version++;
    if (tool === 'crop') cropDraft = doc.crop ? { ...doc.crop } : { x: 0, y: 0, w: W, h: H };
    fit();
    scheduleSave();
  }
  const undo = () => hIndex > 0 && restore(hIndex - 1);
  const redo = () => hIndex < hLen - 1 && restore(hIndex + 1);

  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let thumbTimer: ReturnType<typeof setTimeout> | undefined;
  let dirty = false;
  function scheduleSave() {
    dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 500);
    clearTimeout(thumbTimer);
    thumbTimer = setTimeout(saveThumb, 1400);
  }
  async function saveNow() {
    if (!dirty) return;
    dirty = false;
    try {
      await writeDoc(entry.id, isEmpty(doc) ? null : JSON.stringify(doc));
    } catch (e) {
      toast(`Edits not saved: ${errText(e)}`, 'error');
    }
  }
  let thumbPending = false;
  async function saveThumb() {
    if (!base) return;
    thumbPending = true;
    try {
      await writeThumb(entry.id, await thumbnail(base, $state.snapshot(doc) as Doc));
    } catch {
      /* the thumbnail is cosmetic */
    }
    thumbPending = false;
  }
  function flushSave() {
    clearTimeout(saveTimer);
    if (dirty) saveNow();
    if (thumbTimer) {
      clearTimeout(thumbTimer);
      thumbTimer = undefined;
      saveThumb().then(() => refreshLibrary());
    } else if (!thumbPending) refreshLibrary();
  }

  // ---------------------------------------------------------------- view
  function visible(): Rect {
    return tool === 'crop' ? { x: 0, y: 0, w: W, h: H } : viewRect(doc, W, H);
  }

  function fit() {
    if (!cw || !ch) return;
    const v = visible();
    const pad = platform === 'android' ? 16 : 36;
    k = Math.min((cw - pad * 2) / v.w, (ch - pad * 2) / v.h, 4);
    if (!isFinite(k) || k <= 0) k = 1;
    panX = (cw - v.w * k) / 2;
    panY = (ch - v.h * k) / 2;
    zoomPct = Math.round(k * 100);
    redraw();
  }

  function zoomAt(f: number, sx: number, sy: number) {
    const nk = Math.max(0.05, Math.min(16, k * f));
    panX = sx - ((sx - panX) * nk) / k;
    panY = sy - ((sy - panY) * nk) / k;
    k = nk;
    zoomPct = Math.round(k * 100);
    redraw();
  }

  function actualSize() {
    zoomAt(1 / k, cw / 2, ch / 2);
  }

  $effect(() => {
    // resize the drawing surface with its box
    if (!canvas || !cw || !ch) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    if (!loading) fit();
  });

  function toWorld(sx: number, sy: number) {
    const v = visible();
    return { x: (sx - panX) / k + v.x, y: (sy - panY) / k + v.y };
  }
  function toScreen(x: number, y: number) {
    const v = visible();
    return { x: panX + (x - v.x) * k, y: panY + (y - v.y) * k };
  }

  let raf = 0;
  function redraw() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      draw();
    });
  }

  function draw() {
    if (!canvas || !fx) return;
    const g = canvas.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = canvasBg;
    g.fillRect(0, 0, canvas.width, canvas.height);
    const v = visible();
    g.setTransform(dpr * k, 0, 0, dpr * k, dpr * (panX - v.x * k), dpr * (panY - v.y * k));
    g.imageSmoothingEnabled = k < 2;
    g.imageSmoothingQuality = 'high';
    // shadow under the picture
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.28)';
    g.shadowBlur = 18 / k;
    g.shadowOffsetY = 4 / k;
    g.fillStyle = '#fff';
    g.fillRect(v.x, v.y, v.w, v.h);
    g.restore();
    g.save();
    g.beginPath();
    g.rect(v.x, v.y, v.w, v.h);
    g.clip();
    g.drawImage(fx, 0, 0);
    const anns = draft ? [...doc.anns, draft] : doc.anns;
    drawMarks(g, anns, W, H, textEdit?.id);
    if (draft && EFFECTS.includes(draft.kind)) {
      const r = normRect(draft.x1, draft.y1, draft.x2, draft.y2);
      g.setLineDash([6 / k, 4 / k]);
      g.lineWidth = 1.5 / k;
      g.strokeStyle = '#fff';
      g.strokeRect(r.x, r.y, r.w, r.h);
      g.strokeStyle = '#000';
      g.lineDashOffset = 5 / k;
      g.strokeRect(r.x, r.y, r.w, r.h);
    }
    g.restore();

    if (selected && tool === 'select') drawSelection(g, selected);
    if (tool === 'crop' && cropDraft) drawCrop(g, cropDraft);
  }

  function annBox(a: Ann): Rect {
    if (a.kind === 'text') return textBox(a);
    if (a.kind === 'step') {
      const r = stepRadius(a);
      return { x: a.x1 - r, y: a.y1 - r, w: r * 2, h: r * 2 };
    }
    if (a.pts) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < a.pts.length; i += 2) {
        x0 = Math.min(x0, a.pts[i]);
        y0 = Math.min(y0, a.pts[i + 1]);
        x1 = Math.max(x1, a.pts[i]);
        y1 = Math.max(y1, a.pts[i + 1]);
      }
      const p = a.kind === 'highlight' ? a.width * 2 : a.width / 2;
      return { x: x0 - p, y: y0 - p, w: x1 - x0 + p * 2, h: y1 - y0 + p * 2 };
    }
    return normRect(a.x1, a.y1, a.x2, a.y2);
  }

  function handlesOf(a: Ann): { id: string; x: number; y: number }[] {
    if (a.kind === 'line' || a.kind === 'arrow') return [{ id: 'p1', x: a.x1, y: a.y1 }, { id: 'p2', x: a.x2, y: a.y2 }];
    if (BOXES.includes(a.kind))
      return [
        { id: 'x1y1', x: a.x1, y: a.y1 },
        { id: 'x2y1', x: a.x2, y: a.y1 },
        { id: 'x1y2', x: a.x1, y: a.y2 },
        { id: 'x2y2', x: a.x2, y: a.y2 },
      ];
    return [];
  }

  function drawSelection(g: CanvasRenderingContext2D, a: Ann) {
    const b = annBox(a);
    const pad = 6 / k;
    g.save();
    g.lineWidth = 1.5 / k;
    g.setLineDash([5 / k, 4 / k]);
    g.strokeStyle = '#ffffff';
    g.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
    g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--select').trim() || '#2F5BFF';
    g.lineDashOffset = 4.5 / k;
    g.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
    g.setLineDash([]);
    for (const h of handlesOf(a)) {
      g.beginPath();
      g.arc(h.x, h.y, 6 / k, 0, Math.PI * 2);
      g.fillStyle = '#fff';
      g.fill();
      g.lineWidth = 2 / k;
      g.stroke();
    }
    g.restore();
  }

  function drawCrop(g: CanvasRenderingContext2D, r: Rect) {
    g.save();
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.beginPath();
    g.rect(0, 0, W, H);
    g.rect(r.x, r.y, r.w, r.h);
    g.fill('evenodd');
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.lineWidth = 1 / k;
    for (let i = 1; i < 3; i++) {
      g.beginPath();
      g.moveTo(r.x + (r.w * i) / 3, r.y);
      g.lineTo(r.x + (r.w * i) / 3, r.y + r.h);
      g.moveTo(r.x, r.y + (r.h * i) / 3);
      g.lineTo(r.x + r.w, r.y + (r.h * i) / 3);
      g.stroke();
    }
    g.strokeStyle = '#fff';
    g.lineWidth = 2 / k;
    g.strokeRect(r.x, r.y, r.w, r.h);
    // corner brackets
    const L = Math.min(28 / k, r.w / 3, r.h / 3);
    g.lineWidth = 5 / k;
    g.lineCap = 'square';
    const corners: [number, number, number, number][] = [
      [r.x, r.y, 1, 1],
      [r.x + r.w, r.y, -1, 1],
      [r.x, r.y + r.h, 1, -1],
      [r.x + r.w, r.y + r.h, -1, -1],
    ];
    for (const [x, y, dx, dy] of corners) {
      g.beginPath();
      g.moveTo(x, y + dy * L);
      g.lineTo(x, y);
      g.lineTo(x + dx * L, y);
      g.stroke();
    }
    g.restore();
  }

  // ---------------------------------------------------------------- hit testing
  function hit(x: number, y: number): Ann | null {
    const tol = 8 / k;
    for (let i = doc.anns.length - 1; i >= 0; i--) {
      const a = doc.anns[i];
      if (a.kind === 'pen' || a.kind === 'highlight') {
        const pts = a.pts || [];
        const reach = (a.kind === 'highlight' ? a.width * 2 : a.width / 2) + tol;
        for (let j = 0; j < pts.length - 2; j += 2) if (distToSegment(x, y, pts[j], pts[j + 1], pts[j + 2], pts[j + 3]) < reach) return a;
        if (pts.length === 2 && Math.hypot(x - pts[0], y - pts[1]) < reach) return a;
      } else if (a.kind === 'line' || a.kind === 'arrow') {
        if (distToSegment(x, y, a.x1, a.y1, a.x2, a.y2) < a.width / 2 + tol) return a;
      } else if (a.kind === 'step') {
        if (Math.hypot(x - a.x1, y - a.y1) < stepRadius(a) + tol) return a;
      } else {
        const b = annBox(a);
        if (x >= b.x - tol && y >= b.y - tol && x <= b.x + b.w + tol && y <= b.y + b.h + tol) return a;
      }
    }
    return null;
  }

  function handleHit(a: Ann, x: number, y: number): string | null {
    const tol = (cursorTouch ? 22 : 10) / k;
    for (const h of handlesOf(a)) if (Math.hypot(x - h.x, y - h.y) < tol) return h.id;
    return null;
  }

  function cropHandle(r: Rect, x: number, y: number): string | null {
    const t = (cursorTouch ? 26 : 12) / k;
    const nx = Math.abs(x - r.x) < t ? 'w' : Math.abs(x - (r.x + r.w)) < t ? 'e' : '';
    const ny = Math.abs(y - r.y) < t ? 'n' : Math.abs(y - (r.y + r.h)) < t ? 's' : '';
    const inX = x > r.x - t && x < r.x + r.w + t;
    const inY = y > r.y - t && y < r.y + r.h + t;
    if ((nx || ny) && inX && inY) return ny + nx;
    if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) return 'move';
    return null;
  }

  // ---------------------------------------------------------------- pointer input
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch: null | { d: number; mx: number; my: number; k: number; panX: number; panY: number } = null;
  let action: null | { type: string; sx: number; sy: number; wx: number; wy: number; orig?: string; panX?: number; panY?: number; crop?: Rect } = null;
  let cursorTouch = false;
  let cursorStyle = $state('crosshair');

  function local(e: PointerEvent) {
    const b = canvas!.getBoundingClientRect();
    return { sx: e.clientX - b.left, sy: e.clientY - b.top };
  }

  function down(e: PointerEvent) {
    if (!canvas || loading) return;
    if (textEdit) {
      commitText();
      return;
    }
    cursorTouch = e.pointerType !== 'mouse';
    canvas.setPointerCapture(e.pointerId);
    const { sx, sy } = local(e);
    pointers.set(e.pointerId, { x: sx, y: sy });
    if (pointers.size === 2) {
      // second finger: pinch and pan, drop whatever the first finger started
      draft = null;
      if (action?.orig) {
        doc = JSON.parse(history[hIndex]);
      }
      action = null;
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, k, panX, panY };
      redraw();
      return;
    }
    if (pointers.size > 2) return;
    const { x, y } = toWorld(sx, sy);
    const panButton = e.button === 1 || (e.button === 0 && spaceDown);
    if (panButton) {
      action = { type: 'pan', sx, sy, wx: x, wy: y, panX, panY };
      return;
    }
    if (e.button !== 0) return;

    if (tool === 'crop') {
      const r = cropDraft!;
      const h = cropHandle(r, x, y);
      action = { type: h ? `crop-${h}` : 'crop-new', sx, sy, wx: x, wy: y, crop: { ...r } };
      return;
    }

    if (tool === 'select') {
      if (selected) {
        const hh = handleHit(selected, x, y);
        if (hh) {
          action = { type: `handle-${hh}`, sx, sy, wx: x, wy: y, orig: JSON.stringify(selected) };
          return;
        }
      }
      const a = hit(x, y);
      if (a) {
        selectedId = a.id;
        syncPropsFrom(a);
        action = { type: 'move', sx, sy, wx: x, wy: y, orig: JSON.stringify(a) };
      } else {
        selectedId = null;
        action = { type: 'pan', sx, sy, wx: x, wy: y, panX, panY };
      }
      redraw();
      return;
    }

    if (tool === 'text') {
      // keep the browser from moving focus away from the text box we are about to open
      e.preventDefault();
      const t = hit(x, y);
      if (t && t.kind === 'text') {
        startTextEdit(t);
        return;
      }
      const a: Ann = { id: newId(), kind: 'text', color, width, fill, x1: x, y1: y - textSize * 0.6, x2: x, y2: y, text: '', size: textSize };
      doc.anns.push(a);
      startTextEdit(a, true);
      return;
    }

    if (tool === 'step') {
      const n = doc.anns.filter((a) => a.kind === 'step').reduce((m, a) => Math.max(m, a.n || 0), 0) + 1;
      doc.anns.push({ id: newId(), kind: 'step', color, width, fill: true, x1: x, y1: y, x2: x, y2: y, size: textSize, n });
      commit();
      return;
    }

    const kind = tool as Kind;
    draft = { id: newId(), kind, color, width, fill, x1: x, y1: y, x2: x, y2: y };
    if (kind === 'pen' || kind === 'highlight') draft.pts = [x, y];
    if (kind === 'blur' || kind === 'pixelate') draft.width = Math.max(1, Math.min(20, effectStrength));
    action = { type: 'draw', sx, sy, wx: x, wy: y };
    redraw();
  }

  function move(e: PointerEvent) {
    if (!canvas) return;
    const { sx, sy } = local(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: sx, y: sy });
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const nk = Math.max(0.05, Math.min(16, (pinch.k * d) / Math.max(1, pinch.d)));
      // keep the picture point under the first midpoint under the fingers
      const wx = (pinch.mx - pinch.panX) / pinch.k;
      const wy = (pinch.my - pinch.panY) / pinch.k;
      k = nk;
      panX = mx - wx * nk;
      panY = my - wy * nk;
      zoomPct = Math.round(k * 100);
      redraw();
      return;
    }
    const { x, y } = toWorld(sx, sy);
    if (!action) {
      updateCursor(x, y);
      return;
    }
    const t = action.type;
    if (t === 'pan') {
      panX = action.panX! + (sx - action.sx);
      panY = action.panY! + (sy - action.sy);
      redraw();
    } else if (t === 'draw' && draft) {
      if (draft.pts) {
        const n = draft.pts.length;
        if (Math.hypot(x - draft.pts[n - 2], y - draft.pts[n - 1]) > 1.5 / k) draft.pts.push(x, y);
        draft.x2 = x;
        draft.y2 = y;
      } else {
        let x2 = x;
        let y2 = y;
        if (e.shiftKey) {
          const dx = x - draft.x1;
          const dy = y - draft.y1;
          if (draft.kind === 'line' || draft.kind === 'arrow') {
            const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
            const len = Math.hypot(dx, dy);
            x2 = draft.x1 + len * Math.cos(ang);
            y2 = draft.y1 + len * Math.sin(ang);
          } else {
            const s = Math.max(Math.abs(dx), Math.abs(dy));
            x2 = draft.x1 + Math.sign(dx || 1) * s;
            y2 = draft.y1 + Math.sign(dy || 1) * s;
          }
        }
        draft.x2 = x2;
        draft.y2 = y2;
      }
      redraw();
    } else if (t === 'move' && selected && action.orig) {
      const o: Ann = JSON.parse(action.orig);
      const dx = x - action.wx;
      const dy = y - action.wy;
      selected.x1 = o.x1 + dx;
      selected.y1 = o.y1 + dy;
      selected.x2 = o.x2 + dx;
      selected.y2 = o.y2 + dy;
      if (o.pts) selected.pts = o.pts.map((v, i) => v + (i % 2 ? dy : dx));
      redraw();
    } else if (t.startsWith('handle-') && selected) {
      const h = t.slice(7);
      if (h === 'p1') {
        selected.x1 = x;
        selected.y1 = y;
      } else if (h === 'p2') {
        selected.x2 = x;
        selected.y2 = y;
      } else {
        if (h.includes('x1')) selected.x1 = x;
        if (h.includes('x2')) selected.x2 = x;
        if (h.includes('y1')) selected.y1 = y;
        if (h.includes('y2')) selected.y2 = y;
      }
      redraw();
    } else if (t.startsWith('crop-') && action.crop) {
      cropDraft = cropDrag(t.slice(5), action.crop, action.wx, action.wy, x, y);
      redraw();
    }
  }

  function up(e: PointerEvent) {
    pointers.delete(e.pointerId);
    if (pinch) {
      if (pointers.size < 2) pinch = null;
      return;
    }
    if (!action) return;
    const t = action.type;
    if (t === 'draw' && draft) {
      const d = draft;
      draft = null;
      const big = d.pts ? true : Math.hypot(d.x2 - d.x1, d.y2 - d.y1) * k > 4;
      if (big) {
        doc.anns.push(d);
        commit(EFFECTS.includes(d.kind));
      } else redraw();
    } else if (t === 'move' || t.startsWith('handle-')) {
      commit(selected ? EFFECTS.includes(selected.kind) : false);
    } else if (t.startsWith('crop-')) {
      redraw();
    }
    action = null;
  }

  function wheel(e: WheelEvent) {
    e.preventDefault();
    const { sx, sy } = { sx: e.offsetX, sy: e.offsetY };
    if (e.shiftKey && !e.ctrlKey) {
      panX -= e.deltaY;
      redraw();
      return;
    }
    zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), sx, sy);
  }

  function updateCursor(x: number, y: number) {
    let c = 'crosshair';
    if (tool === 'select') {
      if (selected && handleHit(selected, x, y)) c = 'grab';
      else c = hit(x, y) ? 'move' : 'grab';
    } else if (tool === 'crop' && cropDraft) {
      const h = cropHandle(cropDraft, x, y);
      c = h === 'move' ? 'move' : h === 'n' || h === 's' ? 'ns-resize' : h === 'e' || h === 'w' ? 'ew-resize' : h === 'nw' || h === 'se' ? 'nwse-resize' : h ? 'nesw-resize' : 'crosshair';
    } else if (tool === 'text') c = 'text';
    if (c !== cursorStyle) cursorStyle = c;
  }

  // ---------------------------------------------------------------- crop
  function cropDrag(mode: string, o: Rect, ox: number, oy: number, x: number, y: number): Rect {
    const ratio = ASPECTS.find((a) => a.id === aspect)?.r ?? null;
    let r: Rect;
    if (mode === 'new') {
      r = normRect(ox, oy, x, y);
      if (ratio) r.h = r.w / ratio;
    } else if (mode === 'move') {
      r = { ...o, x: Math.max(0, Math.min(W - o.w, o.x + x - ox)), y: Math.max(0, Math.min(H - o.h, o.y + y - oy)) };
      return r;
    } else {
      let x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h;
      const dx = x - ox, dy = y - oy;
      if (mode.includes('w')) x0 += dx;
      if (mode.includes('e')) x1 += dx;
      if (mode.includes('n')) y0 += dy;
      if (mode.includes('s')) y1 += dy;
      r = normRect(x0, y0, x1, y1);
      if (ratio) {
        if (mode === 'n' || mode === 's') r.w = r.h * ratio;
        else r.h = r.w / ratio;
        if (mode.includes('n')) r.y = o.y + o.h - r.h;
        if (mode.includes('w')) r.x = o.x + o.w - r.w;
      }
    }
    r.x = Math.max(0, r.x);
    r.y = Math.max(0, r.y);
    r.w = Math.max(8, Math.min(W - r.x, r.w));
    r.h = Math.max(8, Math.min(H - r.y, r.h));
    return r;
  }

  function setAspect(id: string) {
    aspect = id;
    const ratio = ASPECTS.find((a) => a.id === id)?.r;
    if (!ratio || !cropDraft) return redraw();
    const c = cropDraft;
    let w = c.w;
    let h = w / ratio;
    if (h > c.h) {
      h = c.h;
      w = h * ratio;
    }
    cropDraft = { x: c.x + (c.w - w) / 2, y: c.y + (c.h - h) / 2, w, h };
    redraw();
  }

  function enterCrop() {
    selectedId = null;
    tool = 'crop';
    cropDraft = doc.crop ? { ...doc.crop } : { x: 0, y: 0, w: W, h: H };
    aspect = 'free';
    fit();
  }

  function applyCrop() {
    if (!cropDraft) return;
    const r = clampRect(cropDraft, W, H);
    const full = r.x < 1 && r.y < 1 && r.w > W - 1 && r.h > H - 1;
    doc.crop = full ? null : { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) };
    tool = 'select';
    cropDraft = null;
    commit();
    fit();
  }

  function resetCrop() {
    cropDraft = { x: 0, y: 0, w: W, h: H };
    aspect = 'free';
    redraw();
  }

  function rotate(dir: 1 | -1) {
    const oW = W, oH = H;
    const d = rotateDoc(doc, oW, oH, dir);
    if (cropDraft) {
      const tmp = rotateDoc({ ...doc, crop: cropDraft, anns: [] }, oW, oH, dir);
      cropDraft = tmp.crop;
    }
    doc = d;
    rebuildBase();
    commit();
    fit();
  }

  function flip(axis: 'h' | 'v') {
    const d = flipDoc(doc, W, H, axis);
    if (cropDraft) cropDraft = flipDoc({ ...doc, crop: cropDraft, anns: [] }, W, H, axis).crop;
    doc = d;
    rebuildBase();
    commit();
  }

  // ---------------------------------------------------------------- text
  function startTextEdit(a: Ann, fresh = false) {
    const s = toScreen(a.x1, a.y1);
    textEdit = { id: a.id, left: s.x, top: s.y, size: (a.size || textSize) * k, value: a.text || '', color: a.color, fill: a.fill };
    selectedId = fresh ? null : a.id;
    redraw();
    tick().then(() => {
      textArea?.focus();
      setTimeout(() => {
        textArea?.focus();
        if (!fresh) textArea?.select();
      }, 0);
    });
  }

  function commitText() {
    if (!textEdit) return;
    const te = textEdit;
    textEdit = null;
    const a = doc.anns.find((x) => x.id === te.id);
    if (!a) return redraw();
    const v = te.value.replace(/\s+$/, '');
    if (!v) {
      doc.anns = doc.anns.filter((x) => x.id !== te.id);
      if (selectedId === te.id) selectedId = null;
    } else a.text = v;
    commit();
  }

  function textKey(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
      e.preventDefault();
      commitText();
    }
  }

  // ---------------------------------------------------------------- properties
  let effectStrength = $state(6);

  function syncPropsFrom(a: Ann) {
    if (EFFECTS.includes(a.kind)) effectStrength = a.width;
    else {
      color = a.color;
      if (a.kind !== 'text' && a.kind !== 'step') width = a.width;
      fill = a.fill;
      if (a.size) textSize = a.size;
    }
  }

  function setColor(c: string) {
    color = c;
    settings.color = c;
    saveSettings();
    if (selected) {
      selected.color = c;
      commit();
    }
  }

  function setWidth(v: number, done = false) {
    if (isEffect) effectStrength = v;
    else width = v;
    if (!isEffect) {
      settings.width = v;
      if (done) saveSettings();
    }
    if (selected) {
      selected.width = v;
      if (done) commit(EFFECTS.includes(selected.kind));
      else if (!EFFECTS.includes(selected.kind)) redraw();
    }
  }

  function setFill(v: boolean) {
    fill = v;
    settings.fill = v;
    saveSettings();
    if (selected) {
      selected.fill = v;
      commit();
    }
  }

  function setSize(v: number, done = false) {
    textSize = v;
    settings.textSize = v;
    if (done) saveSettings();
    if (selected && (selected.kind === 'text' || selected.kind === 'step')) {
      selected.size = v;
      if (done) commit();
      else redraw();
    }
  }

  function deleteSelected() {
    if (!selected) return;
    const wasFx = EFFECTS.includes(selected.kind);
    doc.anns = doc.anns.filter((a) => a.id !== selectedId);
    selectedId = null;
    commit(wasFx);
  }

  function clearAll() {
    if (!doc.anns.length) return;
    doc.anns = [];
    selectedId = null;
    commit(true);
    toast('All marks removed', 'ok', { label: 'Undo', run: undo });
  }

  function pickTool(t: Tool) {
    if (textEdit) commitText();
    if (tool === 'crop' && t !== 'crop') {
      applyCrop();
    }
    if (t === 'crop') return enterCrop();
    tool = t;
    if (t !== 'select') selectedId = null;
    redraw();
  }

  // ---------------------------------------------------------------- copy / keys
  async function copyNow() {
    if (!base) return;
    try {
      const c = renderFinal(base, $state.snapshot(doc) as Doc, 1);
      await copyImage(await canvasToBlob(c, 'image/png'));
      toast('Copied to the clipboard');
    } catch (e) {
      toast(`Could not copy: ${errText(e)}`, 'error');
    }
  }

  let spaceDown = false;
  function key(e: KeyboardEvent) {
    if (exportOpen || textEdit) return;
    const tgt = e.target as HTMLElement;
    if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.tagName === 'SELECT')) return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === ' ') {
      spaceDown = e.type === 'keydown';
      return;
    }
    if (ctrl && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if (ctrl && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
    } else if (ctrl && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      copyNow();
    } else if (ctrl && (e.key.toLowerCase() === 's' || e.key.toLowerCase() === 'e')) {
      e.preventDefault();
      exportOpen = true;
    } else if (ctrl && e.key === '0') {
      e.preventDefault();
      fit();
    } else if (ctrl && e.key === '1') {
      e.preventDefault();
      actualSize();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
      e.preventDefault();
      deleteSelected();
    } else if (e.key === 'Escape') {
      if (tool === 'crop') {
        tool = 'select';
        cropDraft = null;
        fit();
      } else if (selectedId) {
        selectedId = null;
        redraw();
      }
    } else if (e.key === 'Enter' && tool === 'crop') {
      applyCrop();
    } else if (!ctrl && !e.altKey) {
      const t = TOOLS.find((x) => x.key === e.key.toLowerCase());
      if (t) pickTool(t.id);
    }
  }

  function keyUp(e: KeyboardEvent) {
    if (e.key === ' ') spaceDown = false;
  }

  function close() {
    if (textEdit) commitText();
    if (tool === 'crop') applyCrop();
    onClose();
  }

  const snapshotDoc = () => $state.snapshot(doc) as Doc;
</script>

<svelte:window onkeyup={keyUp} />

<div class="editor" class:phone={platform === 'android'}>
  <header class="top">
    <button class="icon-btn" onclick={close} aria-label="Back to library" title="Back to library"><Icon name="back" /></button>
    <div class="ttl">
      <span class="when">{title}</span>
      <span class="dims">{viewSize}</span>
    </div>
    <div class="grow"></div>
    <button class="icon-btn" onclick={undo} disabled={hIndex <= 0} aria-label="Undo" title="Undo (Ctrl+Z)"><Icon name="undo" /></button>
    <button class="icon-btn" onclick={redo} disabled={hIndex >= hLen - 1} aria-label="Redo" title="Redo (Ctrl+Y)"><Icon name="redo" /></button>
    <button class="icon-btn wide-only" onclick={copyNow} aria-label="Copy" title="Copy to the clipboard (Ctrl+C)"><Icon name="copy" /></button>
    <button class="primary" onclick={() => (exportOpen = true)}><Icon name="export" size={18} />Export</button>
  </header>

  <nav class="tools" aria-label="Tools">
    {#each TOOLS as t}
      <button class="tool" class:on={tool === t.id} onclick={() => pickTool(t.id)} aria-label={t.label} aria-pressed={tool === t.id} title={platform === 'windows' ? `${t.label} (${t.key.toUpperCase()})` : t.label}>
        <Icon name={t.icon} size={21} />
      </button>
    {/each}
  </nav>

  <div class="props">
    {#if tool === 'crop'}
      <div class="group" role="radiogroup" aria-label="Aspect ratio">
        {#each ASPECTS as a}
          <button class="chip" class:on={aspect === a.id} role="radio" aria-checked={aspect === a.id} onclick={() => setAspect(a.id)}>{a.label}</button>
        {/each}
      </div>
      <div class="group">
        <button class="icon-btn" onclick={() => rotate(-1)} aria-label="Rotate left" title="Rotate left"><Icon name="rotl" /></button>
        <button class="icon-btn" onclick={() => rotate(1)} aria-label="Rotate right" title="Rotate right"><Icon name="rotr" /></button>
        <button class="icon-btn" onclick={() => flip('h')} aria-label="Flip left to right" title="Flip left to right"><Icon name="fliph" /></button>
        <button class="icon-btn" onclick={() => flip('v')} aria-label="Flip top to bottom" title="Flip top to bottom"><Icon name="flipv" /></button>
      </div>
      <div class="group end">
        <button class="ghost" onclick={resetCrop}>Reset</button>
        <button class="primary small" onclick={applyCrop}><Icon name="check" size={16} />Apply crop</button>
      </div>
    {:else if activeKind}
      {#if showColor}
        <div class="group swatches" role="radiogroup" aria-label="Colour">
          {#each COLORS as c}
            <button class="sw" class:on={color.toLowerCase() === c.toLowerCase()} style="--c:{c}" role="radio" aria-checked={color.toLowerCase() === c.toLowerCase()} aria-label={`Colour ${c}`} onclick={() => setColor(c)}></button>
          {/each}
          <label class="sw custom" title="Any colour" style="--c:{color}">
            <input type="color" value={color} onchange={(e) => setColor((e.currentTarget as HTMLInputElement).value)} aria-label="Pick any colour" />
          </label>
        </div>
      {/if}
      {#if showWidth}
        <label class="group slider">
          <span>{isEffect ? 'Strength' : 'Thickness'}</span>
          <input
            type="range"
            min="1"
            max={isEffect ? 20 : 60}
            value={isEffect ? (selected ? selected.width : effectStrength) : width}
            oninput={(e) => setWidth(+(e.currentTarget as HTMLInputElement).value)}
            onchange={(e) => setWidth(+(e.currentTarget as HTMLInputElement).value, true)}
          />
          <output>{isEffect ? (selected ? selected.width : effectStrength) : width}</output>
        </label>
      {/if}
      {#if showSize}
        <label class="group slider">
          <span>Size</span>
          <input type="range" min="10" max="240" value={textSize} oninput={(e) => setSize(+(e.currentTarget as HTMLInputElement).value)} onchange={(e) => setSize(+(e.currentTarget as HTMLInputElement).value, true)} />
          <output>{textSize}</output>
        </label>
      {/if}
      {#if showFill}
        <button class="chip" class:on={fill} aria-pressed={fill} onclick={() => setFill(!fill)}><Icon name="fill" size={16} />{activeKind === 'text' ? 'Label' : 'Filled'}</button>
      {/if}
      {#if activeKind === 'spotlight' && !selected}
        <span class="hint">Drag over the part that should stay bright; the rest dims.</span>
      {/if}
      {#if selected}
        <div class="group end">
          {#if selected.kind === 'text'}
            <button class="ghost" onclick={() => startTextEdit(selected!)}>Edit text</button>
          {/if}
          <button class="ghost danger" onclick={deleteSelected}><Icon name="trash" size={16} />Delete</button>
        </div>
      {/if}
    {:else}
      <span class="hint">
        {#if tool === 'select'}Tap a mark to change or move it. Drag the picture to look around.{:else}Pick a tool to mark up the screenshot.{/if}
      </span>
      {#if doc.anns.length}
        <div class="group end"><button class="ghost" onclick={clearAll}>Remove all marks</button></div>
      {/if}
    {/if}
  </div>

  <div class="stage" bind:this={wrap} bind:clientWidth={cw} bind:clientHeight={ch}>
    {#if loading}
      <div class="msg">Opening…</div>
    {:else if failed}
      <div class="msg error">This screenshot could not be opened: {failed}</div>
    {/if}
    <canvas
      bind:this={canvas}
      style="cursor:{cursorStyle}"
      onpointerdown={down}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={up}
      onwheel={wheel}
      oncontextmenu={(e) => e.preventDefault()}
    ></canvas>

    {#if textEdit}
      <textarea
        bind:this={textArea}
        class="text-edit"
        class:filled={textEdit.fill}
        style="left:{textEdit.left}px;top:{textEdit.top}px;font-size:{textEdit.size}px;color:{textEdit.fill ? '#fff' : textEdit.color};--bgc:{textEdit.color}"
        bind:value={textEdit.value}
        onkeydown={textKey}
        onblur={commitText}
        rows={Math.max(1, textEdit.value.split('\n').length)}
        placeholder="Type here"
        spellcheck="false"
      ></textarea>
    {/if}

    <div class="zoom">
      <button class="icon-btn sm" onclick={() => zoomAt(1 / 1.25, cw / 2, ch / 2)} aria-label="Zoom out"><Icon name="minus" size={16} /></button>
      <button class="pct" onclick={actualSize} title="Actual size (Ctrl+1)">{zoomPct}%</button>
      <button class="icon-btn sm" onclick={() => zoomAt(1.25, cw / 2, ch / 2)} aria-label="Zoom in"><Icon name="plus" size={16} /></button>
      <button class="icon-btn sm" onclick={fit} aria-label="Fit to window" title="Fit (Ctrl+0)"><Icon name="fit" size={16} /></button>
    </div>
  </div>
</div>

{#if exportOpen && base}
  <ExportSheet {entry} {base} doc={snapshotDoc()} onClose={() => (exportOpen = false)} />
{/if}

<style>
  .editor {
    position: fixed;
    inset: 0;
    display: grid;
    grid-template-columns: auto 1fr;
    grid-template-rows: auto auto 1fr;
    grid-template-areas:
      'top top'
      'tools props'
      'tools stage';
    background: var(--bg);
    color: var(--text);
    padding-top: env(safe-area-inset-top);
  }
  .top {
    grid-area: top;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--line);
    background: var(--surface);
  }
  .ttl {
    display: flex;
    flex-direction: column;
    line-height: 1.2;
    min-width: 0;
    margin-left: 4px;
  }
  .when {
    font-weight: 650;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .dims {
    font-size: 12.5px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .grow {
    flex: 1;
  }
  .tools {
    grid-area: tools;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 8px 6px;
    border-right: 1px solid var(--line);
    background: var(--surface);
    overflow-y: auto;
  }
  .tool {
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: var(--radius);
    background: transparent;
    color: var(--muted);
    cursor: pointer;
  }
  .tool:hover {
    color: var(--text);
    background: var(--surface-2);
  }
  .tool.on {
    background: var(--accent);
    color: var(--on-accent);
  }
  .props {
    grid-area: props;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 14px;
    min-height: 54px;
    padding: 6px 14px;
    border-bottom: 1px solid var(--line);
    background: var(--surface);
  }
  .group {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .group.end {
    margin-left: auto;
  }
  .hint {
    color: var(--muted);
    font-size: 14px;
  }
  .swatches {
    gap: 5px;
  }
  .sw {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: 2px solid var(--line);
    background: var(--c);
    cursor: pointer;
    padding: 0;
    position: relative;
  }
  .sw.on {
    border-color: var(--text);
    box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--text);
  }
  .sw.custom {
    background: conic-gradient(#e5322d, #ffd60a, #2bb673, #1e88e5, #8e44ad, #e5322d);
    overflow: hidden;
  }
  .sw.custom input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
    width: 100%;
    height: 100%;
  }
  .slider {
    font-size: 13.5px;
    color: var(--muted);
  }
  .slider input {
    width: 140px;
    accent-color: var(--accent);
  }
  .slider output {
    min-width: 2.2em;
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }
  .stage {
    grid-area: stage;
    position: relative;
    overflow: hidden;
    background: var(--canvas);
    min-height: 0;
  }
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    touch-action: none;
  }
  .msg {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: var(--muted);
    z-index: 1;
    padding: 24px;
    text-align: center;
  }
  .msg.error {
    color: var(--danger);
  }
  .text-edit {
    position: absolute;
    z-index: 3;
    min-width: 4em;
    margin: 0;
    padding: 0;
    border: 1.5px dashed var(--select);
    outline: none;
    background: rgba(255, 255, 255, 0.08);
    font-family: 'Manrope Variable', system-ui, sans-serif;
    font-weight: 700;
    line-height: 1.22;
    resize: none;
    overflow: hidden;
    field-sizing: content;
  }
  .text-edit.filled {
    background: var(--bgc);
  }
  .zoom {
    position: absolute;
    right: 12px;
    bottom: calc(12px + env(safe-area-inset-bottom));
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 3px;
    border-radius: var(--radius-lg);
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
  }
  .pct {
    min-width: 54px;
    height: 32px;
    border: 0;
    background: transparent;
    color: var(--text);
    font: 600 13px var(--font);
    font-variant-numeric: tabular-nums;
    cursor: pointer;
  }
  .danger {
    color: var(--danger);
  }

  /* Phones: tools along the bottom, properties above them */
  @media (max-width: 760px) {
    .editor {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto 1fr auto auto;
      grid-template-areas:
        'top'
        'stage'
        'props'
        'tools';
      padding-bottom: env(safe-area-inset-bottom);
    }
    .tools {
      flex-direction: row;
      border-right: 0;
      border-top: 1px solid var(--line);
      overflow-x: auto;
      overflow-y: hidden;
      padding: 6px 8px;
      scrollbar-width: none;
    }
    .tool {
      flex: none;
    }
    .props {
      border-bottom: 0;
      border-top: 1px solid var(--line);
      gap: 8px 10px;
      padding: 8px 10px;
    }
    .slider input {
      width: 110px;
    }
    .wide-only {
      display: none;
    }
    .zoom {
      bottom: 10px;
    }
  }
</style>
