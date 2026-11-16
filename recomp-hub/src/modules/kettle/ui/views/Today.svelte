<script lang="ts">
  import { tLoad, tx } from '../../lib/show';
  import { L } from '../../../../lib/tr.svelte';
  import { data } from '../../lib/data.svelte';
  import { addDays, dayKey, dow, fmtDate, fmtShort, fmtTime, weekStart } from '../../lib/dates';
  import type { Energy, Goal, Place, WalkLog } from '../../lib/models';
  import { GOAL_LABEL } from '../../lib/models';
  import { player } from '../../lib/player.svelte';
  import { nextProgrammeDay } from '../../lib/programme';
  import { dayInfo } from '../../lib/roster';
  import { patchSettings, settings } from '../../lib/settings.svelte';
  import { shift } from '../../lib/shiftclock.svelte';
  import { buildSession, openDraft, startPlanned, startProgramme, todayAdvice } from '../../lib/start';
  import { dayStreak, trend } from '../../lib/stats';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';
  import Sheet from '../Sheet.svelte';

  const today = dayKey();
  const info = $derived(dayInfo(shift.roster, today));
  const saved = player.savedSession();
  let showResume = $state(!!saved);

  const todays = $derived(data.plans.filter((p) => p.date === today && !p.skipped));
  const nextUp = $derived(todays.find((p) => !p.doneId && p.what === 'session'));
  const prog = $derived(data.activeProgramme);
  const progNext = $derived(prog ? nextProgrammeDay(prog, data.sessions, today) : null);

  // suggested goal: the one done least recently
  const suggestedGoal = $derived.by((): Goal => {
    const order: Goal[] = ['strength', 'circuit', 'intervals', 'strength'];
    const last = new Map<Goal, number>();
    for (const s of data.sessions) if (!last.has(s.goal)) last.set(s.goal, s.startedAt);
    return [...order].sort((a, b) => (last.get(a) ?? 0) - (last.get(b) ?? 0))[0];
  });
  let goal = $state<Goal>('strength');
  let energy = $state<Energy>('normal');
  let place = $state<Place>(settings.defaultPlace);
  $effect(() => {
    goal = suggestedGoal;
  });
  const advice = $derived(todayAdvice({ goal, minutes: settings.defaultMinutes, energy }));

  function quickStart() {
    patchSettings({ defaultPlace: place });
    openDraft(buildSession({ goal: advice.goal, minutes: advice.minutes, place, energy: advice.energy, notes: advice.notes }));
  }

  const ws = weekStart(today);
  const week = $derived(
    Array.from({ length: 7 }, (_, i) => {
      const d = addDays(ws, i);
      const inf = dayInfo(shift.roster, d);
      return {
        d,
        code: !inf.shift ? '' : inf.shift.kind === 'off' ? '–' : inf.shift.code,
        sessions: data.sessions.filter((s) => dayKey(s.startedAt) === d).length,
        walks: data.walks.filter((w) => w.date === d).length,
        planned: data.plans.filter((p) => p.date === d && !p.doneId && !p.skipped).length,
      };
    }),
  );
  const weekCount = $derived(week.reduce((t, d) => t + d.sessions, 0));
  const streak = $derived(dayStreak(data.sessions, data.walks, today));
  const wt = $derived(trend(data.body, 'weightKg'));
  const lost = $derived(wt && wt.points.length > 1 ? wt.points[wt.points.length - 1].value - wt.points[0].value : null);

  let walkSheet = $state(false);
  let walkMin = $state(settings.walkMin);
  async function logWalk() {
    const w: WalkLog = { id: data.newId('wk'), kind: 'walk', createdAt: 0, updatedAt: 0, date: today, minutes: Number(walkMin) || 90 };
    await data.save(w);
    const pw = data.plans.find((p) => p.date === today && p.what === 'walk' && !p.doneId);
    if (pw) await data.save({ ...pw, doneId: w.id });
    walkSheet = false;
    ui.say(L('Walk logged · {0} min', w.minutes), 'ok');
  }
</script>

<div class="page">
  <PageHead title={L('Today')} sub={`${L(dow(today))} ${fmtDate(today)}${info.label ? ' · ' + tx(info.label) : ''}`} />

  {#if showResume && saved}
    <div class="card alt">
      <div class="label">{L('Unfinished session')}</div>
      <div><b>{tx(saved.title)}</b> {L('· started {0}', fmtTime(saved.startedAt))}</div>
      <div class="row wrap">
        <button class="btn primary" onclick={() => player.resumeSaved()}><Icon name="play" /> {L('Carry on')}</button>
        <button class="btn" onclick={() => ((showResume = false), player.discardSaved())}>{L('Discard')}</button>
      </div>
    </div>
  {/if}

  {#if advice.notes.length || info.nightTonight}
    <div class="callout" role="note">{advice.notes.map(tx).join(' ')}</div>
  {/if}

  <div class="grid-wide-2">
    <div class="col" style="gap:16px">
      {#if nextUp}
        <section class="card ink">
          <span class="label">{L('Next · {0}', nextUp.time)}</span>
          <h2 class="display">{nextUp.goal ? L(GOAL_LABEL[nextUp.goal]) : L('Session')}</h2>
          <span class="small">{L('{0} min', nextUp.minutes)} · {nextUp.place === 'outdoors' ? L('Outdoors') : L('Home')}{nextUp.note ? ' · ' + nextUp.note : ''}</span>
          <div class="row"><button class="btn second big" onclick={() => startPlanned(nextUp)}><Icon name="play" /> {L('Start session')}</button></div>
        </section>
      {/if}

      {#if prog && progNext && progNext.week < prog.weeks && progNext.week >= 0}
        <section class="card">
          <span class="label">{L('Programme')}</span>
          <div class="row between"><h3 class="display">{tx(prog.name)}</h3><span class="tag">{L('Week {0}/{1}', progNext.week + 1, prog.weeks)}</span></div>
          <span class="muted small">{L('Next: {0} · {1}/{2} done this week', tx(prog.days[progNext.day]?.name), progNext.doneThisWeek, prog.daysPerWeek)}</span>
          <div class="row"><button class="btn primary" onclick={() => startProgramme(prog)}><Icon name="play" /> {L('Start {0}', tx(prog.days[progNext.day]?.name))}</button>
            <button class="btn ghost" onclick={() => ui.go('programme', prog.id)}>{L('Details')}</button></div>
        </section>
      {/if}

      <section class="card">
        <span class="label">{L('Quick session')}</span>
        <div class="chips" role="group" aria-label={L('Goal')}>
          {#each ['strength', 'circuit', 'intervals', 'mobility'] as g (g)}
            <button class="chip" aria-pressed={goal === g} onclick={() => (goal = g as Goal)}>{L(GOAL_LABEL[g as Goal])}</button>
          {/each}
        </div>
        <div class="grid2">
          <div class="seg" role="group" aria-label={L('Energy')}>
            {#each ['low', 'normal', 'high'] as e (e)}<button aria-pressed={energy === e} onclick={() => (energy = e as Energy)}>{L(e[0].toUpperCase() + e.slice(1))}</button>{/each}
          </div>
          <div class="seg" role="group" aria-label={L('Place')}>
            <button aria-pressed={place === 'home'} onclick={() => (place = 'home')}>{L('Home')}</button>
            <button aria-pressed={place === 'outdoors'} onclick={() => (place = 'outdoors')}>{L('Outdoors')}</button>
          </div>
        </div>
        <button class="btn primary big" onclick={quickStart}><Icon name="flame" /> {L('{0} · {1} min', L(GOAL_LABEL[advice.goal]), advice.minutes)}</button>
        <button class="btn ghost" onclick={() => ui.go('train')}>{L('More options in Train')}</button>
      </section>
    </div>

    <div class="col" style="gap:16px">
      <section class="card">
        <div class="row between"><span class="label">{L('This week')}</span><button class="btn ghost small" onclick={() => ui.go('plan')}>{L('Week plan')} <Icon name="next" size={18} /></button></div>
        <div class="cal">
          {#each week as w (w.d)}
            <div class="col" style="align-items:center;gap:4px;padding:6px 0;border-radius:var(--radius);background:{w.d === today ? 'var(--accent)' : 'var(--surface2)'};color:{w.d === today ? 'var(--on-accent)' : 'var(--text)'}">
              <span class="tiny" style="font-weight:700">{L(dow(w.d))}</span>
              <span class="num" style="font-size:22px">{w.code || '–'}</span>
              <span class="row" style="gap:3px;min-height:10px">
                {#each Array(Math.min(2, w.sessions)) as _, k (k)}<span class="dot" style="background:currentColor"></span>{/each}
                {#each Array(Math.min(2, w.walks)) as _, k (k)}<span class="dot" style="border:2px solid currentColor"></span>{/each}
                {#if !w.sessions && !w.walks && w.planned}<span class="dot" style="border:2px dashed currentColor"></span>{/if}
              </span>
            </div>
          {/each}
        </div>
        <span class="tiny muted">{L('● session · ○ walk · dashed = planned')}{shift.roster ? ' · ' + L('letters = your shifts') : ''}</span>
      </section>

      <div class="grid3">
        <div class="card"><span class="num" style="font-size:38px">{streak}</span><span class="tiny muted">{L('day streak')}</span></div>
        <div class="card"><span class="num" style="font-size:38px">{weekCount}/{settings.sessionsPerWeek}</span><span class="tiny muted">{L('sessions this week')}</span></div>
        <button class="card" style="text-align:left;cursor:pointer;color:inherit" onclick={() => ui.go('body')}>
          <span class="num" style="font-size:38px">{lost == null ? '—' : (lost > 0 ? '+' : '−') + Math.abs(lost).toFixed(1)}</span><span class="tiny muted">{lost == null ? L('log your weight') : L('kg since {0}', fmtShort(wt!.points[0].date))}</span>
        </button>
      </div>

      <button class="btn block" onclick={() => (walkSheet = true)}><Icon name="walk" /> {L('Log a walk')}</button>

      {#if todays.length}
        <section class="card">
          <span class="label">{L('Planned today')}</span>
          {#each todays as p (p.id)}
            <div class="row between small"><span><b>{p.time}</b> · {p.what === 'walk' ? L('Walk {0} min', p.minutes) : `${p.goal ? L(GOAL_LABEL[p.goal]) : L('Session')} ${L('{0} min', p.minutes)}`}</span>{#if p.doneId}<span class="tag">{L('Done')}</span>{/if}</div>
          {/each}
        </section>
      {/if}
    </div>
  </div>
</div>

{#if walkSheet}
  <Sheet title={L('Log a walk')} onclose={() => (walkSheet = false)}>
    <label class="field"><span>{L('Minutes')}</span><input type="number" inputmode="numeric" bind:value={walkMin} /></label>
    <div class="chips">{#each [60, 90, 105, 120] as m (m)}<button class="chip" aria-pressed={Number(walkMin) === m} onclick={() => (walkMin = m)}>{L('{0} min', m)}</button>{/each}</div>
    <button class="btn primary big" onclick={logWalk}><Icon name="check" /> {L('Save walk')}</button>
  </Sheet>
{/if}
