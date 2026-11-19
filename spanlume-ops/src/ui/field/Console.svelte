<script lang="ts">
  import { checklistsFor } from '../../lib/checklists';
  import { t } from '../../lib/i18n';
  import type { Answer } from '../../lib/models';
  import { fmtNum, fmtTime } from '../../lib/models';
  import { byJob, cycles, data, save } from '../../lib/store.svelte';
  import { openJob, toast, ui } from '../../lib/ui.svelte';
  import Icon from '../common/Icon.svelte';
  import ReadingForm from './ReadingForm.svelte';
  import { answer, startRun } from './runs';

  const run = $derived(data.runs.find((r) => r.id === ui.runId));
  const job = $derived(data.jobs.find((j) => j.id === run?.jobId));
  const defs = $derived(job ? checklistsFor(job) : []);
  const def = $derived(defs.find((d) => d.id === run?.template));
  let idx = $state(-1);
  let showList = $state(false);
  let noteFor = $state<string | null>(null);
  let note = $state('');
  let reading = $state(false);

  $effect(() => {
    if (def && run && idx === -1) {
      const first = def.items.findIndex((it) => !run.answers[it.id]);
      idx = first === -1 ? def.items.length : first;
    }
  });

  const item = $derived(def && idx >= 0 && idx < def.items.length ? def.items[idx] : undefined);
  const done = $derived(def && run ? def.items.filter((it) => run.answers[it.id]).length : 0);
  const lastReading = $derived(job ? byJob(data.readings, job.id).sort((a, b) => b.at - a.at)[0] : undefined);
  const nextPack = $derived(data.batteries.filter((b) => !b.retired).sort((a, b) => cycles(a) - cycles(b))[0]);
  const irrOk = $derived(lastReading?.irradiance == null ? null : lastReading.irradiance >= 600);

  async function reply(a: Answer) {
    if (!run || !item) return;
    if (a === 'no' && noteFor !== item.id) {
      noteFor = item.id;
      note = run.answers[item.id]?.note || '';
      return;
    }
    await answer(run, item.id, a, a === 'no' ? note.trim() || t('Deviation') : undefined);
    noteFor = null;
    note = '';
    idx = Math.min(def!.items.length, idx + 1);
    if (idx >= def!.items.length) await finish();
  }
  async function finish() {
    if (!run || !def) return;
    run.finishedAt = Date.now();
    await save('runs', run);
    const no = def.items.filter((it) => run.answers[it.id]?.a === 'no').length;
    toast(no ? t('Checklist done with {n} deviation(s) — record them in the flight log.', { n: no }) : t('Checklist complete.'));
  }
  const nextDef = $derived.by(() => {
    if (!def) return undefined;
    const order = defs.filter((d) => d.when === def.when || (def.when === 'survey' && d.when === 'flight'));
    const i = order.findIndex((d) => d.id === def.id);
    return order.slice(i + 1).find((d) => d.id !== 'postflight');
  });
  async function goNext() {
    if (!job || !nextDef) return;
    const r = await startRun(job, nextDef.id, run?.flightNo);
    ui.runId = r.id;
    idx = -1;
    showList = false;
  }
  function jump(i: number) {
    idx = i;
    showList = false;
    noteFor = null;
  }
</script>

{#if run && def && job}
  <div class="wrap">
    <div class="main">
      <div class="sp-row">
        <button class="sp-btn sp-btn--secondary" aria-label={t('Back')} style="padding: 0 12px" onclick={() => openJob(job.id, 'checklists')}><Icon name="back" /></button>
        <div style="min-width: 0">
          <span class="sp-mono sp-small sp-muted">{job.bookingRef || t('Local job')} · {job.service}{run.flightNo ? ` · F${run.flightNo}` : ''}</span>
          <div style="font: 700 18px/24px var(--font-display)">{t(def.title)} · OM-CL {def.section}</div>
        </div>
      </div>
      <div class="sp-row" style="flex-wrap: nowrap">
        <span class="sp-mono sp-muted" style="font-size: 15px; white-space: nowrap">{t('Item {a} of {b}', { a: Math.min(idx + 1, def.items.length), b: def.items.length })}</span>
        <div class="bar" role="progressbar" aria-valuemin={0} aria-valuemax={def.items.length} aria-valuenow={done}><div style="width: {(done / def.items.length) * 100}%"></div></div>
      </div>

      {#if showList}
        <section class="sp-card list sp-scroll">
          {#each def.items as it, i (it.id)}
            {@const a = run.answers[it.id]}
            <button class="sp-check" onclick={() => jump(i)} style="width: 100%; background: transparent; border-left: 0; border-right: 0; border-top: 0; text-align: left; cursor: pointer">
              <span class="sp-box" class:sp-box--on={a?.a === 'yes'} style={a?.a === 'no' ? 'background: var(--sev-serious); border-color: var(--sev-serious)' : a?.a === 'na' ? 'background: var(--surface-sunken)' : ''}>
                {#if a?.a === 'yes'}<Icon name="check" size={16} />{:else if a?.a === 'no'}<Icon name="x" size={16} />{:else if a?.a === 'na'}<span class="sp-small">–</span>{/if}
              </span>
              <span style="flex-grow: 1">{it.group && it.group !== def.title ? `${it.group} · ` : ''}{it.text}{a?.note ? ` — ${a.note}` : ''}</span>
            </button>
          {/each}
        </section>
      {:else if item}
        <section class="sp-card card">
          {#if item.group}<p class="sp-eyebrow">{item.group}</p>{/if}
          <h1 class="q">{item.text}</h1>
          {#if noteFor === item.id}
            <label class="sp-field" style="max-width: 640px"><span class="sp-label">{t('What is wrong, and what did you do?')}</span><input class="sp-input" bind:value={note} placeholder={t('e.g. RTK float — flying visual only, no mapping')} /></label>
          {/if}
          <div class="answers">
            <button class="sp-btn sp-btn--primary sp-btn--big huge" onclick={() => reply('yes')}><Icon name="check" size={26} />{t('Yes — done')}</button>
            <button class="sp-btn sp-btn--secondary sp-btn--big huge" style={noteFor === item.id ? 'border: 2px solid var(--sev-serious)' : ''} onclick={() => reply('no')}>{noteFor === item.id ? t('Save deviation') : t('No — note')}</button>
            <button class="sp-btn sp-btn--secondary sp-btn--big huge" onclick={() => reply('na')}>N/A</button>
          </div>
        </section>
      {:else}
        <section class="sp-card card">
          <p class="sp-eyebrow">{t('Finished')} · {fmtTime(run.finishedAt)}</p>
          <h1 class="q">{t('{n} of {m} items answered.', { n: done, m: def.items.length })}</h1>
          <div class="answers">
            {#if nextDef}<button class="sp-btn sp-btn--primary sp-btn--big huge" onclick={goNext}>{t('Next')}: {t(nextDef.title)}</button>{/if}
            <button class="sp-btn sp-btn--secondary sp-btn--big huge" onclick={() => openJob(job.id, 'flights')}>{t('Log the flight')}</button>
            <button class="sp-btn sp-btn--secondary sp-btn--big huge" onclick={() => openJob(job.id, 'checklists')}>{t('All checklists')}</button>
          </div>
        </section>
      {/if}

      <div class="sp-row">
        <button class="sp-btn sp-btn--secondary" style="min-height: 56px; flex: 1" disabled={idx <= 0} onclick={() => jump(Math.max(0, idx - 1))}>{t('Previous item')}</button>
        <button class="sp-btn sp-btn--secondary" style="min-height: 56px; flex: 1" onclick={() => (showList = !showList)}>{showList ? t('One item at a time') : t('Show whole list')}</button>
      </div>
    </div>

    <aside class="side">
      <div class="sp-card tile">
        <p class="sp-eyebrow">{t('Irradiance')}</p>
        <p class="v"><span class="sp-mono">{fmtNum(lastReading?.irradiance, 0)}</span><span class="sp-mono u"> W/m²</span></p>
        {#if irrOk !== null}<p class="sp-small" style="margin: 0; font-weight: 600; color: {irrOk ? 'var(--ok)' : 'var(--sev-serious-text)'}">{irrOk ? t('Above 600 — OK for PV') : t('Below 600 — wait for PV')}</p>{/if}
      </div>
      <div class="sp-card tile">
        <p class="sp-eyebrow">{t('Wind')}</p>
        <p class="v"><span class="sp-mono">{fmtNum(lastReading?.wind)}</span><span class="sp-mono u"> m/s</span></p>
        <p class="sp-small sp-muted" style="margin: 0">{t('Limit 12 m/s')}{lastReading?.gust ? ` · ${t('gusts')} ${fmtNum(lastReading.gust)}` : ''}{lastReading ? ` · ${fmtTime(lastReading.at)}` : ''}</p>
      </div>
      {#if nextPack}
        <div class="sp-card tile">
          <p class="sp-eyebrow">{t('Freshest battery')}</p>
          <p class="v"><span class="sp-mono">{nextPack.id}</span></p>
          <p class="sp-small sp-muted" style="margin: 0">{cycles(nextPack)} {t('of 200 cycles')}{nextPack.serial ? ` · ${nextPack.serial}` : ''}</p>
        </div>
      {/if}
      <button class="sp-btn sp-btn--secondary" style="min-height: 60px" onclick={() => (reading = true)}><Icon name="thermo" />{t('Take condition reading')}</button>
    </aside>
  </div>

  {#if reading}
    <div class="sp-dialog-back" role="presentation" onclick={(e) => e.target === e.currentTarget && (reading = false)}>
      <div class="sp-dialog" role="dialog" aria-modal="true" aria-label={t('Condition reading')}>
        <h2 style="font-size: 20px">{t('Condition reading')}</h2>
        <ReadingForm {job} ondone={() => (reading = false)} />
      </div>
    </div>
  {/if}
{:else}
  <div class="sp-empty">{t('Checklist not found.')}</div>
{/if}

<style>
  .wrap { flex-grow: 1; min-height: 0; display: flex; gap: 20px; padding: 20px; }
  .main { flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 16px; }
  .side { width: 290px; flex: none; display: flex; flex-direction: column; gap: 12px; }
  @media (max-width: 900px) { .wrap { flex-direction: column; overflow: auto; } .side { width: auto; } }
  .bar { flex-grow: 1; height: 8px; border-radius: 999px; background: var(--surface-sunken); overflow: hidden; }
  .bar div { height: 100%; background: var(--lume); }
  .card { flex-grow: 1; padding: 32px; display: flex; flex-direction: column; justify-content: center; gap: 18px; min-height: 320px; }
  .list { flex-grow: 1; min-height: 240px; }
  .q { font: 800 34px/42px var(--font-display); letter-spacing: -0.01em; max-width: 30em; }
  @media (max-width: 640px) { .q { font-size: 24px; line-height: 31px; } .card { padding: 20px; } }
  .answers { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 12px; margin-top: 8px; }
  @media (max-width: 640px) { .answers { grid-template-columns: minmax(0, 1fr); } }
  .huge { min-height: 84px; font-size: 20px; }
  .tile { padding: 16px; }
  .tile p { margin: 0; }
  .v { margin-top: 4px !important; font-size: 34px; font-weight: 500; line-height: 42px; }
  .u { font-size: 15px; color: var(--ink-muted); }
</style>
