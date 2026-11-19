<script lang="ts">
  import { exportAll, importAll } from '../lib/db';
  import { testKey } from '../lib/dji';
  import { t } from '../lib/i18n';
  import { isTauri, pickFiles, platformName, saveFile } from '../lib/platform';
  import { saveSettings, settings } from '../lib/settings.svelte';
  import { loadAll } from '../lib/store.svelte';
  import { syncNow } from '../lib/sync.svelte';
  import { checkTsdk } from '../lib/thermal';
  import { addSample } from '../lib/sample';
  import { goHome, toast } from '../lib/ui.svelte';
  import { ping } from '../lib/wp';
  import Icon from './common/Icon.svelte';

  let conn = $state('');
  let dji = $state('');
  let tsdk = $state('');

  async function testConn() {
    saveSettings();
    conn = t('Checking…');
    try {
      const p = await ping();
      conn = t('Connected as {u} · bridge {v} · jobs from "{j}", bookings from "{b}" · uploads up to {m} MB on the server', { u: p.user, v: p.version, j: p.mapping.job_type, b: p.mapping.booking_type, m: p.upload_max_mb });
      if (p.upload_max_mb && p.upload_max_mb < settings.uploadLimitMB) {
        settings.uploadLimitMB = p.upload_max_mb;
        saveSettings();
      }
      void syncNow();
    } catch (e) {
      conn = (e as Error).message;
    }
  }
  async function testDji() {
    saveSettings();
    dji = t('Checking…');
    dji = await testKey(settings.djiKey);
  }
  async function pickTsdk() {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const p = await open({ multiple: false, filters: [{ name: 'dji_irp', extensions: ['exe'] }], title: t('Choose dji_irp.exe from the DJI Thermal SDK folder') });
    if (p) {
      settings.tsdkPath = String(p);
      saveSettings();
      await testTsdk();
    }
  }
  async function testTsdk() {
    try {
      tsdk = await checkTsdk(settings.tsdkPath);
    } catch (e) {
      tsdk = String((e as Error).message || e);
    }
  }
  async function backup() {
    const json = await exportAll();
    const name = `spanlume-ops-backup-${new Date().toISOString().slice(0, 10)}.json`;
    toast(t('Saved to {where}', { where: await saveFile(name, json, 'application/json') }));
  }
  async function restore() {
    const [f] = await pickFiles(['.json'], false);
    if (!f) return;
    if (!confirm(t('Replace everything on this device with this backup?'))) return;
    try {
      await importAll(new TextDecoder().decode(await f.bytes()));
      await loadAll();
      toast(t('Backup restored.'));
    } catch (e) {
      toast((e as Error).message);
    }
  }
</script>

<div class="wrap sp-scroll">
  <div class="sp-row">
    <button class="sp-btn sp-btn--secondary" aria-label={t('Back')} style="padding: 0 12px" onclick={goHome}><Icon name="back" /></button>
    <h1 style="font-size: 24px">{t('Settings')}</h1>
  </div>

  <section class="sp-card pad">
    <h2>{t('Website (spanlume-core)')}</h2>
    <p class="sp-small sp-muted">{t('Install the Spanlume Ops bridge plugin on the website, then create an Application Password: WordPress → Users → Profile → Application Passwords → name it "Spanlume Ops" → Add.')}</p>
    <div class="sp-grid3">
      <label class="sp-field"><span class="sp-label">{t('Site address')}</span><input class="sp-input" type="url" placeholder="https://spanlume.pt" bind:value={settings.siteUrl} onchange={saveSettings} /></label>
      <label class="sp-field"><span class="sp-label">{t('WordPress user')}</span><input class="sp-input" autocomplete="username" bind:value={settings.wpUser} onchange={saveSettings} /></label>
      <label class="sp-field"><span class="sp-label">{t('Application Password')}</span><input class="sp-input sp-mono" type="password" autocomplete="off" bind:value={settings.appPassword} onchange={saveSettings} /></label>
    </div>
    <div class="sp-row"><button class="sp-btn sp-btn--primary" onclick={testConn}>{t('Test and sync')}</button><span class="sp-small">{conn}</span></div>
    <label class="sp-field" style="max-width: 320px"><span class="sp-label">{t('Upload files up to (MB); larger ones go as a link')}</span><input class="sp-input sp-mono" type="number" min="1" bind:value={settings.uploadLimitMB} onchange={saveSettings} /></label>
  </section>

  <section class="sp-card pad">
    <h2>{t('Interface')}</h2>
    <div class="sp-grid3">
      <label class="sp-field"><span class="sp-label">{t('Language')}</span><select class="sp-input" bind:value={settings.uiLang} onchange={saveSettings}><option value="en">English</option><option value="pt">Português</option></select></label>
      <label class="sp-field"><span class="sp-label">{t('Day / Night')}</span><select class="sp-input" bind:value={settings.theme} onchange={saveSettings}><option value="auto">{t('Follow the system')}</option><option value="day">{t('Day')}</option><option value="night">{t('Night')}</option></select></label>
      <label class="sp-field"><span class="sp-label">{t('Opens in')}</span><select class="sp-input" bind:value={settings.mode} onchange={saveSettings}><option value="field">{t('Field')}</option><option value="office">{t('Office')}</option></select></label>
    </div>
  </section>

  <section class="sp-card pad">
    <h2>{t('Operator and report')}</h2>
    <div class="sp-grid2">
      <label class="sp-field"><span class="sp-label">{t('Operator name on reports')}</span><input class="sp-input" bind:value={settings.operator} onchange={saveSettings} /></label>
      <label class="sp-field"><span class="sp-label">{t('ANAC operator number')}</span><input class="sp-input sp-mono" bind:value={settings.operatorNo} onchange={saveSettings} /></label>
      <label class="sp-field"><span class="sp-label">{t('Remote pilot (RPIC)')}</span><input class="sp-input" bind:value={settings.rpic} onchange={saveSettings} /></label>
      <label class="sp-field"><span class="sp-label">{t('Thermographer')}</span><input class="sp-input" bind:value={settings.thermographer} onchange={saveSettings} /></label>
    </div>
  </section>

  <section class="sp-card pad">
    <h2>{t('DJI flight records')}</h2>
    <p class="sp-small sp-muted">{t('Pilot 2 records from version 13 on are encrypted. The app asks DJI for the keys with your Open API App Key (developer.dji.com → Apps → Open API).')}</p>
    <div class="sp-row">
      <input class="sp-input sp-mono" style="max-width: 480px" type="password" placeholder={t('DJI App Key')} bind:value={settings.djiKey} onchange={saveSettings} />
      <button class="sp-btn sp-btn--secondary" onclick={testDji}>{t('Test key')}</button>
    </div>
    {#if dji}<p class="sp-small" style="margin: 0">{dji}</p>{/if}
  </section>

  <section class="sp-card pad">
    <h2>{t('Thermal')}</h2>
    {#if isTauri}
      <p class="sp-small sp-muted">{t('Radiometric read-out uses dji_irp.exe from the free DJI Thermal SDK (enterprise.dji.com → Matrice 5T → Downloads). Unzip it and choose utility\\bin\\windows\\release_x64\\dji_irp.exe.')}</p>
      <div class="sp-row">
        <input class="sp-input sp-mono" style="max-width: 560px" bind:value={settings.tsdkPath} onchange={saveSettings} placeholder="C:\\DJI\\tsdk\\utility\\bin\\windows\\release_x64\\dji_irp.exe" />
        <button class="sp-btn sp-btn--secondary" onclick={pickTsdk}>{t('Choose…')}</button>
        <button class="sp-btn sp-btn--secondary" onclick={testTsdk} disabled={!settings.tsdkPath}>{t('Check')}</button>
      </div>
      {#if tsdk}<p class="sp-small sp-mono" style="margin: 0">{tsdk}</p>{/if}
    {:else}
      <p class="sp-small sp-muted">{t('Radiometric read-out from R-JPEGs runs in the Windows app. On {p}, findings take the values you measure in DJI Thermal Analysis Tool 3.', { p: platformName })}</p>
    {/if}
    <div class="sp-grid4">
      <label class="sp-field"><span class="sp-label">{t('Default emissivity')}</span><input class="sp-input sp-mono" type="number" step="0.01" min="0.1" max="1" bind:value={settings.emissivity} onchange={saveSettings} /></label>
      <label class="sp-field"><span class="sp-label">{t('Distance (m, max 25)')}</span><input class="sp-input sp-mono" type="number" min="1" max="25" bind:value={settings.distance} onchange={saveSettings} /></label>
      <label class="sp-field"><span class="sp-label">{t('Humidity %')}</span><input class="sp-input sp-mono" type="number" min="20" max="100" bind:value={settings.humidity} onchange={saveSettings} /></label>
      <label class="sp-field"><span class="sp-label">{t('Reflected °C')}</span><input class="sp-input sp-mono" type="number" step="0.1" bind:value={settings.reflected} onchange={saveSettings} /></label>
    </div>
  </section>

  <section class="sp-card pad">
    <h2>{t('Backup')}</h2>
    <p class="sp-small sp-muted">{t('Everything on this device (jobs, logs, checklists, photos, findings) in one file. Keep a copy on the SSD with the job data.')}</p>
    <div class="sp-row"><button class="sp-btn sp-btn--secondary" onclick={backup}><Icon name="download" />{t('Save backup')}</button><button class="sp-btn sp-btn--secondary" onclick={restore}><Icon name="upload" />{t('Restore backup')}</button><button class="sp-btn sp-btn--ghost" onclick={async () => { await addSample(); toast(t('Sample jobs added.')); }}>{t('Add sample jobs')}</button></div>
  </section>

  <p class="sp-small sp-muted">Spanlume Ops {__APP_VERSION__} · {platformName} · {t('Day/Night, PT/EN')} · OM-CL Ed. 1 Rev. 0</p>
</div>

<style>
  .wrap { flex-grow: 1; padding: 20px; display: flex; flex-direction: column; gap: 16px; max-width: 1100px; }
  .pad { padding: 18px; display: flex; flex-direction: column; gap: 12px; }
  h2 { font-size: 18px; }
  .pad p { margin: 0; }
</style>
