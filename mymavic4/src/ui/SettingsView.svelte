<script lang="ts">
  import { settings, saveSettings, type ProjectOptions } from '../lib/state.svelte';
  import { busy } from '../lib/session.svelte';
  import { syncNow } from '../lib/sync';
  import { platformName } from '../lib/platform';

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
  <h2>Settings</h2>
  <section>
    <h3>Maps</h3>
    <label>MapTiler API key <input type="password" bind:value={settings.maptilerKey} onchange={saveSettings} placeholder="same key as Mytravels" /></label>
    <p class="muted small">Used for satellite maps, place search and terrain heights. Without it the app uses OpenStreetMap tiles and 90 m terrain data.</p>
  </section>
  <section>
    <h3>Sync between tablet and PC</h3>
    <label>GitHub token (gist scope) <input type="password" bind:value={settings.githubToken} onchange={saveSettings} /></label>
    <label>Gist ID <input bind:value={settings.gistId} onchange={saveSettings} placeholder="left empty: created on first sync" /></label>
    <div class="row"><button class="primary" onclick={sync}>Sync now</button>{#if msg}<span class="good small">{msg}</span>{/if}</div>
  </section>
  <section>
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
  <section>
    <h3>Capture presets</h3>
    {#if settings.presets.length}
      {#each settings.presets as pr, i}
        <div class="row"><span class="grow"><b>{pr.name}</b> <span class="muted small">{describe(pr.options)}</span></span>
          <button class="x" title="Delete preset" onclick={() => { settings.presets = settings.presets.filter((_, j) => j !== i); saveSettings(); }}>✕</button></div>
      {/each}
    {:else}
      <p class="muted small">None yet. Set up the capture options on the Plan page and press “Save preset”.</p>
    {/if}
  </section>
  <p class="muted small">MyMavic4 {__APP_VERSION__} · {platformName}</p>
</div>

<style>
  .page { position: absolute; inset: 0; padding: 18px 22px; overflow-y: auto; }
  .page > * { max-width: 900px; }
  section { border-bottom: 1px solid var(--line); padding: 10px 0 16px; display: grid; gap: 8px; }
</style>
