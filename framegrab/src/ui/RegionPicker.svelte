<script lang="ts">
  // Picks an area of a frozen screenshot: drag across it, or click a window (Windows) to take
  // that window, or tap Full screen. Used by the Windows overlays and by Android after a capture.
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';

  interface Win {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    app: string;
  }
  interface R {
    x: number;
    y: number;
    w: number;
    h: number;
  }

  let {
    src,
    imgW,
    imgH,
    windows = [],
    confirm = false,
    loupe = true,
    onDone,
    onCancel,
    onFull,
  }: {
    src: string;
    imgW: number;
    imgH: number;
    windows?: Win[];
    confirm?: boolean;
    loupe?: boolean;
    onDone: (r: R) => void;
    onCancel: () => void;
    onFull?: () => void;
  } = $props();

  let boxW = $state(0);
  let boxH = $state(0);
  let imgEl = $state<HTMLImageElement | undefined>();
  let loupeEl = $state<HTMLCanvasElement | undefined>();

  // contain-fit of the picture inside the stage
  const disp = $derived.by(() => {
    if (!boxW || !boxH || !imgW || !imgH) return { x: 0, y: 0, w: 1, h: 1, k: 1 };
    const k = Math.min(boxW / imgW, boxH / imgH);
    const w = imgW * k;
    const h = imgH * k;
    return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h, k };
  });

  let phase = $state<'idle' | 'drawing' | 'adjust'>('idle');
  let rect = $state<R | null>(null);
  let hover = $state<Win | null>(null);
  let cursor = $state({ x: -999, y: -999, ix: 0, iy: 0, mouse: false });
  let start = { x: 0, y: 0, cx: 0, cy: 0 };
  let moved = false;
  let drag: null | { mode: string; ox: number; oy: number; r: R } = null;

  const shown = $derived(rect ?? (phase === 'idle' ? hover : null));

  function toImg(cx: number, cy: number) {
    const x = (cx - disp.x) / disp.k;
    const y = (cy - disp.y) / disp.k;
    return { x: Math.max(0, Math.min(imgW, x)), y: Math.max(0, Math.min(imgH, y)) };
  }

  function norm(ax: number, ay: number, bx: number, by: number): R {
    return { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) };
  }

  function rounded(r: R): R {
    const x = Math.max(0, Math.round(r.x));
    const y = Math.max(0, Math.round(r.y));
    return { x, y, w: Math.max(1, Math.min(imgW - x, Math.round(r.w))), h: Math.max(1, Math.min(imgH - y, Math.round(r.h))) };
  }

  function windowAt(x: number, y: number): Win | null {
    for (const w of windows) if (x >= w.x && y >= w.y && x < w.x + w.w && y < w.y + w.h) return w;
    return null;
  }

  function handleAt(cx: number, cy: number): string | null {
    if (!rect) return null;
    const x0 = disp.x + rect.x * disp.k;
    const y0 = disp.y + rect.y * disp.k;
    const x1 = x0 + rect.w * disp.k;
    const y1 = y0 + rect.h * disp.k;
    const t = cursor.mouse ? 9 : 22;
    const nx = Math.abs(cx - x0) < t ? 'w' : Math.abs(cx - x1) < t ? 'e' : '';
    const ny = Math.abs(cy - y0) < t ? 'n' : Math.abs(cy - y1) < t ? 's' : '';
    const inX = cx > x0 - t && cx < x1 + t;
    const inY = cy > y0 - t && cy < y1 + t;
    if ((nx || ny) && inX && inY) return ny + nx;
    if (cx > x0 && cx < x1 && cy > y0 && cy < y1) return 'move';
    return null;
  }

  function local(e: PointerEvent) {
    const el = e.currentTarget as HTMLElement;
    const b = el.getBoundingClientRect();
    return { cx: e.clientX - b.left, cy: e.clientY - b.top };
  }

  function down(e: PointerEvent) {
    if (e.button === 2) return;
    if (e.button !== 0) return;
    const { cx, cy } = local(e);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    cursor.mouse = e.pointerType === 'mouse';
    const p = toImg(cx, cy);
    if (phase === 'adjust' && rect) {
      const h = handleAt(cx, cy);
      if (h) {
        drag = { mode: h, ox: p.x, oy: p.y, r: { ...rect } };
        return;
      }
    }
    phase = 'drawing';
    moved = false;
    start = { x: p.x, y: p.y, cx, cy };
    rect = null;
  }

  function move(e: PointerEvent) {
    const { cx, cy } = local(e);
    const p = toImg(cx, cy);
    cursor = { x: cx, y: cy, ix: Math.floor(p.x), iy: Math.floor(p.y), mouse: e.pointerType === 'mouse' };
    if (drag && rect) {
      const dx = p.x - drag.ox;
      const dy = p.y - drag.oy;
      const r = { ...drag.r };
      if (drag.mode === 'move') {
        r.x = Math.max(0, Math.min(imgW - r.w, r.x + dx));
        r.y = Math.max(0, Math.min(imgH - r.h, r.y + dy));
        rect = r;
      } else {
        let x0 = r.x, y0 = r.y, x1 = r.x + r.w, y1 = r.y + r.h;
        if (drag.mode.includes('w')) x0 = Math.max(0, x0 + dx);
        if (drag.mode.includes('e')) x1 = Math.min(imgW, x1 + dx);
        if (drag.mode.includes('n')) y0 = Math.max(0, y0 + dy);
        if (drag.mode.includes('s')) y1 = Math.min(imgH, y1 + dy);
        rect = norm(x0, y0, x1, y1);
      }
    } else if (phase === 'drawing') {
      if (!moved && Math.hypot(cx - start.cx, cy - start.cy) > 5) moved = true;
      if (moved) rect = norm(start.x, start.y, p.x, p.y);
    } else if (phase === 'idle') {
      hover = windowAt(p.x, p.y);
    }
    if (loupe && cursor.mouse) drawLoupe();
  }

  function up(e: PointerEvent) {
    if (drag) {
      drag = null;
      return;
    }
    if (phase !== 'drawing') return;
    if (moved && rect && rect.w >= 4 && rect.h >= 4) {
      finishPick(rect);
    } else {
      const { cx, cy } = local(e);
      const p = toImg(cx, cy);
      const w = windowAt(p.x, p.y);
      finishPick(w ? { x: w.x, y: w.y, w: w.w, h: w.h } : { x: 0, y: 0, w: imgW, h: imgH });
    }
  }

  function finishPick(r: R) {
    rect = r;
    if (confirm) phase = 'adjust';
    else done();
  }

  function done() {
    if (!rect) rect = { x: 0, y: 0, w: imgW, h: imgH };
    onDone(rounded(rect));
  }

  function full() {
    if (onFull) onFull();
    else onDone({ x: 0, y: 0, w: imgW, h: imgH });
  }

  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (phase === 'adjust') {
        phase = 'idle';
        rect = null;
      } else onCancel();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      done();
    } else if (e.key === 'f' || e.key === 'F') {
      full();
    }
  }

  function drawLoupe() {
    if (!loupeEl || !imgEl || !imgEl.complete) return;
    const g = loupeEl.getContext('2d');
    if (!g) return;
    const size = loupeEl.width;
    const zoom = 8;
    const n = size / zoom;
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#000';
    g.fillRect(0, 0, size, size);
    g.drawImage(imgEl, cursor.ix - n / 2, cursor.iy - n / 2, n, n, 0, 0, size, size);
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 1;
    const c = size / 2;
    g.strokeRect(c - zoom / 2 + 0.5, c - zoom / 2 + 0.5, zoom - 1, zoom - 1);
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.beginPath();
    g.moveTo(c, 0);
    g.lineTo(c, c - zoom);
    g.moveTo(c, c + zoom);
    g.lineTo(c, size);
    g.moveTo(0, c);
    g.lineTo(c - zoom, c);
    g.moveTo(c + zoom, c);
    g.lineTo(size, c);
    g.stroke();
  }

  onMount(() => {
    const k = (e: KeyboardEvent) => key(e);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const sx = (v: number) => disp.x + v * disp.k;
  const sy = (v: number) => disp.y + v * disp.k;
  const loupeLeft = $derived(cursor.x + 150 > boxW ? cursor.x - 160 : cursor.x + 24);
  const loupeTop = $derived(cursor.y + 190 > boxH ? cursor.y - 200 : cursor.y + 24);
</script>

<div class="picker" bind:clientWidth={boxW} bind:clientHeight={boxH}>
  <img bind:this={imgEl} {src} alt="Frozen screen" draggable="false" style="left:{disp.x}px;top:{disp.y}px;width:{disp.w}px;height:{disp.h}px" />

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="stage"
    class:crosshair={phase !== 'adjust'}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointerleave={() => (cursor = { ...cursor, x: -999 })}
    oncontextmenu={(e) => {
      e.preventDefault();
      onCancel();
    }}
  >
    <svg width={boxW} height={boxH} class="shade">
      <path
        fill-rule="evenodd"
        d={`M0 0H${boxW}V${boxH}H0Z` + (shown ? `M${sx(shown.x)} ${sy(shown.y)}h${shown.w * disp.k}v${shown.h * disp.k}h${-shown.w * disp.k}Z` : '')}
      />
      {#if shown}
        <rect class="ants-a" x={sx(shown.x) + 0.5} y={sy(shown.y) + 0.5} width={Math.max(0, shown.w * disp.k - 1)} height={Math.max(0, shown.h * disp.k - 1)} />
        <rect class="ants-b" x={sx(shown.x) + 0.5} y={sy(shown.y) + 0.5} width={Math.max(0, shown.w * disp.k - 1)} height={Math.max(0, shown.h * disp.k - 1)} />
      {/if}
      {#if phase === 'adjust' && rect}
        {#each [[0, 0], [0.5, 0], [1, 0], [0, 0.5], [1, 0.5], [0, 1], [0.5, 1], [1, 1]] as [fx, fy]}
          <rect class="handle" x={sx(rect.x + rect.w * fx) - 6} y={sy(rect.y + rect.h * fy) - 6} width="12" height="12" />
        {/each}
      {/if}
    </svg>

    {#if shown}
      <div class="size" style="left:{sx(shown.x)}px;top:{Math.max(6, sy(shown.y) - 34)}px">
        {Math.round(shown.w)} × {Math.round(shown.h)}
        {#if !rect && hover}<span class="wname">{hover.title || hover.app}</span>{/if}
      </div>
    {/if}
  </div>

  {#if loupe && cursor.mouse && cursor.x > -900 && phase !== 'adjust'}
    <div class="loupe" style="left:{loupeLeft}px;top:{loupeTop}px">
      <canvas bind:this={loupeEl} width="136" height="136"></canvas>
      <div class="coords">{cursor.ix}, {cursor.iy}</div>
    </div>
  {/if}

  <div class="bar" role="toolbar" aria-label="Area picker">
    {#if phase === 'adjust'}
      <span class="hint">Drag the edges to adjust</span>
    {:else}
      <span class="hint">{windows.length ? 'Drag across an area, or click a window' : 'Drag across the area you want'}</span>
    {/if}
    <button class="ghost" onclick={onCancel}><Icon name="close" size={18} />Cancel</button>
    <button class="ghost" onclick={full}><Icon name="screen" size={18} />Full screen</button>
    {#if phase === 'adjust'}
      <button class="go" onclick={done}><Icon name="check" size={18} />Done</button>
    {/if}
  </div>
</div>

<style>
  .picker {
    position: fixed;
    inset: 0;
    background: #000;
    overflow: hidden;
    user-select: none;
    -webkit-user-select: none;
    touch-action: none;
    font-family: var(--font);
  }
  img {
    position: absolute;
    pointer-events: none;
    image-rendering: auto;
  }
  .stage {
    position: absolute;
    inset: 0;
  }
  .stage.crosshair {
    cursor: crosshair;
  }
  .shade {
    position: absolute;
    inset: 0;
  }
  .shade path {
    fill: rgba(0, 0, 0, 0.42);
  }
  .ants-a,
  .ants-b {
    fill: none;
    stroke-width: 1.5;
  }
  .ants-a {
    stroke: #fff;
  }
  .ants-b {
    stroke: #000;
    stroke-dasharray: 6 6;
    animation: march 0.6s linear infinite;
  }
  @keyframes march {
    to {
      stroke-dashoffset: -12;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .ants-b {
      animation: none;
    }
  }
  .handle {
    fill: #fff;
    stroke: #000;
    stroke-width: 1;
  }
  .size {
    position: absolute;
    padding: 4px 9px;
    border-radius: 4px;
    background: rgba(10, 10, 10, 0.78);
    color: #fff;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    pointer-events: none;
    max-width: 70vw;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .wname {
    margin-left: 8px;
    opacity: 0.75;
  }
  .loupe {
    position: absolute;
    pointer-events: none;
    border: 2px solid #fff;
    border-radius: 50%;
    width: 136px;
    height: 136px;
    overflow: hidden;
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.5);
  }
  .loupe canvas {
    display: block;
  }
  .coords {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 10px;
    text-align: center;
    font-size: 11px;
    color: #fff;
    text-shadow: 0 1px 2px #000;
    font-variant-numeric: tabular-nums;
  }
  .bar {
    position: absolute;
    left: 50%;
    bottom: max(20px, env(safe-area-inset-bottom));
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px;
    border-radius: 12px;
    background: rgba(18, 18, 20, 0.88);
    color: #fff;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.45);
    max-width: calc(100vw - 24px);
    flex-wrap: wrap;
    justify-content: center;
  }
  .hint {
    padding: 0 10px;
    font-size: 14px;
    opacity: 0.85;
  }
  .bar button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 40px;
    padding: 0 14px;
    border-radius: 8px;
    border: 0;
    font: 600 14px var(--font);
    cursor: pointer;
  }
  .ghost {
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
  }
  .ghost:hover {
    background: rgba(255, 255, 255, 0.18);
  }
  .go {
    background: var(--accent);
    color: var(--on-accent);
  }
  .bar button:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 2px;
  }
</style>
