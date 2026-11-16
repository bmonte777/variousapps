<script lang="ts" module>
  export interface PathMark {
    kind: 'sleep' | 'nap' | 'shift' | 'workout' | 'walk' | 'meal' | 'caffeine' | 'light';
    start: number;
    end?: number;
    title: string;
  }
</script>

<script lang="ts">
  // Circadian's body clock: the day drawn as the sun's path. The upper arc runs from today's real
  // sunrise to sunset, the lower arc is the night under the horizon. Sleep, naps, the shift, the
  // workout and walk sit on it as bands; meals as dots; the caffeine cut-off as a marked tick.
  // The sun (or the moon, at night) shows where you are now.
  import { L } from '../lib/tr.svelte';
  import { fmtTime } from '../modules/shiftclock/lib/time';

  let {
    marks,
    dayStart,
    sunrise,
    sunset,
    now,
    showNow = true,
    compact = false,
  }: { marks: PathMark[]; dayStart: number; sunrise: number; sunset: number; now: number; showNow?: boolean; compact?: boolean } = $props();

  const W = 340;
  const CX = W / 2;
  const RX = 150;
  const HY = 104; // horizon
  const UP = 86; // height of the daylight arc
  const DN = 34; // depth of the night arc
  const H = HY + DN + 30;
  const DAY = 86_400_000;
  const dayEnd = $derived(dayStart + DAY);

  /** Point on the path for a moment in this day. */
  function pt(t: number): [number, number] {
    if (t >= sunrise && t <= sunset) {
      const f = (t - sunrise) / Math.max(1, sunset - sunrise);
      const a = Math.PI * (1 - f);
      return [CX + RX * Math.cos(a), HY - UP * Math.sin(a)];
    }
    const prevSet = t < sunrise ? sunset - DAY : sunset;
    const nextRise = t < sunrise ? sunrise : sunrise + DAY;
    const f = (t - prevSet) / Math.max(1, nextRise - prevSet);
    const a = -Math.PI * f;
    return [CX + RX * Math.cos(a), HY - DN * Math.sin(a)];
  }

  function path(t1: number, t2: number): string {
    const a = Math.max(dayStart, t1);
    const b = Math.min(dayEnd, t2);
    if (b <= a) return '';
    const n = Math.max(2, Math.ceil((b - a) / (8 * 60_000)));
    let d = '';
    for (let i = 0; i <= n; i++) {
      const [x, y] = pt(a + ((b - a) * i) / n);
      d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)} `;
    }
    return d;
  }

  const COLOR: Record<PathMark['kind'], string> = {
    sleep: 'var(--sleep)',
    nap: 'var(--nap)',
    shift: 'var(--shift)',
    workout: 'var(--m-workouts)',
    walk: 'var(--walk)',
    meal: 'var(--m-meals)',
    caffeine: 'var(--caf)',
    light: 'var(--light)',
  };
  const WIDTH: Partial<Record<PathMark['kind'], number>> = { sleep: 9, nap: 9, workout: 9, walk: 6, shift: 3, light: 4 };

  const bands = $derived(marks.filter((m) => m.end && WIDTH[m.kind]).sort((a, b) => (WIDTH[a.kind]! < WIDTH[b.kind]! ? -1 : 1)));
  const dots = $derived(marks.filter((m) => m.kind === 'meal' && m.start >= dayStart && m.start < dayEnd));
  const caf = $derived(marks.find((m) => m.kind === 'caffeine' && m.start >= dayStart && m.start < dayEnd));
  const isDay = $derived(now >= sunrise && now <= sunset);
  const nowIn = $derived(showNow && now >= dayStart && now < dayEnd);
  const sunPt = $derived(pt(now));
  const noon = $derived((sunrise + sunset) / 2);
  const cafPt = $derived(caf ? pt(caf.start) : null);
  const desc = $derived(
    marks
      .filter((m) => m.start < dayEnd && (m.end ?? m.start) >= dayStart)
      .map((m) => `${m.title} ${fmtTime(m.start)}${m.end ? '–' + fmtTime(m.end) : ''}`)
      .join(', '),
  );
  const track = $derived(path(dayStart, dayEnd));
</script>

<svg class="sunpath" class:compact viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${L('Body clock as the sun’s path')}: ${desc}`}>
  <!-- horizon and the two arcs -->
  <line x1="6" x2={W - 6} y1={HY} y2={HY} class="horizon" />
  <path d={path(Math.max(dayStart, sunrise), Math.min(dayEnd, sunset))} class="track day" />
  <path d={track} class="track" />
  {#each bands as b (b.kind + b.start)}
    <path d={path(b.start, b.end!)} stroke={COLOR[b.kind]} stroke-width={WIDTH[b.kind]} class="band" class:thin={b.kind === 'shift'}><title>{b.title} {fmtTime(b.start)}–{fmtTime(b.end!)}</title></path>
  {/each}
  {#each dots as m (m.start)}
    {@const p = pt(m.start)}
    <circle cx={p[0]} cy={p[1]} r="5" fill={COLOR.meal} class="dot"><title>{m.title} {fmtTime(m.start)}</title></circle>
  {/each}
  {#if cafPt}
    <g class="caf" transform={`translate(${cafPt[0].toFixed(1)} ${cafPt[1].toFixed(1)})`}>
      <line x1="0" y1="-11" x2="0" y2="11" stroke={COLOR.caffeine} stroke-width="2.5" stroke-linecap="round" />
      <circle r="4" fill="var(--surface-solid)" stroke={COLOR.caffeine} stroke-width="2" />
      <title>{caf!.title} {fmtTime(caf!.start)}</title>
    </g>
  {/if}
  <!-- labels: sunrise, solar noon, sunset, midnight -->
  <text x="4" y={H - 4} class="lbl" text-anchor="start">☀↑ {fmtTime(sunrise)}</text>
  <text x={W - 4} y={H - 4} class="lbl" text-anchor="end">{fmtTime(sunset)} ↓☀</text>
  <text x={CX} y={HY - UP + 22} class="lbl" text-anchor="middle">{fmtTime(noon)}</text>
  <text x={CX} y={H - 4} class="lbl" text-anchor="middle">☾ {fmtTime(sunset + (sunrise + DAY - sunset) / 2)}</text>
  {#if cafPt && caf}
    {@const dx = cafPt[0] - CX}
    {@const dy = cafPt[1] - HY}
    {@const len = Math.max(1, Math.hypot(dx, dy * 2))}
    <text x={cafPt[0] - (dx / len) * 22} y={cafPt[1] - ((dy * 2) / len) * 18 + 4} class="lbl caf-l" text-anchor={dx > 40 ? 'end' : dx < -40 ? 'start' : 'middle'}>☕ {fmtTime(caf.start)}</text>
  {/if}
  {#if nowIn}
    {#if isDay}
      <circle cx={sunPt[0]} cy={sunPt[1]} r="13" class="halo" />
      <circle cx={sunPt[0]} cy={sunPt[1]} r="8" class="sun" />
    {:else}
      <g transform={`translate(${sunPt[0].toFixed(1)} ${sunPt[1].toFixed(1)})`}>
        <circle r="8.5" class="moon" />
        <circle r="7.5" cx="3.6" cy="-2.6" class="moon-cut" />
      </g>
    {/if}
  {/if}
</svg>

<style>
  .sunpath {
    display: block;
    max-width: 560px;
    margin: 0 auto;
    overflow: visible;
  }
  .horizon {
    stroke: var(--line-strong);
    stroke-width: 1;
    stroke-dasharray: 2 4;
    opacity: 0.7;
  }
  .track {
    fill: none;
    stroke: var(--surface2);
    stroke-width: 9;
    stroke-linecap: round;
  }
  .track.day {
    stroke: color-mix(in srgb, var(--sun) 70%, var(--surface2));
  }
  .band {
    fill: none;
    stroke-linecap: round;
  }
  .band.thin {
    stroke-dasharray: 1 5;
  }
  .dot {
    stroke: var(--surface-solid);
    stroke-width: 2;
  }
  .lbl {
    font: 700 10.5px var(--font-num);
    fill: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .caf-l {
    fill: var(--caf);
  }
  .sun {
    fill: var(--accent);
    stroke: var(--surface-solid);
    stroke-width: 2.5;
  }
  :global(html[data-mode='day']) .sun {
    fill: #f5a524;
  }
  .halo {
    fill: color-mix(in srgb, #ffc857 30%, transparent);
  }
  .moon {
    fill: var(--accent);
  }
  .moon-cut {
    fill: var(--surface-solid);
  }
</style>
