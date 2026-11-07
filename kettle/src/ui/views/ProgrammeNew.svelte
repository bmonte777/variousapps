<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { addDays, dayKey, fmtDate, weekStart } from '../../lib/dates';
  import type { Goal, Place, Programme } from '../../lib/models';
  import { GOAL_LABEL } from '../../lib/models';
  import { buildProgrammeDays } from '../../lib/programme';
  import { recentIds } from '../../lib/start';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';

  let goal = $state<Goal>('strength');
  let days = $state(3);
  let weeks = $state(8);
  let minutes = $state(40);
  let place = $state<Place>('home');
  const thisMon = weekStart(dayKey());
  let start = $state(dayKey() <= addDays(thisMon, 2) ? thisMon : addDays(thisMon, 7));
  let deload = $state(true);
  let nameEdited = $state(false);
  let name = $state('');
  const auto = $derived(`${days} days a week ${goal === 'strength' ? 'full body' : GOAL_LABEL[goal].toLowerCase()}, ${weeks} weeks`);
  $effect(() => {
    if (!nameEdited) name = auto;
  });

  async function create() {
    const s = weekStart(start);
    const p: Programme = {
      id: data.newId('pg'), kind: 'programme', createdAt: 0, updatedAt: 0, name: name.trim() || auto, goal, daysPerWeek: days, weeks, minutes, place, startDate: s, active: true, deloadEvery: deload ? 4 : 0,
      days: buildProgrammeDays({ name: name.trim() || auto, goal, daysPerWeek: days, weeks, minutes, place, startDate: s }, { eq: data.equipment, library: data.library, history: data.history, recent: recentIds(3) }),
    };
    await data.saveMany([...data.programmes.filter((x) => x.active).map((x) => ({ ...x, active: false })), p]);
    ui.say('Programme created', 'ok');
    ui.go('programme', p.id);
  }
</script>

<div class="page">
  <PageHead title="New programme" sub="Same training days each week; it progresses by itself, with a lighter week every 4th week." back />
  <section class="card">
    <span class="label">Goal</span>
    <div class="grid2">{#each ['strength', 'circuit', 'intervals', 'mobility'] as g (g)}<button class="chip" style="justify-content:center" aria-pressed={goal === g} onclick={() => (goal = g as Goal)}>{GOAL_LABEL[g as Goal]}</button>{/each}</div>
    <div class="grid2">
      <div class="col" style="gap:6px"><span class="label">Days a week</span><div class="stepper"><button onclick={() => (days = Math.max(1, days - 1))} aria-label="Fewer days">−</button><span class="v num">{days}</span><button onclick={() => (days = Math.min(6, days + 1))} aria-label="More days">+</button></div></div>
      <div class="col" style="gap:6px"><span class="label">Weeks</span><div class="stepper"><button onclick={() => (weeks = Math.max(2, weeks - 1))} aria-label="Fewer weeks">−</button><span class="v num">{weeks}</span><button onclick={() => (weeks = Math.min(16, weeks + 1))} aria-label="More weeks">+</button></div></div>
    </div>
    <div class="row between"><span class="label">Minutes per session</span><span class="num" style="font-size:30px">{minutes}</span></div>
    <input type="range" min="15" max="60" step="5" bind:value={minutes} aria-label="Minutes per session" />
    <div class="seg" role="group" aria-label="Place"><button aria-pressed={place === 'home'} onclick={() => (place = 'home')}>Home</button><button aria-pressed={place === 'outdoors'} onclick={() => (place = 'outdoors')}>Outdoors</button></div>
    <label class="field"><span>Starts the week of</span><input type="date" bind:value={start} /></label>
    <span class="tiny muted">Week 1 starts Monday {fmtDate(weekStart(start))}.</span>
    <label class="toggle"><span>Lighter (deload) week every 4th week</span><input type="checkbox" bind:checked={deload} /></label>
    <label class="field"><span>Name</span><input type="text" bind:value={name} oninput={() => (nameEdited = true)} /></label>
    <button class="btn primary big" onclick={create}><Icon name="check" /> Create programme</button>
  </section>
</div>
