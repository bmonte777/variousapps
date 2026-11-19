<script lang="ts">
  import { t } from '../../lib/i18n';
  import type { Battery } from '../../lib/models';
  import { fmtDate, todayISO } from '../../lib/models';
  import { saveSettings, settings } from '../../lib/settings.svelte';
  import { airframeMinutes, cycles, data, lastCharge, save } from '../../lib/store.svelte';
  import { goHome } from '../../lib/ui.svelte';
  import Icon from '../common/Icon.svelte';

  const air = $derived(airframeMinutes());
  function add() {
    const id = `TB-${String(data.batteries.length + 1).padStart(2, '0')}`;
    void save('batteries', { id, serial: '', cycleBase: 0, inService: todayISO(), retired: false, notes: '' } satisfies Battery);
  }
  const flightsOf = (b: Battery) => data.flights.filter((f) => f.battery === b.id).sort((a, z) => z.takeoff - a.takeoff);
</script>

<div class="wrap sp-scroll">
  <div class="sp-row">
    <button class="sp-btn sp-btn--secondary" aria-label={t('Back')} style="padding: 0 12px" onclick={goHome}><Icon name="back" /></button>
    <h1 style="font-size: 24px; flex-grow: 1">{t('Batteries and airframe')}</h1>
    <button class="sp-btn sp-btn--secondary" onclick={add}><Icon name="plus" />{t('Battery')}</button>
  </div>
  <section class="sp-grid3">
    <div class="sp-card tile"><p class="sp-eyebrow">{t('Airframe hours')}</p><p class="big sp-mono">{Math.floor(air / 60)} h {Math.round(air % 60)} min</p></div>
    <div class="sp-card tile"><p class="sp-eyebrow">{t('Flights logged')}</p><p class="big sp-mono">{data.flights.length}</p></div>
    <label class="sp-card tile"><span class="sp-eyebrow">{t('Hours before this app (min)')}</span><input class="sp-input sp-mono" type="number" bind:value={settings.airframeBaseMin} onchange={saveSettings} /></label>
  </section>
  <section class="sp-card" style="overflow-x: auto">
    <table class="sp-table" style="font-size: 14px">
      <thead><tr><th>{t('Pack')}</th><th>{t('Serial')}</th><th class="num">{t('Cycles')} / 200</th><th class="num">{t('Last charge')}</th><th>{t('Last flight')}</th><th>{t('In service')}</th><th>{t('Cycles before app')}</th><th>{t('Notes')}</th><th>{t('Retired')}</th></tr></thead>
      <tbody>
        {#each data.batteries as b (b.id)}
          {@const c = cycles(b)}
          {@const lf = flightsOf(b)[0]}
          <tr style={b.retired ? 'opacity: .55' : ''}>
            <td class="sp-mono">{b.id}</td>
            <td><input class="sp-input sp-mono" style="min-height: 36px" bind:value={b.serial} onchange={() => save('batteries', b)} /></td>
            <td class="num" style={c >= 180 ? 'color: var(--sev-serious-text); font-weight: 600' : ''}>{c}{c >= 200 ? ` · ${t('replace')}` : ''}</td>
            <td class="num">{lastCharge(b) != null ? `${lastCharge(b)} %` : '—'}</td>
            <td class="sp-mono sp-small">{lf ? `${new Date(lf.takeoff).toLocaleDateString()}${lf.lowCellV ? ` · ${lf.lowCellV.toFixed(2)} V` : ''}` : '—'}</td>
            <td class="sp-small">{fmtDate(b.inService)}</td>
            <td><input class="sp-input sp-mono" style="min-height: 36px; width: 80px" type="number" bind:value={b.cycleBase} onchange={() => save('batteries', b)} /></td>
            <td><input class="sp-input" style="min-height: 36px" bind:value={b.notes} onchange={() => save('batteries', b)} /></td>
            <td><input type="checkbox" bind:checked={b.retired} onchange={() => save('batteries', b)} aria-label={t('Retired')} /></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </section>
  <p class="sp-callout"><Icon name="info" /><span>{t('Each logged flight counts as one cycle. TB-series packs are rated for 200 cycles; packs above 180 are flagged. Imported Pilot 2 records match packs by serial.')}</span></p>
</div>

<style>
  .wrap { flex-grow: 1; padding: 20px; display: flex; flex-direction: column; gap: 16px; }
  .tile { padding: 14px 16px; display: flex; flex-direction: column; gap: 6px; }
  .tile p { margin: 0; }
  .big { font-size: 22px; font-weight: 500; }
</style>
