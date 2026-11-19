<script lang="ts">
  import { checklist } from '../../lib/checklists';
  import { importRecords } from '../../lib/flightrec';
  import { t } from '../../lib/i18n';
  import type { Flight, Job } from '../../lib/models';
  import { fmtTime, uid } from '../../lib/models';
  import { pickFiles } from '../../lib/platform';
  import { settings } from '../../lib/settings.svelte';
  import { airframeMinutes, byJob, cycles, data, remove, save } from '../../lib/store.svelte';
  import { toast, ui } from '../../lib/ui.svelte';
  import Icon from '../common/Icon.svelte';

  let { job }: { job: Job } = $props();
  const flights = $derived(byJob(data.flights, job.id).sort((a, b) => a.n - b.n));
  const running = $derived(flights.find((f) => f.source === 'manual' && !f.landing));
  const packs = $derived(data.batteries.filter((b) => !b.retired));
  let importing = $state('');
  let editing = $state<Flight | null>(null);
  let start = $state({ battery: '', startPct: 100, mission: '' });
  let now = $state(Date.now());
  $effect(() => {
    const id = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(id);
  });
  $effect(() => {
    if (!start.battery && packs.length) start.battery = [...packs].sort((a, b) => cycles(a) - cycles(b))[0].id;
  });

  const totalMin = $derived(flights.reduce((s, f) => s + (f.landing ? (f.landing - f.takeoff) / 60000 : 0), 0));
  const air = $derived(airframeMinutes());
  const nextCheck = $derived(Math.ceil((air + 1) / 1200) * 1200 - air);

  function deviationsFor(n: number): string {
    return data.runs
      .filter((r) => r.jobId === job.id && (r.flightNo === n || r.flightNo == null))
      .flatMap((r) => {
        const def = checklist(r.template);
        return Object.entries(r.answers)
          .filter(([, a]) => a.a === 'no')
          .map(([id, a]) => `${def?.items.find((i) => i.id === id)?.text.slice(0, 60) || id}: ${a.note || ''}`);
      })
      .join('; ');
  }

  async function takeOff() {
    const n = Math.max(0, ...flights.map((f) => f.n)) + 1;
    const f: Flight = { id: uid('f'), jobId: job.id, n, takeoff: Date.now(), battery: start.battery, startPct: start.startPct, mission: start.mission, source: 'manual', anomalies: '', deviations: deviationsFor(n) };
    await save('flights', f);
    toast(t('Flight F{n} started at {time}.', { n, time: fmtTime(f.takeoff) }));
  }
  async function land(f: Flight) {
    f.landing = Date.now();
    await save('flights', f);
    editing = JSON.parse(JSON.stringify(f));
  }
  async function saveEdit() {
    if (!editing) return;
    await save('flights', editing);
    editing = null;
  }
  async function importPilot() {
    const files = await pickFiles(['.txt'], true);
    if (!files.length) return;
    if (!settings.djiKey) toast(t('Newer flight records are encrypted: add your DJI key in Settings if the import fails.'), 6000);
    importing = t('Reading…');
    const res = await importRecords(job, files, (d, n) => (importing = t('Reading {d} of {n}…', { d: d + 1 > n ? n : d + 1, n })));
    importing = '';
    toast(t('{a} flights added, {s} already there, {e} not readable.', { a: res.added, s: res.skipped, e: res.errors.length }) + (res.errors[0] ? ` ${res.errors[0].message}` : ''), 7000);
  }
  const mm = (ms: number) => {
    const s = Math.max(0, Math.round(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  const toLocalInput = (ms?: number) => {
    if (!ms) return '';
    const d = new Date(ms - new Date().getTimezoneOffset() * 60000);
    return d.toISOString().slice(0, 16);
  };
  const fromLocalInput = (s: string) => (s ? new Date(s).getTime() : undefined);
</script>

<div style="display: flex; flex-direction: column; gap: 16px; max-width: 1100px">
  <div class="sp-row">
    <h2 style="font-size: 21px; flex-grow: 1">{t('Flights')}</h2>
    <button class="sp-btn sp-btn--secondary" onclick={importPilot} disabled={!!importing}><Icon name="upload" />{importing || t('Import Pilot 2 records')}</button>
  </div>

  {#if running}
    <section class="sp-card live">
      <div>
        <p class="sp-eyebrow">{t('Flying')} · F{running.n} · {running.battery}</p>
        <p class="clock sp-mono">{mm(now - running.takeoff)}</p>
        <p class="sp-small sp-muted" style="margin: 0">{t('Take-off')} {fmtTime(running.takeoff)} · {running.mission}</p>
      </div>
      <button class="sp-btn sp-btn--primary sp-btn--big" style="min-width: 220px" onclick={() => land(running)}><Icon name="check" />{t('Landed')}</button>
    </section>
  {:else}
    <section class="sp-card" style="padding: 16px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) auto; gap: 12px; align-items: end">
      <label class="sp-field"><span class="sp-label">{t('Battery')}</span>
        <select class="sp-input" bind:value={start.battery}>{#each packs as b}<option value={b.id}>{b.id} · {cycles(b)} {t('cycles')}</option>{/each}</select>
      </label>
      <label class="sp-field"><span class="sp-label">{t('Start charge')} %</span><input class="sp-input sp-mono" type="number" min="0" max="100" bind:value={start.startPct} /></label>
      <label class="sp-field"><span class="sp-label">{t('Mission')}</span><input class="sp-input" bind:value={start.mission} placeholder={t('e.g. Thermal grid 59 m')} /></label>
      <button class="sp-btn sp-btn--primary" style="min-height: 44px" onclick={takeOff}><Icon name="timer" />{t('Take-off now')}</button>
    </section>
  {/if}

  <section class="sp-card" style="overflow-x: auto">
    <table class="sp-table" style="font-size: 14px">
      <thead><tr><th>#</th><th>{t('Take-off')}</th><th>{t('Landing')}</th><th>{t('Mission')}</th><th>{t('Battery')}</th><th class="num">%</th><th class="num">{t('Low cell')}</th><th class="num">{t('Max h')}</th><th>{t('Source')}</th><th></th></tr></thead>
      <tbody>
        {#each flights as f (f.id)}
          <tr>
            <td class="sp-mono">F{f.n}</td>
            <td class="sp-mono">{fmtTime(f.takeoff)}</td>
            <td class="sp-mono">{fmtTime(f.landing)}</td>
            <td>{f.mission || '—'}{f.deviations ? ' ⚠' : ''}</td>
            <td class="sp-mono">{f.battery}</td>
            <td class="num">{f.startPct ?? '—'} → {f.endPct ?? '—'}</td>
            <td class="num">{f.lowCellV ? `${f.lowCellV.toFixed(2)} V` : '—'}</td>
            <td class="num">{f.maxHeightM != null ? `${Math.round(f.maxHeightM)} m` : '—'}</td>
            <td class="sp-small">{f.source === 'import' ? t('Pilot 2 record') : t('Manual')}</td>
            <td style="white-space: nowrap">
              <button class="sp-btn sp-btn--ghost sp-btn--sm" aria-label={t('Edit')} onclick={() => (editing = JSON.parse(JSON.stringify(f)))}><Icon name="edit" size={16} /></button>
              <button class="sp-btn sp-btn--ghost sp-btn--sm" aria-label={t('Delete')} onclick={() => remove('flights', f.id)}><Icon name="trash" size={16} /></button>
            </td>
          </tr>
        {:else}
          <tr><td colspan="10" class="sp-muted">{t('No flights logged for this job yet.')}</td></tr>
        {/each}
      </tbody>
    </table>
  </section>

  <p class="sp-callout"><Icon name="info" /><span>{t('Flight time on this job {a} min · airframe total {b} h {c} min · next 20 h check in {d} min (OM-M).', { a: Math.round(totalMin), b: Math.floor(air / 60), c: Math.round(air % 60), d: Math.round(nextCheck) })}</span></p>
  <button class="sp-btn sp-btn--ghost" style="align-self: flex-start" onclick={() => (ui.view = 'batteries')}>{t('Batteries and airframe')}</button>
</div>

{#if editing}
  <div class="sp-dialog-back" role="presentation" onclick={(e) => e.target === e.currentTarget && (editing = null)}>
    <div class="sp-dialog" role="dialog" aria-modal="true" aria-label={t('Flight F{n}', { n: editing.n })}>
      <h2 style="font-size: 20px">{t('Flight F{n}', { n: editing.n })}</h2>
      <div class="sp-grid2">
        <label class="sp-field"><span class="sp-label">{t('Take-off')}</span><input class="sp-input sp-mono" type="datetime-local" value={toLocalInput(editing.takeoff)} onchange={(e) => (editing!.takeoff = fromLocalInput((e.target as HTMLInputElement).value) || editing!.takeoff)} /></label>
        <label class="sp-field"><span class="sp-label">{t('Landing')}</span><input class="sp-input sp-mono" type="datetime-local" value={toLocalInput(editing.landing)} onchange={(e) => (editing!.landing = fromLocalInput((e.target as HTMLInputElement).value))} /></label>
        <label class="sp-field"><span class="sp-label">{t('Battery')}</span><select class="sp-input" bind:value={editing.battery}>{#each data.batteries as b}<option value={b.id}>{b.id}</option>{/each}</select></label>
        <label class="sp-field"><span class="sp-label">{t('Mission')}</span><input class="sp-input" bind:value={editing.mission} /></label>
        <label class="sp-field"><span class="sp-label">{t('Start charge')} %</span><input class="sp-input sp-mono" type="number" bind:value={editing.startPct} /></label>
        <label class="sp-field"><span class="sp-label">{t('End charge')} %</span><input class="sp-input sp-mono" type="number" bind:value={editing.endPct} /></label>
        <label class="sp-field"><span class="sp-label">{t('Lowest cell')} V</span><input class="sp-input sp-mono" type="number" step="0.01" bind:value={editing.lowCellV} /></label>
        <label class="sp-field"><span class="sp-label">{t('Battery temp.')} °C</span><input class="sp-input sp-mono" type="number" step="0.1" bind:value={editing.battTempC} /></label>
      </div>
      <label class="sp-field"><span class="sp-label">{t('Anomalies')}</span><input class="sp-input" bind:value={editing.anomalies} placeholder={t('None')} /></label>
      <label class="sp-field"><span class="sp-label">{t('Checklist deviations')}</span><textarea class="sp-input" bind:value={editing.deviations}></textarea></label>
      <div class="sp-row" style="justify-content: flex-end">
        <button class="sp-btn sp-btn--secondary" onclick={() => (editing = null)}>{t('Cancel')}</button>
        <button class="sp-btn sp-btn--primary" onclick={saveEdit}>{t('Save')}</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .live { padding: 18px 20px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; border: 2px solid var(--lume); }
  .live p { margin: 0; }
  .clock { font-size: 44px; line-height: 52px; font-weight: 500; }
  @media (max-width: 760px) { section[style*='grid-template-columns'] { grid-template-columns: minmax(0, 1fr) !important; } }
</style>
