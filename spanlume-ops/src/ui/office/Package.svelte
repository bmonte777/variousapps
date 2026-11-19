<script lang="ts">
  import { t } from '../../lib/i18n';
  import type { Job } from '../../lib/models';
  import { service } from '../../lib/models';
  import { packageName } from '../../lib/naming';
  import { isTauri, saveFile } from '../../lib/platform';
  import { connected, settings } from '../../lib/settings.svelte';
  import { byJob, data, reportFor, save, saveJob } from '../../lib/store.svelte';
  import { jobLog } from '../../lib/sync.svelte';
  import { toast } from '../../lib/ui.svelte';
  import { pushLink, pushLog, pushStatus, uploadFile } from '../../lib/wp';
  import { buildPackage, type PkgFile } from '../../lib/export/pkg';
  import Icon from '../common/Icon.svelte';
  import { office } from './session.svelte';

  let { job }: { job: Job } = $props();
  // svelte-ignore state_referenced_locally
  const meta = reportFor(job.id);
  const findings = $derived(byJob(data.findings, job.id));
  const svc = $derived(service(job.service));
  let built = $state<{ files: PkgFile[]; zip: PkgFile; base: string } | null>(null);
  let busy = $state('');
  let log = $state<string[]>([]);
  const rjpegs = $derived(office.jobId === job.id ? office.images.filter((i) => findings.some((f) => f.thermalImage === i.name)).map((i) => i.file) : []);

  async function saveMeta() {
    await save('reports', meta);
  }
  async function bumpVersion(d: number) {
    job.version = Math.max(1, (job.version || 1) + d);
    await saveJob(job);
    built = null;
  }
  async function build() {
    busy = t('Building the package…');
    try {
      await saveMeta();
      built = await buildPackage(job, rjpegs);
      toast(t('Package ready: {n} files.', { n: built.files.length }));
    } catch (e) {
      toast((e as Error).message, 7000);
    } finally {
      busy = '';
    }
  }
  async function saveOne(f: PkgFile) {
    try {
      toast(t('Saved to {where}', { where: await saveFile(f.name, f.bytes, f.mime) }));
    } catch (e) {
      if ((e as Error).message !== 'Save cancelled') toast((e as Error).message);
    }
  }
  function preview(f: PkgFile) {
    if (isTauri) return saveOne(f);
    const url = URL.createObjectURL(new Blob([f.bytes as BlobPart], { type: 'application/pdf' }));
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  const mb = (n: number) => (n / 1048576 < 0.1 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);

  async function deliver() {
    if (!built || !job.remoteId) return;
    if (!confirm(t('Upload the package to the client portal and mark the job Delivered? The website emails the client.'))) return;
    log = [];
    busy = t('Uploading…');
    try {
      const limit = settings.uploadLimitMB * 1048576;
      for (const f of built.files) {
        if (f.bytes.length > limit) {
          log.push(`⚠ ${f.name}: ${mb(f.bytes.length)} > ${settings.uploadLimitMB} MB — ${t('add it as a download link')}`);
          continue;
        }
        busy = t('Uploading {n}…', { n: f.name });
        await uploadFile(job.remoteId, f.name, f.bytes, f.mime, f.label);
        log.push(`✓ ${f.name}`);
      }
      if (meta.orthoUrl) {
        await pushLink(job.remoteId, meta.orthoUrl, meta.orthoNote || t('Orthomosaics and rasters (GeoTIFF)'));
        log.push(`✓ ${t('Link')}: ${meta.orthoUrl}`);
      }
      await pushLog(job.remoteId, jobLog(job));
      log.push(`✓ ${t('Job log')}`);
      await pushStatus(job.remoteId, 'delivered');
      job.status = 'delivered';
      job.dirty = false;
      await saveJob(job);
      log.push(`✓ ${t('Status: Delivered')}`);
      toast(t('Delivered. The client has 12 months of access in the portal.'), 6000);
    } catch (e) {
      log.push(`✗ ${(e as Error).message}`);
      toast((e as Error).message, 7000);
    } finally {
      busy = '';
    }
  }
</script>

<div class="wrap sp-scroll">
  <div class="cols">
    <section class="sp-card pad">
      <p class="sp-eyebrow">{t('Report text')} · {job.reportLang.toUpperCase()}</p>
      <div class="sp-grid3">
        <label class="sp-field"><span class="sp-label">{t('Report language')}</span>
          <select class="sp-input" bind:value={job.reportLang} onchange={() => saveJob(job)}><option value="pt">Português (PT)</option><option value="es">Español (ES)</option><option value="en">English</option></select>
        </label>
        <div class="sp-field"><span class="sp-label">{t('Version')}</span>
          <div class="sp-row" style="flex-wrap: nowrap"><button class="sp-btn sp-btn--secondary sp-btn--sm" onclick={() => bumpVersion(-1)} aria-label={t('Previous version')}>−</button><span class="sp-mono" style="min-width: 40px; text-align: center">v{String(job.version).padStart(2, '0')}</span><button class="sp-btn sp-btn--secondary sp-btn--sm" onclick={() => bumpVersion(1)} aria-label={t('Next version')}>+</button></div>
        </div>
        <label class="sp-field"><span class="sp-label">{t('Thermographer')}</span><input class="sp-input" bind:value={meta.thermographer} onchange={saveMeta} /></label>
      </div>
      <label class="sp-field"><span class="sp-label">{t('Executive summary')}</span><textarea class="sp-input" rows="5" bind:value={meta.summary} onchange={saveMeta} placeholder={t('Finding first, numbers with units, calm about risk.')}></textarea></label>
      <label class="sp-field"><span class="sp-label">{t('Scope')}</span><textarea class="sp-input" bind:value={meta.scope} onchange={saveMeta}></textarea></label>
      <label class="sp-field"><span class="sp-label">{t('Method')}</span><textarea class="sp-input" bind:value={meta.method} onchange={saveMeta}></textarea></label>
      <label class="sp-field"><span class="sp-label">{t('Equipment')}</span><input class="sp-input" bind:value={meta.equipment} onchange={saveMeta} /></label>
      <label class="sp-field"><span class="sp-label">{t('Calibration')}</span><input class="sp-input" bind:value={meta.calibration} onchange={saveMeta} placeholder={t('e.g. camera checked against contact thermometer, within 0.8 °C')} /></label>
      <fieldset class="sp-field" style="border: 0; padding: 0; margin: 0">
        <legend class="sp-label">{t('Conformity statement')} · {svc.standard}</legend>
        <label class="sp-row" style="gap: 8px"><input type="radio" value="condition" bind:group={meta.conformity} onchange={saveMeta} />{t('Condition survey (no conformity claim)')}</label>
        <label class="sp-row" style="gap: 8px"><input type="radio" value="full" bind:group={meta.conformity} onchange={saveMeta} />{t('Carried out in accordance with the standard')}</label>
      </fieldset>
      <div class="sp-grid2">
        <label class="sp-field"><span class="sp-label">{t('Large files link (GeoTIFF, DSM)')}</span><input class="sp-input" type="url" bind:value={meta.orthoUrl} onchange={saveMeta} placeholder="https://" /></label>
        <label class="sp-field"><span class="sp-label">{t('Link label')}</span><input class="sp-input" bind:value={meta.orthoNote} onchange={saveMeta} placeholder={t('Thermal and RGB orthomosaics, 2.1 cm/px')} /></label>
      </div>
    </section>

    <section class="sp-card pad">
      <p class="sp-eyebrow">{t('Package')}</p>
      <p class="sp-mono" style="margin: 0; word-break: break-all">{packageName(job)}</p>
      <ul class="sp-small sp-muted" style="margin: 0; padding-left: 18px">
        <li>{t('PDF report with cover, severity summary, conditions log, findings, map and one sheet per finding')}</li>
        <li>{t('Findings as CSV, KMZ, GeoPackage and GeoJSON ({crs}; WGS84 in KMZ/CSV)', { crs: job.country === 'PT' ? 'ETRS89 / PT-TM06' : 'ETRS89 / UTM 29N–30N' })}</li>
        <li>{t('{n} radiometric R-JPEG(s) of the findings (open in this session)', { n: rjpegs.length })}</li>
      </ul>
      <p class="sp-small" style="margin: 0">{t('{f} findings · {r} condition readings · {l} flights', { f: findings.length, r: byJob(data.readings, job.id).length, l: byJob(data.flights, job.id).length })}</p>
      <button class="sp-btn sp-btn--primary sp-btn--big" disabled={!!busy} onclick={build}><Icon name="report" />{busy || t('Build package')}</button>

      {#if built}
        <div class="sp-card" style="overflow: hidden">
          {#each [built.zip, ...built.files] as f (f.name)}
            <div class="frow">
              <div style="flex-grow: 1; min-width: 0"><div class="sp-mono sp-small" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{f.name}</div><div class="sp-small sp-muted">{t(f.label)} · {mb(f.bytes.length)}</div></div>
              {#if f.mime === 'application/pdf'}<button class="sp-btn sp-btn--ghost sp-btn--sm" onclick={() => preview(f)}>{t('Open')}</button>{/if}
              <button class="sp-btn sp-btn--secondary sp-btn--sm" onclick={() => saveOne(f)} aria-label={t('Save')}><Icon name="download" size={16} /></button>
            </div>
          {/each}
        </div>
        <button class="sp-btn sp-btn--primary sp-btn--big" disabled={!!busy || !job.remoteId || !connected()} onclick={deliver}><Icon name="upload" />{t('Deliver to the client portal')}</button>
        {#if !job.remoteId}<p class="sp-small sp-muted" style="margin: 0">{t('Local job: save the ZIP and send it, or create the client job on the website and sync.')}</p>
        {:else if !connected()}<p class="sp-small sp-muted" style="margin: 0">{t('Connect the website in Settings to deliver.')}</p>{/if}
      {/if}
      {#if log.length}<pre class="log">{log.join('\n')}</pre>{/if}
    </section>
  </div>
</div>

<style>
  .wrap { flex-grow: 1; padding: 20px; }
  .cols { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(320px, 1fr); gap: 16px; max-width: 1300px; align-items: start; }
  @media (max-width: 1000px) { .cols { grid-template-columns: minmax(0, 1fr); } }
  .pad { padding: 18px; display: flex; flex-direction: column; gap: 12px; }
  .frow { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--line); }
  .frow:last-child { border-bottom: 0; }
  .log { margin: 0; padding: 12px; border-radius: var(--radius-md); background: var(--surface-sunken); font: 400 12px/18px var(--font-mono); white-space: pre-wrap; }
</style>
