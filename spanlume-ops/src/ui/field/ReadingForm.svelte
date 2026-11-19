<script lang="ts">
  import { t } from '../../lib/i18n';
  import type { Job, Reading } from '../../lib/models';
  import { service, uid } from '../../lib/models';
  import { settings } from '../../lib/settings.svelte';
  import { byJob, data, save } from '../../lib/store.svelte';
  import { toast } from '../../lib/ui.svelte';

  let { job, ondone }: { job: Job; ondone?: () => void } = $props();
  const prev = byJob(data.readings, job.id).sort((a, b) => b.at - a.at)[0];
  const svc = service(job.service);
  const pv = ['T1', 'T2', 'T3'].includes(svc.code);
  let r = $state<Reading>({
    id: uid('c'),
    jobId: job.id,
    at: Date.now(),
    emissivity: prev?.emissivity ?? settings.emissivity,
    reflected: prev?.reflected ?? settings.reflected,
    notes: '',
  });

  const warn = $derived.by(() => {
    const w: string[] = [];
    if (pv && r.irradiance != null && r.irradiance < 600) w.push(t('Irradiance below 600 W/m² (IEC TS 62446-3).'));
    if (pv && r.wind != null && r.wind > 3) w.push(t('Wind above 3 m/s for PV thermography.'));
    if (r.wind != null && r.wind > 12) w.push(t('Wind above the M5T limit of 12 m/s.'));
    if (svc.code === 'T4' && r.insideT != null && r.ambient != null && r.insideT - r.ambient < 10) w.push(t('Inside–outside difference below 10 °C (EN 13187).'));
    if (svc.code === 'T6' && r.load != null && r.load < 40) w.push(t('Load below 40%.'));
    if (r.cloud != null && pv && r.cloud > 2) w.push(t('Cloud above 2/8.'));
    return w;
  });

  async function submit(e: Event) {
    e.preventDefault();
    r.at = Date.now();
    await save('readings', r);
    toast(t('Reading saved.'));
    ondone?.();
  }
</script>

<form onsubmit={submit} style="display: flex; flex-direction: column; gap: 12px">
  <div class="sp-grid3">
    {#if pv}<label class="sp-field"><span class="sp-label">{t('Irradiance')} W/m²</span><input class="sp-input sp-mono" type="number" inputmode="decimal" bind:value={r.irradiance} /></label>{/if}
    {#if svc.code === 'T4'}<label class="sp-field"><span class="sp-label">{t('Inside temp.')} °C</span><input class="sp-input sp-mono" type="number" step="0.1" inputmode="decimal" bind:value={r.insideT} /></label>{/if}
    {#if svc.code === 'T6'}<label class="sp-field"><span class="sp-label">{t('Load')} %</span><input class="sp-input sp-mono" type="number" inputmode="decimal" bind:value={r.load} /></label>{/if}
    <label class="sp-field"><span class="sp-label">{t('Wind')} m/s</span><input class="sp-input sp-mono" type="number" step="0.1" inputmode="decimal" bind:value={r.wind} /></label>
    <label class="sp-field"><span class="sp-label">{t('Gusts')} m/s</span><input class="sp-input sp-mono" type="number" step="0.1" inputmode="decimal" bind:value={r.gust} /></label>
    <label class="sp-field"><span class="sp-label">{t('Cloud')} /8</span><input class="sp-input sp-mono" type="number" min="0" max="8" inputmode="numeric" bind:value={r.cloud} /></label>
    <label class="sp-field"><span class="sp-label">{t('Ambient')} °C</span><input class="sp-input sp-mono" type="number" step="0.1" inputmode="decimal" bind:value={r.ambient} /></label>
    <label class="sp-field"><span class="sp-label">{t('Humidity')} %</span><input class="sp-input sp-mono" type="number" inputmode="numeric" bind:value={r.humidity} /></label>
    {#if svc.thermal}
      <label class="sp-field"><span class="sp-label">{t('Emissivity')}</span><input class="sp-input sp-mono" type="number" step="0.01" min="0.1" max="1" inputmode="decimal" bind:value={r.emissivity} /></label>
      <label class="sp-field"><span class="sp-label">{t('Refl. temp')} °C</span><input class="sp-input sp-mono" type="number" step="0.1" inputmode="decimal" bind:value={r.reflected} /></label>
    {/if}
  </div>
  <label class="sp-field"><span class="sp-label">{t('Notes')}</span><input class="sp-input" bind:value={r.notes} placeholder={t('e.g. thin cirrus from the west')} /></label>
  {#each warn as w}<p class="sp-callout sp-callout--lume" style="margin: 0"><span>{w}</span></p>{/each}
  <div class="sp-row" style="justify-content: flex-end">
    {#if ondone}<button type="button" class="sp-btn sp-btn--secondary" onclick={ondone}>{t('Cancel')}</button>{/if}
    <button type="submit" class="sp-btn sp-btn--primary">{t('Save reading')}</button>
  </div>
</form>
