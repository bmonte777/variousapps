<script lang="ts">
  import { fmtShort } from '../lib/dates';
  let {
    points,
    fit,
    target,
    unit = '',
    height = 170,
    label,
  }: { points: { date: string; value: number }[]; fit?: (d: string) => number; target?: (d: string) => number; unit?: string; height?: number; label: string } = $props();
  const W = 600;
  const PAD = 40;
  const t0 = $derived(points.length ? new Date(points[0].date).getTime() : 0);
  const t1 = $derived(points.length ? Math.max(t0 + 86400000, new Date(points[points.length - 1].date).getTime()) : 1);
  const vals = $derived([...points.map((p) => p.value), ...(fit && points.length ? [fit(points[0].date), fit(points[points.length - 1].date)] : [])]);
  const lo = $derived(Math.floor(Math.min(...vals) - 1));
  const hi = $derived(Math.ceil(Math.max(...vals) + 1));
  const x = (d: string) => PAD + ((new Date(d).getTime() - t0) / (t1 - t0)) * (W - PAD - 10);
  const y = (v: number) => 10 + (1 - (v - lo) / Math.max(0.1, hi - lo)) * (height - 20);
  const path = $derived(points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' '));
</script>

{#if points.length}
  <svg class="chart" viewBox={`0 0 ${W} ${height + 24}`} role="img" aria-label={label}>
    {#each [lo, (lo + hi) / 2, hi] as g (g)}
      <line x1={PAD} x2={W - 10} y1={y(g)} y2={y(g)} stroke="var(--line)" stroke-width="1" />
      <text x={PAD - 6} y={y(g) + 4} text-anchor="end">{Math.round(g * 10) / 10}</text>
    {/each}
    {#if target && points.length > 1}
      <line x1={x(points[0].date)} y1={y(target(points[0].date))} x2={x(points[points.length - 1].date)} y2={y(target(points[points.length - 1].date))} stroke="var(--ok)" stroke-width="2" stroke-dasharray="2 5" />
    {/if}
    {#if fit && points.length > 1}
      <line x1={x(points[0].date)} y1={y(fit(points[0].date))} x2={x(points[points.length - 1].date)} y2={y(fit(points[points.length - 1].date))} stroke="var(--muted)" stroke-width="2" stroke-dasharray="7 5" />
    {/if}
    <path d={path} fill="none" stroke="var(--accent-text)" stroke-width="3" stroke-linejoin="round" />
    {#each points as p (p.date)}
      <circle cx={x(p.date)} cy={y(p.value)} r="4.5" fill="var(--surface)" stroke="var(--accent-text)" stroke-width="2.5"><title>{fmtShort(p.date)}: {p.value}{unit}</title></circle>
    {/each}
    <text x={PAD} y={height + 18}>{fmtShort(points[0].date)}</text>
    <text x={W - 10} y={height + 18} text-anchor="end">{fmtShort(points[points.length - 1].date)}</text>
  </svg>
{/if}
