<script lang="ts">
  import { MODELS } from '../../lib/forecast.ts';
  import { THEMES } from '../../lib/themes.ts';
  import { changeAndRefresh, isNight, live, rescore, restyle, saveSettings, settings, type Mode } from '../../lib/store.svelte.ts';

  const modes: [Mode, string][] = [
    ['auto', 'Auto'],
    ['day', 'Day'],
    ['night', 'Night'],
  ];

  function setTheme(id: string) {
    settings.theme = id;
    saveSettings();
    restyle();
  }
  function setMode(m: Mode) {
    settings.mode = m;
    saveSettings();
    restyle();
  }
</script>

<div class="card">
  <h2>Appearance</h2>
  <div class="field">
    <div class="label">Display mode</div>
    <div class="seg">
      {#each modes as [id, label] (id)}
        <button class:on={settings.mode === id} onclick={() => setMode(id)}>{label}</button>
      {/each}
    </div>
  </div>
  <div class="label">Design</div>
  {#each THEMES as t (t.id)}
    {@const p = isNight() ? t.night : t.day}
    <button class="list-item theme" class:on={settings.theme === t.id} onclick={() => setTheme(t.id)} style={`background:${p.bg};color:${p.text};border-color:${settings.theme === t.id ? p.accent : p.line};border-radius:${t.radius}px`}>
      <div class="grow">
        <div style={`font-weight:700;font-family:${t.fontUi};${t.upper ? 'text-transform:uppercase;letter-spacing:.08em;font-size:13px' : ''}`}>{t.name}</div>
        <div style={`font-size:12px;color:${p.muted};font-family:${t.fontUi}`}>{t.tagline}</div>
      </div>
      <div class="sw">
        {#each p.ramp as c (c)}<i style={`background:${c}`}></i>{/each}
        <i style={`background:${p.accent}`}></i>
      </div>
    </button>
  {/each}
</div>

<div class="card">
  <h2>Map</h2>
  <div class="seg">
    {#each [['auto', 'Auto'], ['positron', 'Light'], ['voyager', 'Colour'], ['dark-matter', 'Dark']] as [id, label] (id)}
      <button class:on={settings.mapStyle === id} onclick={() => { settings.mapStyle = id as typeof settings.mapStyle; saveSettings(); }}>{label}</button>
    {/each}
  </div>
</div>

<div class="card">
  <h2>Forecast</h2>
  <div class="field">
    <div class="label">Search range around you</div>
    <div class="seg">
      {#each [350, 450, 600] as r (r)}
        <button class:on={settings.radiusKm === r} onclick={() => { settings.radiusKm = r; changeAndRefresh(); }}>
          {settings.units === 'mi' ? Math.round(r / 1.609) + ' mi' : r + ' km'}
        </button>
      {/each}
    </div>
  </div>
  <div class="field">
    <div class="label">Hours ahead</div>
    <div class="seg">
      {#each [24, 48, 72, 96] as n (n)}
        <button class:on={settings.horizonH === n} onclick={() => { settings.horizonH = n; changeAndRefresh(); }}>{n} h</button>
      {/each}
    </div>
  </div>
  <div class="field">
    <label for="model">Weather model</label>
    <select id="model" value={settings.model} onchange={(e) => { settings.model = (e.currentTarget as HTMLSelectElement).value; changeAndRefresh(); }}>
      {#each MODELS as m (m.id)}<option value={m.id}>{m.label}</option>{/each}
    </select>
  </div>
  <div class="field" style="margin-bottom:0">
    <label for="good">A good window starts at a score of <span class="num">{settings.goodFrom}</span></label>
    <input id="good" type="range" min="15" max="70" step="5" value={settings.goodFrom} style="width:100%;accent-color:var(--accent)"
      oninput={(e) => { settings.goodFrom = Number((e.currentTarget as HTMLInputElement).value); saveSettings(); rescore(); }} />
  </div>
  <p class="muted" style="margin:10px 0 0;font-size:12px">Changing range, hours or model reloads the forecast.</p>
</div>

<div class="card">
  <h2>Units</h2>
  <div class="seg">
    {#each [['km', 'Kilometres'], ['mi', 'Miles']] as [id, label] (id)}
      <button class:on={settings.units === id} onclick={() => { settings.units = id as 'km' | 'mi'; saveSettings(); }}>{label}</button>
    {/each}
  </div>
</div>

<div class="card prose">
  <h2>About</h2>
  <p style="margin:0">
    Sprite Watch {__APP_VERSION__}. Forecast data from <strong>Open-Meteo.com</strong> (CC BY 4.0). Map tiles © CARTO,
    map data © OpenStreetMap contributors. Sun and moon are calculated on the device.
  </p>
</div>

<style>
  .theme {
    margin-bottom: 8px;
    border-width: var(--border);
  }
  .sw {
    display: flex;
    flex: none;
    overflow: hidden;
    border-radius: 6px;
  }
  .sw i {
    display: block;
    width: 14px;
    height: 28px;
  }
</style>
