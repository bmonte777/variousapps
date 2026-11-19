<script lang="ts">
  import { t } from '../../lib/i18n';
  import type { Job } from '../../lib/models';
  import { fmtNum, fmtTime, service } from '../../lib/models';
  import { byJob, data, remove } from '../../lib/store.svelte';
  import Icon from '../common/Icon.svelte';
  import ReadingForm from './ReadingForm.svelte';

  let { job }: { job: Job } = $props();
  let key = $state(0);
  const list = $derived(byJob(data.readings, job.id).sort((a, b) => b.at - a.at));
  const svc = $derived(service(job.service));
</script>

<div style="display: flex; flex-direction: column; gap: 18px; max-width: 980px">
  <section class="sp-card" style="padding: 18px">
    <p class="sp-eyebrow" style="margin-bottom: 10px">{t('New reading')}{svc.thermal ? ` · ${t('every 30 min for thermal work')}` : ''}</p>
    {#key key}<ReadingForm {job} ondone={() => key++} />{/key}
  </section>
  <section class="sp-card" style="overflow-x: auto">
    <table class="sp-table">
      <thead><tr><th>{t('Time')}</th><th class="num">W/m²</th><th class="num">{t('Wind')}</th><th class="num">/8</th><th class="num">°C</th><th class="num">%</th><th class="num">ε</th><th class="num">{t('Refl.')}</th><th>{t('Notes')}</th><th></th></tr></thead>
      <tbody>
        {#each list as r (r.id)}
          <tr>
            <td class="sp-mono">{fmtTime(r.at)}</td>
            <td class="num">{fmtNum(r.irradiance, 0)}</td>
            <td class="num">{fmtNum(r.wind)}{r.gust ? `/${fmtNum(r.gust)}` : ''}</td>
            <td class="num">{fmtNum(r.cloud, 0)}</td>
            <td class="num">{fmtNum(r.ambient)}{r.insideT != null ? ` / ${fmtNum(r.insideT)}` : ''}</td>
            <td class="num">{r.load != null ? fmtNum(r.load, 0) : fmtNum(r.humidity, 0)}</td>
            <td class="num">{fmtNum(r.emissivity, 2)}</td>
            <td class="num">{fmtNum(r.reflected)}</td>
            <td>{r.notes}</td>
            <td><button class="sp-btn sp-btn--ghost sp-btn--sm" aria-label={t('Delete')} onclick={() => remove('readings', r.id)}><Icon name="trash" size={16} /></button></td>
          </tr>
        {:else}
          <tr><td colspan="10" class="sp-muted">{t('No readings yet.')}</td></tr>
        {/each}
      </tbody>
    </table>
  </section>
</div>
