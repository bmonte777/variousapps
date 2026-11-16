<script lang="ts">
  // Today's meals on Today: the generator's plan for today at the times Shifts (ShiftClock) gives,
  // the next meal marked, each with a tea for that moment (the Tea module's suggestion: caffeine-free
  // after the cut-off), one tap to tick it eaten, and the way to the week and the shopping list.
  import { L } from '../../../lib/tr.svelte';
  import { ui as hub } from '../../../lib/ui.svelte';
  import Icon from '../../../ui/Icon.svelte';
  import { ui as rc } from '../../recomp/lib/ui.svelte';
  import { store as shifts } from '../../shiftclock/lib/data.svelte';
  import { nowMs, today } from '../../shiftclock/lib/time';
  import { dayTeas } from '../lib/dish';
  import { ui } from '../lib/ui.svelte';
  import { week } from '../lib/week.svelte';
  import WeekSlot from './WeekSlot.svelte';

  let now = $state(nowMs());
  $effect(() => {
    const id = setInterval(() => (now = nowMs()), 60_000);
    return () => clearInterval(id);
  });
  const date = $derived.by(() => {
    void now;
    return today();
  });
  const ws = $derived(week.thisWeek());
  $effect(() => {
    week.ensure(ws);
  });
  const plan = $derived(week.plan(ws));
  const day = $derived(plan?.days.find((d) => d.date === date));
  const times = $derived.by(() => {
    void shifts.version;
    const live = week.days(ws).find((d) => d.date === date);
    return Object.fromEntries((live?.slots ?? day?.slots ?? []).map((s) => [s.slot, s.at]));
  });
  const teas = $derived(day ? dayTeas(day, times) : {});
  const nextKey = $derived(day?.slots.find((s) => s.main && (times[s.slot] ?? 0) > now)?.key ?? null);
  function openWeek(v: 'week' | 'shop' = 'week') {
    hub.go('meals');
    week.shown = ws;
    week.day = date;
    ui.go(v);
  }
</script>

<section class="card mod-bar meals tplan" style="--mod:var(--m-meals)">
  <div class="row between wrap">
    <span class="label"><i class="dotc"></i>{L("Today's meals")}</span>
    {#if day}<span class="small muted num">{L('{0} kcal · {1} g protein', Math.round(day.m.kcal).toLocaleString(), Math.round(day.m.p))}</span>{/if}
  </div>
  {#if day}
    {#each day.slots.filter((s) => s.main) as s (s.key)}<WeekSlot slot={s} {day} {ws} at={times[s.slot] ?? s.at} tea={teas[s.slot]} compact next={s.key === nextKey} />{/each}
    <span class="tiny muted">{L('From your weekly plan in Meals, at the times your roster in Shifts gives.')}</span>
  {:else}
    <span class="small muted">{L('Planning your week…')}</span>
  {/if}
  <div class="row wrap">
    <button class="btn small" type="button" onclick={() => openWeek('week')}>{L('This week')} <Icon name="next" size={18} /></button>
    <button class="btn small ghost" type="button" onclick={() => openWeek('shop')}><Icon name="shop" size={18} /> {L('Shopping list')}</button>
    <button class="btn small ghost" type="button" onclick={() => { hub.go('recomp'); rc.go('menu'); }}>{L('Plan v7 menu')}</button>
  </div>
</section>

<style>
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
