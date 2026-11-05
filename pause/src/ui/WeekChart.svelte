<script lang="ts">
  import type { DayRecord } from '../lib/stats.svelte';

  let { days, goal = 8 }: { days: DayRecord[]; goal?: number } = $props();

  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const W = 520;
  const H = 236;
  const left = 22;
  const right = 10;
  const top = 20;
  const baseline = 168;
  const slot = (W - left - right) / 7;

  function weekday(date: string): string {
    const [y, m, d] = date.split('-').map(Number);
    return weekdays[new Date(y, (m || 1) - 1, d || 1).getDay()] ?? '';
  }

  const max = $derived(Math.max(3, ...days.map((d) => Math.max(d.taken, d.skipped))));
  const plotH = $derived(baseline - top);
  const maxWater = $derived(Math.max(goal, ...days.map((d) => d.water)));
</script>

<svg class="week-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Breaks taken and skipped over the last seven days">
  {#each [0.25, 0.5, 0.75, 1] as tick}
    <line
      x1={left}
      x2={W - right}
      y1={baseline - plotH * tick}
      y2={baseline - plotH * tick}
      style="stroke:var(--line)"
      stroke-width="0.7"
      stroke-dasharray="2 5"
    />
  {/each}
  <line x1={left} x2={W - right} y1={baseline} y2={baseline} style="stroke:var(--line-strong)" stroke-width="0.8" />

  {#each days as day, i}
    {@const cx = left + slot * i + slot / 2}
    {@const takenH = (day.taken / max) * plotH}
    {@const skippedH = (day.skipped / max) * plotH}
    <rect
      x={cx - 10}
      y={baseline - takenH}
      width="9"
      height={Math.max(takenH, day.taken ? 2 : 0)}
      rx="2.5"
      style="fill:var(--accent)"
      opacity={i === days.length - 1 ? 1 : 0.72}
    />
    <rect
      x={cx + 1}
      y={baseline - skippedH}
      width="9"
      height={Math.max(skippedH, day.skipped ? 2 : 0)}
      rx="2.5"
      style="fill:var(--line-strong)"
      opacity={i === days.length - 1 ? 0.95 : 0.6}
    />
    <text x={cx} y={baseline + 17} text-anchor="middle" class="day-label" class:today={i === days.length - 1}>
      {weekday(day.date)}
    </text>
    <text x={cx} y={baseline + 31} text-anchor="middle" class="day-number">
      {day.date.slice(8).replace(/^0/, '')}
    </text>
    <circle
      cx={cx}
      cy={209 - (day.water / maxWater) * 16}
      r="2.4"
      style="fill:var(--water)"
      opacity={day.water ? 0.85 : 0.15}
    />
  {/each}

  <text x={left} y={11} class="axis-label">BREAKS</text>
  <text x={W - right} y={229} text-anchor="end" class="axis-label">WATER · {maxWater} max</text>
</svg>

<div class="legend">
  <span><i style="background:var(--accent)"></i>Taken</span>
  <span><i style="background:var(--line-strong)"></i>Skipped</span>
  <span><i class="dot" style="background:var(--water)"></i>Glasses</span>
</div>

<style>
  .week-chart {
    width: 100%;
    height: auto;
    display: block;
    overflow: visible;
  }
  .day-label {
    font-family: var(--font-ui);
    font-size: 9px;
    font-weight: 650;
    fill: var(--muted);
    letter-spacing: 0.03em;
  }
  .day-label.today {
    fill: var(--text);
    font-weight: 800;
  }
  .day-number {
    font-family: var(--font-num);
    font-size: 7.5px;
    fill: var(--faint);
  }
  .axis-label {
    font-family: var(--font-ui);
    font-size: 7.5px;
    font-weight: 650;
    letter-spacing: 0.14em;
    fill: var(--faint);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    margin-top: 2px;
    color: var(--muted);
    font-size: 10.5px;
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .legend i {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    display: inline-block;
  }
  .legend i.dot {
    border-radius: 50%;
  }
</style>
