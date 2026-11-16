<script lang="ts">
  import { L, tx } from '../../../../lib/tr.svelte';
  import PageHead from '../../../../ui/PageHead.svelte';
  import { plansFor, store } from '../../lib/data.svelte';
  import { itemsTouching } from '../../lib/engine.ts';
  import { kindColor } from '../../lib/themes';
  import { ui } from '../../lib/ui.svelte';
  import { addDays, at, fmtDuration, fmtShortDate, fmtTime, HOUR, today, weekStart, WEEKDAYS } from '../../lib/time.ts';
  import Icon from '../Icon.svelte';

  const start = $derived(weekStart(ui.weekOf));
  const days = $derived(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
  const plans = $derived(plansFor(addDays(start, -1), addDays(start, 7)));
  const SW: Record<string, string> = { 'day-night': 'Day → Night', 'night-off': 'Night → Off', 'night-day': 'Night → Day', 'quick-return': 'Quick return' };
  const BLOCKS = ['shift', 'standby', 'sleep', 'nap', 'walk', 'light'];

  function col(date: string) {
    const d0 = at(date, 0);
    const d1 = at(date, 1440);
    const span = d1 - d0;
    const items = itemsTouching(plans, date).filter((i) => i.end && BLOCKS.includes(i.kind));
    return items.map((i) => {
      const s = Math.max(i.start, d0);
      const e = Math.min(i.end!, d1);
      return { id: i.id, kind: i.kind, top: ((s - d0) / span) * 100, h: ((e - s) / span) * 100, title: `${tx(i.title)} ${fmtTime(i.start)}–${fmtTime(i.end!)}` };
    });
  }
  function sleepTotal(date: string) {
    const d0 = at(date, 0);
    const d1 = at(date, 1440);
    let ms = 0;
    for (const i of itemsTouching(plans, date)) if ((i.kind === 'sleep' || i.kind === 'nap') && i.end) ms += Math.max(0, Math.min(i.end, d1) - Math.max(i.start, d0));
    return ms;
  }
  const nowPct = $derived(((ui.now - at(today(), 0)) / (24 * HOUR)) * 100);
</script>

<div class="page">
  <PageHead kicker={L('Week')} title={`${fmtShortDate(start)} – ${fmtShortDate(addDays(start, 6))}`}>
    {#snippet actions()}
      <button class="iconbtn" type="button" aria-label={L('Previous week')} onclick={() => (ui.weekOf = addDays(start, -7))}><Icon name="left" /></button>
      {#if start !== weekStart(today())}<button class="btn small" type="button" onclick={() => (ui.weekOf = today())}>{L('This week')}</button>{/if}
      <button class="iconbtn" type="button" aria-label={L('Next week')} onclick={() => (ui.weekOf = addDays(start, 7))}><Icon name="right" /></button>
    {/snippet}
  </PageHead>

  <div class="week">
    <div class="axis num" aria-hidden="true">
      {#each [0, 6, 12, 18, 24] as h (h)}<span style="top:{(h / 24) * 100}%">{String(h).padStart(2, '0')}</span>{/each}
    </div>
    {#each days as d, i (d)}
      {@const p = plans.find((x) => x.date === d)}
      {@const t = p?.typeId ? store.typeMap[p.typeId] : null}
      <button class="day" class:sw={!!p?.switchover} class:today={d === today()} type="button" onclick={() => ui.openDay(d)} aria-label={L('Open {0} {1}', L(WEEKDAYS[i]), fmtShortDate(d))}>
        <span class="hd">
          <span class="wd">{L(WEEKDAYS[i])}</span>
          <span class="dt num">{fmtShortDate(d)}</span>
          <span class="chip" style="background:{t?.color || 'var(--track)'}; color:{t ? '#fff' : 'var(--muted)'}">{t?.code || '·'}</span>
        </span>
        <span class="bar">
          {#each [6, 12, 18] as h (h)}<i class="grid" style="top:{(h / 24) * 100}%"></i>{/each}
          {#each col(d) as b (b.id)}
            <i class="blk {b.kind}" title={b.title} style="top:{b.top}%; height:{b.h}%; background:{kindColor(ui.palette, b.kind)}"></i>
          {/each}
          {#if d === today()}<i class="now" style="top:{nowPct}%"></i>{/if}
        </span>
        <span class="ft">
          {#if p?.switchover}<span class="badge">{L(SW[p.switchover])}</span>{/if}
          <span class="muted num">{L('{0} sleep', fmtDuration(sleepTotal(d)))}</span>
          {#if p?.walk}<span class="muted">{L('walk')}</span>{/if}
        </span>
      </button>
    {/each}
  </div>

  <div class="legend">
    {#each [['shift', 'Shift'], ['sleep', 'Sleep'], ['nap', 'Nap'], ['walk', 'Walk'], ['light', 'Bright light / daylight']] as [k, l] (k)}<span><i style="background:var(--{k})"></i>{L(l)}</span>{/each}
    <span><i class="swk"></i>{L('Switch-over day')}</span>
  </div>
</div>

<style>
  .week {
    display: grid;
    grid-template-columns: 26px repeat(7, minmax(0, 1fr));
    gap: 4px;
    position: relative;
  }
  .axis {
    position: relative;
    margin-top: 76px;
    height: 420px;
    font-size: 10px;
    color: var(--muted);
  }
  .axis span {
    position: absolute;
    transform: translateY(-50%);
  }
  .day {
    display: flex;
    flex-direction: column;
    gap: 6px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    padding: 6px 3px;
    min-width: 0;
    text-align: center;
  }
  .day.sw {
    border: 2px solid var(--accent);
    background: var(--surface2);
  }
  .day.today .wd {
    color: var(--accent);
  }
  .hd {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    height: 64px;
  }
  .wd {
    font-weight: 700;
    font-size: 13px;
    text-transform: var(--label-case);
    letter-spacing: var(--label-tracking);
  }
  .dt {
    font-size: 11px;
    color: var(--muted);
  }
  .bar {
    position: relative;
    height: 420px;
    background: var(--track);
    border-radius: calc(var(--radius) * 0.5);
    overflow: hidden;
  }
  .bar i {
    position: absolute;
    left: 0;
    right: 0;
  }
  .bar .grid {
    height: 1px;
    background: var(--line);
  }
  .bar .blk.light,
  .bar .blk.walk {
    left: auto;
    width: 30%;
  }
  .bar .blk.shift,
  .bar .blk.standby {
    width: 40%;
    right: auto;
  }
  .bar .blk.sleep,
  .bar .blk.nap {
    left: 40%;
    right: 30%;
  }
  .bar .now {
    height: 2px;
    background: var(--danger);
  }
  .ft {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    font-size: 11px;
    min-height: 54px;
  }
  .ft .badge {
    font-size: 10px;
    padding: 0 5px;
    white-space: normal;
    height: auto;
    min-height: 20px;
    line-height: 1.1;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    font-size: 12px;
    color: var(--muted);
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .legend i {
    width: 12px;
    height: 12px;
    display: inline-block;
    border-radius: 3px;
  }
  .legend .swk {
    border: 2px solid var(--accent);
  }
  @media (max-width: 520px) {
    .bar,
    .axis {
      height: 360px;
    }
    .wd {
      font-size: 11px;
    }
  }
</style>
