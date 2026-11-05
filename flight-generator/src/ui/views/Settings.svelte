<script lang="ts">
  import { VERSION } from '../../lib/actions.ts';
  import { db } from '../../lib/db.svelte.ts';
  import { platformName } from '../../lib/platform.ts';
  import { saveSettings, settings, ui, type Mode } from '../../lib/state.svelte.ts';
  import { THEMES } from '../../lib/themes.ts';
  import Icon from '../Icon.svelte';

  const counts = $derived.by(() => {
    const c = { large: 0, medium: 0, small: 0 };
    db.idx?.all.forEach((a) => c[a.type]++);
    return c;
  });
  const sysNight = typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches;

  function pick(id: string) {
    settings.theme = id;
    saveSettings();
  }
  function mode(m: Mode) {
    settings.mode = m;
    saveSettings();
  }
  async function refresh() {
    try {
      ui.say(await db.refresh(), 'info', 5000);
    } catch (e) {
      ui.say(`Refresh failed: ${(e as Error).message}`, 'warn', 7000);
    }
  }
  async function reset() {
    await db.reset();
    ui.say('Back to the airport list that came with the app');
  }
</script>

<div class="set">
  <header><span class="label">Settings</span><h2 class="display">Look & data</h2></header>

  <section class="card section">
    <h3><span class="label">Design</span></h3>
    <div class="themes">
      {#each THEMES as t (t.id)}
        {@const p = (settings.mode === 'night' || (settings.mode === 'auto' && sysNight)) ? t.night : t.day}
        <button class="th" class:on={settings.theme === t.id} onclick={() => pick(t.id)} style="--b:{p.bg};--s:{p.surface};--t:{p.text};--a:{p.accent};--a2:{p.accent2};--l:{p.line};--d:{p.dep};--r:{p.arr};--w:{p.mapWater};--ld:{p.mapLand}">
          <span class="prev" style="background:var(--b)">
            <span class="pm" style="background:var(--w)"><svg viewBox="0 0 120 50" preserveAspectRatio="none"><path d="M8 40 Q60 -6 112 30" fill="none" stroke="var(--a)" stroke-width="2.4" stroke-dasharray={t.id === 'radar' ? '4 3' : 'none'} /><circle cx="8" cy="40" r="3.5" fill="var(--d)" /><circle cx="112" cy="30" r="3.5" fill="var(--r)" /><path d="M20 50 L30 30 L48 34 L60 50Z M70 50 L84 22 L104 26 L116 50Z" fill="var(--ld)" opacity=".9" /></svg></span>
            <span class="pc" style="background:var(--s);border-color:var(--l);font-family:{t.fontDisplay};color:var(--t);font-weight:{t.displayWeight}">LPPT <span style="color:var(--a)">→</span> KJFK</span>
          </span>
          <span class="nm"><b style="font-family:{t.fontDisplay}">{t.name}</b>{#if settings.theme === t.id}<Icon name="check" size={16} />{/if}</span>
          <span class="tiny muted">{t.tagline}</span>
        </button>
      {/each}
    </div>
    <div class="row modes">
      <span class="label">Mode</span>
      {#each [['auto', 'Auto'], ['day', 'Day'], ['night', 'Night']] as [id, name]}
        <button class="chip" class:on={settings.mode === id} onclick={() => mode(id as Mode)}>{name}</button>
      {/each}
      <span class="tiny muted">Auto follows {platformName === 'Android' ? 'the phone' : 'Windows'}</span>
    </div>
  </section>

  <section class="card section">
    <h3><span class="label">Airport database</span></h3>
    {#if db.doc}
      <div class="dbgrid">
        <div><span class="label">Airports</span><span class="num big">{db.idx?.all.length.toLocaleString('en-US')}</span></div>
        <div><span class="label">Large · medium · small</span><span class="num">{counts.large} · {counts.medium} · {counts.small}</span></div>
        <div><span class="label">Built</span><span class="num">{db.doc.built}</span><span class="tiny muted">{db.origin === 'bundled' ? 'came with the app' : 'refreshed on this device'}</span></div>
      </div>
      <p class="tiny muted">{db.doc.source}. An airport is used only when both databases list the same official 4-letter ICAO code within 10 nm of the same spot, it isn't closed, and it has an open runway — so every code works in MSFS 2024, X-Plane, Flightradar24 and AirNav.</p>
    {/if}
    <div class="row wrap">
      <button class="btn" disabled={db.refreshing} onclick={refresh}><Icon name="refresh" size={16} /> {db.refreshing ? 'Refreshing…' : 'Refresh database'}</button>
      {#if db.origin === 'refreshed'}<button class="btn ghost" onclick={reset}>Use the bundled list</button>{/if}
      {#if db.progress}<span class="tiny muted">{db.progress}</span>{/if}
    </div>
    <p class="tiny muted">Refresh downloads about 26 MB and rebuilds the list on this device.</p>
  </section>

  <section class="card section about">
    <h3><span class="label">About</span></h3>
    <p class="small">Flight Generator <span class="num">{VERSION}</span> · {platformName}</p>
    <p class="tiny muted">Units: fuel in kg, runways in metres, distances in nautical miles, speed in knots / Mach, cruise altitude in feet. Flight length is time at cruise: Short under 3 h, Medium 3–6 h, Long over 6 h — limited by each aircraft's range.</p>
    <p class="tiny muted">Map: Natural Earth via world-atlas. Data: OurAirports (public domain) and mwgg/Airports (MIT).</p>
  </section>
</div>

<style>
  .set { display: flex; flex-direction: column; gap: 14px; max-width: 980px; }
  h2 { margin: 2px 0 0; font-size: 28px; }
  .themes { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; }
  .th { text-align: left; padding: 8px; border-radius: var(--radius-lg); border: 1px solid var(--line); background: var(--surface2); display: flex; flex-direction: column; gap: 6px; }
  .th.on { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }
  .prev { display: block; border-radius: 8px; padding: 6px; height: 104px; position: relative; overflow: hidden; }
  .pm { display: block; height: 52px; border-radius: 5px; overflow: hidden; }
  .pm svg { width: 100%; height: 100%; display: block; }
  .pc { position: absolute; left: 6px; right: 6px; bottom: 6px; height: 36px; border: 1px solid; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 17px; letter-spacing: .03em; }
  .nm { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .nm b { font-size: 15px; }
  .modes { margin-top: 14px; gap: 8px; flex-wrap: wrap; }
  .dbgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 10px; margin-bottom: 8px; }
  .dbgrid div { display: flex; flex-direction: column; gap: 2px; }
  .big { font-size: 24px; font-weight: 600; }
  .about p { margin: 0 0 6px; }
</style>
