<script lang="ts">
  import { plansFor, store } from '../../lib/data.svelte';
  import { currentItems, itemsTouching, nextUp } from '../../lib/engine.ts';
  import type { PlanItem } from '../../lib/models.ts';
  import { ui } from '../../lib/ui.svelte';
  import { addDays, fmtDate, fmtDuration, fmtTime, parseYmd, today, WEEKDAYS_LONG, weekday } from '../../lib/time.ts';
  import BodyClock from '../BodyClock.svelte';
  import Icon from '../Icon.svelte';
  import ModeToggle from '../ModeToggle.svelte';

  const isToday = $derived(ui.date === today());
  const plans = $derived(plansFor(addDays(ui.date, -1), addDays(ui.date, 2)));
  const plan = $derived(plans.find((p) => p.date === ui.date)!);
  const ring = $derived(itemsTouching(plans, ui.date));
  const next = $derived(isToday ? nextUp(plans, ui.now) : (plan?.items.find((i) => i.kind !== 'nomeal') ?? null));
  const cur = $derived(isToday ? currentItems(plans, ui.now) : []);
  const hasRoster = $derived(Object.values(store.days).some((d) => !d.deleted));
  const type = $derived(plan?.typeId ? store.typeMap[plan.typeId] : null);

  const ICON: Record<string, string> = { sleep: 'sleep', nap: 'sleep', shift: 'shift', standby: 'shift', light: 'light', sunglasses: 'glasses', caffeine: 'coffee', meal: 'meal', snack: 'meal', nomeal: 'meal', walk: 'walk', leave: 'shift' };
  const SW: Record<string, string> = { 'day-night': 'Day → Night', 'night-off': 'Night → Off', 'night-day': 'Night → Day', 'quick-return': 'Quick return' };

  const center = $derived.by(() => {
    if (!isToday) return { top: `${WEEKDAYS_LONG[weekday(ui.date)].slice(0, 3)} ${ui.date.slice(8)}/${ui.date.slice(5, 7)}`, sub: plan?.shiftLabel || '' };
    const asleep = cur.find((i) => i.kind === 'sleep' || i.kind === 'nap');
    const shift = cur.find((i) => i.kind === 'shift');
    const short = (t: string) => t.split(' ·')[0].split(' ').slice(0, 2).join(' ').replace(/[—–-]$/, '').trim();
    const sub = asleep ? `${short(asleep.title)} until ${fmtTime(asleep.end!)}` : shift ? `On shift until ${fmtTime(shift.end!)}` : next ? `Next: ${short(next.title).toLowerCase()} ${fmtTime(next.start)}` : '';
    return { top: fmtTime(ui.now), sub };
  });

  const state = (it: PlanItem) => (!isToday ? '' : it.start <= ui.now && (it.end ?? it.start) > ui.now ? 'now' : (it.end ?? it.start) < ui.now ? 'past' : '');
  const legend = [
    ['sleep', 'Sleep'],
    ['nap', 'Nap'],
    ['shift', 'Shift'],
    ['light', 'Bright light'],
    ['walk', 'Walk'],
    ['meal', 'Meals'],
    ['caf', 'Caffeine cut-off'],
  ] as const;
</script>

<div class="page">
  <header class="row top">
    <div class="grow">
      <div class="label">{isToday ? 'Today' : WEEKDAYS_LONG[weekday(ui.date)]}</div>
      <h1 class="num">{fmtDate(ui.date)}</h1>
    </div>
    <button class="icon-btn" type="button" aria-label="Previous day" onclick={() => (ui.date = addDays(ui.date, -1))}><Icon name="left" /></button>
    {#if !isToday}<button class="btn small" type="button" onclick={() => (ui.date = today())}>Today</button>{/if}
    <button class="icon-btn" type="button" aria-label="Next day" onclick={() => (ui.date = addDays(ui.date, 1))}><Icon name="right" /></button>
    {#if !ui.wide}<ModeToggle compact />{/if}
  </header>

  {#if !hasRoster}
    <section class="card stack">
      <h2>Add your roster to get your plan</h2>
      <p class="muted" style="margin:0">Import your Excel or CSV roster, paste cells, use a rotation pattern, or tap days on the month calendar.</p>
      <div class="row wrap"><button class="btn primary" type="button" onclick={() => ui.go('roster')}><Icon name="upload" />Add roster</button></div>
    </section>
  {/if}

  {#if plan}
    <section class="shiftbar card">
      <span class="chip" style="background:{type?.color || 'var(--muted)'}">{type?.code || '–'}</span>
      <div class="grow">
        <div class="sl">{plan.shiftLabel}</div>
        <div class="row wrap badges">
          {#if plan.switchover}<span class="badge">{SW[plan.switchover]}</span>{/if}
          {#if plan.nightRun}<span class="badge soft">Night {plan.nightRun.index} of {plan.nightRun.length} starts tonight</span>{/if}
          {#if plan.afterNight}<span class="badge soft">After a night shift</span>{/if}
          {#if plan.walk}<span class="badge soft">Walk day</span>{/if}
          <span class="badge soft num">☀ {fmtTime(plan.sunrise)}–{fmtTime(plan.sunset)}</span>
        </div>
      </div>
      <button class="btn small" type="button" onclick={() => (ui.editDate = ui.date)}>Edit day</button>
    </section>

    <div class="cols">
    <div class="stack colL">
    <section class="clockwrap" class:flat={ui.theme.clock === 'channels' || ui.theme.clock === 'meter'}>
      <BodyClock date={ui.date} items={ring} now={ui.now} {isToday} sunrise={plan.sunrise} sunset={plan.sunset} palette={ui.palette} clock={ui.theme.clock} centerTop={center.top} centerSub={center.sub} />
      {#if ui.theme.clock !== 'channels'}
        <div class="legend">
          {#each legend as [k, l] (k)}<span><i style="background: var(--{k})"></i>{l}</span>{/each}
        </div>
      {/if}
    </section>

    {#if next}
      <section class="next">
        <div class="row">
          <span class="label onacc grow">{isToday ? `Next up · in ${fmtDuration(next.start - ui.now)}` : 'First up'}</span>
          <span class="num t">{fmtTime(next.start)}{next.end ? `–${fmtTime(next.end)}` : ''}</span>
        </div>
        <div class="nt">{next.title}</div>
        <div class="nw">{next.why}</div>
      </section>
    {/if}
    </div>

    <section class="stack">
      <h2>Plan for the day</h2>
      <ol class="tl">
        {#each plan.items as it (it.id)}
          <li class={state(it)}>
            <span class="tm num">{fmtTime(it.start)}{#if it.end}<small>–{fmtTime(it.end)}{parseYmd(ui.date).getDate() !== new Date(it.end).getDate() ? '⁺' : ''}</small>{/if}</span>
            <span class="ic" style="color: var(--{it.kind === 'caffeine' ? 'caf' : it.kind === 'snack' || it.kind === 'nomeal' ? 'meal' : it.kind === 'sunglasses' || it.kind === 'leave' ? 'muted' : it.kind})"><Icon name={ICON[it.kind] || 'clock'} size={20} /></span>
            <span class="tx">
              <b>{it.title}</b>
              <span class="muted">{it.why}</span>
            </span>
          </li>
        {/each}
      </ol>
    </section>
    </div>
  {/if}
</div>

<style>
  .top {
    align-items: flex-end;
  }
  .cols {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  @media (min-width: 1100px) {
    .cols {
      display: grid;
      grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
      align-items: start;
    }
    .colL {
      position: sticky;
      top: 0;
    }
  }
  .shiftbar {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
  }
  .sl {
    font-weight: 700;
  }
  .badges {
    gap: 6px;
    margin-top: 4px;
  }
  .clockwrap {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .clockwrap.flat {
    background: var(--surface);
    border: 1px solid var(--line);
    padding: 14px;
    border-radius: var(--radius-lg);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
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
    width: 10px;
    height: 10px;
    border-radius: 50%;
    display: inline-block;
  }
  .next {
    background: var(--accent);
    color: var(--on-accent);
    border-radius: var(--radius-lg);
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  :global([data-mode='night']) .next {
    background: var(--surface2);
    color: var(--text);
    border: 1px solid var(--accent);
  }
  :global([data-mode='night']) .next .onacc {
    color: var(--accent);
  }
  :global([data-theme='lux'][data-mode='day']) .next {
    background: var(--text);
    color: var(--bg);
  }
  :global([data-theme='hypnogram']) .next {
    background: var(--surface);
    color: var(--text);
    border: 1.5px solid var(--danger);
  }
  :global([data-theme='hypnogram']) .next .onacc {
    color: var(--danger);
  }
  .onacc {
    color: inherit;
    opacity: 0.9;
  }
  .next .t {
    font-size: 18px;
    font-weight: 700;
  }
  .nt {
    font-family: var(--font-display);
    font-style: var(--display-style);
    font-size: 22px;
    font-weight: 600;
  }
  .nw {
    font-size: 14px;
    opacity: 0.92;
  }
  .tl {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .tl li {
    display: grid;
    grid-template-columns: 62px 28px minmax(0, 1fr);
    gap: 8px;
    padding: 10px 4px;
    border-bottom: 1px solid var(--line);
    align-items: start;
  }
  .tl li.past {
    opacity: 0.5;
  }
  .tl li.now {
    background: var(--surface2);
    border-radius: var(--radius);
  }
  .tm {
    font-weight: 700;
    display: flex;
    flex-direction: column;
    font-size: 14px;
  }
  .tm small {
    font-weight: 500;
    color: var(--muted);
  }
  .tx {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 14px;
  }
  .tx .muted {
    font-size: 13px;
  }
</style>
