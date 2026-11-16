<script lang="ts">
  // Today's menu day (Monday's menu on a Monday…) with each meal at the time Shifts gives it.
  import Icon from '../../../ui/Icon.svelte';
  import { L } from '../../../lib/tr.svelte';
  import { ui as hub } from '../../../lib/ui.svelte';
  import { store } from '../../shiftclock/lib/data.svelte';
  import { fmtTime, today as scToday } from '../../shiftclock/lib/time';
  import { mealDay } from '../lib/mealday';
  import { MENU } from '../lib/plandata';
  import { markup, mealMacro, menuDay } from '../lib/text';
  import { ui } from '../lib/ui.svelte';
  import { daySummary } from '../../../lib/clock.svelte';
  import { dayMarks } from '../../../lib/daymarks';
  import { parseYmd } from '../../shiftclock/lib/time';
  import SunPath from '../../../ui/SunPath.svelte';

  let { compact = false }: { compact?: boolean } = $props();
  let now = $state(Date.now());
  $effect(() => {
    const id = setInterval(() => (now = Date.now()), 60_000);
    return () => clearInterval(id);
  });
  const date = $derived.by(() => {
    void now;
    return scToday();
  });
  const md = $derived.by(() => {
    void store.version;
    return mealDay(date);
  });
  const day = $derived(menuDay(MENU.find((d) => d.id === md.menuId)!));
  const KIND: Record<string, string> = { day: 'Day shift', night: 'Night shift', off: 'Day off', switch: 'Switching back after the last night' };
  const rows = $derived(md.slots.map((s) => ({ ...s, meal: day.meals.find((m) => m.slot === s.slot)! })));
  const nextIdx = $derived(rows.findIndex((r) => r.at != null && r.at > now));
  // Circadian: the day's v7 meals on the sun-path, with your sleep and shift from Shifts
  const sun = $derived.by(() => {
    if (compact || hub.theme.clock !== 'sunpath') return null;
    void store.version;
    const plan = daySummary(date).plan;
    if (!plan) return null;
    const marks = dayMarks(date)
      .filter((m) => m.kind !== 'meal')
      .concat(rows.filter((r) => r.at != null).map((r) => ({ kind: 'meal' as const, start: r.at!, title: L(r.slot) })));
    return { marks, plan, dayStart: parseYmd(date).getTime() };
  });

  // links in the meal text open the recipe
  function onClick(e: MouseEvent) {
    const a = (e.target as HTMLElement).closest('a');
    if (!a) return;
    e.preventDefault();
    const id = (a.getAttribute('href') || '').slice(1);
    if (hub.route.view !== 'recomp') hub.go('recomp');
    ui.go('recipes', null, id);
  }
</script>

<section class="card mod-bar tmeals" style="--mod:var(--m-meals)" onclick={onClick} role="presentation">
  <div class="row between wrap">
    <span class="label"><i class="dotc"></i>{L("Today's meals")} · {day.day} · {day.theme}</span>
    <span class="small muted">{L(KIND[md.kind])}</span>
  </div>
  {#if sun}<SunPath marks={sun.marks} dayStart={sun.dayStart} sunrise={sun.plan.sunrise} sunset={sun.plan.sunset} {now} />{/if}
  {#each rows as r, i (r.slot)}
    <div class="mrow" class:next={i === nextIdx} class:skip={r.at == null}>
      <span class="num tm">{r.at != null ? fmtTime(r.at) : '—'}</span>
      <div class="grow">
        <span class="slot">{L(r.slot)}{#if r.at != null && !r.shifts}<span class="tiny muted">&nbsp;· {L('plan clock')}</span>{/if}</span>
        <span class="mname">{@html markup(r.meal.name)}</span>
        {#if !compact && r.meal.desc}<span class="small muted">{@html markup(r.meal.desc)}</span>{/if}
        {#if !compact}<span class="tiny muted">{mealMacro(r.meal)}</span>{/if}
      </div>
    </div>
  {/each}
  <span class="tiny muted">{md.roster ? L('Times from your roster in Shifts; “plan clock” times follow v7’s clock from your wake-up.') : L('Add your roster in Shifts and the meals follow your shifts. Until then, the plan’s day-off clock.')}</span>
  {#if compact}
    <div class="row wrap">
      <button class="btn small" onclick={(e) => { e.stopPropagation(); hub.go('recomp'); ui.go('menu'); }}>{L('7-day menu')} <Icon name="next" size={18} /></button>
      <button class="btn small ghost" onclick={(e) => { e.stopPropagation(); hub.go('recomp'); ui.go('shop'); }}><Icon name="shop" size={18} /> {L('Shopping list')}</button>
    </div>
  {/if}
</section>

<style>
  .mrow {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    padding: 8px 0;
    border-top: 1px solid var(--line);
  }
  .mrow.next .tm,
  .mrow.next .slot {
    color: var(--accent-text);
  }
  .mrow.skip {
    opacity: 0.55;
  }
  .tm {
    width: 52px;
    font-size: 15px;
    flex: none;
  }
  .grow {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .slot {
    font-size: 12px;
    font-weight: 800;
    letter-spacing: var(--label-tracking);
    text-transform: var(--label-case);
    color: var(--muted);
  }
  .mname {
    font-weight: 700;
  }
  .tmeals :global(a) {
    color: var(--accent-text);
    text-decoration: none;
    border-bottom: 1px dotted currentColor;
  }
  .dotc {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--mod, var(--accent));
    margin-right: 6px;
    vertical-align: 1px;
  }
</style>
