<script lang="ts">
  import { tLoad, tx } from '../lib/show';
  import { L } from '../../../lib/tr.svelte';
  import { data } from '../lib/data.svelte';
  import { fmtClock, fmtMinutes } from '../lib/dates';
  import { ladder, rungIndex } from '../lib/equipment';
  import { alternatives } from '../lib/generator';
  import type { Exercise, Feel, Load, Template } from '../lib/models';
  import { FEEL_LABEL } from '../lib/models';
  import { player } from '../lib/player.svelte';
  import { newBests, sessionSets, sessionVolume } from '../lib/stats';
  import { ui } from '../lib/ui.svelte';
  import Figure from './Figure.svelte';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';

  const s = $derived(player.step);
  const ex = $derived(player.ex);
  const next = $derived(player.nextWork);
  const nextEx = $derived(next ? data.libById.get(next.exId) : undefined);
  const place = $derived(player.draft?.plan.place || 'home');
  const rungs = $derived(ex ? ladder(data.equipment, ex, place) : []);

  // one-tap logging, prefilled from the plan (which came from last time)
  let reps = $state(10);
  let loadIdx = $state(-1);
  $effect(() => {
    void player.idx;
    const st = player.step;
    if (st?.kind === 'work') {
      reps = st.reps ?? 10;
      loadIdx = rungIndex(rungs, st.load);
    }
  });
  const load = $derived<Load | undefined>(loadIdx >= 0 ? rungs[loadIdx]?.load : undefined);

  let swapOpen = $state(false);
  let endOpen = $state(false);
  let editOpen = $state(false);
  let editReps = $state(0);
  let editLoadIdx = $state(-1);
  let tplName = $state('');
  let tplSaved = $state(false);

  const swapTarget = $derived(s?.kind === 'work' ? s : next);
  const swapList = $derived(player.draft && swapTarget ? alternatives(swapTarget.exId, player.draft.plan, data.library, data.equipment) : []);
  const last = $derived(s?.kind !== 'work' ? player.lastLogged() : null);
  const lastEx = $derived(last ? data.libById.get(last.entry.exId) : undefined);
  const feelEntry = $derived(player.feelAsk ? player.entries[player.feelAsk] : null);

  const big = $derived(s ? (s.secs ? fmtClock(Math.ceil(player.remaining - 0.05)) : String(s.reps ?? '')) : '');
  const frac = $derived(s?.secs ? 1 - player.remaining / s.secs : 0);
  const mode = $derived(s?.kind === 'work' ? 'work' : 'rest');

  function openEdit() {
    if (!last) return;
    editReps = last.set.reps ?? 0;
    const r = lastEx ? ladder(data.equipment, lastEx, place) : [];
    editLoadIdx = rungIndex(r, last.set.load);
    editOpen = true;
  }
  function saveEdit() {
    const r = lastEx ? ladder(data.equipment, lastEx, place) : [];
    player.editLast({ reps: last?.set.reps != null ? editReps : undefined, load: editLoadIdx >= 0 ? r[editLoadIdx]?.load : last?.set.load });
    editOpen = false;
  }
  function doSwap(e: Exercise) {
    player.swap(e);
    swapOpen = false;
  }

  // ------- summary
  const fin = $derived(player.finished);
  const before = $derived(fin ? data.sessions.filter((x) => x.id !== fin.id && x.startedAt < fin.startedAt) : []);
  const bests = $derived(fin ? newBests(fin, before, data.equipment, data.libById) : []);
  async function saveTpl() {
    if (!player.draft) return;
    const t: Template = { id: data.newId('tp'), kind: 'template', createdAt: 0, updatedAt: 0, name: tplName.trim() || player.draft.plan.title, plan: $state.snapshot(player.draft.plan) as Template['plan'] };
    await data.save(t);
    tplSaved = true;
    ui.say(L('Saved as a template'), 'ok');
  }
  const feels: Feel[] = ['easy', 'right', 'hard'];
</script>

<div class="player" data-phase={mode} role="dialog" aria-modal="true" aria-label={L('Workout player')}>
  {#if player.phase === 'run' && s}
    <header class="bar">
      <div class="where">
        <span class="kicker">{s.kind === 'ready' ? L('Get ready') : s.kind === 'rest' ? tx(s.label) : tx(s.blockName)}{s.kind === 'work' && s.label ? ' · ' + tx(s.label) : ''}</span>
      </div>
      <span class="left">{L('{0} left', fmtClock(player.remainingTotal))}</span>
      <button class="pbtn ghost" onclick={() => (endOpen = true)} aria-label={L('End session')}><Icon name="close" size={28} /></button>
    </header>

    <div class="stage">
      <div class="main">
        {#if s.kind === 'work'}
          <h2 class="name">{tx(ex?.name)}</h2>
          <div class="sub">{s.load ? tLoad(data.equipment, load ?? s.load, ex) : ex?.load === 'none' ? L('Bodyweight') : ''}{ex?.unilateral && !s.secs ? ' · ' + L('each side') : ''}</div>
        {:else}
          <h2 class="name">{s.kind === 'ready' ? L('Get ready') : L('Rest')}</h2>
          <div class="sub">{L('Next: {0}', nextEx ? tx(nextEx.name) : L('finish'))}{next ? ' · ' + (next.secs ? `${next.secs} s` : L('{0} reps', next.reps ?? 0)) + (next.load ? ' · ' + tLoad(data.equipment, next.load, nextEx) : '') : ''}</div>
        {/if}

        <div class="bignum num" aria-live="off">{big}{#if s.kind === 'work' && !s.secs}<span class="unit">{L('reps')}</span>{/if}</div>
        {#if s.secs}
          <div class="track" aria-hidden="true"><div class="fill" style={`width:${Math.min(100, frac * 100)}%`}></div></div>
        {:else}
          <div class="sub">{L('{0} on this set', fmtClock(player.elapsedStep))}</div>
        {/if}
      </div>
      <div class="pside">
        <div class="fig" style={`--fig-prop:var(--p-accent)`}><Figure ex={s.kind === 'work' ? ex : nextEx} animate={true} fit={true} cls="figure" /></div>
        {#if s.kind === 'work' && next}<div class="nextup">{L('Then: {0}', next.exId === s.exId ? tx(next.label).toLowerCase() || L('same again') : tx(nextEx?.name))}</div>{/if}
      </div>
    </div>

    {#if feelEntry}
      <div class="feel" role="group" aria-label={L('How was {0}?', tx(feelEntry.name))}>
        <span class="kicker">{L('How was {0}?', tx(feelEntry.name))}</span>
        <div class="feelrow">
          {#each feels as f (f)}<button class="pbtn" onclick={() => player.rate(player.feelAsk!, f)}>{L(FEEL_LABEL[f])}</button>{/each}
        </div>
      </div>
    {:else if last && s.kind !== 'work'}
      <button class="logged" onclick={openEdit}>{L('Logged: {0}', tx(last.entry.name))} · {last.set.reps != null ? L('{0} reps', last.set.reps) : `${last.set.secs} s`}{last.set.load ? ' · ' + tLoad(data.equipment, last.set.load, lastEx) : ''} — <u>{L('edit')}</u></button>
    {/if}

    <footer class="controls">
      {#if s.kind === 'work' && !s.secs}
        <div class="logrow">
          {#if rungs.length}
            <div class="pstep" role="group" aria-label={L('Load')}>
              <button onclick={() => (loadIdx = Math.max(0, loadIdx - 1))} aria-label={L('Lighter')}><Icon name="minus" size={30} /></button>
              <span>{load ? tLoad(data.equipment, load, ex) : '—'}</span>
              <button onclick={() => (loadIdx = Math.min(rungs.length - 1, loadIdx + 1))} aria-label={L('Heavier')}><Icon name="plus" size={30} /></button>
            </div>
          {/if}
          <div class="pstep" role="group" aria-label={L('Reps')}>
            <button onclick={() => (reps = Math.max(0, reps - 1))} aria-label={L('One rep fewer')}><Icon name="minus" size={30} /></button>
            <span class="num">{reps}</span>
            <button onclick={() => (reps = reps + 1)} aria-label={L('One rep more')}><Icon name="plus" size={30} /></button>
          </div>
          <button class="pbtn primary huge" onclick={() => player.logSet({ reps, load })}><Icon name="check" size={32} /> {L('Log set')}</button>
        </div>
      {/if}
      <div class="ctlrow">
        <button class="pbtn" onclick={() => player.back()} aria-label={L('Previous exercise')}><Icon name="prev" size={28} /></button>
        {#if s.secs}
          <button class="pbtn primary huge" onclick={() => player.togglePause()}><Icon name={player.paused ? 'play' : 'pause'} size={32} /> {player.paused ? L('Resume') : L('Pause')}</button>
          {#if s.kind !== 'work'}<button class="pbtn" onclick={() => player.addTime(20)}>{L('+20 s')}</button>{/if}
        {/if}
        <button class="pbtn" onclick={() => player.advance()} aria-label={L('Next step')}><Icon name="skip" size={28} /></button>
        <button class="pbtn" onclick={() => (swapOpen = true)}><Icon name="swap" size={26} /> {L('Swap')}</button>
        <button class="pbtn" onclick={() => player.skipExercise()}>{L('Skip exercise')}</button>
      </div>
    </footer>
  {:else if player.phase === 'summary' && fin}
    <div class="summary">
      <span class="kicker">{L('Session complete')}</span>
      <h2 class="name">{tx(fin.title)}</h2>
      <div class="stats">
        <div><span class="num v">{fmtMinutes((fin.endedAt - fin.startedAt) / 60000)}</span><span class="k">{L('time')}</span></div>
        <div><span class="num v">{sessionSets(fin)}</span><span class="k">{L('sets')}</span></div>
        <div><span class="num v">{sessionVolume(fin)}</span><span class="k">{L('kg moved')}</span></div>
        <div><span class="num v">{bests.length}</span><span class="k">{L('new bests')}</span></div>
      </div>
      {#if bests.length}<div class="bests">{#each bests as b (b.exId)}<span>★ {tx(b.name)}: {tx(b.label)}</span>{/each}</div>{/if}
      <div class="entries">
        {#each fin.entries as e, i (i)}
          <div class="entry">
            <div class="grow"><b>{tx(e.name)}</b>{e.skipped ? ' · ' + L('skipped') : ''}<div class="small">{e.sets.map((x) => (x.reps != null ? x.reps : x.secs + 's') + (x.load?.kg ? `×${x.load.kg}` : '')).join(' · ')}</div></div>
            {#if !e.skipped}
              <div class="feelrow small">
                {#each feels as f (f)}<button class="pbtn" aria-pressed={e.feel === f} onclick={() => player.rateFinished(i, f)}>{L(FEEL_LABEL[f])}</button>{/each}
              </div>
            {/if}
          </div>
        {/each}
      </div>
      <div class="ctlrow">
        {#if !tplSaved && !player.draft?.templateId}
          <input type="text" placeholder={L('Template name')} bind:value={tplName} aria-label={L('Template name')} />
          <button class="pbtn" onclick={saveTpl}><Icon name="star" size={24} /> {L('Save as template')}</button>
        {/if}
        <button class="pbtn primary huge" onclick={() => (player.close(), ui.go('progress'))}><Icon name="check" size={30} /> {L('Done')}</button>
      </div>
    </div>
  {/if}
</div>

{#if swapOpen}
  <Sheet title={L('Swap {0}', tx(data.libById.get(swapTarget?.exId || '')?.name) || '')} onclose={() => (swapOpen = false)}>
    {#if !swapList.length}<p class="muted">{L('Nothing else with this movement fits your kit here.')}</p>{/if}
    <div class="list">
      {#each swapList as e (e.id)}
        <button class="li" onclick={() => doSwap(e)}><span class="thumb"><Figure ex={e} cls="thumb" /></span><div class="grow"><b>{tx(e.name)}</b><div class="muted small">{L(e.equipment)}</div></div></button>
      {/each}
    </div>
  </Sheet>
{/if}

{#if editOpen && last}
  <Sheet title={L('Edit the last set')} onclose={() => (editOpen = false)}>
    {#if last.set.reps != null}
      <div class="stepper"><button onclick={() => (editReps = Math.max(0, editReps - 1))} aria-label={L('Fewer')}>−</button><span class="v num">{L('{0} reps', editReps)}</span><button onclick={() => editReps++} aria-label={L('More')}>+</button></div>
    {/if}
    {#if lastEx && ladder(data.equipment, lastEx, place).length}
      {@const r = ladder(data.equipment, lastEx, place)}
      <div class="stepper"><button onclick={() => (editLoadIdx = Math.max(0, editLoadIdx - 1))} aria-label={L('Lighter')}>−</button><span class="v">{tLoad(data.equipment, r[editLoadIdx]?.load, lastEx)}</span><button onclick={() => (editLoadIdx = Math.min(r.length - 1, editLoadIdx + 1))} aria-label={L('Heavier')}>+</button></div>
    {/if}
    <button class="btn primary big" onclick={saveEdit}>{L('Save')}</button>
  </Sheet>
{/if}

{#if endOpen}
  <Sheet title={L('End the session?')} onclose={() => (endOpen = false)}>
    <p class="muted" style="margin:0">{L('Finish now and save what you\'ve done, or stop without saving.')}</p>
    <button class="btn primary big" onclick={() => ((endOpen = false), player.finish())}><Icon name="check" /> {L('Finish and save')}</button>
    <button class="btn danger" onclick={() => ((endOpen = false), player.abandon())}>{L('Stop without saving')}</button>
  </Sheet>
{/if}

<style>
  .player {
    position: fixed;
    inset: 0;
    z-index: 40;
    background: var(--p-bg);
    color: var(--p-text);
    display: flex;
    flex-direction: column;
    padding: calc(12px + env(safe-area-inset-top)) clamp(14px, 3vw, 40px) calc(14px + env(safe-area-inset-bottom));
    gap: clamp(6px, 1.4vh, 16px);
    overflow-y: auto;
    font-family: var(--font-ui);
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .where {
    flex: 1;
    min-width: 0;
  }
  .kicker {
    font-size: clamp(16px, 2.4vw, 26px);
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--p-accent);
  }
  .player[data-phase='rest'] .kicker {
    color: var(--p-rest);
  }
  .left {
    font-size: clamp(16px, 2.2vw, 26px);
    color: var(--p-muted);
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }
  .stage {
    flex: 1;
    display: flex;
    gap: clamp(10px, 3vw, 40px);
    align-items: center;
    min-height: 0;
  }
  .main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: clamp(4px, 1vh, 12px);
  }
  .name {
    margin: 0;
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    text-transform: var(--display-case);
    font-size: clamp(30px, 5.6vw, 72px);
    line-height: 1;
  }
  .sub {
    font-size: clamp(18px, 2.8vw, 32px);
    color: var(--p-muted);
    font-weight: 600;
  }
  .bignum {
    font-size: clamp(120px, min(30vw, 40vh), 460px);
    line-height: 0.86;
    letter-spacing: -0.02em;
    color: var(--p-text);
    white-space: nowrap;
  }
  .unit {
    font-family: var(--font-ui);
    font-size: 0.16em;
    font-weight: 700;
    margin-left: 0.2em;
    letter-spacing: 0;
    color: var(--p-muted);
  }
  .track {
    height: clamp(12px, 1.6vh, 20px);
    background: var(--p-track);
    border-radius: 99px;
    overflow: hidden;
  }
  .fill {
    height: 100%;
    background: var(--p-accent);
    transition: width 0.2s linear;
  }
  .player[data-phase='rest'] .fill {
    background: var(--p-rest);
  }
  .pside {
    width: clamp(120px, 26vw, 380px);
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: center;
  }
  .fig {
    width: 100%;
    aspect-ratio: 1;
    color: var(--p-text);
  }
  .fig :global(svg) {
    width: 100%;
    height: 100%;
  }
  .nextup {
    font-size: clamp(16px, 2vw, 24px);
    color: var(--p-muted);
    text-align: center;
  }
  @media (max-width: 700px) and (orientation: portrait) {
    .stage {
      flex-direction: column-reverse;
      align-items: stretch;
    }
    .pside {
      width: 100%;
      flex-direction: row;
      justify-content: center;
    }
    .fig {
      width: 30vw;
      max-width: 160px;
    }
    .bignum {
      font-size: clamp(110px, 33vw, 200px);
    }
  }
  .controls {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .ctlrow,
  .logrow,
  .feelrow {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
  }
  .pbtn {
    min-height: 60px;
    min-width: 60px;
    padding: 10px 18px;
    border-radius: var(--btn-radius);
    border: 2px solid var(--p-muted);
    background: transparent;
    color: var(--p-text);
    font-size: clamp(16px, 1.9vw, 22px);
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    cursor: pointer;
    touch-action: manipulation;
  }
  .pbtn.ghost {
    border-color: transparent;
  }
  .pbtn.primary {
    background: var(--p-accent);
    color: var(--p-on-accent);
    border-color: var(--p-accent);
  }
  .pbtn.huge {
    min-height: 76px;
    font-size: clamp(20px, 2.6vw, 30px);
    padding-inline: 30px;
    flex: 1;
    min-width: 200px;
  }
  .pbtn[aria-pressed='true'] {
    background: var(--p-text);
    color: var(--p-bg);
    border-color: var(--p-text);
  }
  .pstep {
    display: grid;
    grid-template-columns: 64px minmax(90px, auto) 64px;
    align-items: center;
    border: 2px solid var(--p-muted);
    border-radius: var(--btn-radius);
    min-height: 76px;
    overflow: hidden;
  }
  .pstep button {
    border: 0;
    background: transparent;
    color: var(--p-text);
    min-height: 74px;
    cursor: pointer;
  }
  .pstep span {
    text-align: center;
    font-size: clamp(20px, 2.6vw, 34px);
    font-weight: 700;
    padding: 0 6px;
  }
  .feel {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .feel .pbtn {
    flex: 1;
    min-height: 68px;
  }
  .logged {
    background: none;
    border: 0;
    color: var(--p-muted);
    text-align: left;
    font-size: clamp(15px, 1.8vw, 20px);
    min-height: 44px;
    cursor: pointer;
    padding: 0;
  }
  .summary {
    display: flex;
    flex-direction: column;
    gap: 16px;
    max-width: 980px;
    width: 100%;
    margin: 0 auto;
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
  }
  .stats div {
    display: flex;
    flex-direction: column;
    gap: 4px;
    border-top: 3px solid var(--p-accent);
    padding-top: 8px;
  }
  .stats .v {
    font-size: clamp(30px, 6vw, 64px);
  }
  .stats .k {
    color: var(--p-muted);
    font-weight: 600;
  }
  .bests {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 18px;
    font-weight: 700;
    color: var(--p-accent);
  }
  .player[data-phase='rest'] .bests {
    color: var(--p-text);
  }
  .entries {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .entry {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    border-bottom: 1px solid var(--p-track);
    padding-bottom: 10px;
  }
  .entry .pbtn {
    min-height: 48px;
    font-size: 15px;
    padding: 6px 12px;
  }
  .grow {
    flex: 1;
    min-width: 160px;
  }
  .small {
    font-size: 14px;
    color: var(--p-muted);
  }
  .summary input {
    min-height: 60px;
    flex: 1;
    min-width: 160px;
    background: transparent;
    color: var(--p-text);
    border: 2px solid var(--p-muted);
    border-radius: var(--radius);
    padding: 0 12px;
    font-size: 18px;
  }
</style>
