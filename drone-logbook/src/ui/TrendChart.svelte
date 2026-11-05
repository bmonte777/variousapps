<script lang="ts">
  let {
    values,
    labels = [],
    unit = '',
    watch,
    retire,
    digits = 0,
    height = 120,
  }: { values: number[]; labels?: string[]; unit?: string; watch?: number; retire?: number; digits?: number; height?: number } = $props();

  const W = 360;
  const pts = $derived(values.map((v, i) => ({ v, i })).filter((p) => p.v > 0));
  const max = $derived(Math.max(retire ?? 0, watch ?? 0, ...pts.map((p) => p.v)) * 1.12 || 1);
  const x = (i: number) => (values.length <= 1 ? W / 2 : 24 + (i / (values.length - 1)) * (W - 36));
  const y = (v: number) => height - 18 - (v / max) * (height - 30);
  const path = $derived(pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(''));
  // simple moving trend (last 5)
  const trend = $derived.by(() => {
    if (pts.length < 4) return '';
    const out: string[] = [];
    pts.forEach((p, k) => {
      const win = pts.slice(Math.max(0, k - 4), k + 1);
      const avg = win.reduce((s, q) => s + q.v, 0) / win.length;
      out.push(`${k ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(avg).toFixed(1)}`);
    });
    return out.join('');
  });
</script>

{#if pts.length}
  <svg viewBox="0 0 {W} {height}" class="tc" role="img" aria-label="Trend">
    {#if retire}<line x1="20" x2={W} y1={y(retire)} y2={y(retire)} class="lim r" /><text x={W - 2} y={y(retire) - 3} text-anchor="end" class="lt r">retire</text>{/if}
    {#if watch}<line x1="20" x2={W} y1={y(watch)} y2={y(watch)} class="lim w" /><text x={W - 2} y={y(watch) - 3} text-anchor="end" class="lt w">watch</text>{/if}
    <line x1="20" x2={W} y1={height - 18} y2={height - 18} class="axis" />
    {#if trend}<path d={trend} class="trend" />{/if}
    <path d={path} class="line" />
    {#each pts as p (p.i)}
      <circle cx={x(p.i)} cy={y(p.v)} r="3.4" class="dot" class:hi={retire != null && p.v >= retire} class:mid={watch != null && p.v >= watch && (retire == null || p.v < retire)}><title>{labels[p.i] || ''}: {p.v.toFixed(digits)} {unit}</title></circle>
    {/each}
    <text x="2" y="12" class="lt">{max.toFixed(digits)} {unit}</text>
    {#if labels.length}<text x="24" y={height - 4} class="lt">{labels[0]}</text><text x={W - 2} y={height - 4} text-anchor="end" class="lt">{labels[labels.length - 1]}</text>{/if}
  </svg>
{:else}
  <div class="muted small">No data yet.</div>
{/if}

<style>
  .tc {
    width: 100%;
    height: auto;
    display: block;
    background: var(--surface2);
    border-radius: var(--radius);
  }
  .axis {
    stroke: var(--line-strong);
  }
  .lim {
    stroke-dasharray: 4 4;
    stroke-width: 1.2;
  }
  .lim.w {
    stroke: var(--warn);
  }
  .lim.r {
    stroke: var(--danger);
  }
  .line {
    fill: none;
    stroke: var(--accent);
    stroke-width: 2;
    stroke-linejoin: round;
  }
  .trend {
    fill: none;
    stroke: var(--accent2);
    stroke-width: 3;
    opacity: 0.45;
  }
  .dot {
    fill: var(--accent);
  }
  .dot.mid {
    fill: var(--warn);
  }
  .dot.hi {
    fill: var(--danger);
  }
  .lt {
    fill: var(--muted);
    font-size: 10.5px;
    font-family: var(--font-num);
  }
  .lt.w {
    fill: var(--warn);
  }
  .lt.r {
    fill: var(--danger);
  }
  .small {
    font-size: 13px;
  }
</style>
