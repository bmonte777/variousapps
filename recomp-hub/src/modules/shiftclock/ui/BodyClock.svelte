<script lang="ts">
  import { L, tx } from '../../../lib/tr.svelte';
  import type { PlanItem } from '../lib/models.ts';
  import type { ClockStyle, Palette } from '../lib/themes';
  import { kindColor } from '../lib/themes';
  import { at, fmtTime, HOUR } from '../lib/time.ts';

  let {
    date,
    items,
    now,
    isToday,
    sunrise,
    sunset,
    palette: p,
    clock,
    centerTop,
    centerSub,
  }: {
    date: string;
    items: PlanItem[];
    now: number;
    isToday: boolean;
    sunrise: number;
    sunset: number;
    palette: Palette;
    clock: ClockStyle;
    centerTop: string;
    centerSub: string;
  } = $props();

  const d0 = $derived(at(date, 0));
  const d1 = $derived(at(date, 1440));
  const frac = (t: number) => Math.min(1, Math.max(0, (t - d0) / (d1 - d0)));
  const C = 160;

  function pt(r: number, f: number) {
    const a = f * 2 * Math.PI - Math.PI / 2;
    return [C + r * Math.cos(a), C + r * Math.sin(a)];
  }
  function arc(r: number, f1: number, f2: number): string {
    if (f2 - f1 >= 0.9995) return `M ${C} ${C - r} A ${r} ${r} 0 1 1 ${C} ${C + r} A ${r} ${r} 0 1 1 ${C} ${C - r}`;
    const [x1, y1] = pt(r, f1);
    const [x2, y2] = pt(r, f2);
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${f2 - f1 > 0.5 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }

  interface Seg {
    kind: string;
    f1: number;
    f2: number;
    color: string;
    title: string;
  }
  const segs = $derived(
    items
      .filter((i) => i.end && i.kind !== 'nomeal')
      .map((i) => ({ kind: i.kind, f1: frac(i.start), f2: frac(i.end!), color: kindColor(p, i.kind), title: `${tx(i.title)} ${fmtTime(i.start)}–${fmtTime(i.end!)}` }) as Seg)
      .filter((s) => s.f2 > s.f1),
  );
  const marks = $derived(
    items
      .filter((i) => !i.end && i.start >= d0 && i.start < d1)
      .map((i) => ({ kind: i.kind, f: frac(i.start), color: kindColor(p, i.kind), title: `${tx(i.title)} ${fmtTime(i.start)}` })),
  );
  const ring = (kinds: string[]) => segs.filter((s) => kinds.includes(s.kind));
  const sunF = $derived([frac(sunrise), frac(sunset)] as const);
  const nowF = $derived(isToday ? frac(now) : -1);

  // ---- petals: dominant activity per hour ----
  const PRI = ['shift', 'sleep', 'nap', 'walk', 'standby'];
  const petals = $derived(
    Array.from({ length: 24 }, (_, h) => {
      const a = d0 + h * HOUR;
      const b = a + HOUR;
      let best = '';
      let bestOv = 0;
      for (const k of PRI) {
        let ov = 0;
        for (const it of items) if (it.kind === k && it.end) ov += Math.max(0, Math.min(b, it.end) - Math.max(a, it.start));
        if (ov > bestOv + 1 && ov >= HOUR * 0.4) {
          bestOv = ov;
          best = k;
        }
      }
      const meal = items.some((it) => (it.kind === 'meal' || it.kind === 'snack') && it.start >= a && it.start < b);
      const light = items.some((it) => it.kind === 'light' && it.end && Math.min(b, it.end) - Math.max(a, it.start) > HOUR * 0.4);
      const color = best ? kindColor(p, best) : meal ? p.meal : p.track;
      return { h, color, light, label: best || (meal ? L('meal') : L('awake')) };
    }),
  );

  // ---- channels (Hypnogram) ----
  const X0 = 48;
  const W = 300;
  const cx = (t: number) => X0 + frac(t) * W;
  const sleepTrace = $derived.by(() => {
    const ss = items.filter((i) => (i.kind === 'sleep' || i.kind === 'nap') && i.end).map((i) => ({ a: cx(i.start), b: cx(i.end!), deep: i.kind === 'sleep' })).filter((s) => s.b > s.a).sort((x, y) => x.a - y.a);
    const top = 96;
    let d = `M ${X0} ${top}`;
    for (const s of ss) d += ` H ${s.a.toFixed(1)} V ${s.deep ? 134 : 116} H ${s.b.toFixed(1)} V ${top}`;
    return d + ` H ${X0 + W}`;
  });

  // ---- meter (Lux): what light level suits now ----
  const luxLevel = $derived.by(() => {
    if (!isToday) return { i: -1, text: '' };
    const cur = items.filter((i) => i.end && i.start <= now && i.end > now);
    const has = (k: string) => cur.some((i) => i.kind === k);
    if (has('sleep') || has('nap')) return { i: 0, text: L('Asleep — keep it dark') };
    if (has('sunglasses')) return { i: 1, text: L('Keep light low — sunglasses on') };
    if (has('light')) return { i: 4, text: L('{0} — make it bright', tx(cur.find((i) => i.kind === 'light')!.title)) };
    if (has('walk')) return { i: 4, text: L('Out walking — soak up daylight') };
    const nextSleep = items.find((i) => i.kind === 'sleep' && i.start > now);
    if (nextSleep && nextSleep.start - now < 2 * HOUR) return { i: 1, text: L('Bed at {0} — dim, warm light', fmtTime(nextSleep.start)) };
    if (now > sunrise && now < sunset) return { i: 3, text: L('Daytime — normal to bright light') };
    return { i: 2, text: L('Evening — ordinary indoor light') };
  });
</script>

{#if clock === 'channels'}
  <svg class="chart" viewBox="0 0 362 236" role="img" aria-label={L('Today as six channels from 00:00 to 24:00')}>
    <defs>
      <pattern id="sc-hours" x={X0} y="0" width={W / 24} height="236" patternUnits="userSpaceOnUse"><line x1="0.25" y1="0" x2="0.25" y2="236" stroke={p.track} stroke-width="0.6" /></pattern>
    </defs>
    <rect x={X0} y="18" width={W} height="214" fill="url(#sc-hours)" />
    <g stroke={p.line} stroke-width="1">
      {#each [0, 6, 12, 18, 24] as h (h)}<line x1={X0 + (W * h) / 24} y1="18" x2={X0 + (W * h) / 24} y2="232" />{/each}
      {#each [52, 86, 144, 176, 204] as y (y)}<line x1={X0} y1={y} x2={X0 + W} y2={y} />{/each}
    </g>
    <g font-family="var(--font-num)" font-size="9" fill={p.muted}>
      {#each [0, 6, 12, 18, 24] as h (h)}<text x={X0 + (W * h) / 24} y="12" text-anchor="middle">{String(h).padStart(2, '0')}</text>{/each}
      <text x="0" y="39">{L('DAYLT')}</text><text x="0" y="73">{L('SHIFT')}</text><text x="0" y="119">{L('SLEEP')}</text><text x="0" y="164">{L('LIGHT')}</text><text x="0" y="194">{L('MEALS')}</text><text x="0" y="222">{L('CAFF')}</text>
    </g>
    <rect x={X0 + sunF[0] * W} y="26" width={Math.max(0, (sunF[1] - sunF[0]) * W)} height="20" fill={p.sun} />
    <path d="M {X0} 46 H {X0 + sunF[0] * W} L {X0 + sunF[0] * W + 6} 30 H {X0 + sunF[1] * W - 6} L {X0 + sunF[1] * W} 46 H {X0 + W}" fill="none" stroke={p.light} stroke-width="1.2" />
    {#each ring(['shift', 'standby']) as s (s.f1)}
      <rect x={X0 + s.f1 * W} y="60" width={(s.f2 - s.f1) * W} height="20" fill={s.kind === 'standby' ? 'none' : p.shift} stroke={p.shift} stroke-dasharray={s.kind === 'standby' ? '3 2' : 'none'}><title>{s.title}</title></rect>
    {/each}
    <path d={sleepTrace} fill="none" stroke={p.sleep} stroke-width="1.8" />
    <g font-family="var(--font-num)" font-size="7" fill={p.muted}><text x="351" y="99">{L('AW')}</text><text x="351" y="119">{L('NAP')}</text><text x="351" y="137">{L('SL')}</text></g>
    {#each ring(['light']) as s (s.f1)}<rect x={X0 + s.f1 * W} y="152" width={(s.f2 - s.f1) * W} height="16" fill={p.light}><title>{s.title}</title></rect>{/each}
    {#each ring(['walk']) as s (s.f1)}<rect x={X0 + s.f1 * W} y="152" width={(s.f2 - s.f1) * W} height="16" fill={p.walk}><title>{s.title}</title></rect>{/each}
    {#each ring(['sunglasses']) as s (s.f1)}<rect x={X0 + s.f1 * W} y="152" width={Math.max(3, (s.f2 - s.f1) * W)} height="16" fill="none" stroke={p.text}><title>{s.title}</title></rect>{/each}
    {#each marks.filter((m) => m.kind === 'meal' || m.kind === 'snack') as m (m.f)}
      <line x1={X0 + m.f * W} y1="200" x2={X0 + m.f * W} y2={m.kind === 'snack' ? 190 : 180} stroke={p.meal} stroke-width="2.2"><title>{m.title}</title></line>
    {/each}
    {#each marks.filter((m) => m.kind === 'caffeine') as m (m.f)}
      <rect x={X0} y="212" width={m.f * W} height="12" fill={p.caf} opacity="0.55" />
      <line x1={X0 + m.f * W} y1="208" x2={X0 + m.f * W} y2="230" stroke={p.text} stroke-width="1.5"><title>{m.title}</title></line>
    {/each}
    {#if nowF >= 0}
      <line x1={X0 + nowF * W} y1="18" x2={X0 + nowF * W} y2="232" stroke={p.danger} stroke-width="1.5" />
      <rect x={X0 + nowF * W - 19} y="17" width="38" height="12" fill={p.danger} />
      <text x={X0 + nowF * W} y="26" text-anchor="middle" font-family="var(--font-num)" font-size="8.5" font-weight="600" fill={p.bg}>{fmtTime(now)}</text>
    {/if}
  </svg>
{:else if clock === 'meter'}
  <div class="meter">
    <div class="big display num">{centerTop}</div>
    <div class="sub">{isToday ? luxLevel.text : centerSub}</div>
    {#if isToday}
      <div class="scale" aria-label={L('Light level to aim for')}>
        {#each ['1 lx', '10', '100', '1 000', '10 000'] as l, i (l)}
          <div class="cell" class:on={luxLevel.i === i} style="background: {[p.track, p.surface2, p.sun, p.light, p.accent][i]}"></div>
        {/each}
      </div>
      <div class="scale-l num">{#each ['dark', '10 lx', '100', '1 000', '10 000'] as l, i (l)}<span class:on={luxLevel.i === i}>{l}</span>{/each}</div>
    {/if}
    <div class="bar" role="img" aria-label={L('The day from 00:00 to 24:00')}>
      <span class="sunband" style="left:{sunF[0] * 100}%; width:{(sunF[1] - sunF[0]) * 100}%; background:{p.sun}"></span>
      {#each segs.filter((s) => ['shift', 'sleep', 'nap', 'walk', 'standby'].includes(s.kind)) as s (s.kind + s.f1)}
        <span class="blk" title={s.title} style="left:{s.f1 * 100}%; width:{(s.f2 - s.f1) * 100}%; background:{s.color}"></span>
      {/each}
      {#each ring(['light']) as s (s.f1)}<span class="lt" title={s.title} style="left:{s.f1 * 100}%; width:{(s.f2 - s.f1) * 100}%; background:{p.light}"></span>{/each}
      {#each marks.filter((m) => m.kind === 'meal' || m.kind === 'snack') as m (m.f)}<span class="tick" title={m.title} style="left:{m.f * 100}%; background:{p.meal}"></span>{/each}
      {#if nowF >= 0}<span class="now" style="left:{nowF * 100}%; background:{p.accent}"></span>{/if}
    </div>
    <div class="hours num"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
  </div>
{:else}
  <svg class="clock" viewBox="0 0 320 320" role="img" aria-label={L('Body clock for {0}', date)}>
    {#if clock === 'dial'}
      <circle cx={C} cy={C} r="157" fill={p.surface} stroke={p.line} />
      <circle cx={C} cy={C} r="144" fill="none" stroke={p.line} stroke-width="0.8" />
      {#each Array.from({ length: 24 }, (_, i) => i) as h (h)}
        <line x1={C} y1="4" x2={C} y2={h % 6 === 0 ? 17 : 12} stroke={p.text} stroke-width={h % 6 === 0 ? 1.6 : 1} transform="rotate({h * 15} {C} {C})" />
      {/each}
      <path d={arc(150, sunF[0], sunF[1])} stroke={p.sun} stroke-width="8" fill="none" />
      {#each ring(['shift', 'standby']) as s (s.f1)}<path d={arc(132, s.f1, s.f2)} stroke={s.color} stroke-width="10" fill="none" stroke-dasharray={s.kind === 'standby' ? '4 3' : 'none'}><title>{s.title}</title></path>{/each}
      {#each ring(['sleep', 'nap']) as s (s.f1)}<path d={arc(112, s.f1, s.f2)} stroke={s.color} stroke-width="16" fill="none"><title>{s.title}</title></path>{/each}
      {#each ring(['light', 'walk', 'sunglasses']) as s (s.f1)}<path d={arc(94, s.f1, s.f2)} stroke={s.color} stroke-width="5" fill="none"><title>{s.title}</title></path>{/each}
      {#each marks as m (m.kind + m.f)}
        {@const q = pt(150, m.f)}
        {#if m.kind === 'caffeine'}<rect x={q[0] - 4} y={q[1] - 4} width="8" height="8" fill={m.color} transform="rotate(45 {q[0]} {q[1]})"><title>{m.title}</title></rect>
        {:else if m.kind !== 'leave'}<circle cx={q[0]} cy={q[1]} r="4" fill={m.color}><title>{m.title}</title></circle>{/if}
      {/each}
      {#if nowF >= 0}
        {@const a = pt(140, nowF - 0.006)}
        {@const b = pt(140, nowF + 0.006)}
        <polygon points="{C},{C} {a[0]},{a[1]} {b[0]},{b[1]}" fill={p.text} opacity="0.45" />
      {/if}
      <g font-family="var(--font-display)" font-size="13" fill={p.muted} text-anchor="middle">
        <text x={C} y="90">XXIV</text><text x="236" y="165">VI</text><text x={C} y="242">XII</text><text x="84" y="165">XVIII</text>
      </g>
      <circle cx={C} cy={C} r="5" fill={p.accent} />
      <text x={C} y="196" text-anchor="middle" font-family="var(--font-display)" font-size="24" font-weight="600" fill={p.text}>{centerTop}</text>
      <text x={C} y="214" text-anchor="middle" font-family="var(--font-ui)" font-size="11" fill={p.muted}>{centerSub}</text>
    {:else if clock === 'petals'}
      {#each petals as pe (pe.h)}
        <ellipse cx={C} cy="62" rx="14" ry="46" fill={pe.color} stroke={p.bg} stroke-width="2" transform="rotate({pe.h * 15 + 7.5} {C} {C})"><title>{String(pe.h).padStart(2, '0')}:00 {pe.label}</title></ellipse>
      {/each}
      {#each petals.filter((x) => x.light) as pe (pe.h)}<circle cx={C} cy="30" r="5" fill={p.light} transform="rotate({pe.h * 15 + 7.5} {C} {C})" />{/each}
      <circle cx={C} cy={C} r="62" fill={p.bg} />
      {#if nowF >= 0}
        {@const q = pt(150, nowF)}
        <line x1={C} y1={C} x2={q[0]} y2={q[1]} stroke={p.accent} stroke-width="2" stroke-linecap="round" />
        <circle cx={q[0]} cy={q[1]} r="5" fill={p.accent} />
        <circle cx={C} cy={C} r="58" fill={p.bg} />
      {/if}
      <g font-family="var(--font-ui)" font-size="9" fill={p.muted} text-anchor="middle"><text x={C} y="112">00</text><text x="210" y="163">06</text><text x={C} y="214">12</text><text x="110" y="163">18</text></g>
      <text x={C} y="168" text-anchor="middle" font-family="var(--font-display)" font-style="var(--display-style)" font-size="38" fill={p.text}>{centerTop}</text>
      <text x={C} y="188" text-anchor="middle" font-family="var(--font-ui)" font-size="10" fill={p.muted}>{centerSub}</text>
    {:else}
      <circle cx={C} cy={C} r="150" fill="none" stroke={p.track} stroke-width="2" />
      <path d={arc(150, sunF[0], sunF[1])} stroke={p.sun} stroke-width="6" fill="none" />
      <circle cx={C} cy={C} r="132" fill="none" stroke={p.track} stroke-width="14" />
      {#each ring(['shift', 'standby']) as s (s.f1)}<path d={arc(132, s.f1, s.f2)} stroke={s.color} stroke-width="14" fill="none" opacity={s.kind === 'standby' ? 0.6 : 1}><title>{s.title}</title></path>{/each}
      {#each ring(['light', 'walk', 'sunglasses']) as s (s.f1)}<path d={arc(116, s.f1, s.f2)} stroke={s.color} stroke-width="6" fill="none"><title>{s.title}</title></path>{/each}
      <circle cx={C} cy={C} r="98" fill="none" stroke={p.track} stroke-width="18" />
      {#each ring(['sleep', 'nap']) as s (s.f1)}<path d={arc(98, s.f1, s.f2)} stroke={s.color} stroke-width="18" fill="none"><title>{s.title}</title></path>{/each}
      {#each marks as m (m.kind + m.f)}
        {@const q = pt(150, m.f)}
        {#if m.kind === 'caffeine'}<rect x={q[0] - 4.5} y={q[1] - 4.5} width="9" height="9" fill={m.color} transform="rotate(45 {q[0]} {q[1]})"><title>{m.title}</title></rect>
        {:else if m.kind !== 'leave'}<circle cx={q[0]} cy={q[1]} r="5" fill={m.color}><title>{m.title}</title></circle>{/if}
      {/each}
      {#if nowF >= 0}
        {@const q = pt(150, nowF)}
        <line x1={C} y1={C} x2={q[0]} y2={q[1]} stroke={p.text} stroke-width="1.5" stroke-dasharray="2 4" />
        <circle cx={q[0]} cy={q[1]} r="7" fill={p.accent} stroke={p.bg} stroke-width="3" />
      {/if}
      <g font-family="var(--font-ui)" font-size="9" fill={p.muted} text-anchor="middle"><text x={C} y="78">00</text><text x="246" y="163">06</text><text x={C} y="250">12</text><text x="74" y="163">18</text></g>
      <text x={C} y="162" text-anchor="middle" font-family="var(--font-display)" font-weight="var(--display-weight)" font-size="40" fill={p.text}>{centerTop}</text>
      <text x={C} y="184" text-anchor="middle" font-family="var(--font-ui)" font-size="10.5" fill={p.muted}>{centerSub}</text>
    {/if}
  </svg>
{/if}

<style>
  .clock {
    width: min(100%, 340px);
    height: auto;
    display: block;
    margin: 0 auto;
  }
  .chart {
    width: 100%;
    max-width: 560px;
    height: auto;
    display: block;
    margin: 0 auto;
  }
  .meter {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .big {
    font-size: clamp(72px, 22vw, 120px);
    line-height: 0.9;
    letter-spacing: -0.05em;
  }
  .sub {
    font-weight: 600;
    font-size: 15px;
  }
  .scale {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 3px;
    margin-top: 6px;
  }
  .scale .cell {
    height: 14px;
  }
  .scale .cell.on {
    outline: 2px solid var(--text);
    outline-offset: 1px;
  }
  .scale-l {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    font-size: 10px;
    color: var(--muted);
  }
  .scale-l .on {
    color: var(--text);
    font-weight: 700;
  }
  .bar {
    position: relative;
    height: 44px;
    background: var(--track);
    margin-top: 14px;
    overflow: visible;
  }
  .bar span {
    position: absolute;
    top: 0;
    bottom: 0;
  }
  .bar .sunband {
    top: auto;
    height: 6px;
    bottom: -8px;
  }
  .bar .lt {
    height: 7px;
    bottom: auto;
  }
  .bar .tick {
    width: 3px;
    top: auto;
    bottom: 0;
    height: 14px;
  }
  .bar .now {
    width: 3px;
    top: -6px;
    bottom: -6px;
  }
  .hours {
    display: flex;
    justify-content: space-between;
    font-size: 10px;
    color: var(--muted);
    margin-top: 8px;
  }
</style>
