<script lang="ts">
  // Today: the real day from Shifts (sleep and nap windows, caffeine cut-off, meal times, the shift)
  // and Workouts (today's session), drawn on the body clock. Recomp, Meals and Tea fill their
  // cards in later phases.
  import { clock, daySummary } from '../../lib/clock.svelte';
  import { dayMarks, workoutsOn } from '../../lib/daymarks';
  import { fmtDate, fmtDateTime, t } from '../../lib/i18n.svelte';
  import { shiftsSync, workoutsSync } from '../../lib/syncrun';
  import { L, tx } from '../../lib/tr.svelte';
  import { ui } from '../../lib/ui.svelte';
  import { store } from '../../modules/shiftclock/lib/data.svelte';
  import { currentItems, itemsTouching, nextUp } from '../../modules/shiftclock/lib/engine';
  import type { ClockStyle } from '../../modules/shiftclock/lib/themes';
  import { fmtTime, nowMs, parseYmd, today as scToday } from '../../modules/shiftclock/lib/time';
  import { ui as sc } from '../../modules/shiftclock/lib/ui.svelte';
  import BodyClock from '../../modules/shiftclock/ui/BodyClock.svelte';
  import { data } from '../../modules/kettle/lib/data.svelte';
  import { GOAL_LABEL, type Goal } from '../../modules/kettle/lib/models';
  import { settings as kts } from '../../modules/kettle/lib/settings.svelte';
  import { buildSession, openDraft, startPlanned, todayAdvice } from '../../modules/kettle/lib/start';
  import { ui as kt } from '../../modules/kettle/lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';
  import SunPath from '../SunPath.svelte';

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

  const sum = $derived.by(() => {
    void store.version;
    return daySummary(date);
  });
  const marks = $derived.by(() => {
    void store.version;
    void data.plans;
    return dayMarks(date);
  });
  const ring = $derived(itemsTouching(sum.around, date));
  const cur = $derived(currentItems(sum.around, now));
  const next = $derived(nextUp(sum.around, now));
  const plan = $derived(sum.plan);
  const dayStart = $derived(parseYmd(date).getTime());
  const sunpath = $derived(ui.theme.clock === 'sunpath');
  const scClock = $derived(ui.theme.clock as ClockStyle);

  const nowLine = $derived.by(() => {
    const asleep = cur.find((i) => i.kind === 'sleep' || i.kind === 'nap');
    const shift = cur.find((i) => i.kind === 'shift');
    if (asleep) return `${tx(asleep.title)} · ${fmtTime(asleep.start)}–${fmtTime(asleep.end!)}`;
    if (shift) return `${tx(shift.title)} · ${fmtTime(shift.start)}–${fmtTime(shift.end!)}`;
    return '';
  });

  // Workouts: today's planned session, or a suggestion that follows the roster
  const todays = $derived(workoutsOn(date).filter((p) => p.what === 'session'));
  const nextSession = $derived(todays.find((p) => !p.doneId));
  const suggestedGoal = $derived.by((): Goal => {
    const order: Goal[] = ['strength', 'circuit', 'intervals', 'strength'];
    const last = new Map<Goal, number>();
    for (const s of data.sessions) if (!last.has(s.goal)) last.set(s.goal, s.startedAt);
    return [...order].sort((a, b) => (last.get(a) ?? 0) - (last.get(b) ?? 0))[0];
  });
  const advice = $derived(data.loaded ? todayAdvice({ goal: suggestedGoal, minutes: kts.defaultMinutes, energy: 'normal' }, date) : null);

  function startNext() {
    if (!nextSession) return;
    ui.go('workouts');
    startPlanned(nextSession);
  }
  function startSuggested() {
    if (!advice) return;
    ui.go('workouts');
    openDraft(buildSession({ goal: advice.goal, minutes: advice.minutes, place: kts.defaultPlace, energy: advice.energy, notes: advice.notes }));
  }
  function openShifts(view: 'today' | 'roster' = 'today') {
    ui.go('shifts');
    sc.go(view);
  }
  function openWorkouts(view: 'today' | 'plan' = 'today') {
    ui.go('workouts');
    kt.go(view);
  }

  const legend = [
    ['sleep', 'Sleep'],
    ['nap', 'Nap'],
    ['m-workouts', 'Workout'],
    ['walk', 'Walk'],
    ['m-meals', 'Meals'],
    ['caf', 'Caffeine cut-off'],
  ] as const;
  const range = (a: number, b?: number) => (b ? `${fmtTime(a)}–${fmtTime(b)}` : fmtTime(a));
</script>

<div class="page">
  <PageHead title={greet} sub={`${fmtDate(new Date(now))} · ${t('today.sub')}`} />

  {#if !clock.hasRoster}
    <section class="card mod-bar" style="--mod:var(--m-shifts)">
      <span class="muted">{t('today.noRoster')}</span>
      <div class="row wrap"><button class="btn primary" onclick={() => openShifts('roster')}><Icon name="shifts" size={18} /> {t('today.addRoster')}</button></div>
    </section>
  {:else if plan}
    <section class="card banner" style="--mod:var(--m-shifts)">
      <b class="bt">{tx(plan.shiftLabel)}</b>
      <span class="small">
        {#each sum.sleeps.filter((x) => x.start >= dayStart || (x.end ?? 0) > now) as s (s.id)}{t('today.sleepWindow')} {range(s.start, s.end)} · {/each}
        {#if sum.caffeine}{t('today.caffeine')} {fmtTime(sum.caffeine.start)}{:else}{t('today.noCaffeine')}{/if}
      </span>
      {#if nowLine}<span class="small"><b>{t('today.now')}:</b> {nowLine}</span>{/if}
      {#if next}<span class="small">{t('today.next', { what: tx(next.title), time: fmtTime(next.start) })}</span>{/if}
    </section>
  {/if}

  <div class="grid-wide-2">
    <section class="card" style="--mod:var(--m-shifts)">
      <div class="row between"><span class="label"><i class="dotc"></i>{t('today.clock')} · {t('nav.shifts')}</span><span class="num nowt">{fmtTime(now)}</span></div>
      {#if plan}
        {#if sunpath}
          <SunPath {marks} {dayStart} sunrise={plan.sunrise} sunset={plan.sunset} {now} />
          <div class="legend">{#each legend as [k, l] (k)}<span><i style={`background:var(--${k})`}></i>{L(l)}</span>{/each}</div>
        {:else}
          <BodyClock date={date} items={ring} {now} isToday={true} sunrise={plan.sunrise} sunset={plan.sunset} palette={sc.palette} clock={scClock} centerTop={fmtTime(now)} centerSub={nowLine} />
        {/if}
      {/if}
      <div class="list">
        {#each sum.sleeps as s (s.id)}<div class="li slim"><span class="k" style="background:var(--sleep)"></span><span class="grow">{tx(s.title)}{s.start < dayStart ? ' · ' + L('from last night') : ''}</span><span class="num">{range(s.start, s.end)}</span></div>{/each}
        {#each sum.naps as s (s.id)}<div class="li slim"><span class="k" style="background:var(--nap)"></span><span class="grow">{tx(s.title)}</span><span class="num">{range(s.start, s.end)}</span></div>{/each}
        {#if sum.caffeine}<div class="li slim"><span class="k" style="background:var(--caf)"></span><span class="grow">{t('today.caffeine')}</span><span class="num">{fmtTime(sum.caffeine.start)}</span></div>{/if}
        {#if sum.shift}<div class="li slim"><span class="k" style="background:var(--shift)"></span><span class="grow">{tx(sum.shift.title)}</span><span class="num">{range(sum.shift.start, sum.shift.end)}</span></div>{/if}
      </div>
      <button class="btn small" onclick={() => openShifts()}>{t('today.openShifts')} <Icon name="next" size={18} /></button>
    </section>

    <div class="col" style="gap:16px">
      <section class="card mod-bar" style="--mod:var(--m-workouts)">
        <span class="label"><i class="dotc"></i>{t('today.workout')}{nextSession ? ` · ${nextSession.time}` : ''}</span>
        {#if nextSession}
          <div class="row between wrap">
            <div class="col" style="gap:2px"><b class="bt">{nextSession.goal ? L(GOAL_LABEL[nextSession.goal]) : L('Session')}</b><span class="small muted">{L('{0} min', nextSession.minutes)}{nextSession.note ? ' · ' + nextSession.note : ''}</span></div>
            <button class="btn primary" onclick={startNext}><Icon name="play" size={18} /> {t('today.workoutStart')}</button>
          </div>
        {:else if todays.length}
          <span class="small">{t('today.workoutDone')} ✓</span>
        {:else if advice}
          <span class="small muted">{t('today.workoutNone')}</span>
          <div class="row between wrap">
            <div class="col" style="gap:2px"><b class="bt">{t('today.workoutSuggest', { what: `${L(GOAL_LABEL[advice.goal])} · ${L('{0} min', advice.minutes)}` })}</b>{#if advice.notes.length}<span class="small muted">{advice.notes.map(tx).join(' ')}</span>{/if}</div>
            <button class="btn primary" onclick={startSuggested}><Icon name="play" size={18} /> {t('today.workoutStart')}</button>
          </div>
        {/if}
        <div class="row wrap">
          <button class="btn small" onclick={() => openWorkouts('plan')}>{t('today.workoutPlan')}</button>
          <button class="btn small ghost" onclick={() => openWorkouts()}>{t('today.openWorkouts')} <Icon name="next" size={18} /></button>
        </div>
      </section>

      <section class="card mod-bar" style="--mod:var(--m-meals)">
        <span class="label"><i class="dotc"></i>{t('today.meals')}</span>
        <span class="tiny muted">{t('today.mealsSoon')}</span>
        {#each sum.meals as m (m.id)}<div class="li slim"><span class="num tm">{fmtTime(m.start)}</span><span class="grow">{tx(m.title)}</span></div>{/each}
      </section>

      <div class="grid2">
        <section class="card mod-bar" style="--mod:var(--m-recomp)"><span class="label"><i class="dotc"></i>{t('today.log')}</span><span class="tiny muted">{t('today.logSoon')}</span></section>
        <section class="card mod-bar" style="--mod:var(--m-tea)"><span class="label"><i class="dotc"></i>{t('today.tea')}</span><span class="tiny muted">{t('today.teaSoon')}</span></section>
      </div>

      <section class="card">
        <div class="row between"><b>{t('today.syncTitle')}</b><Icon name="sync" /></div>
        {#each [[t('nav.shifts'), shiftsSync], [t('nav.workouts'), workoutsSync]] as [label, st] (label)}
          {@const s2 = st as typeof shiftsSync}
          <div class="row between small"><span>{label}</span><span class="muted">{s2.message || t('sync.never')}{s2.lastSync ? ` · ${fmtDateTime(s2.lastSync)}` : ''}</span></div>
        {/each}
        <button class="btn small" onclick={() => ui.go('settings')}>{t('today.openSync')}</button>
      </section>
    </div>
  </div>
</div>

<style>
  .banner {
    gap: 4px;
  }
  .bt {
    font-size: 17px;
  }
  .nowt {
    font-size: 16px;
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
  .legend {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 4px 12px;
    font-size: 12.5px;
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
  .slim {
    min-height: 40px !important;
    gap: 10px;
    cursor: default;
  }
  .k {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    flex: none;
  }
  .tm {
    width: 52px;
    font-size: 15px;
  }
</style>
