<script lang="ts">
  // Today's workout (Kettle): the session planned today with a one-tap Start, or — when nothing is
  // planned — the suggestion that follows the roster (lighter after nights). Links to the week plan.
  import { t } from '../../lib/i18n.svelte';
  import { workoutsOn } from '../../lib/daymarks';
  import { L, tx } from '../../lib/tr.svelte';
  import { ui } from '../../lib/ui.svelte';
  import { data } from '../../modules/kettle/lib/data.svelte';
  import { GOAL_LABEL, type Goal } from '../../modules/kettle/lib/models';
  import { settings as kts } from '../../modules/kettle/lib/settings.svelte';
  import { buildSession, openDraft, startPlanned, todayAdvice } from '../../modules/kettle/lib/start';
  import { ui as kt } from '../../modules/kettle/lib/ui.svelte';
  import Icon from '../Icon.svelte';

  let { date }: { date: string } = $props();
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
  function openWorkouts(view: 'today' | 'plan' = 'today') {
    ui.go('workouts');
    kt.go(view);
  }
</script>

<section class="card mod-bar" style="--mod:var(--m-workouts)">
  <span class="label"><i class="dotc"></i>{t('today.workout')}{nextSession ? ` · ${nextSession.time}` : ''}</span>
  {#if nextSession}
    <div class="row between wrap">
      <div class="col" style="gap:2px;min-width:0"><b class="bt">{nextSession.goal ? L(GOAL_LABEL[nextSession.goal]) : L('Session')}</b><span class="small muted">{L('{0} min', nextSession.minutes)}{nextSession.note ? ' · ' + nextSession.note : ''}</span></div>
      <button class="btn primary" onclick={startNext}><Icon name="play" size={18} /> {t('today.workoutStart')}</button>
    </div>
  {:else if todays.length}
    <span class="small">{t('today.workoutDone')} ✓</span>
  {:else if advice}
    <span class="small muted">{t('today.workoutNone')}</span>
    <div class="row between wrap">
      <div class="col" style="gap:2px;min-width:0"><b class="bt">{t('today.workoutSuggest', { what: `${L(GOAL_LABEL[advice.goal])} · ${L('{0} min', advice.minutes)}` })}</b>{#if advice.notes.length}<span class="small muted">{advice.notes.map(tx).join(' ')}</span>{/if}</div>
      <button class="btn primary" onclick={startSuggested}><Icon name="play" size={18} /> {t('today.workoutStart')}</button>
    </div>
  {:else}
    <span class="small muted">{t('common.loading')}</span>
  {/if}
  <div class="row wrap">
    <button class="btn small" onclick={() => openWorkouts('plan')}>{t('today.workoutPlan')}</button>
    <button class="btn small ghost" onclick={() => openWorkouts()}>{t('today.openWorkouts')} <Icon name="next" size={18} /></button>
  </div>
</section>

<style>
  .bt {
    font-size: 17px;
  }
</style>
