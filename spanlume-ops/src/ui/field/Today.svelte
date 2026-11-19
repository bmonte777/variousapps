<script lang="ts">
  import { checklistsFor } from '../../lib/checklists';
  import { svcName, t } from '../../lib/i18n';
  import type { Job } from '../../lib/models';
  import { addDaysISO, fmtDate, fmtNum, fmtTime, service, todayISO } from '../../lib/models';
  import { countdown, requiredFor } from '../../lib/permissions';
  import { byJob, cycles, data, lastCharge, newJob, saveJob, setStatus } from '../../lib/store.svelte';
  import { openJob, toast, ui } from '../../lib/ui.svelte';
  import Icon from '../common/Icon.svelte';
  import JobForm from '../common/JobForm.svelte';
  import { startRun } from './runs';

  let selectedId = $state('');
  let creating = $state<Job | null>(null);
  const today = todayISO();

  const active = $derived(data.jobs.filter((j) => j.status !== 'archived'));
  const todays = $derived(active.filter((j) => j.date === today).sort((a, b) => a.time.localeCompare(b.time)));
  const upcoming = $derived(active.filter((j) => j.date > today && j.date <= addDaysISO(today, 21)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)));
  const open = $derived(active.filter((j) => j.date < today && (j.status === 'captured' || j.status === 'processing' || j.status === 'scheduled')).sort((a, b) => b.date.localeCompare(a.date)));
  const due = $derived(countdown(data.jobs, data.permissions));
  const selected = $derived(data.jobs.find((j) => j.id === selectedId) || todays[0] || upcoming[0] || open[0]);

  function progress(job: Job, when: 'survey' | 'flight' | 'booking') {
    const defs = checklistsFor(job).filter((d) => d.when === when && d.id !== 'postflight');
    const total = defs.reduce((s, d) => s + d.items.length, 0);
    const runs = byJob(data.runs, job.id);
    let done = 0;
    for (const d of defs) {
      const r = runs.filter((x) => x.template === d.id).sort((a, b) => b.startedAt - a.startedAt)[0];
      if (r) done += d.items.filter((it) => r.answers[it.id]).length;
    }
    return { done, total };
  }

  const lastReading = $derived(selected ? byJob(data.readings, selected.id).sort((a, b) => b.at - a.at)[0] : undefined);
  const packs = $derived(data.batteries.filter((b) => !b.retired));

  function statusChip(s: string) {
    return s === 'scheduled' ? 'sp-chip' : s === 'delivered' ? 'sp-chip sp-chip--ok' : 'sp-chip sp-chip--info';
  }
  function dueClass(days: number) {
    return days <= 0 ? 'sp-pill sp-pill--critical' : days <= 2 ? 'sp-pill sp-pill--serious' : days <= 7 ? 'sp-pill sp-pill--moderate' : 'sp-pill sp-pill--minor';
  }
  function dueText(days: number) {
    return days < 0 ? t('{n} d late', { n: -days }) : days === 0 ? t('Today') : days === 1 ? t('1 day') : t('{n} days', { n: days });
  }

  async function continueChecklist(job: Job) {
    const surveyed = progress(job, 'survey');
    const tpl = surveyed.done < surveyed.total ? (checklistsFor(job).find((d) => d.when === 'survey' && !isDone(job, d.id))?.id ?? 'preflight') : 'preflight';
    const run = await startRun(job, tpl);
    ui.jobId = job.id;
    ui.runId = run.id;
    ui.view = 'console';
  }
  function isDone(job: Job, tpl: string) {
    const def = checklistsFor(job).find((d) => d.id === tpl)!;
    const r = byJob(data.runs, job.id).filter((x) => x.template === tpl).sort((a, b) => b.startedAt - a.startedAt)[0];
    return !!r && def.items.every((it) => r.answers[it.id]);
  }
  async function markCaptured(job: Job) {
    await setStatus(job, 'captured');
    toast(t('Marked Captured — it will be sent to the portal.'));
  }
  async function createJob(j: Job) {
    await saveJob(j);
    creating = null;
    selectedId = j.id;
  }
</script>

<div class="wrap" class:narrow={ui.narrow}>
  <aside class="list sp-scroll">
    <div class="sp-row">
      <p class="sp-eyebrow">{t('Today')} · {fmtDate(today)}</p>
      <span class="sp-spacer"></span>
      <button class="sp-btn sp-btn--secondary sp-btn--sm" onclick={() => (creating = newJob())}><Icon name="plus" size={16} />{t('Job')}</button>
    </div>
    {#each [{ title: '', jobs: todays }, { title: t('Next 3 weeks'), jobs: upcoming }, { title: t('Open from earlier'), jobs: open }] as group}
      {#if group.title && group.jobs.length}<p class="sp-eyebrow" style="margin-top: 10px">{group.title}</p>{/if}
      {#each group.jobs as job (job.id)}
        <button class="sp-card jobcard" class:sel={selected?.id === job.id} onclick={() => (selectedId = job.id)}>
          <div class="sp-row" style="justify-content: space-between">
            <span class="sp-mono" style="font-size: 14px; font-weight: 500">{job.date === today ? job.time : fmtDate(job.date)} · {job.service}</span>
            <span class={statusChip(job.status)}>{t(job.status)}</span>
          </div>
          <span class="jt">{svcName(job.service)} · {job.site || t('(no site)')}</span>
          <span class="sp-small sp-muted">{job.bookingRef || t('Local job')} · {job.client}</span>
          {#each requiredFor(job, data.permissions).filter((d) => d.coveredBy) as d}
            <span class="sp-chip sp-chip--info" style="align-self: flex-start">{t('AAN standing')} · {d.coveredBy}</span>
          {/each}
        </button>
      {/each}
    {/each}
    {#if !todays.length && !upcoming.length && !open.length}
      <div class="sp-card sp-empty">
        <p style="margin: 0 0 8px">{t('No jobs yet.')}</p>
        <p class="sp-small" style="margin: 0">{t('Connect the website in Settings to pull bookings and client jobs, or add a local job.')}</p>
      </div>
    {/if}

    <div class="sp-row" style="margin-top: 12px">
      <p class="sp-eyebrow">{t('Permissions due · next 3 weeks')}</p>
      <span class="sp-spacer"></span>
      <button class="sp-btn sp-btn--ghost sp-btn--sm" onclick={() => (ui.view = 'permissions')}>{t('All')}</button>
    </div>
    <div class="sp-card" style="padding: 4px 0">
      {#each due as d (d.key)}
        <button class="dueRow" onclick={() => (d.jobId ? openJob(d.jobId, 'permissions') : (ui.view = 'permissions'))}>
          <span class={dueClass(d.daysLeft)}>{dueText(d.daysLeft)}</span>
          <span class="sp-small" style="flex-grow: 1; text-align: left">{[t(d.label), d.municipality, d.jobId ? data.jobs.find((j) => j.id === d.jobId)?.bookingRef : ''].filter(Boolean).join(' · ')}</span>
        </button>
      {:else}
        <p class="sp-small sp-muted" style="padding: 10px 14px; margin: 0">{t('Nothing due.')}</p>
      {/each}
    </div>
  </aside>

  <section class="main sp-scroll">
    {#if selected}
      {@const svc = service(selected.service)}
      {@const sv = progress(selected, 'survey')}
      {@const pf = progress(selected, 'flight')}
      <div class="sp-row" style="align-items: flex-start">
        <div style="flex-grow: 1; min-width: 0">
          <p class="sp-eyebrow">{selected.bookingRef || t('Local job')} · {t(svc.family)} · {svc.code}</p>
          <h1 class="title">{selected.site || svcName(svc.code)}</h1>
          <p class="sp-muted" style="margin: 0">{selected.client}{selected.size ? ` · ${selected.size}` : ''} · {selected.address || selected.municipality} · {fmtDate(selected.date)} {selected.time}</p>
        </div>
        <button class="sp-btn sp-btn--secondary" onclick={() => openJob(selected.id, 'details')}>{t('Open job file')}</button>
      </div>

      <div class="sp-grid3">
        <div class="sp-card tile"><p class="sp-eyebrow">{t('Site survey')}</p><p class="big" class:ok={sv.total && sv.done === sv.total}>{sv.done === sv.total && sv.total ? t('Done') : `${sv.done} / ${sv.total}`}</p><p class="sp-small sp-muted">OM-CL 3</p></div>
        <div class="sp-card tile"><p class="sp-eyebrow">{t('Flight checklists')}</p><p class="big">{pf.done} / {pf.total}</p><p class="sp-small sp-muted">OM-CL 4–6</p></div>
        <div class="sp-card tile"><p class="sp-eyebrow">{t('Flights logged')}</p><p class="big">{byJob(data.flights, selected.id).length}</p><p class="sp-small sp-muted">{t('Photos')}: {byJob(data.photos, selected.id).length}</p></div>
      </div>

      <div class="two">
        <section class="sp-card" style="padding: 16px">
          <div class="sp-row"><p class="sp-eyebrow">{t('Conditions log')}{svc.thermal ? ` · ${svc.standard}` : ''}</p><span class="sp-spacer"></span><span class="sp-mono sp-small sp-muted">{lastReading ? fmtTime(lastReading.at) : ''}</span></div>
          {#if lastReading}
            <div class="sp-grid3" style="margin-top: 10px">
              {#each [[t('Irradiance'), lastReading.irradiance, 'W/m²', 0], [t('Wind'), lastReading.wind, 'm/s', 1], [t('Cloud'), lastReading.cloud, '/8', 0], [t('Ambient'), lastReading.ambient, '°C', 1], [t('Emissivity'), lastReading.emissivity, '', 2], [t('Refl. temp'), lastReading.reflected, '°C', 1]] as [k, v, u, d]}
                <div><span class="sp-label">{k}</span><span class="sp-mono val">{fmtNum(v as number | undefined, d as number)}</span><span class="sp-mono sp-small sp-muted"> {u}</span></div>
              {/each}
            </div>
          {:else}
            <p class="sp-small sp-muted">{t('No reading yet. Log one at the start and every 30 minutes for thermal work.')}</p>
          {/if}
          <button class="sp-btn sp-btn--secondary sp-btn--sm" style="margin-top: 10px" onclick={() => openJob(selected.id, 'conditions')}>{t('Add reading')}</button>
        </section>
        <section class="sp-card" style="padding: 16px">
          <div class="sp-row"><p class="sp-eyebrow">{t('Batteries · last charge · cycles of 200')}</p><span class="sp-spacer"></span><button class="sp-btn sp-btn--ghost sp-btn--sm" onclick={() => (ui.view = 'batteries')}>{t('All')}</button></div>
          <table class="sp-table" style="margin-top: 6px">
            <tbody>
              {#each packs as b (b.id)}
                {@const c = cycles(b)}
                <tr><td class="sp-mono">{b.id}</td><td class="num">{lastCharge(b) != null ? `${lastCharge(b)} %` : '—'}</td><td class="num" style={c >= 180 ? 'color: var(--sev-serious-text); font-weight: 600' : ''}>{c}</td></tr>
              {/each}
            </tbody>
          </table>
        </section>
      </div>

      <div class="actions">
        <button class="sp-btn sp-btn--primary sp-btn--big" onclick={() => continueChecklist(selected)}><Icon name="list" />{t('Continue checklist')}</button>
        <button class="sp-btn sp-btn--secondary sp-btn--big" onclick={() => openJob(selected.id, 'flights')}><Icon name="timer" />{t('Log a flight')}</button>
        <button class="sp-btn sp-btn--secondary sp-btn--big" disabled={selected.status !== 'scheduled'} onclick={() => markCaptured(selected)}><Icon name="check" />{t('Mark Captured')}</button>
      </div>
    {:else}
      <div class="sp-empty"><Icon name="drone" size={40} /><p>{t('Pick a job on the left, or add one.')}</p></div>
    {/if}
  </section>
</div>

{#if creating}
  <div class="sp-dialog-back" role="presentation" onclick={(e) => e.target === e.currentTarget && (creating = null)}>
    <div class="sp-dialog" role="dialog" aria-modal="true" aria-label={t('New local job')}>
      <h2 style="font-size: 20px">{t('New local job')}</h2>
      <JobForm job={creating} onsave={createJob} oncancel={() => (creating = null)} />
    </div>
  </div>
{/if}

<style>
  .wrap { flex-grow: 1; min-height: 0; display: flex; }
  .wrap.narrow { flex-direction: column; overflow: auto; }
  .list { width: 400px; flex: none; padding: 16px; display: flex; flex-direction: column; gap: 10px; background: var(--surface-sunken); border-right: 1px solid var(--line); }
  .narrow .list { width: auto; border-right: 0; border-bottom: 1px solid var(--line); overflow: visible; }
  .main { flex-grow: 1; padding: 20px 24px; display: flex; flex-direction: column; gap: 16px; min-width: 0; }
  .narrow .main { overflow: visible; }
  .jobcard { text-align: left; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; cursor: pointer; color: var(--ink); font-family: var(--font-sans); }
  .jobcard.sel { border: 2px solid var(--lume); box-shadow: var(--shadow-2); }
  .jt { font: 700 15px/21px var(--font-display); }
  .dueRow { display: flex; gap: 10px; align-items: center; width: 100%; padding: 9px 14px; border: 0; border-bottom: 1px solid var(--line); background: transparent; color: var(--ink); cursor: pointer; }
  .dueRow:last-child { border-bottom: 0; }
  .title { font: 800 28px/34px var(--font-display); letter-spacing: -0.01em; margin: 4px 0; }
  .tile { padding: 14px 16px; }
  .tile p { margin: 0; }
  .big { font: 700 22px/30px var(--font-display) !important; margin-top: 4px !important; }
  .big.ok { color: var(--ok); }
  .val { font-size: 19px; font-weight: 500; }
  .two { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 14px; }
  .actions { margin-top: auto; display: grid; grid-template-columns: 1.6fr 1fr 1fr; gap: 12px; }
  @media (max-width: 760px) { .two, .actions { grid-template-columns: minmax(0, 1fr); } }
</style>
