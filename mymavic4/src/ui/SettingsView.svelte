<script lang="ts">
  import { settings, saveSettings, type ProjectOptions } from '../lib/state.svelte';
  import { busy } from '../lib/session.svelte';
  import { syncNow } from '../lib/sync';
  import { platformName, isTauri } from '../lib/platform';
  import { BASEMAPS } from '../lib/basemaps';
  import { runChecks, type Check } from '../lib/diagnostics';
  import { dgtLoginTest, lidarCacheInfo, lidarCacheClear } from '../lib/lidar';
  import type { Basemap } from '../lib/state.svelte';
  import { PALETTES, type Palette } from '../lib/state.svelte';
  import Icon from './Icon.svelte';

  // Swatches for the theme picker (same numbers as app.css).
  const SW: Record<Palette, { h: number; t: number; ah: number; ac: number; ad: number; an: number }> = {
    graphite: { h: 255, t: 0.007, ah: 256, ac: 0.165, ad: 0.56, an: 0.68 },
    ortho: { h: 228, t: 0.012, ah: 222, ac: 0.115, ad: 0.57, an: 0.74 },
    splat: { h: 300, t: 0.011, ah: 296, ac: 0.17, ad: 0.54, an: 0.7 },
    alentejo: { h: 72, t: 0.014, ah: 74, ac: 0.135, ad: 0.74, an: 0.78 },
    atlantico: { h: 205, t: 0.015, ah: 192, ac: 0.105, ad: 0.55, an: 0.74 },
  };
  const swDay = (id: Palette) => `oklch(0.968 ${SW[id].t} ${SW[id].h})`;
  const swNight = (id: Palette) => `oklch(0.218 ${SW[id].t * 1.1} ${SW[id].h})`;
  const swAcc = (id: Palette, night = false) => `oklch(${night ? SW[id].an : SW[id].ad} ${SW[id].ac} ${SW[id].ah})`;
  function pickTheme(id: Palette) { settings.palette = id; saveSettings(); }
  function pickMode(m: 'day' | 'night' | 'auto') { settings.theme = m; saveSettings(); }

  let checks = $state<Check[]>([]);
  let checking = $state(false);
  async function test() { checking = true; checks = []; try { await runChecks((l) => (checks = l)); } finally { checking = false; } }
  let dgtMsg = $state('');
  async function dgtTest() {
    saveSettings(); dgtMsg = '';
    const r = await busy('Signing in to DGT…', async () => { await dgtLoginTest(); return true; });
    dgtMsg = r ? 'Signed in — LiDAR heights will be used when planning in mainland Portugal.' : '';
  }
  let cache = $state<{ bytes: number; tiles: number } | null>(null);
  $effect(() => { if (isTauri) lidarCacheInfo().then((c) => (cache = c)).catch(() => {}); });

  let msg = $state('');
  function describe(o: ProjectOptions) {
    const bits: string[] = [];
    if (o.detail) bits.push(String(o.detail));
    if (o.splat === false) bits.push('no splat');
    if (o.teleDetail === false) bits.push('no 70 mm');
    const c = Object.entries(o.cinematic ?? {}).filter(([, v]) => v === true).map(([k]) => k);
    if (c.length) bits.push(`video: ${c.join(', ')}`);
    return bits.join(' · ');
  }
  async function sync() {
    saveSettings();
    const r = await busy('Syncing…', () => syncNow());
    if (r) msg = `Synced — ${r.pulled} project(s) updated from the other device.`;
  }
</script>

<div class="page">
  <div class="pagehead"><h2>Settings</h2></div>
  <section class="panel">
    <h3>Appearance</h3>
    <div class="themes" role="radiogroup" aria-label="Theme">
      {#each PALETTES as t}
        <button class="theme" class:on={settings.palette === t.id} role="radio" aria-checked={settings.palette === t.id} onclick={() => pickTheme(t.id)}>
          <span class="sw" aria-hidden="true">
            <span style:background={swDay(t.id)}><i style:background={swAcc(t.id)}></i></span>
            <span style:background={swNight(t.id)}><i style:background={swAcc(t.id, true)}></i></span>
          </span>
          <span class="tn"><b>{t.label}</b><small>{t.note}</small></span>
        </button>
      {/each}
    </div>
    <div class="seg modes" role="group" aria-label="Day or Night">
      <button class:on={settings.theme === 'day'} aria-pressed={settings.theme === 'day'} onclick={() => pickMode('day')}><Icon name="sun" size={16} /> Day</button>
      <button class:on={settings.theme === 'night'} aria-pressed={settings.theme === 'night'} onclick={() => pickMode('night')}><Icon name="moon" size={16} /> Night</button>
      <button class:on={settings.theme === 'auto'} aria-pressed={settings.theme === 'auto'} onclick={() => pickMode('auto')}><Icon name="deviceDesktop" size={16} /> Auto</button>
    </div>
    <p class="muted small">Auto follows the system's light or dark setting. The theme and mode stay on this device.</p>
  </section>
  <section class="panel">
    <h3>Maps</h3>
    <label>Plan map imagery
      <select value={settings.basemap} onchange={(e) => { settings.basemap = (e.target as HTMLSelectElement).value as Basemap; saveSettings(); }}>
        {#each Object.entries(BASEMAPS) as [k, d]}<option value={k} disabled={d.needsMaptiler && !settings.maptilerKey}>{d.label} — {d.note}</option>{/each}
      </select></label>
    <label class="inline"><input type="checkbox" bind:checked={settings.labels} onchange={saveSettings} /> Show place names and roads over the imagery</label>
    <label>MapTiler API key (optional) <input type="password" bind:value={settings.maptilerKey} onchange={saveSettings} placeholder="a key without a website limit" /></label>
    <p class="muted small">Optional: MapTiler satellite, extra place search and 30 m terrain. A key limited to a website (like the one for Mytravels) is refused here — make a second key without that limit.</p>
  </section>
  <section class="panel">
    <h3>My filters and video</h3>
    <div class="row wrap">
      {#each [8, 16, 32, 64] as n}
        <label class="inline"><input type="checkbox" checked={settings.nds.includes(n)} onchange={(e) => { const on = (e.target as HTMLInputElement).checked; settings.nds = on ? [...new Set([...settings.nds, n])].sort((a, b) => a - b) : settings.nds.filter((x) => x !== n); saveSettings(); }} /> ND{n}</label>
      {/each}
      <label class="inline"><input type="checkbox" bind:checked={settings.cpl} onchange={saveSettings} /> CPL</label>
      <label class="inline">Video frame rate
        <select bind:value={settings.fps} onchange={saveSettings}>{#each [24, 25, 30, 50, 60] as f}<option value={f}>{f} fps</option>{/each}</select></label>
    </div>
    <p class="muted small">Used by the exposure advice on the Plan page and in each flight's camera notes.</p>
  </section>
  <section class="panel">
    <h3>Google 3D view</h3>
    <label>Google Maps API key <input type="password" bind:value={settings.googleKey} onchange={saveSettings} placeholder="AIza…" /></label>
    <p class="muted small">Needs “Maps JavaScript API” turned on for the key. Leave the key without website limits, or allow <code>http://tauri.localhost</code>.</p>
  </section>
  <section class="panel">
    <h3>LiDAR heights (DGT)</h3>
    <p class="muted small">Real heights of every building, tree and pole from DGT's 2024 laser survey of mainland Portugal, plus precise ground. Needs a free account at cdd.dgterritorio.gov.pt; it stays on this PC and is not synced.</p>
    <div class="row wrap">
      <label>DGT account email <input type="email" bind:value={settings.dgtUser} onchange={saveSettings} autocomplete="off" /></label>
      <label>Password <input type="password" bind:value={settings.dgtPassword} onchange={saveSettings} autocomplete="off" /></label>
    </div>
    <div class="row wrap">
      <label>Detail
        <select bind:value={settings.lidarRes} onchange={saveSettings}>
          <option value="2m">2 m grid (fast, about 2 MB per km²)</option>
          <option value="50cm">50 cm grid (thin towers and poles, about 20 MB per km²)</option>
        </select></label>
      <label class="inline"><input type="checkbox" bind:checked={settings.lidarAuto} onchange={saveSettings} /> Use automatically when planning</label>
    </div>
    <div class="row wrap">
      <button disabled={!isTauri || !settings.dgtUser || !settings.dgtPassword} onclick={dgtTest}>Test sign-in</button>
      {#if dgtMsg}<span class="good small">{dgtMsg}</span>{/if}
      {#if cache}<span class="muted small">{cache.tiles} tile(s) saved · {(cache.bytes / 1e6).toFixed(1)} MB</span>
        <button class="small" disabled={!cache.tiles} onclick={async () => { await lidarCacheClear(); cache = await lidarCacheInfo(); }}>Clear saved tiles</button>{/if}
    </div>
  </section>
  <section class="panel">
    <h3>Test connections</h3>
    <p class="muted small">Checks every online service the app uses, from this PC, and says exactly what fails.</p>
    <div><button class="primary" disabled={checking} onclick={test}>{checking ? 'Testing…' : 'Test connections'}</button></div>
    {#if checks.length}
      <table class="checks"><tbody>
        {#each checks as c}
          <tr><td class="st">{#if c.ok === true}<span class="good" title="Works"><Icon name="circleCheck" /></span>{:else if c.ok === false}<span class="bad" title="Fails"><Icon name="circleX" /></span>{:else}<span class="muted" title="Not checked"><Icon name="circleMinus" /></span>{/if}</td><td><b>{c.name}</b></td><td class="small">{c.detail}</td></tr>
        {/each}
      </tbody></table>
    {/if}
  </section>
  <section class="panel">
    <h3>Sync between tablet and PC</h3>
    <label>GitHub token (gist scope) <input type="password" bind:value={settings.githubToken} onchange={saveSettings} /></label>
    <label>Gist ID <input bind:value={settings.gistId} onchange={saveSettings} placeholder="left empty: created on first sync" /></label>
    <div class="row"><button class="primary" onclick={sync}>Sync now</button>{#if msg}<span class="good small">{msg}</span>{/if}</div>
  </section>
  <section class="panel">
    <h3>Planning defaults</h3>
    <div class="row wrap">
      <label>Clearance above obstacles (m) <input type="number" min="5" bind:value={settings.defaults.minClearance} onchange={saveSettings} /></label>
      <label>Side distance from obstacles (m) <input type="number" min="5" bind:value={settings.defaults.minLateral} onchange={saveSettings} /></label>
      <label>Height ceiling (m) <input type="number" min="30" max="500" bind:value={settings.defaults.maxHeight} onchange={saveSettings} /></label>
      <label>Return-home height (m) <input type="number" min="20" bind:value={settings.defaults.rthHeight} onchange={saveSettings} /></label>
      <label>Lowest height above ground (m) <input type="number" min="5" bind:value={settings.defaults.minAgl} onchange={saveSettings} /></label>
      <label>Usable minutes per battery <input type="number" min="5" max="45" bind:value={settings.defaults.batteryMinutes} onchange={saveSettings} /></label>
    </div>
    <p class="muted small">Set DJI Fly's return-home height to the same value as above. Usable minutes are for a warm, calm day — the Plan page shortens them for cold and wind.</p>
  </section>
  <section class="panel">
    <h3>Capture presets</h3>
    {#if settings.presets.length}
      {#each settings.presets as pr, i}
        <div class="row"><span class="grow"><b>{pr.name}</b> <span class="muted small">{describe(pr.options)}</span></span>
          <button class="x" title="Delete preset" aria-label="Delete preset {pr.name}" onclick={() => { settings.presets = settings.presets.filter((_, j) => j !== i); saveSettings(); }}><Icon name="trash" size={16} /></button></div>
      {/each}
    {:else}
      <p class="muted small">None yet. Set up the capture options on the Plan page and press “Save preset”.</p>
    {/if}
  </section>
  <p class="muted small ver">MyMavic4 {__APP_VERSION__} · {platformName}</p>
</div>

<style>
  .page > :global(*) { max-width: 920px; }
  .pagehead { margin-bottom: 14px; }
  section { display: grid; gap: 10px; margin-bottom: 12px; }
  section h3 { margin: 0 0 2px; font-size: 15px; }
  section p { margin: 0; }
  section .row.wrap { align-items: flex-end; }
  .themes { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 8px; }
  .theme {
    display: grid; justify-items: stretch; align-content: start; gap: 8px; padding: 8px; text-align: left;
    border-color: var(--line); background: var(--panel-2); font-weight: 450;
  }
  .theme.on { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 1px var(--accent); }
  .sw { display: grid; grid-template-columns: 1fr 1fr; height: 40px; border-radius: var(--r-sm); overflow: hidden; border: 1px solid var(--line); }
  .sw > span { position: relative; }
  .sw i { position: absolute; left: 8px; bottom: 8px; width: 22px; height: 6px; border-radius: 2px; }
  .tn { display: grid; gap: 1px; padding: 0 2px; }
  .tn b { font-size: var(--fs-md); }
  .tn small { color: var(--mute); font-size: var(--fs-xs); line-height: 1.3; }
  .modes { max-width: 360px; }
  .checks { border-collapse: collapse; font-size: var(--fs-sm); }
  .checks td { padding: 6px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
  .checks tbody tr:hover td { background: transparent; }
  .st { width: 30px; }
  .st span { display: inline-grid; }
  .ver { margin-top: 18px; }
</style>
