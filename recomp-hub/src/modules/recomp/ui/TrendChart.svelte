<script lang="ts">
  // recomp.html's weight trend: daily weights as dots, the 7-day average as the line, the target as
  // a dashed line when it is in range, a crosshair and tooltip under the finger.
  import { L } from '../../../lib/tr.svelte';
  import { addDays, chartPoints, dateOf, fmtKg, type Log } from '../lib/log';
  import { locale } from '../lib/text';

  let { log, end, rangeDays, sel, version = 0 }: { log: Log; end: string; rangeDays: number; sel: string; version?: number } = $props();

  const W = 600;
  const H = 240;
  const Lp = 44;
  const R = 12;
  const T = 12;
  const B = 26;

  const start = $derived(addDays(end, -(rangeDays - 1)));
  const pts = $derived.by(() => {
    void version;
    return chartPoints(log, end, rangeDays);
  });
  const fmtShort = $derived(new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short' }));
  const fmtLong = $derived(new Intl.DateTimeFormat(locale(), { weekday: 'short', day: 'numeric', month: 'short' }));

  const geo = $derived.by(() => {
    if (!pts.length) return null;
    const tgt = log.settings.target;
    const vals = pts.map((p) => p.w);
    let lo = Math.min(...vals);
    let hi = Math.max(...vals);
    const showT = !!tgt && tgt >= lo - 4;
    if (showT) lo = Math.min(lo, tgt!);
    const span = Math.max(2, hi - lo);
    lo = Math.floor(lo - span * 0.1);
    hi = Math.ceil(hi + span * 0.1);
    const step = hi - lo > 12 ? 4 : hi - lo > 6 ? 2 : 1;
    const grid: number[] = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) grid.push(v);
    const every = rangeDays <= 28 ? 7 : rangeDays <= 84 ? 14 : 60;
    const ticks: number[] = [];
    for (let x = rangeDays - 1; x >= 0; x -= every) ticks.push(x);
    return { lo, hi, grid, ticks, showT, tgt };
  });
  const X = (x: number) => Lp + (W - Lp - R) * (rangeDays === 1 ? 0 : x / (rangeDays - 1));
  const Y = (v: number) => (geo ? T + (H - T - B) * (1 - (v - geo.lo) / (geo.hi - geo.lo)) : 0);
  const line = $derived(pts.map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(p.a).toFixed(1)).join(' '));
  const last = $derived(pts[pts.length - 1]);

  let svg: SVGSVGElement | undefined = $state();
  let hover = $state<(typeof pts)[number] | null>(null);
  let tipAt = $state({ left: 0, top: 0 });
  function near(ev: PointerEvent) {
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const sx = ((ev.clientX - r.left) / r.width) * W;
    let best = null;
    let bd = 1e9;
    for (const p of pts) {
      const dx = Math.abs(X(p.x) - sx);
      if (dx < bd) {
        bd = dx;
        best = p;
      }
    }
    if (!best) return;
    hover = best;
    tipAt = { left: (X(best.x) / W) * r.width, top: (Y(best.w) / H) * r.height };
  }
</script>

{#if !pts.length || !geo}
  <p class="muted small empty">{L('Log a weight and the trend starts here. The 7-day average is the number to watch, not the daily reading.')}</p>
{:else}
  <div class="tchart">
    <svg bind:this={svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={L('Weight over the last {0} days: latest 7-day average {1} kg', rangeDays, fmtKg(last.a))}>
      {#each geo.grid as v (v)}
        <line x1={Lp} x2={W - R} y1={Y(v)} y2={Y(v)} class="gl" />
        <text x={Lp - 8} y={Y(v) + 4} text-anchor="end">{v}</text>
      {/each}
      {#each geo.ticks as x (x)}<text x={X(x)} y={H - 6} text-anchor="middle">{fmtShort.format(dateOf(addDays(start, x)))}</text>{/each}
      {#if geo.showT}
        <line x1={Lp} x2={W - R} y1={Y(geo.tgt!)} y2={Y(geo.tgt!)} class="tl" />
        <text x={W - R} y={Y(geo.tgt!) - 6} text-anchor="end">{L('target {0} kg', geo.tgt!)}</text>
      {/if}
      <path d={line} class="avg" />
      {#each pts as p (p.k)}<circle cx={X(p.x).toFixed(1)} cy={Y(p.w).toFixed(1)} r={p.k === sel ? 5.5 : 4} class="pt" fill-opacity={p.k === sel ? 1 : 0.45} />{/each}
      <text x={Math.min(W - R, X(last.x) + 2)} y={Y(last.a) - 10} text-anchor="end" class="endl">{fmtKg(last.a)}</text>
      {#if hover}<line x1={X(hover.x)} x2={X(hover.x)} y1={T} y2={H - B} class="xh" />{/if}
      <rect x={Lp} y={T} width={W - Lp - R} height={H - T - B} fill="transparent" role="presentation" onpointermove={near} onpointerdown={near} onpointerleave={() => (hover = null)} />
    </svg>
    {#if hover}<div class="tip" style={`left:${tipAt.left}px;top:${tipAt.top}px`}>{fmtLong.format(dateOf(hover.k))} · {fmtKg(hover.w)} kg · {L('avg')} {fmtKg(hover.a)}</div>{/if}
  </div>
{/if}
<div class="legend">
  <span><i class="dotw"></i>{L('Daily weight')}</span><span><i class="ln"></i>{L('7-day average')}</span>
  {#if geo?.showT}<span><i class="dash"></i>{L('Target')}</span>{:else if log.settings.target && pts.length}<span>{L('Target {0} kg is below this range', log.settings.target)}</span>{/if}
</div>

<style>
  .tchart {
    position: relative;
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
    touch-action: pan-y;
  }
  text {
    font: 600 11px var(--font-num);
    fill: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .gl {
    stroke: var(--line);
  }
  .tl {
    stroke: var(--rc-target);
    stroke-width: 2;
    stroke-dasharray: 6 5;
  }
  .avg {
    fill: none;
    stroke: var(--rc-weight);
    stroke-width: 2.25;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .pt {
    fill: var(--rc-weight);
    stroke: var(--surface-solid);
    stroke-width: 2;
  }
  .endl {
    font-size: 12px;
    font-weight: 800;
    fill: var(--text);
  }
  .xh {
    stroke: var(--muted);
  }
  .tip {
    position: absolute;
    pointer-events: none;
    background: var(--surface-solid);
    border: 1px solid var(--line-strong);
    border-radius: 8px;
    padding: 6px 10px;
    font: 600 12.5px var(--font-num);
    white-space: nowrap;
    transform: translate(-50%, -115%);
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
  }
  .empty {
    margin: 0;
    padding: 24px 0;
    text-align: center;
  }
  .legend {
    display: flex;
    gap: 14px;
    flex-wrap: wrap;
    font-size: 12.5px;
    color: var(--muted);
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .dotw {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--rc-weight);
    opacity: 0.55;
  }
  .ln {
    width: 18px;
    height: 2px;
    background: var(--rc-weight);
  }
  .dash {
    width: 18px;
    border-top: 2px dashed var(--rc-target);
  }
</style>
