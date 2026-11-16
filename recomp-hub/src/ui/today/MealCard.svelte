<script lang="ts">
  // The meals of the active day (today, or the night that began yesterday until its last meal):
  // the generator's plan at the times Shifts gives, the next one marked, each with its tea and a
  // one-tap ✓ Ate it; links to the week, the shopping list and Plan v7's menu.
  import { fmtDate } from '../../lib/i18n.svelte';
  import { settings } from '../../lib/settings.svelte';
  import { liveTimes, planDay } from '../../lib/todaydata.svelte';
  import { L } from '../../lib/tr.svelte';
  import { ui as hub } from '../../lib/ui.svelte';
  import { parseYmd, weekStart } from '../../modules/shiftclock/lib/time';
  import { ui as rc } from '../../modules/recomp/lib/ui.svelte';
  import { dayTeas } from '../../modules/meals/lib/dish';
  import { ui } from '../../modules/meals/lib/ui.svelte';
  import { week } from '../../modules/meals/lib/week.svelte';
  import WeekSlot from '../../modules/meals/ui/WeekSlot.svelte';
  import Icon from '../Icon.svelte';

  let { now, active, today }: { now: number; active: string; today: string } = $props();
  const ws = $derived(weekStart(active));
  $effect(() => {
    week.ensure(week.thisWeek());
  });
  const day = $derived(planDay(active));
  const times = $derived(liveTimes(active));
  const teas = $derived(day ? dayTeas(day, times) : {});
  // in time order: on a night that starts at 00:00 the on-shift box and the plate after it come first
  const slots = $derived(day ? day.slots.filter((s) => s.main).sort((a, b) => (times[a.slot] ?? a.at ?? 0) - (times[b.slot] ?? b.at ?? 0)) : []);
  const nextKey = $derived(slots.find((s) => s.main && !week.eaten(active, s.slot) && (times[s.slot] ?? 0) > now - 60 * 60_000)?.key ?? null);
  const title = $derived.by(() => {
    void settings.lang;
    return active === today ? L("Today's meals") : L("{0}'s night meals", fmtDate(parseYmd(active), { weekday: 'long' }));
  });
  function openWeek(v: 'week' | 'shop' = 'week') {
    hub.go('meals');
    week.shown = ws;
    week.day = active;
    ui.go(v);
  }
</script>

<section class="card mod-bar meals tplan" style="--mod:var(--m-meals)">
  <div class="row between wrap">
    <span class="label"><i class="dotc"></i>{title}</span>
    {#if day}<span class="small muted num">{L('{0} kcal · {1} g protein', Math.round(day.m.kcal).toLocaleString(settings.lang === 'pt' ? 'pt-PT' : 'en-GB'), Math.round(day.m.p))}</span>{/if}
  </div>
  {#if day}
    {#each slots as s (s.key)}<WeekSlot slot={s} {day} {ws} at={times[s.slot] ?? s.at} tea={teas[s.slot]} compact next={s.key === nextKey} />{/each}
    {#if !slots.length}<span class="small muted">{L('No meals planned for this day.')}</span>{/if}
  {:else}
    <span class="small muted">{L('Planning your week…')}</span>
  {/if}
  <div class="row wrap">
    <button class="btn small" type="button" onclick={() => openWeek('week')}>{L('This week')} <Icon name="next" size={18} /></button>
    <button class="btn small ghost" type="button" onclick={() => openWeek('shop')}><Icon name="shop" size={18} /> {L('Shopping list')}</button>
    <button class="btn small ghost" type="button" onclick={() => { hub.go('recomp'); rc.go('menu'); }}>{L('Plan v7 menu')}</button>
  </div>
</section>
