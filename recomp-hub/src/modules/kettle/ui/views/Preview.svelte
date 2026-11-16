<script lang="ts">
  import { tLoad, tx } from '../../lib/show';
  import { L } from '../../../../lib/tr.svelte';
  import { data } from '../../lib/data.svelte';
  import { dayKey, fmtMinutes } from '../../lib/dates';
  import { alternatives, estimateSec } from '../../lib/generator';
  import type { Block, Exercise, PlanEntry, PlanItem, Template } from '../../lib/models';
  import { GOAL_LABEL } from '../../lib/models';
  import { player } from '../../lib/player.svelte';
  import { suggest } from '../../lib/progression';
  import { settings } from '../../lib/settings.svelte';
  import { buildSession } from '../../lib/start';
  import { ui } from '../../lib/ui.svelte';
  import Figure from '../Figure.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';
  import Sheet from '../Sheet.svelte';

  const d = $derived(ui.draft);
  const est = $derived(d ? estimateSec(d.plan, data.libById) : 0);
  let swapFor = $state<{ b: number; i: number } | null>(null);
  let saveSheet = $state(false);
  let planSheet = $state(false);
  let tName = $state('');
  let pDate = $state(dayKey());
  let pTime = $state(settings.sessionTime);
  let pRemind = $state(true);

  function presc(b: Block, it: PlanItem, ex?: Exercise) {
    const amount = it.secs ? `${it.secs} s` : `${it.reps ?? ex?.reps?.[0] ?? 10}${ex?.unilateral ? ' ' + L('each side') : ''}`;
    const sets = b.kind === 'straight' ? `${it.sets} × ` : '';
    const load = it.load ? ' · ' + tLoad(data.equipment, it.load, ex) : '';
    return sets + amount + load;
  }

  function regenerate() {
    if (!d) return;
    const p = d.plan;
    ui.draft = { ...d, plan: buildSession({ goal: p.goal, minutes: p.minutes, place: p.place, energy: p.energy, notes: (p.why || []).filter((w) => /shift|night/i.test(w)) }), seed: String(Date.now()) };
  }

  function doSwap(ex: Exercise) {
    if (!d || !swapFor) return;
    const b = d.plan.blocks[swapFor.b];
    const it = b.items[swapFor.i];
    const s = suggest(ex, data.equipment, d.plan.place, data.history.get(ex.id) || [], { fixedTime: b.kind !== 'straight' });
    it.exId = ex.id;
    it.load = s.load;
    if (b.kind === 'straight') {
      it.reps = ex.mode === 'reps' ? s.reps : undefined;
      it.secs = ex.mode === 'time' ? s.secs : undefined;
    }
    it.note = s.reason;
    swapFor = null;
  }

  function removeItem(bi: number, ii: number) {
    if (!d) return;
    d.plan.blocks[bi].items.splice(ii, 1);
  }

  async function saveTemplate() {
    if (!d) return;
    const t: Template = { id: data.newId('tp'), kind: 'template', createdAt: 0, updatedAt: 0, name: tName.trim() || d.plan.title, plan: $state.snapshot(d.plan) as Template['plan'] };
    await data.save(t);
    d.templateId = t.id;
    saveSheet = false;
    ui.say(L('Saved as a template'), 'ok');
  }

  async function addToPlan() {
    if (!d) return;
    const pe: PlanEntry = { id: data.newId('pl'), kind: 'plan', createdAt: 0, updatedAt: 0, date: pDate, time: pTime, what: 'session', goal: d.plan.goal, minutes: d.plan.minutes, place: d.plan.place, energy: d.plan.energy, templateId: d.templateId, programmeId: d.programmeId, remind: pRemind };
    if (!pe.templateId) {
      // keep this exact session: save it as a template behind the plan entry
      const t: Template = { id: data.newId('tp'), kind: 'template', createdAt: 0, updatedAt: 0, name: d.plan.title, plan: $state.snapshot(d.plan) as Template['plan'] };
      await data.save(t);
      pe.templateId = t.id;
    }
    await data.save(pe);
    planSheet = false;
    ui.say(L('Added to the week plan'), 'ok');
  }
  const swapList = $derived(d && swapFor ? alternatives(d.plan.blocks[swapFor.b].items[swapFor.i].exId, d.plan, data.library, data.equipment) : []);
</script>

{#if !d}
  <div class="page"><PageHead title={L('Session')} back /><p class="muted">{L('Nothing to show — build a session in Train.')}</p></div>
{:else}
  <div class="page">
    <PageHead title={L(GOAL_LABEL[d.plan.goal])} sub={`${tx(d.plan.title)} · ${L('about {0}', fmtMinutes(est / 60))} · ${d.plan.place === 'outdoors' ? L('Outdoors') : L('Home')} · ${L('{0} energy', L(d.plan.energy))}`} back />
    {#if d.plan.why?.length}<div class="callout">{d.plan.why.map(tx).join(' ')}</div>{/if}
    <div class="row wrap">
      <button class="btn primary big" onclick={() => player.start($state.snapshot(d) as typeof d)}><Icon name="play" /> {L('Start')}</button>
      {#if !d.templateId && !d.programmeId}<button class="btn" onclick={regenerate}><Icon name="sync" /> {L('Shuffle')}</button>{/if}
      <button class="btn" onclick={() => ((tName = d.plan.title), (saveSheet = true))}><Icon name="star" /> {L('Save template')}</button>
      <button class="btn" onclick={() => (planSheet = true)}><Icon name="plan" /> {L('Add to plan')}</button>
    </div>

    {#each d.plan.blocks as b, bi (bi)}
      <section class="card">
        <div class="row between">
          <h2 class="display">{tx(b.name)}</h2>
          <span class="muted small">{b.rounds > 1 ? L('{0} rounds', b.rounds) + ' · ' : ''}{fmtMinutes(estimateSec({ ...d.plan, blocks: [b] }, data.libById) / 60)}</span>
        </div>
        {#if b.kind === 'circuit' || b.kind === 'interval'}<span class="muted small">{b.rounds > 1 ? L('Work through the list, rest {0} s between rounds. Rest {1} s between exercises.', b.roundRestSec, b.items[0]?.restSec ?? 0) : L('Work through the list. Rest {0} s between exercises.', b.items[0]?.restSec ?? 0)}</span>{/if}
        <div class="list">
          {#each b.items as it, ii (ii + it.exId)}
            {@const ex = data.libById.get(it.exId)}
            <div class="li" style="cursor:default">
              <button class="thumb" style="border:0;cursor:pointer;--fig-prop:var(--pat-{ex?.pattern})" onclick={() => ui.go('exercise', it.exId)} aria-label={L('About {0}', tx(ex?.name))}><Figure {ex} cls="thumb" /></button>
              <div class="grow">
                <div style="font-weight:700">{tx(ex?.name) || it.exId}</div>
                <div class="small">{presc(b, it, ex)}{b.kind === 'straight' ? ' · ' + L('rest {0} s', it.restSec) : ''}</div>
                {#if it.note && b.kind !== 'warmup' && b.kind !== 'cooldown'}<div class="tiny muted">{tx(it.note)}</div>{/if}
              </div>
              {#if b.kind !== 'warmup' && b.kind !== 'cooldown'}
                <button class="iconbtn" aria-label={L('Swap {0}', tx(ex?.name))} onclick={() => (swapFor = { b: bi, i: ii })}><Icon name="swap" /></button>
              {/if}
              {#if b.items.length > 1}<button class="iconbtn" aria-label={L('Remove {0}', tx(ex?.name))} onclick={() => removeItem(bi, ii)}><Icon name="close" /></button>{/if}
            </div>
          {/each}
        </div>
      </section>
    {/each}
    <button class="btn primary big block" onclick={() => player.start($state.snapshot(d) as typeof d)}><Icon name="play" /> {L('Start session')}</button>
  </div>
{/if}

{#if swapFor}
  <Sheet title={L('Swap for…')} onclose={() => (swapFor = null)}>
    {#if !swapList.length}<p class="muted">{L('No other exercise with this movement pattern fits your kit here.')}</p>{/if}
    <div class="list">
      {#each swapList as ex (ex.id)}
        <button class="li" onclick={() => doSwap(ex)}>
          <span class="thumb"><Figure {ex} cls="thumb" /></span>
          <div class="grow"><b>{tx(ex.name)}</b><div class="muted small">{ex.equipment} · {ex.pattern}</div></div>
        </button>
      {/each}
    </div>
  </Sheet>
{/if}

{#if saveSheet}
  <Sheet title={L('Save as template')} onclose={() => (saveSheet = false)}>
    <label class="field"><span>{L('Name')}</span><input type="text" bind:value={tName} /></label>
    <button class="btn primary big" onclick={saveTemplate}><Icon name="check" /> {L('Save')}</button>
  </Sheet>
{/if}

{#if planSheet}
  <Sheet title={L('Add to the week plan')} onclose={() => (planSheet = false)}>
    <div class="grid2">
      <label class="field"><span>{L('Date')}</span><input type="date" bind:value={pDate} /></label>
      <label class="field"><span>{L('Time (24 h)')}</span><input type="time" bind:value={pTime} /></label>
    </div>
    <label class="toggle"><span>{L('Remind me {0} min before', settings.remindLead)}</span><input type="checkbox" bind:checked={pRemind} /></label>
    <button class="btn primary big" onclick={addToPlan}><Icon name="check" /> {L('Add')}</button>
  </Sheet>
{/if}
