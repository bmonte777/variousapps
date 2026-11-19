<script lang="ts">
  import { t } from '../../lib/i18n';
  import type { Job } from '../../lib/models';
  import { SERVICES } from '../../lib/models';
  import { earliestDate } from '../../lib/permissions';
  import { data } from '../../lib/store.svelte';

  let { job, onsave, oncancel, remote = false }: { job: Job; onsave: (j: Job) => void; oncancel?: () => void; remote?: boolean } = $props();
  let j = $state<Job>(JSON.parse(JSON.stringify(job)));
  const earliest = $derived(earliestDate(j.country, j.urban, j.municipality, data.permissions));

  function submit(e: Event) {
    e.preventDefault();
    if (j.country === 'ES') j.reportLang = j.reportLang === 'pt' ? 'es' : j.reportLang;
    onsave({ ...j, dirty: true });
  }
  function useGps() {
    navigator.geolocation?.getCurrentPosition(
      (p) => {
        j.lat = Number(p.coords.latitude.toFixed(6));
        j.lng = Number(p.coords.longitude.toFixed(6));
      },
      () => undefined,
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
</script>

<form onsubmit={submit} style="display: flex; flex-direction: column; gap: 12px">
  {#if remote}
    <p class="sp-callout"><span>{t('This job comes from the website. Edit booking details in WordPress; changes here stay on this device.')}</span></p>
  {/if}
  <div class="sp-grid2">
    <label class="sp-field"><span class="sp-label">{t('Client')}</span><input class="sp-input" bind:value={j.client} required /></label>
    <label class="sp-field"><span class="sp-label">{t('Site')}</span><input class="sp-input" bind:value={j.site} required /></label>
  </div>
  <label class="sp-field"><span class="sp-label">{t('Address')}</span><input class="sp-input" bind:value={j.address} /></label>
  <div class="sp-grid3">
    <label class="sp-field"><span class="sp-label">{t('Municipality')}</span><input class="sp-input" bind:value={j.municipality} /></label>
    <label class="sp-field"><span class="sp-label">{t('Country')}</span>
      <select class="sp-input" bind:value={j.country}><option value="PT">Portugal</option><option value="ES">España</option></select>
    </label>
    <label class="sp-field"><span class="sp-label">{t('Service')}</span>
      <select class="sp-input" bind:value={j.service}>
        {#each SERVICES as s}<option value={s.code}>{s.code} · {s.name.en}</option>{/each}
      </select>
    </label>
  </div>
  <div class="sp-grid3">
    <label class="sp-field"><span class="sp-label">{t('Date')}</span><input class="sp-input" type="date" bind:value={j.date} required /></label>
    <label class="sp-field"><span class="sp-label">{t('Time')}</span><input class="sp-input" type="time" bind:value={j.time} /></label>
    <label class="sp-field"><span class="sp-label">{t('Size')}</span><input class="sp-input" bind:value={j.size} placeholder="480 kWp" /></label>
  </div>
  {#if j.date < earliest}
    <p class="sp-callout sp-callout--lume"><span>{t('Earliest date with the usual lead time: {d}. Check permissions before confirming.', { d: earliest.split('-').reverse().join('/') })}</span></p>
  {/if}
  <div class="sp-grid3">
    <label class="sp-field"><span class="sp-label">{t('Report language')}</span>
      <select class="sp-input" bind:value={j.reportLang}><option value="pt">Português</option><option value="es">Español</option><option value="en">English</option></select>
    </label>
    <label class="sp-field"><span class="sp-label">{t('Latitude')}</span><input class="sp-input sp-mono" type="number" step="0.000001" bind:value={j.lat} /></label>
    <label class="sp-field"><span class="sp-label">{t('Longitude')}</span><input class="sp-input sp-mono" type="number" step="0.000001" bind:value={j.lng} /></label>
  </div>
  <div class="sp-row">
    <button type="button" class="sp-btn sp-btn--ghost sp-btn--sm" onclick={useGps}>{t('Use my position')}</button>
  </div>
  <div class="sp-row" style="gap: 18px">
    {#if j.country === 'ES'}
      <label class="sp-row" style="gap: 8px"><input type="checkbox" bind:checked={j.urban} /> {t('Urban / near crowds (Interior notice)')}</label>
      <label class="sp-row" style="gap: 8px"><input type="checkbox" bind:checked={j.controlled} /> {t('Above 60 m in controlled airspace (ENAIRE)')}</label>
    {/if}
    <label class="sp-row" style="gap: 8px"><input type="checkbox" bind:checked={j.night} /> {t('Night')}</label>
    <label class="sp-row" style="gap: 8px"><input type="checkbox" bind:checked={j.sts02} /> STS-02</label>
  </div>
  <label class="sp-field"><span class="sp-label">{t('Notes')}</span><textarea class="sp-input" bind:value={j.notes}></textarea></label>
  <div class="sp-row" style="justify-content: flex-end">
    {#if oncancel}<button type="button" class="sp-btn sp-btn--secondary" onclick={oncancel}>{t('Cancel')}</button>{/if}
    <button type="submit" class="sp-btn sp-btn--primary">{t('Save')}</button>
  </div>
</form>
