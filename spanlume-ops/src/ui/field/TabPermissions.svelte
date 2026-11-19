<script lang="ts">
  import { t } from '../../lib/i18n';
  import type { Job, Permission, PermissionKind } from '../../lib/models';
  import { fmtDate, todayISO, uid } from '../../lib/models';
  import { requiredFor, type DueItem } from '../../lib/permissions';
  import { openExternal } from '../../lib/platform';
  import { data, save } from '../../lib/store.svelte';
  import Icon from '../common/Icon.svelte';

  let { job }: { job: Job } = $props();
  const items = $derived(requiredFor(job, data.permissions));
  let filing = $state<{ item: DueItem; p: Permission } | null>(null);

  const LINKS: Partial<Record<PermissionKind, [string, string]>> = {
    aan: ['e-AAN', 'https://www.aan.pt/subPagina-AAN-001.005.005-aeronaves-nao-tripuladas-drones'],
    interior: ['Interior', 'https://www.interior.gob.es/opencms/es/servicios-al-ciudadano/comunicacion-operaciones-de-aeronaves-pilotadas-por-control-remoto-uas/'],
    enaire: ['ENAIRE Planea', 'https://enaire.es/services/drones/how_to_fly_drones_in_airspace_controlled_by_enaire'],
  };

  function file(item: DueItem) {
    const existing = data.permissions.find((p) => p.id === item.permissionId);
    filing = { item, p: existing ? { ...existing } : { id: uid('a'), jobId: job.id, kind: item.kind, municipality: job.municipality, dueBy: item.dueBy, filedOn: todayISO(), reference: '', validFrom: job.date, validTo: job.date, notes: '' } };
  }
  async function saveFiling() {
    if (!filing) return;
    await save('permissions', filing.p);
    filing = null;
  }
  function area(): string {
    // e-AAN accepts a point + radius: centre in degrees-minutes-seconds and a 4-digit radius in metres
    if (job.lat == null || job.lng == null) return t('Add the site position in Job and status to get the e-AAN area.');
    const dms = (v: number, pos: string, neg: string) => {
      const a = Math.abs(v);
      const d = Math.floor(a);
      const m = Math.floor((a - d) * 60);
      const s = ((a - d) * 60 - m) * 60;
      return `${d}°${String(m).padStart(2, '0')}'${s.toFixed(1).padStart(4, '0')}" ${v >= 0 ? pos : neg}`;
    };
    return `${dms(job.lat, 'N', 'S')} · ${dms(job.lng, 'E', 'W')} · r 0300 m`;
  }
</script>

<div style="display: flex; flex-direction: column; gap: 16px; max-width: 980px">
  <section class="sp-card" style="overflow: hidden">
    {#each items as d (d.key)}
      <div class="row">
        <span class={d.done ? 'sp-chip sp-chip--ok' : d.daysLeft <= 0 ? 'sp-chip sp-chip--crit' : d.daysLeft <= 2 ? 'sp-chip sp-chip--warn' : 'sp-chip sp-chip--due'}>{d.done ? t('Filed') : d.daysLeft < 0 ? t('{n} d late', { n: -d.daysLeft }) : t('by {d}', { d: fmtDate(d.dueBy) })}</span>
        <div style="flex-grow: 1; min-width: 0">
          <div style="font-weight: 600">{t(d.label)}</div>
          <div class="sp-small sp-muted">{d.municipality || '—'}{d.coveredBy ? ` · ${t('covered by standing AAN')} ${d.coveredBy}` : ''}{data.permissions.find((p) => p.id === d.permissionId)?.reference ? ` · ${data.permissions.find((p) => p.id === d.permissionId)?.reference}` : ''}</div>
        </div>
        {#if LINKS[d.kind] && !d.done}<button class="sp-btn sp-btn--ghost sp-btn--sm" onclick={() => openExternal(LINKS[d.kind]![1])}>{LINKS[d.kind]![0]}</button>{/if}
        {#if !d.coveredBy}<button class="sp-btn sp-btn--secondary sp-btn--sm" onclick={() => file(d)}>{d.done ? t('Edit') : t('Mark filed')}</button>{/if}
      </div>
    {:else}
      <p class="sp-muted" style="padding: 14px; margin: 0">{t('Nothing needed for this job.')}</p>
    {/each}
  </section>
  {#if job.country === 'PT'}
    <section class="sp-card" style="padding: 16px">
      <p class="sp-eyebrow">{t('e-AAN area for this site')}</p>
      <p class="sp-mono" style="margin: 6px 0 0">{area()}</p>
    </section>
  {/if}
  <p class="sp-callout"><Icon name="info" /><span>{t('Standing 60-day AAN authorisations per municipality are kept in Permissions (Today → All).')}</span></p>
</div>

{#if filing}
  <div class="sp-dialog-back" role="presentation" onclick={(e) => e.target === e.currentTarget && (filing = null)}>
    <div class="sp-dialog" role="dialog" aria-modal="true" aria-label={t(filing.item.label)}>
      <h2 style="font-size: 20px">{t(filing.item.label)}</h2>
      <div class="sp-grid2">
        <label class="sp-field"><span class="sp-label">{t('Filed on')}</span><input class="sp-input" type="date" bind:value={filing.p.filedOn} /></label>
        <label class="sp-field"><span class="sp-label">{t('Reference')}</span><input class="sp-input sp-mono" bind:value={filing.p.reference} /></label>
        <label class="sp-field"><span class="sp-label">{t('Valid from')}</span><input class="sp-input" type="date" bind:value={filing.p.validFrom} /></label>
        <label class="sp-field"><span class="sp-label">{t('Valid to')}</span><input class="sp-input" type="date" bind:value={filing.p.validTo} /></label>
      </div>
      <label class="sp-field"><span class="sp-label">{t('Notes')}</span><input class="sp-input" bind:value={filing.p.notes} /></label>
      <div class="sp-row" style="justify-content: flex-end">
        <button class="sp-btn sp-btn--secondary" onclick={() => (filing = null)}>{t('Cancel')}</button>
        <button class="sp-btn sp-btn--primary" onclick={saveFiling}>{t('Save')}</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .row { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
  .row:last-child { border-bottom: 0; }
</style>
