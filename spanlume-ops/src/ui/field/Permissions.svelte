<script lang="ts">
  import { t } from '../../lib/i18n';
  import type { Permission } from '../../lib/models';
  import { addDaysISO, daysBetween, fmtDate, todayISO, uid } from '../../lib/models';
  import { countdown } from '../../lib/permissions';
  import { data, remove, save } from '../../lib/store.svelte';
  import { goHome, openJob } from '../../lib/ui.svelte';
  import Icon from '../common/Icon.svelte';

  const standing = $derived(data.permissions.filter((p) => p.kind === 'aan-standing').sort((a, b) => (a.validTo || '').localeCompare(b.validTo || '')));
  const due = $derived(countdown(data.jobs, data.permissions, 60));
  let editing = $state<Permission | null>(null);
  const today = todayISO();

  function addStanding() {
    editing = { id: uid('a'), kind: 'aan-standing', municipality: '', filedOn: today, validFrom: addDaysISO(today, 10), validTo: addDaysISO(today, 70), reference: '', notes: '' };
  }
  async function saveIt() {
    if (!editing) return;
    await save('permissions', editing);
    editing = null;
  }
</script>

<div class="wrap sp-scroll">
  <div class="sp-row">
    <button class="sp-btn sp-btn--secondary" aria-label={t('Back')} style="padding: 0 12px" onclick={goHome}><Icon name="back" /></button>
    <h1 style="font-size: 24px; flex-grow: 1">{t('Permissions register')}</h1>
    <button class="sp-btn sp-btn--primary" onclick={addStanding}><Icon name="plus" />{t('Standing AAN')}</button>
  </div>

  <section>
    <p class="sp-eyebrow" style="margin-bottom: 8px">{t('Due · next 60 days')}</p>
    <div class="sp-card" style="overflow: hidden">
      {#each due as d (d.key)}
        <button class="row" onclick={() => d.jobId && openJob(d.jobId, 'permissions')}>
          <span class={d.daysLeft <= 0 ? 'sp-pill sp-pill--critical' : d.daysLeft <= 2 ? 'sp-pill sp-pill--serious' : d.daysLeft <= 7 ? 'sp-pill sp-pill--moderate' : 'sp-pill sp-pill--minor'}>{d.daysLeft < 0 ? t('{n} d late', { n: -d.daysLeft }) : d.daysLeft === 0 ? t('Today') : d.daysLeft === 1 ? t('1 day') : t('{n} days', { n: d.daysLeft })}</span>
          <span style="flex-grow: 1; text-align: left">{t(d.label)} · {d.municipality || '—'} · {t('by {d}', { d: fmtDate(d.dueBy) })}{d.jobId ? ` · ${data.jobs.find((j) => j.id === d.jobId)?.bookingRef || data.jobs.find((j) => j.id === d.jobId)?.site || ''}` : ''}</span>
        </button>
      {:else}
        <p class="sp-muted" style="padding: 14px; margin: 0">{t('Nothing due.')}</p>
      {/each}
    </div>
  </section>

  <section>
    <p class="sp-eyebrow" style="margin-bottom: 8px">{t('Standing AAN authorisations (up to 60 days, per municipality)')}</p>
    <div class="sp-card" style="overflow-x: auto">
      <table class="sp-table" style="font-size: 14px">
        <thead><tr><th>{t('Municipality')}</th><th>{t('Reference')}</th><th>{t('Filed on')}</th><th>{t('Valid from')}</th><th>{t('Valid to')}</th><th class="num">{t('Days left')}</th><th></th></tr></thead>
        <tbody>
          {#each standing as p (p.id)}
            {@const left = p.validTo ? daysBetween(today, p.validTo) : NaN}
            <tr>
              <td>{p.municipality}</td>
              <td class="sp-mono">{p.reference || '—'}</td>
              <td>{fmtDate(p.filedOn)}</td>
              <td>{fmtDate(p.validFrom)}</td>
              <td>{fmtDate(p.validTo)}</td>
              <td class="num" style={left <= 10 ? 'color: var(--sev-serious-text); font-weight: 600' : ''}>{Number.isNaN(left) ? '—' : left}</td>
              <td style="white-space: nowrap">
                <button class="sp-btn sp-btn--ghost sp-btn--sm" aria-label={t('Edit')} onclick={() => (editing = { ...p })}><Icon name="edit" size={16} /></button>
                <button class="sp-btn sp-btn--ghost sp-btn--sm" aria-label={t('Delete')} onclick={() => remove('permissions', p.id)}><Icon name="trash" size={16} /></button>
              </td>
            </tr>
          {:else}
            <tr><td colspan="7" class="sp-muted">{t('No standing authorisations yet. Phase 3 plan: Lisboa, Oeiras, Loures, Sintra, Setúbal and Palmela.')}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>
</div>

{#if editing}
  <div class="sp-dialog-back" role="presentation" onclick={(e) => e.target === e.currentTarget && (editing = null)}>
    <div class="sp-dialog" role="dialog" aria-modal="true" aria-label={t('Standing AAN')}>
      <h2 style="font-size: 20px">{t('Standing AAN')}</h2>
      <div class="sp-grid2">
        <label class="sp-field"><span class="sp-label">{t('Municipality')}</span><input class="sp-input" bind:value={editing.municipality} required /></label>
        <label class="sp-field"><span class="sp-label">{t('Reference')}</span><input class="sp-input sp-mono" bind:value={editing.reference} /></label>
        <label class="sp-field"><span class="sp-label">{t('Filed on')}</span><input class="sp-input" type="date" bind:value={editing.filedOn} /></label>
        <span></span>
        <label class="sp-field"><span class="sp-label">{t('Valid from')}</span><input class="sp-input" type="date" bind:value={editing.validFrom} /></label>
        <label class="sp-field"><span class="sp-label">{t('Valid to')}</span><input class="sp-input" type="date" bind:value={editing.validTo} /></label>
      </div>
      <label class="sp-field"><span class="sp-label">{t('Notes')}</span><input class="sp-input" bind:value={editing.notes} /></label>
      <div class="sp-row" style="justify-content: flex-end">
        <button class="sp-btn sp-btn--secondary" onclick={() => (editing = null)}>{t('Cancel')}</button>
        <button class="sp-btn sp-btn--primary" onclick={saveIt}>{t('Save')}</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .wrap { flex-grow: 1; padding: 20px; display: flex; flex-direction: column; gap: 18px; max-width: 1100px; }
  .row { display: flex; align-items: center; gap: 12px; width: 100%; padding: 11px 16px; border: 0; border-bottom: 1px solid var(--line); background: transparent; color: var(--ink); cursor: pointer; font-size: 14px; }
  .row:last-child { border-bottom: 0; }
</style>
