<script lang="ts">
  import { tLoad, tx } from '../../lib/show';
  import { L } from '../../../../lib/tr.svelte';
  import { data } from '../../lib/data.svelte';
  import { addDays, dayKey, dow, fmtDate, fmtShort, weekStart } from '../../lib/dates';
  import type { Goal, PlanEntry, Place, WalkLog } from '../../lib/models';
  import { GOAL_LABEL } from '../../lib/models';
  import { ensurePermission } from '../../lib/notify';
  import { dayInfo, planWeek } from '../../lib/roster';
  import { settings } from '../../lib/settings.svelte';
  import { shift } from '../../lib/shiftclock.svelte';
  import { startPlanned } from '../../lib/start';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';
  import Sheet from '../Sheet.svelte';

  const today = dayKey();
  let ws = $state(weekStart(today));
  const days = $derived(Array.from({ length: 7 }, (_, i) => addDays(ws, i)));
  const entries = $derived(data.plans.filter((p) => p.date >= ws && p.date < addDays(ws, 7)));

  async function planIt() {
    const prog = data.activeProgramme;
    const drafts = planWeek({
      weekStart: ws,
      roster: shift.roster,
      sessions: prog ? prog.daysPerWeek : settings.sessionsPerWeek,
      walks: settings.walksPerWeek,
      walkMinutes: [settings.walkMin, settings.walkMax],
      sessionMinutes: prog ? prog.minutes : settings.defaultMinutes,
      sessionTime: settings.sessionTime,
      walkTime: settings.walkTime,
      goals: prog ? [prog.goal] : undefined,
      today,
    });
    const old = entries.filter((p) => p.auto && !p.doneId && p.date >= today).map((p) => p.id);
    await data.removeMany(old);
    const list: PlanEntry[] = drafts.map((d) => ({
      id: data.newId('pl'), kind: 'plan', createdAt: 0, updatedAt: 0, date: d.date, time: d.time, what: d.what, goal: d.goal, minutes: d.minutes, energy: d.energy,
      place: settings.defaultPlace, note: d.note, remind: settings.remind, auto: true,
      programmeId: d.what === 'session' && prog && !(d.goal === 'mobility' && prog.goal !== 'mobility') ? prog.id : undefined,
    }));
    await data.saveMany(list);
    if (settings.remind) await ensurePermission();
    ui.say(L('Planned {0} sessions and {1} walks', list.filter((l) => l.what === 'session').length, list.filter((l) => l.what === 'walk').length), 'ok');
  }

  async function walkDone(p: PlanEntry) {
    const w: WalkLog = { id: data.newId('wk'), kind: 'walk', createdAt: 0, updatedAt: 0, date: p.date, minutes: p.minutes };
    await data.save(w);
    await data.save({ ...p, doneId: w.id });
    ui.say(L('Walk logged'), 'ok');
  }

  let add = $state<null | { date: string; time: string; what: 'session' | 'walk'; goal: Goal; minutes: number; place: Place; remind: boolean }>(null);
  async function saveAdd() {
    if (!add) return;
    const p: PlanEntry = { id: data.newId('pl'), kind: 'plan', createdAt: 0, updatedAt: 0, date: add.date, time: add.time, what: add.what, goal: add.what === 'session' ? add.goal : undefined, minutes: Number(add.minutes), place: add.place, remind: add.remind };
    await data.save(p);
    if (add.remind) await ensurePermission();
    add = null;
  }
</script>

<div class="page">
  <PageHead title={L('Week plan')} sub={`${fmtDate(ws)} – ${fmtDate(addDays(ws, 6))}${shift.roster ? ' · ' + L('around your roster') : ''}`} back={!ui.wide} />
  <div class="row wrap">
    <button class="iconbtn" onclick={() => (ws = addDays(ws, -7))} aria-label={L('Previous week')}><Icon name="back" /></button>
    <button class="btn" onclick={() => (ws = weekStart(today))}>{L('This week')}</button>
    <button class="iconbtn" onclick={() => (ws = addDays(ws, 7))} aria-label={L('Next week')}><Icon name="next" /></button>
    <span class="grow"></span>
    <button class="btn" onclick={() => (add = { date: ws < today ? today : ws, time: settings.sessionTime, what: 'session', goal: 'strength', minutes: settings.defaultMinutes, place: settings.defaultPlace, remind: settings.remind })}><Icon name="plus" /> {L('Add')}</button>
    <button class="btn primary" onclick={planIt}><Icon name="plan" /> {L('Plan this week')}</button>
  </div>
  {#if !shift.roster}<p class="muted small" style="margin:0">{L('Add your roster in Shifts and the plan works around your shifts, nights and switch-over days.')}</p>{/if}
  <p class="muted small" style="margin:0">{L('Fits {0} and {1} walks of {2}–{3} min into the free time between 07:00 and 22:00.', data.activeProgramme ? L('{0} programme sessions', data.activeProgramme.daysPerWeek) : L('{0} sessions', settings.sessionsPerWeek), settings.walksPerWeek, settings.walkMin, settings.walkMax)}</p>

  {#each days as d (d)}
    {@const inf = dayInfo(shift.roster, d)}
    {@const list = entries.filter((p) => p.date === d)}
    <section class="card" style={d === today ? 'border-color:var(--accent-text)' : ''}>
      <div class="row between">
        <div class="row"><h3 class="display">{L(dow(d))} {fmtShort(d)}</h3>{#if d === today}<span class="tag">{L('Today')}</span>{/if}</div>
        <span class="small muted">{tx(inf.label) || (shift.roster ? L('No shift entered') : '')}{inf.afterNight ? ' · ' + L('after night') : inf.switchOver ? ' · ' + L('switch-over') : ''}</span>
      </div>
      {#if !list.length}<span class="muted small">{L('Nothing planned.')}</span>{/if}
      {#each list as p (p.id)}
        <div class="row wrap" style="gap:8px">
          <span class="num" style="font-size:24px;width:66px">{p.time}</span>
          <div class="grow">
            <b>{p.what === 'walk' ? L('Walk') : p.goal ? L(GOAL_LABEL[p.goal]) : L('Session')}</b> · {L('{0} min', p.minutes)}{p.programmeId ? ' · ' + L('programme') : ''}
            {#if p.note}<div class="tiny muted">{tx(p.note)}</div>{/if}
          </div>
          {#if p.doneId}<span class="tag"><Icon name="check" size={16} /> {L('Done')}</span>
          {:else if p.what === 'session'}<button class="btn primary small" onclick={() => startPlanned(p)}><Icon name="play" size={18} /> {L('Start')}</button>
          {:else}<button class="btn small" onclick={() => walkDone(p)}><Icon name="check" size={18} /> {L('Walked')}</button>{/if}
          <button class="iconbtn" aria-label={p.remind ? L('Reminder on — tap to turn off') : L('Reminder off — tap to turn on')} aria-pressed={p.remind} onclick={() => data.save({ ...p, remind: !p.remind })} style={p.remind ? 'color:var(--accent-text)' : 'opacity:.45'}><Icon name="bell" /></button>
          <button class="iconbtn" aria-label={L('Remove from plan')} onclick={() => data.remove(p.id)}><Icon name="trash" /></button>
        </div>
      {/each}
    </section>
  {/each}
</div>

{#if add}
  <Sheet title={L('Add to the plan')} onclose={() => (add = null)}>
    <div class="seg" role="group" aria-label={L('What')}><button aria-pressed={add.what === 'session'} onclick={() => add && (add.what = 'session')}>{L('Session')}</button><button aria-pressed={add.what === 'walk'} onclick={() => add && ((add.what = 'walk'), (add.minutes = settings.walkMin))}>{L('Walk')}</button></div>
    <div class="grid2">
      <label class="field"><span>{L('Date')}</span><input type="date" bind:value={add.date} /></label>
      <label class="field"><span>{L('Time (24 h)')}</span><input type="time" bind:value={add.time} /></label>
    </div>
    {#if add.what === 'session'}
      <div class="chips">{#each ['strength', 'circuit', 'intervals', 'mobility'] as g (g)}<button class="chip" aria-pressed={add.goal === g} onclick={() => add && (add.goal = g as Goal)}>{L(GOAL_LABEL[g as Goal])}</button>{/each}</div>
      <div class="seg" role="group" aria-label={L('Place')}><button aria-pressed={add.place === 'home'} onclick={() => add && (add.place = 'home')}>{L('Home')}</button><button aria-pressed={add.place === 'outdoors'} onclick={() => add && (add.place = 'outdoors')}>{L('Outdoors')}</button></div>
    {/if}
    <label class="field"><span>{L('Minutes')}</span><input type="number" bind:value={add.minutes} /></label>
    <label class="toggle"><span>{L('Remind me {0} min before', settings.remindLead)}</span><input type="checkbox" bind:checked={add.remind} /></label>
    <button class="btn primary big" onclick={saveAdd}><Icon name="check" /> {L('Add')}</button>
  </Sheet>
{/if}
