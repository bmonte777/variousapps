<script lang="ts">
  // Today — one screen that answers "what now?" for a shift worker (Phase 7):
  //  - Now: what is happening (sleep/nap window, the shift, a meal due) and the next thing to do,
  //    with its one-tap action (✓ Ate it, Start the workout) and the few things after it;
  //  - the sun-path body clock (Shifts), today's workout (Workouts), the meals of the active day
  //    with their teas (Meals), today's targets against what's eaten so far (Recomp), the weight
  //    and walk quick-log, the streak and dishes unlocked, Tea for now with the running brew, and
  //    the week at a glance.
  // The phone shows one column, the most urgent card first (lib/todaydash.ts › phoneOrder); a
  // tablet or PC two columns — the day on the left, what to do on the right, most urgent first.
  // Night shifts: the night that began yesterday stays the "active day" for meals, targets and the
  // caffeine cut-off until its last meal (lib/todaydash.ts › activeDay).
  import { clock, daySummary } from '../../lib/clock.svelte';
  import { fmtDate, t } from '../../lib/i18n.svelte';
  import { phoneOrder, wideOrder, type CardId } from '../../lib/todaydash';
  import { dash } from '../../lib/todaydata.svelte';
  import { tx } from '../../lib/tr.svelte';
  import { ui } from '../../lib/ui.svelte';
  import QuickLog from '../../modules/recomp/ui/QuickLog.svelte';
  import { keyOf } from '../../modules/recomp/lib/log';
  import { recomp } from '../../modules/recomp/lib/store.svelte';
  import TodayTea from '../../modules/tea/ui/TodayTea.svelte';
  import { brew } from '../../modules/tea/lib/brew.svelte';
  import { store } from '../../modules/shiftclock/lib/data.svelte';
  import { nowMs, parseYmd, today as scToday } from '../../modules/shiftclock/lib/time';
  import { data as kettle } from '../../modules/kettle/lib/data.svelte';
  import { week } from '../../modules/meals/lib/week.svelte';
  import PageHead from '../PageHead.svelte';
  import ClockCard from '../today/ClockCard.svelte';
  import FuelCard from '../today/FuelCard.svelte';
  import MealCard from '../today/MealCard.svelte';
  import NowCard from '../today/NowCard.svelte';
  import StreakCard from '../today/StreakCard.svelte';
  import SyncCard from '../today/SyncCard.svelte';
  import WeekCard from '../today/WeekCard.svelte';
  import WorkoutCard from '../today/WorkoutCard.svelte';

  let now = $state(nowMs());
  $effect(() => {
    const id = setInterval(() => (now = nowMs()), 30_000);
    return () => clearInterval(id);
  });
  const date = $derived.by(() => {
    void now;
    return scToday();
  });
  const greet = $derived.by(() => {
    const h = new Date(now).getHours();
    return h < 5 ? t('today.night') : h < 12 ? t('today.morning') : h < 19 ? t('today.afternoon') : t('today.evening');
  });

  const d = $derived.by(() => {
    void store.version;
    void kettle.plans;
    void week.s;
    return dash(now, date);
  });
  const sumToday = $derived.by(() => {
    void store.version;
    return daySummary(date);
  });
  const sumActive = $derived.by(() => {
    void store.version;
    return d.active === date ? sumToday : daySummary(d.active);
  });

  const order = $derived.by(() => {
    const meal = d.nn.current.find((i) => i.kind === 'meal') ?? d.items.filter((i) => i.kind === 'meal' && i.start > now).sort((a, b) => a.start - b.start)[0];
    const work = d.items.filter((i) => i.kind === 'workout' && (i.end ?? i.start) > now).sort((a, b) => a.start - b.start)[0];
    const dayStart = parseYmd(date).getTime();
    const woke = sumToday.sleeps.map((s) => s.end ?? 0).filter((e) => e >= dayStart && e <= now);
    void recomp.version;
    const u = {
      now,
      mealAt: meal?.start ?? null,
      workoutAt: work && new Date(work.start).toDateString() === new Date(now).toDateString() ? work.start : null,
      brewing: !!brew.cur?.running,
      weighed: recomp.log.days[keyOf(new Date(now))]?.w != null,
      asleep: d.nn.current.some((i) => i.kind === 'sleep' || i.kind === 'nap'),
      wokeAt: woke.length ? Math.max(...woke) : null,
    };
    return ui.wide ? wideOrder(u) : { left: phoneOrder(u), right: [] as CardId[] };
  });
  const sub = $derived(`${fmtDate(new Date(now))}${sumToday.plan ? ' · ' + tx(sumToday.plan.shiftLabel) : ''}`);
</script>

{#snippet card(id: CardId)}
  {#if id === 'now'}<NowCard {now} nn={d.nn} active={d.active} today={date} sum={sumActive} hasRoster={clock.hasRoster} />
  {:else if id === 'clock'}<ClockCard {date} {now} sum={sumToday} />
  {:else if id === 'meal'}<MealCard {now} active={d.active} today={date} />
  {:else if id === 'fuel'}<FuelCard fuel={d.fuel} />
  {:else if id === 'workout'}<WorkoutCard {date} />
  {:else if id === 'tea'}<TodayTea date={d.active} />
  {:else if id === 'log'}<div class="rc-x col" style="gap:16px;--mod:var(--m-recomp)"><QuickLog /></div>
  {:else if id === 'streak'}<StreakCard />
  {:else if id === 'week'}<WeekCard today={date} />
  {:else if id === 'sync'}<SyncCard />
  {/if}
{/snippet}

<div class="page today-dash">
  <PageHead title={greet} {sub} />
  {#if ui.wide}
    <div class="dash-cols">
      <div class="dash-col">{#each order.left as id (id)}{@render card(id)}{/each}</div>
      <div class="dash-col">{#each order.right as id (id)}{@render card(id)}{/each}</div>
    </div>
  {:else}
    {#each order.left as id (id)}{@render card(id)}{/each}
  {/if}
</div>
