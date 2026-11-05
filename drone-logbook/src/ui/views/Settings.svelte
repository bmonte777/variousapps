<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { wipeAll } from '../../lib/db';
  import { testKey } from '../../lib/dji';
  import { exportBackup, exportSitesGeoJson, restoreBackup } from '../../lib/export';
  import { checkAccess } from '../../lib/github';
  import { retryPending } from '../../lib/importer.svelte';
  import { STYLE_LABEL } from '../../lib/map';
  import { uid } from '../../lib/models';
  import { pickFiles, platformName } from '../../lib/platform';
  import { patchSettings, settings, type MapStyleId, type Mode } from '../../lib/settings.svelte';
  import { regroupSites } from '../../lib/sites';
  import { syncNow, syncState } from '../../lib/sync.svelte';
  import { THEMES } from '../../lib/themes';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';

  let keyMsg = $state('');
  let accessMsg = $state('');
  let showKey = $state(false);
  let showToken = $state(false);
  let newTag = $state('');
  let newTagColor = $state('#E5484D');
  const TAG_COLORS = ['#E5484D', '#F5A524', '#30A46C', '#0091FF', '#8E4EC6', '#D6409F', '#12A594', '#B8860B'];

  async function run<T>(fn: () => Promise<T>, ok?: (v: T) => string) {
    try {
      const v = await fn();
      if (ok) ui.say(ok(v), 'ok');
    } catch (e) {
      if ((e as Error).message !== 'Save cancelled') ui.say((e as Error).message, 'error');
    }
  }
</script>

<div class="head"><h1>Settings</h1></div>

<div class="section">
  <span class="label">Design</span>
  <div class="themes">
    {#each THEMES as t (t.id)}
      <button class="theme" class:on={settings.theme === t.id} onclick={() => patchSettings({ theme: t.id })}>
        <span class="sw">
          <span style="background:{t.day.bg}"><i style="background:{t.day.accent}"></i><i style="background:{t.day.accent2}"></i></span>
          <span style="background:{t.night.bg}"><i style="background:{t.night.accent}"></i><i style="background:{t.night.accent2}"></i></span>
        </span>
        <span class="tn" style="font-family:{t.fontDisplay}">{t.name}</span>
        <span class="tl">{t.tagline}</span>
      </button>
    {/each}
  </div>
  <div class="row wrap" style="margin-top:10px">
    <span class="grow">Day / Night</span>
    <div class="seg">
      {#each [['auto', 'Auto'], ['day', 'Day'], ['night', 'Night']] as [m, l] (m)}
        <button class:on={settings.mode === m} onclick={() => patchSettings({ mode: m as Mode })}>{l}</button>
      {/each}
    </div>
  </div>
  <label class="field" style="margin-top:10px">
    <span class="label">Map style</span>
    <select class="input" value={settings.mapStyle} onchange={(e) => patchSettings({ mapStyle: (e.currentTarget as HTMLSelectElement).value as MapStyleId })}>
      <option value="theme">Match the design ({STYLE_LABEL[ui.night ? ui.theme.mapNight : ui.theme.mapDay]})</option>
      {#each Object.entries(STYLE_LABEL) as [k, l] (k)}<option value={k}>CARTO {l}</option>{/each}
    </select>
  </label>
  <div class="row wrap" style="margin-top:10px">
    <span class="grow">Units</span>
    <div class="seg">
      <button class:on={settings.units === 'metric'} onclick={() => patchSettings({ units: 'metric' })}>Metric</button>
      <button class:on={settings.units === 'imperial'} onclick={() => patchSettings({ units: 'imperial' })}>Imperial</button>
    </div>
  </div>
</div>

<div class="section card stack">
  <div class="row"><Icon name="shield" /><h3 class="grow">DJI key</h3></div>
  <p class="muted small">Recent flight records are encrypted. Paste the <b>App Key</b> of your activated DJI developer app of type <b>Open API</b> (a Mobile SDK or UX SDK app key does not work). It stays on this device and is only sent to DJI, once per new flight.</p>
  <div class="row">
    <input class="input grow num" type={showKey ? 'text' : 'password'} autocomplete="off" placeholder="DJI SDK key" value={settings.djiApiKey} onchange={(e) => { patchSettings({ djiApiKey: (e.currentTarget as HTMLInputElement).value.replace(/\s+/g, '') }); retryPending(); }} />
    <button class="icon-btn" onclick={() => (showKey = !showKey)} aria-label="Show key">{showKey ? '🙈' : '👁'}</button>
  </div>
  <div class="row wrap">
    <button class="btn small" disabled={!settings.djiApiKey} onclick={async () => (keyMsg = await testKey(settings.djiApiKey))}>Test key</button>
    {#if keyMsg}<span class="small">{keyMsg}</span>{/if}
  </div>
</div>

<div class="section card stack">
  <div class="row"><Icon name="sync" /><h3 class="grow">Sync between devices</h3><span class="small muted">{syncState.message}</span></div>
  <p class="muted small">Same pattern as Mytravels: logbook entries go to a <b>secret Gist</b>, large track files to a <b>private data repo</b>. Enter the same values on all four devices.</p>
  <label class="field"><span class="label">GitHub token (ghp_… with “gist” and “repo”)</span>
    <div class="row">
      <input class="input grow num" type={showToken ? 'text' : 'password'} autocomplete="off" value={settings.githubToken} onchange={(e) => patchSettings({ githubToken: (e.currentTarget as HTMLInputElement).value.trim() })} />
      <button class="icon-btn" onclick={() => (showToken = !showToken)} aria-label="Show token">{showToken ? '🙈' : '👁'}</button>
    </div>
  </label>
  <label class="field"><span class="label">Gist ID</span><input class="input num" autocomplete="off" value={settings.gistId} onchange={(e) => patchSettings({ gistId: (e.currentTarget as HTMLInputElement).value.trim().split('/').pop() || '' })} /></label>
  <label class="field"><span class="label">Private data repo (owner/name)</span><input class="input num" autocomplete="off" placeholder="bmonte777/drone-logbook-data" value={settings.dataRepo} onchange={(e) => patchSettings({ dataRepo: (e.currentTarget as HTMLInputElement).value.trim().replace(/^https:\/\/github\.com\//, '') })} /></label>
  <label class="field"><span class="label">This device's name</span><input class="input" placeholder="e.g. Pad 7" value={settings.deviceName} onchange={(e) => patchSettings({ deviceName: (e.currentTarget as HTMLInputElement).value })} /></label>
  <label class="row"><input type="checkbox" checked={settings.syncAuto} onchange={(e) => patchSettings({ syncAuto: (e.currentTarget as HTMLInputElement).checked })} /> Sync automatically</label>
  <label class="row"><input type="checkbox" checked={settings.uploadLogs} onchange={(e) => patchSettings({ uploadLogs: (e.currentTarget as HTMLInputElement).checked })} /> Keep a copy of the original log files in the data repo</label>
  <div class="row wrap">
    <button class="btn primary small" onclick={() => syncNow()}><Icon name="sync" size={16} /> Sync now</button>
    <button class="btn small" onclick={async () => (accessMsg = await checkAccess())}>Check access</button>
    {#if syncState.pendingUploads}<span class="small muted">{syncState.pendingUploads} files to upload</span>{/if}
  </div>
  {#if accessMsg}<div class="small">{accessMsg}</div>{/if}
</div>

<div class="section card stack">
  <div class="row"><Icon name="tag" /><h3 class="grow">Tags</h3></div>
  <p class="muted small">Give tags a colour — it shows on flight cards and as the edge band in Flight Strip.</p>
  <div class="row wrap">
    {#each data.tags as t (t.id)}
      <span class="chip"><span class="dot" style="background:{t.color}"></span>{t.name}<button class="x" aria-label="Remove" onclick={() => data.remove(t.id)}>×</button></span>
    {/each}
  </div>
  <form class="row wrap" onsubmit={(e) => { e.preventDefault(); if (newTag.trim()) { data.save({ id: uid('tg_'), kind: 'tag', createdAt: 0, updatedAt: 0, name: newTag.trim(), color: newTagColor }); newTag = ''; } }}>
    <input class="input grow" list="tagnames" placeholder="Tag, e.g. cleaning job – client X" bind:value={newTag} />
    <datalist id="tagnames">{#each [...new Set(data.flights.flatMap((f) => f.tags))] as t (t)}<option value={t}></option>{/each}</datalist>
    <div class="row">{#each TAG_COLORS as c (c)}<button type="button" class="csw" class:on={newTagColor === c} style="background:{c}" aria-label="Colour" onclick={() => (newTagColor = c)}></button>{/each}</div>
    <button class="btn small" type="submit">Add</button>
  </form>
</div>

<div class="section card stack">
  <div class="row"><Icon name="map" /><h3 class="grow">Sites</h3></div>
  <label class="field"><span class="label">Group take-offs within (m)</span><input class="input" type="number" min="100" max="5000" step="50" value={settings.siteRadiusM} onchange={(e) => patchSettings({ siteRadiusM: +(e.currentTarget as HTMLInputElement).value || 600 })} /></label>
  <div class="row wrap">
    <button class="btn small" onclick={() => run(regroupSites, () => 'Sites regrouped')}>Regroup all take-offs</button>
    <button class="btn small" onclick={() => run(exportSitesGeoJson, (w) => `Saved to ${w}`)}><Icon name="share" size={16} /> Sites to Mytravels (GeoJSON)</button>
  </div>
</div>

<div class="section card stack">
  <div class="row"><Icon name="download" /><h3 class="grow">Backup</h3></div>
  <p class="muted small">One .zip with every flight, track, battery, note, checklist and preview.</p>
  <div class="row wrap">
    <button class="btn small primary" onclick={() => run(exportBackup, (w) => `Backup saved to ${w}`)}>Save full backup</button>
    <button
      class="btn small"
      onclick={async () => {
        const f = await pickFiles(['.zip'], false);
        if (f[0]) run(async () => restoreBackup(await f[0].bytes()), (n) => `${n} entries restored`);
      }}>Restore from backup</button
    >
  </div>
</div>

<div class="section card stack">
  <div class="row"><Icon name="drone" /><h3 class="grow">About</h3></div>
  <div class="small muted">Drone Logbook {__APP_VERSION__} · {platformName} · {data.flights.length} flights · decoding by dji-log-parser (MIT)</div>
  <button
    class="btn danger small"
    onclick={async () => {
      if (!confirm('Remove all logbook data from THIS device? Synced copies on GitHub stay.')) return;
      await wipeAll();
      location.reload();
    }}><Icon name="trash" size={16} /> Clear this device</button
  >
</div>

<style>
  .head {
    margin: 6px 0 4px;
  }
  .small {
    font-size: 13.5px;
  }
  p {
    margin: 0;
  }
  .themes {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 8px;
  }
  .theme {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding: 10px;
    border-radius: var(--radius);
    border: 2px solid var(--line);
    background: var(--surface2);
    text-align: left;
    min-height: 110px;
  }
  .theme.on {
    border-color: var(--accent);
  }
  .sw {
    display: flex;
    width: 100%;
    height: 34px;
    border-radius: 4px;
    overflow: hidden;
    border: 1px solid var(--line);
  }
  .sw > span {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
  }
  .sw i {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    display: block;
  }
  .tn {
    font-weight: 700;
    font-size: 15px;
  }
  .tl {
    font-size: 12px;
    color: var(--muted);
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }
  .x {
    border: 0;
    background: transparent;
    font-size: 18px;
    padding: 0 0 0 4px;
  }
  .csw {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    border: 2px solid transparent;
  }
  .csw.on {
    border-color: var(--text);
  }
</style>
