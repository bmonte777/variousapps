<script lang="ts">
  import { heightUnit, heightVal, speedUnit, speedVal } from '../lib/geo';
  import type { Media, Track } from '../lib/models';
  import { ui } from '../lib/ui.svelte';

  let { track, media = [], colorBy, onscrub, canvasEl = $bindable() }: { track: Track; media?: Media[]; colorBy: 'height' | 'speed'; onscrub: (t: number) => void; canvasEl?: HTMLCanvasElement } = $props();

  let wrap: HTMLDivElement;
  let width = $state(360);
  const H = 96;

  $effect(() => {
    const ro = new ResizeObserver(() => (width = Math.max(200, wrap.clientWidth)));
    ro.observe(wrap);
    return () => ro.disconnect();
  });

  function css(name: string) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
  }

  function lerp(a: string, b: string, t: number) {
    const pa = parse(a);
    const pb = parse(b);
    if (!pa || !pb) return a;
    return `rgb(${Math.round(pa[0] + (pb[0] - pa[0]) * t)},${Math.round(pa[1] + (pb[1] - pa[1]) * t)},${Math.round(pa[2] + (pb[2] - pa[2]) * t)})`;
  }
  function parse(c: string): number[] | null {
    const m = /^#([0-9a-f]{6})$/i.exec(c);
    if (!m) return null;
    return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  }
  function ramp(v: number) {
    const lo = css('--track-lo');
    const mid = css('--track-mid');
    const hi = css('--track-hi');
    return v < 0.5 ? lerp(lo, mid, v * 2) : lerp(mid, hi, (v - 0.5) * 2);
  }

  $effect(() => {
    const cv = canvasEl;
    if (!cv) return;
    void ui.theme;
    void ui.night;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(width * dpr);
    cv.height = Math.round(H * dpr);
    const g = cv.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, width, H);
    const n = track.t.length;
    if (n < 2) return;
    const t0 = track.t[0];
    const t1 = track.t[n - 1];
    const maxH = Math.max(5, ...track.h);
    const vals = colorBy === 'height' ? track.h : track.spd;
    const maxV = Math.max(1, ...vals);
    const x = (t: number) => ((t - t0) / (t1 - t0 || 1)) * width;
    const y = (h: number) => H - 14 - (Math.max(0, h) / maxH) * (H - 26);
    // grid
    g.strokeStyle = css('--line');
    g.lineWidth = 1;
    for (let k = 1; k <= 3; k++) {
      const yy = y((maxH * k) / 4);
      g.beginPath();
      g.moveTo(0, yy);
      g.lineTo(width, yy);
      g.stroke();
    }
    // coloured area
    for (let i = 0; i < n - 1; i++) {
      const xa = x(track.t[i]);
      const xb = x(track.t[i + 1]);
      g.fillStyle = ramp(vals[i] / maxV);
      g.globalAlpha = 0.32;
      g.beginPath();
      g.moveTo(xa, H - 14);
      g.lineTo(xa, y(track.h[i]));
      g.lineTo(xb, y(track.h[i + 1]));
      g.lineTo(xb, H - 14);
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = ramp(vals[i] / maxV);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(xa, y(track.h[i]));
      g.lineTo(xb, y(track.h[i + 1]));
      g.stroke();
    }
    // photo / video marks
    g.fillStyle = css('--accent');
    for (let i = 0; i < n; i++) if (track.photo[i]) g.fillRect(x(track.t[i]) - 1, H - 12, 2, 6);
    g.fillStyle = css('--accent2');
    for (const m of media) if (m.trackT != null) g.fillRect(x(m.trackT) - 1.5, 2, 3, 6);
    // labels
    g.fillStyle = css('--muted');
    g.font = `11px ${css('--font-num')}`;
    g.fillText(`${Math.round(heightVal(maxH))} ${heightUnit()}`, 4, 12);
    g.textAlign = 'right';
    g.fillText(colorBy === 'height' ? 'colour: height' : `colour: speed (max ${speedVal(maxV).toFixed(0)} ${speedUnit()})`, width - 4, 12);
  });

  const cursorX = $derived.by(() => {
    const n = track.t.length;
    if (n < 2) return 0;
    return ((ui.replayT - track.t[0]) / (track.t[n - 1] - track.t[0] || 1)) * width;
  });

  let dragging = false;
  function scrubAt(e: PointerEvent) {
    const r = wrap.getBoundingClientRect();
    const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const n = track.t.length;
    onscrub(track.t[0] + f * (track.t[n - 1] - track.t[0]));
  }
</script>

<div
  class="strip"
  bind:this={wrap}
  role="slider"
  tabindex="0"
  aria-label="Height over time"
  aria-valuenow={Math.round(ui.replayT)}
  onpointerdown={(e) => {
    dragging = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    scrubAt(e);
  }}
  onpointermove={(e) => dragging && scrubAt(e)}
  onpointerup={() => (dragging = false)}
  onpointercancel={() => (dragging = false)}
>
  <canvas bind:this={canvasEl} style="width:{width}px;height:{H}px"></canvas>
  <span class="cursor" style="left:{cursorX}px"></span>
</div>

<style>
  .strip {
    position: relative;
    width: 100%;
    height: 96px;
    border-radius: var(--radius);
    background: var(--surface2);
    border: var(--border) solid var(--line);
    overflow: hidden;
    touch-action: none;
    cursor: ew-resize;
  }
  :global([data-theme='golden']) .strip {
    border: 0;
  }
  canvas {
    display: block;
  }
  .cursor {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    margin-left: -1px;
    background: var(--text);
    opacity: 0.85;
    pointer-events: none;
  }
</style>
