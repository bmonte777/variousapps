<script lang="ts">
  import { svcName, t } from '../../lib/i18n';
  import type { FieldTab } from '../../lib/ui.svelte';
  import { byJob, data } from '../../lib/store.svelte';
  import { goHome, ui } from '../../lib/ui.svelte';
  import Icon from '../common/Icon.svelte';
  import TabChecklists from './TabChecklists.svelte';
  import TabFlights from './TabFlights.svelte';
  import TabConditions from './TabConditions.svelte';
  import TabPhotos from './TabPhotos.svelte';
  import TabPermissions from './TabPermissions.svelte';
  import TabDetails from './TabDetails.svelte';
  import { checklistsFor } from '../../lib/checklists';
  import { requiredFor } from '../../lib/permissions';

  const job = $derived(data.jobs.find((j) => j.id === ui.jobId));
  const tabs = $derived.by(() => {
    if (!job) return [];
    const defs = checklistsFor(job);
    const runs = byJob(data.runs, job.id);
    const answered = defs.reduce((s, d) => {
      const r = runs.filter((x) => x.template === d.id).sort((a, b) => b.startedAt - a.startedAt)[0];
      return s + (r ? d.items.filter((it) => r.answers[it.id]).length : 0);
    }, 0);
    const total = defs.reduce((s, d) => s + d.items.length, 0);
    const openPerm = requiredFor(job, data.permissions).filter((d) => !d.done).length;
    return [
      { id: 'checklists', label: t('Checklists'), badge: `${answered}/${total}` },
      { id: 'flights', label: t('Flights'), badge: String(byJob(data.flights, job.id).length) },
      { id: 'conditions', label: t('Conditions'), badge: String(byJob(data.readings, job.id).length) },
      { id: 'photos', label: t('Photos'), badge: String(byJob(data.photos, job.id).length) },
      { id: 'permissions', label: t('Permissions'), badge: openPerm ? `${openPerm} ${t('open')}` : '✓' },
      { id: 'details', label: t('Job and status'), badge: t(job.status) },
    ] as { id: FieldTab; label: string; badge: string }[];
  });
</script>

{#if job}
  <div class="wrap">
    <header class="head">
      <button class="sp-btn sp-btn--secondary" aria-label={t('Back')} onclick={goHome} style="padding: 0 12px"><Icon name="back" /></button>
      <div style="min-width: 0; flex-grow: 1">
        <span class="sp-mono sp-small sp-muted">{job.bookingRef || t('Local job')} · {job.service}{job.size ? ` · ${job.size}` : ''}</span>
        <h1 class="title">{job.site || svcName(job.service)}</h1>
      </div>
    </header>
    <div class="tabs" role="tablist" aria-label={t('Job file')}>
      {#each tabs as tb (tb.id)}
        <button class="sp-tab" role="tab" aria-selected={ui.tab === tb.id} onclick={() => (ui.tab = tb.id)}>{tb.label} <span class="sp-mono" style="font-size: 12px">{tb.badge}</span></button>
      {/each}
    </div>
    <div class="content sp-scroll">
      {#if ui.tab === 'checklists'}<TabChecklists {job} />
      {:else if ui.tab === 'flights'}<TabFlights {job} />
      {:else if ui.tab === 'conditions'}<TabConditions {job} />
      {:else if ui.tab === 'photos'}<TabPhotos {job} />
      {:else if ui.tab === 'permissions'}<TabPermissions {job} />
      {:else}<TabDetails {job} />{/if}
    </div>
  </div>
{:else}
  <div class="sp-empty">{t('This job is no longer on this device.')} <button class="sp-btn sp-btn--ghost" onclick={goHome}>{t('Back')}</button></div>
{/if}

<style>
  .wrap { flex-grow: 1; min-height: 0; display: flex; flex-direction: column; }
  .head { display: flex; align-items: center; gap: 14px; padding: 12px 20px; border-bottom: 1px solid var(--line); }
  .title { font: 800 21px/27px var(--font-display); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tabs { display: flex; gap: 2px; padding: 0 16px; border-bottom: 1px solid var(--line); background: var(--surface-raised); overflow-x: auto; flex: none; }
  .tabs .sp-tab { white-space: nowrap; }
  .content { flex-grow: 1; padding: 20px; }
</style>
