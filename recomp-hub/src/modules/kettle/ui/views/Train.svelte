<script lang="ts">
  import { tLoad, tx } from '../../lib/show';
  import { L } from '../../../../lib/tr.svelte';
  import { data } from '../../lib/data.svelte';
  import { dayKey, fmtDate } from '../../lib/dates';
  import type { Energy, Goal, Place, Template } from '../../lib/models';
  import { GOAL_LABEL } from '../../lib/models';
  import { programmeWeek } from '../../lib/programme';
  import { patchSettings, settings } from '../../lib/settings.svelte';
  import { buildSession, openDraft, startTemplate, todayAdvice } from '../../lib/start';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';

  let goal = $state<Goal>((settings.lastGoal as Goal) || 'circuit');
  let minutes = $state(settings.defaultMinutes);
  let place = $state<Place>(settings.defaultPlace);
  let energy = $state<Energy>('normal');
  let followShift = $state(true);
  const adv = $derived(todayAdvice({ goal, minutes, energy }));

  function build() {
    patchSettings({ lastGoal: goal, defaultMinutes: minutes, defaultPlace: place });
    const use = followShift && adv.lighter;
    openDraft(buildSession({ goal: use ? adv.goal : goal, minutes: use ? adv.minutes : minutes, place, energy: use ? adv.energy : energy, notes: use ? adv.notes : [] }));
  }

  async function removeTemplate(t: Template) {
    if (!confirm(L('Delete the template “{0}”?', tx(t.name)))) return;
    await data.remove(t.id);
    ui.say(L('Template deleted'));
  }
</script>

<div class="page">
  <PageHead title={L('Train')} sub={L('Build a session from your own kit, or start a template or programme.')} />
  <div class="grid-wide-2">
    <section class="card">
      <h2 class="display">{L('Build a session')}</h2>
      <span class="label">{L('Goal')}</span>
      <div class="grid2">
        {#each ['strength', 'circuit', 'intervals', 'mobility'] as g (g)}
          <button class="chip" style="justify-content:center" aria-pressed={goal === g} onclick={() => (goal = g as Goal)}>{L(GOAL_LABEL[g as Goal])}</button>
        {/each}
      </div>
      <div class="row between"><span class="label">{L('Time')}</span><span class="num" style="font-size:34px">{minutes}<span class="small" style="font-family:var(--font-ui)"> {L('min')}</span></span></div>
      <input type="range" min="15" max="60" step="5" bind:value={minutes} aria-label={L('Minutes')} />
      <div class="grid2">
        <div class="col" style="gap:6px">
          <span class="label">{L('Place')}</span>
          <div class="seg" role="group" aria-label={L('Place')}>
            <button aria-pressed={place === 'home'} onclick={() => (place = 'home')}><Icon name="home" size={18} /> {L('Home')}</button>
            <button aria-pressed={place === 'outdoors'} onclick={() => (place = 'outdoors')}><Icon name="tree" size={18} /> {L('Out')}</button>
          </div>
        </div>
        <div class="col" style="gap:6px">
          <span class="label">{L('Today\'s energy')}</span>
          <div class="seg" role="group" aria-label={L('Energy')}>
            {#each ['low', 'normal', 'high'] as e (e)}<button aria-pressed={energy === e} onclick={() => (energy = e as Energy)}>{e === 'normal' ? L('Norm') : L(e[0].toUpperCase() + e.slice(1))}</button>{/each}
          </div>
        </div>
      </div>
      {#if adv.lighter}
        <div class="callout">{adv.notes.map(tx).join(' ')}</div>
        <label class="toggle"><span>{L('Follow the shift advice ({0}, {1} min, {2} energy)', L(GOAL_LABEL[adv.goal]), adv.minutes, L(adv.energy))}</span><input type="checkbox" bind:checked={followShift} /></label>
      {/if}
      <button class="btn primary big" onclick={build}><Icon name="flame" /> {L('Build session')}</button>
    </section>

    <div class="col" style="gap:16px">
      <section class="card">
        <div class="row between"><h2 class="display">{L('Programmes')}</h2><button class="btn small" onclick={() => ui.go('programme-new')}><Icon name="plus" /> {L('New')}</button></div>
        {#if !data.programmes.length}<p class="muted small" style="margin:0">{L('A programme repeats the same training days for several weeks and progresses on its own — e.g. “3 days a week full body, 8 weeks”.')}</p>{/if}
        <div class="list">
          {#each data.programmes as p (p.id)}
            {@const w = programmeWeek(p, dayKey())}
            <button class="li" onclick={() => ui.go('programme', p.id)}>
              <div class="grow"><b>{tx(p.name)}</b><div class="muted small">{L('{0}×/week · {1} weeks · {2} · {3}', p.daysPerWeek, p.weeks, L(GOAL_LABEL[p.goal]), w < 0 ? L('starts {0}', fmtDate(p.startDate)) : w >= p.weeks ? L('finished') : L('week {0}', w + 1))}</div></div>
              {#if p.active}<span class="tag">{L('Active')}</span>{/if}
              <Icon name="next" />
            </button>
          {/each}
        </div>
      </section>

      <section class="card">
        <h2 class="display">{L('Templates')}</h2>
        {#if !data.templates.length}<p class="muted small" style="margin:0">{L('Save any session as a template from its preview or summary.')}</p>{/if}
        <div class="list">
          {#each data.templates as t (t.id)}
            <div class="li" style="cursor:default">
              <div class="grow"><b>{tx(t.name)}</b><div class="muted small">{L('{0} · {1} min · {2}', L(GOAL_LABEL[t.plan.goal]), t.plan.minutes, t.plan.place === 'outdoors' ? L('Outdoors') : L('Home'))}</div></div>
              <button class="iconbtn" aria-label={L('Delete {0}', tx(t.name))} onclick={() => removeTemplate(t)}><Icon name="trash" /></button>
              <button class="btn primary small" onclick={() => startTemplate(t)}><Icon name="play" size={18} /> {L('Start')}</button>
            </div>
          {/each}
        </div>
      </section>
    </div>
  </div>
</div>
