<script lang="ts">
  import { t } from '../../lib/i18n';
  import { fmtDate } from '../../lib/models';
  import { byJob, data } from '../../lib/store.svelte';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../common/Icon.svelte';
  import Findings from './Findings.svelte';
  import MapTab from './MapTab.svelte';
  import Package from './Package.svelte';
  import { office } from './session.svelte';

  const jobs = $derived([...data.jobs].filter((j) => j.status !== 'archived').sort((a, b) => b.date.localeCompare(a.date)));
  $effect(() => {
    if (!office.jobId || !data.jobs.some((j) => j.id === office.jobId)) {
      office.jobId = (ui.jobId && data.jobs.some((j) => j.id === ui.jobId) ? ui.jobId : jobs.find((j) => j.status === 'captured' || j.status === 'processing')?.id) || jobs[0]?.id || '';
    }
  });
  const job = $derived(data.jobs.find((j) => j.id === office.jobId));

  function pick(id: string) {
    office.jobId = id;
    office.images = [];
    office.selected = '';
    office.grid = null;
    ui.findingId = '';
  }
</script>

<div class="wrap">
  <header class="head">
    <label class="sp-field" style="min-width: 0; flex: 1 1 420px">
      <span class="sp-eyebrow">{t('Job')}</span>
      <select class="sp-input" value={office.jobId} onchange={(e) => pick((e.target as HTMLSelectElement).value)}>
        {#each jobs as j (j.id)}
          <option value={j.id}>{fmtDate(j.date)} · {j.service} · {j.site || j.client} · {t(j.status)}</option>
        {/each}
      </select>
    </label>
    <div class="tabs" role="tablist" aria-label={t('Report builder')}>
      <button class="sp-tab" role="tab" aria-selected={ui.officeTab === 'findings'} onclick={() => (ui.officeTab = 'findings')}><Icon name="target" size={18} />{t('Findings')} <span class="sp-mono" style="font-size: 12px">{job ? byJob(data.findings, job.id).length : 0}</span></button>
      <button class="sp-tab" role="tab" aria-selected={ui.officeTab === 'map'} onclick={() => (ui.officeTab = 'map')}><Icon name="map" size={18} />{t('Map')}</button>
      <button class="sp-tab" role="tab" aria-selected={ui.officeTab === 'package'} onclick={() => (ui.officeTab = 'package')}><Icon name="report" size={18} />{t('Report and package')}</button>
    </div>
  </header>
  {#if !job}
    <div class="sp-empty"><Icon name="report" size={40} /><p>{t('No jobs on this device yet. Connect the website in Settings or add a job in Field mode.')}</p></div>
  {:else}
    {#key job.id}
      {#if ui.officeTab === 'findings'}
        <Findings {job} />
      {:else if ui.officeTab === 'map'}
        <MapTab {job} />
      {:else}
        <Package {job} />
      {/if}
    {/key}
  {/if}
</div>

<style>
  .wrap { flex-grow: 1; min-height: 0; display: flex; flex-direction: column; }
  .head { display: flex; align-items: flex-end; gap: 16px; padding: 10px 20px 0; border-bottom: 1px solid var(--line); flex-wrap: wrap; background: var(--surface-raised); }
  .head .sp-field { padding-bottom: 10px; }
  .tabs { display: flex; gap: 2px; overflow-x: auto; }
  .tabs .sp-tab { white-space: nowrap; }
</style>
