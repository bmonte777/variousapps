<script lang="ts">
  import { CATEGORIES, type Aircraft } from '../lib/aircraft';
  import { backupFilename, pickTextFile, platformName, saveTextFile } from '../lib/platform';
  import { patchSettings, settings } from '../lib/settings.svelte';
  import { store } from '../lib/store.svelte';
  import { THEMES } from '../lib/themes';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  let importing = $state(false);
  let exportNote = $state('');
  let newName = $state('');
  let editId = $state<string | null>(null);
  let draft = $state<Partial<Aircraft>>({});
  let draftPhases = $state({ ground: 0, takeoff: 0, cruise: 0 });
  let confirmWipe = $state(false);

  async function exportBackup() {
    try {
      const json = JSON.stringify(store.exportBackup(), null, 2);
      const where = await saveTextFile(backupFilename(), json);
      exportNote = `Saved to ${where}`;
      ui.say('Backup exported', 'ok');
    } catch (e) {
      ui.say(e instanceof Error ? e.message : 'Could not export', 'error');
    }
  }

  async function importBackup() {
    importing = true;
    try {
      const picked = await pickTextFile(['json']);
      if (!picked) return;
      const msg = store.importBackup(picked.text);
      exportNote = msg;
      ui.say(msg, 'ok');
    } catch (e) {
      ui.say(e instanceof Error ? e.message : 'Could not import', 'error');
    } finally {
      importing = false;
    }
  }

  function addCurrent() {
    const a = store.saveAsCustom(newName);
    newName = '';
    ui.say(`Saved “${a.name}”`, 'ok');
  }

  function startEdit(a: Aircraft) {
    editId = a.id;
    draft = { ...a, phases: { ...a.phases } };
    draftPhases = { ...a.phases };
  }

  function saveEdit() {
    if (!editId) return;
    store.updateCustom(editId, {
      name: draft.name,
      short: (draft.name || 'Mine').slice(0, 24),
      engineRpm: Number(draft.engineRpm) || 0,
      gearRatio: Number(draft.gearRatio) || 1,
      blades: Number(draft.blades) || 2,
      phases: { ...draftPhases },
    });
    editId = null;
    ui.say('Aircraft updated', 'ok');
  }

  function wipe() {
    if (!confirmWipe) {
      confirmWipe = true;
      return;
    }
    store.resetAll();
    patchSettings({ theme: 'dial', mode: 'auto', sun: false });
    confirmWipe = false;
    ui.say('Everything reset', 'info');
  }
</script>

<div class="page">
  <div class="page-head">
    <button class="btn ghost back" onclick={() => ui.go('calc')} aria-label="Back to calculator">
      <Icon name="back" size={20} /> Back
    </button>
    <div>
      <span class="label">Prop-Blur Calc</span>
      <h1>Settings</h1>
    </div>
    <span class="version num">v{__APP_VERSION__}</span>
  </div>

  <section class="block">
    <div class="block-head">
      <div>
        <span class="label">01 · Appearance</span>
        <h2>Five ways to read the same numbers</h2>
      </div>
      <div class="seg" role="group" aria-label="Day or night">
        <button class:on={settings.mode === 'auto'} onclick={() => patchSettings({ mode: 'auto' })}>Auto</button>
        <button class:on={settings.mode === 'day'} onclick={() => patchSettings({ mode: 'day' })}>Day</button>
        <button class:on={settings.mode === 'night'} onclick={() => patchSettings({ mode: 'night' })}>Night</button>
      </div>
    </div>

    <div class="themes">
      {#each THEMES as t}
        <button class="theme-card" class:on={settings.theme === t.id} onclick={() => patchSettings({ theme: t.id })} aria-pressed={settings.theme === t.id}>
          <div class="swatches">
            <span style:background={t.day.bg} style:color={t.day.text}>Aa</span>
            <span style:background={t.night.bg} style:color={t.night.text}>Aa</span>
            <span class="accent" style:background={t.day.accent}></span>
          </div>
          <div class="theme-copy">
            <strong>{t.name}</strong>
            <span>{t.tagline}</span>
          </div>
          <div class="theme-check">{#if settings.theme === t.id}<Icon name="check" size={16} />{/if}</div>
        </button>
      {/each}
    </div>

    <div class="sun-row">
      <div>
        <strong>Bright-sun mode</strong>
        <p>Removes textures, darkens small type and strengthens rules. Makes every theme legible on the crowd line.</p>
      </div>
      <button class="toggle" class:on={settings.sun} onclick={() => patchSettings({ sun: !settings.sun })} aria-pressed={settings.sun}>
        <span></span>{settings.sun ? 'On' : 'Off'}
      </button>
    </div>
  </section>

  <section class="block">
    <div class="block-head">
      <div>
        <span class="label">02 · Backup</span>
        <h2>Take your numbers with you</h2>
      </div>
    </div>
    <p class="lead">
      Everything is stored on this device only: settings, the last shot setup and your aircraft. Export a single JSON file to move it to the other device. No account, no cloud, no sync.
    </p>
    <div class="actions">
      <button class="btn primary" onclick={exportBackup}><Icon name="download" size={18} /> Export backup</button>
      <button class="btn" onclick={importBackup} disabled={importing}>
        <Icon name="upload" size={18} /> {importing ? 'Opening…' : 'Import backup'}
      </button>
    </div>
    {#if exportNote}<p class="mono-note">{exportNote}</p>{/if}
    <p class="fine">Includes {store.custom.length} custom aircraft. Importing merges custom aircraft by id and restores the exported settings.</p>
  </section>

  <section class="block">
    <div class="block-head">
      <div>
        <span class="label">03 · My aircraft</span>
        <h2>Your own numbers</h2>
      </div>
      <button class="btn small" onclick={addCurrent} disabled={!newName.trim()}>
        <Icon name="plus" size={16} /> Save current
      </button>
    </div>
    <div class="add-row">
      <input class="input" bind:value={newName} placeholder="Name for the current setup" maxlength="40" />
      <span class="hint">Saves the aircraft, ratio, blades and phase RPMs currently in the calculator.</span>
    </div>

    {#if store.custom.length === 0}
      <p class="empty">No custom aircraft yet. Edit any preset, then save it here.</p>
    {:else}
      <div class="custom-list">
        {#each store.custom as a (a.id)}
          <div class="custom">
            <div class="custom-main">
              <strong>{a.name}</strong>
              <span class="mono-note">
                {CATEGORIES.find((c) => c.id === a.category)?.name || a.category} · {a.engineRpm} rpm × {a.gearRatio} = {Math.round(a.engineRpm * a.gearRatio)} prop rpm · {a.blades} blades
              </span>
            </div>
            <div class="custom-actions">
              <button class="btn small" onclick={() => startEdit(a)}>Edit</button>
              <button class="icon-btn danger" aria-label={`Delete ${a.name}`} onclick={() => store.deleteCustom(a.id)}>
                <Icon name="trash" size={18} />
              </button>
            </div>
          </div>
          {#if editId === a.id}
            <div class="edit">
              <label class="field"><span class="label">Name</span><input class="input" bind:value={draft.name} maxlength="40" /></label>
              <div class="grid3">
                <label class="field"><span class="label">Engine / rotor RPM</span><input class="input num" type="number" bind:value={draft.engineRpm} /></label>
                <label class="field"><span class="label">Gear ratio</span><input class="input num" type="number" step="0.001" bind:value={draft.gearRatio} /></label>
                <label class="field"><span class="label">Blades</span><input class="input num" type="number" min="1" max="12" bind:value={draft.blades} /></label>
              </div>
              <div class="grid3">
                <label class="field"><span class="label">Ground rpm</span><input class="input num" type="number" bind:value={draftPhases.ground} /></label>
                <label class="field"><span class="label">Take-off rpm</span><input class="input num" type="number" bind:value={draftPhases.takeoff} /></label>
                <label class="field"><span class="label">Cruise rpm</span><input class="input num" type="number" bind:value={draftPhases.cruise} /></label>
              </div>
              <div class="row">
                <button class="btn small primary" onclick={saveEdit}><Icon name="check" size={16} /> Save changes</button>
                <button class="btn small ghost" onclick={() => (editId = null)}>Cancel</button>
              </div>
            </div>
          {/if}
        {/each}
      </div>
    {/if}
  </section>

  <section class="block">
    <div class="block-head">
      <div>
        <span class="label">04 · Reset</span>
        <h2>Start clean</h2>
      </div>
    </div>
    <p class="lead">Removes custom aircraft, restores the default Spitfire setup and returns to the Prop Dial theme. Export a backup first if you want to keep anything.</p>
    <button class="btn danger" onclick={wipe}>
      <Icon name="trash" size={18} /> {confirmWipe ? 'Tap again to erase everything' : 'Reset all settings and my aircraft'}
    </button>
  </section>

  <section class="block about">
    <div class="block-head">
      <div>
        <span class="label">05 · About</span>
        <h2>Prop-Blur Calc {__APP_VERSION__}</h2>
      </div>
      <span class="pill new">{platformName}</span>
    </div>
    <p class="lead">
      A private offline calculator for propeller and rotor blur on a Sony A7R V. Built for the Xiaomi phone, the Xiaomi Pad 7 and Windows 11. Nothing leaves the device.
    </p>
    <p class="fine">A7R V shutter speeds use the 1/3-stop list. Presets are starting points; RPM changes with throttle, air density and pilot technique. Sources are listed in How it works.</p>
  </section>
</div>

<style>
  .page {
    max-width: 1040px;
    margin: 0 auto;
    padding: 18px 18px 60px;
  }
  .page-head {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 20px;
  }
  .page-head h1 {
    font-size: 30px;
    margin-top: 2px;
  }
  .back {
    margin-left: -8px;
  }
  .version {
    margin-left: auto;
    font-size: 11px;
    color: var(--muted);
  }
  .block {
    background: var(--surface);
    border: var(--border) solid var(--line);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow);
    padding: 18px;
    margin-bottom: 14px;
  }
  .block-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .block-head h2 {
    margin-top: 2px;
    font-size: 21px;
  }
  .themes {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 8px;
  }
  .theme-card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface2);
    text-align: left;
    min-height: 116px;
  }
  .theme-card.on {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
  }
  .swatches {
    display: flex;
    gap: 3px;
    height: 42px;
  }
  .swatches span {
    flex: 1;
    display: grid;
    place-items: center;
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 13px;
    border-radius: 3px;
    border: 1px solid rgba(0, 0, 0, 0.12);
  }
  .swatches .accent {
    flex: 0 0 12px;
    border: 0;
  }
  .theme-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    line-height: 1.2;
  }
  .theme-copy strong {
    font-size: 12px;
  }
  .theme-copy span {
    font-size: 10.5px;
    color: var(--muted);
  }
  .theme-check {
    position: absolute;
    right: 7px;
    top: 7px;
    width: 20px;
    height: 20px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--accent);
    color: var(--on-accent);
  }
  .sun-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-top: 14px;
    padding: 11px 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface2);
  }
  .sun-row p {
    margin: 3px 0 0;
    font-size: 11.5px;
    color: var(--muted);
    line-height: 1.4;
  }
  .toggle {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding: 0 10px;
    border-radius: 999px;
    border: 1px solid var(--line-strong);
    background: var(--surface);
    font-size: 12px;
    font-weight: 700;
  }
  .toggle span {
    width: 34px;
    height: 20px;
    border-radius: 99px;
    background: var(--line-strong);
    position: relative;
    transition: background 0.15s;
  }
  .toggle span::after {
    content: '';
    position: absolute;
    left: 2px;
    top: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--surface);
    transition: transform 0.15s;
  }
  .toggle.on span {
    background: var(--accent);
  }
  .toggle.on span::after {
    transform: translateX(14px);
  }
  .lead {
    margin: 0 0 12px;
    max-width: 68ch;
    font-size: 13px;
    line-height: 1.5;
    color: var(--muted);
  }
  .actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .mono-note {
    font-family: var(--font-num);
    font-size: 11px;
    color: var(--muted);
    line-height: 1.4;
  }
  .fine {
    margin: 10px 0 0;
    font-size: 11px;
    color: var(--muted);
    line-height: 1.45;
  }
  .add-row {
    display: flex;
    gap: 10px;
    align-items: center;
    margin-bottom: 12px;
    flex-wrap: wrap;
  }
  .add-row .input {
    max-width: 300px;
    flex: 1 1 200px;
  }
  .hint {
    font-size: 11px;
    color: var(--muted);
    max-width: 46ch;
  }
  .custom-list {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .custom {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface2);
    padding: 8px 10px;
  }
  .custom-main {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .custom-main strong {
    font-size: 13px;
  }
  .custom-actions {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }
  .icon-btn.danger {
    color: var(--danger);
  }
  .edit {
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    padding: 10px;
    background: var(--surface);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .grid3 {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 7px;
  }
  .empty {
    color: var(--muted);
    font-size: 12.5px;
    padding: 14px 0;
  }
  .about .lead {
    margin-bottom: 6px;
  }
  @media (max-width: 900px) {
    .themes {
      grid-template-columns: repeat(3, 1fr);
    }
  }
  @media (max-width: 620px) {
    .page {
      padding: 12px 12px 50px;
    }
    .block {
      padding: 14px;
    }
    .themes {
      grid-template-columns: 1fr 1fr;
    }
    .page-head h1 {
      font-size: 24px;
    }
    .theme-copy span {
      display: none;
    }
    .theme-card {
      min-height: 92px;
    }
    .sun-row {
      align-items: flex-start;
    }
    .grid3 {
      grid-template-columns: 1fr 1fr;
    }
  }
  @media (max-width: 380px) {
    .themes {
      grid-template-columns: 1fr;
    }
  }
  :global([data-style='poster']) .block {
    border-width: 2px;
    border-color: var(--text);
    border-radius: 0;
  }
  :global([data-style='manual']) .block {
    border-radius: 0;
  }
  :global([data-style='gauge']) .block {
    border-color: var(--line-strong);
  }
</style>
