<script lang="ts">
  import { CATEGORIES, PHASES, PRESETS, categoryName, sourceConfidenceLabel, type Category } from '../lib/aircraft';
  import { openExternal } from '../lib/platform';
  import { store } from '../lib/store.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  let cat = $state<Category>(store.aircraft.category);
  let saving = $state(false);
  let newName = $state('');
  let showNote = $state(false);

  const list = $derived([
    ...PRESETS.filter((a) => a.category === cat),
    ...store.custom.filter((a) => a.category === cat),
  ]);

  $effect(() => {
    cat = store.aircraft.category;
  });

  const isRotor = $derived(store.aircraft.category === 'helicopter' && !!store.aircraft.rotors);
  const isTurboprop = $derived(store.aircraft.category === 'turboprop');
  const rpmLabel = $derived(isRotor ? 'Rotor RPM' : isTurboprop ? 'Propeller RPM' : 'Engine RPM');
  const ratioHint = $derived(isRotor || isTurboprop ? 'Governed output — usually 1.0' : '1.0 for direct drive');

  function choose(id: string) {
    store.selectAircraft(id);
    showNote = false;
  }

  function pickCat(id: Category) {
    cat = id;
    if (store.aircraft.category !== id) {
      const first = [...PRESETS, ...store.custom].find((a) => a.category === id);
      if (first) choose(first.id);
    }
  }

  function saveMine() {
    const a = store.saveAsCustom(newName);
    ui.say(`Saved “${a.name}” to My aircraft`, 'ok');
    saving = false;
    newName = '';
    cat = a.category;
  }

  function link(url: string) {
    if (!url) return;
    void openExternal(url);
  }
</script>

<section class="panel control">
  <div class="panel-head">
    <div>
      <span class="label">Aircraft</span>
      <h2>What are you shooting?</h2>
    </div>
    {#if store.isEdited}
      <span class="edited" title="You changed the preset values">Edited</span>
    {/if}
  </div>

  <div class="cats" role="tablist" aria-label="Aircraft category">
    {#each CATEGORIES as c}
      <button
        class:on={cat === c.id}
        role="tab"
        aria-selected={cat === c.id}
        onclick={() => pickCat(c.id)}
        title={c.note}
      >
        {c.name}
        <span class="count">{PRESETS.filter((a) => a.category === c.id).length + store.custom.filter((a) => a.category === c.id).length}</span>
      </button>
    {/each}
  </div>

  <div class="field">
    <label class="label" for="aircraft-select">{categoryName(cat)} preset</label>
    <div class="select-wrap">
      <select id="aircraft-select" class="input" value={store.state.aircraftId} onchange={(e) => choose(e.currentTarget.value)}>
        {#each list as a}
          <option value={a.id}>{a.name}{a.custom ? ' · mine' : ''}</option>
        {/each}
      </select>
      <Icon name="chevron" size={18} />
    </div>
    <div class="engine">{store.aircraft.engine}</div>
  </div>

  {#if isRotor}
    <div class="field">
      <span class="label">Which rotor?</span>
      <div class="seg rotor-seg">
        {#each store.aircraft.rotors || [] as r}
          <button class:on={store.state.rotor === r.id} onclick={() => store.setRotor(r.id)}>
            {r.label} <span class="seg-num">{r.rpm} rpm</span>
          </button>
        {/each}
      </div>
      {#if store.aircraft.rotorNote}<p class="field-note">{store.aircraft.rotorNote}</p>{/if}
    </div>
  {/if}

  <div class="field">
    <span class="label">Phase of flight</span>
    <div class="phases">
      {#each PHASES as p}
        <button class:on={store.state.phase === p.id} onclick={() => store.setPhase(p.id)}>
          <span>{p.short}</span>
          <span class="num">{isRotor ? store.rotorSpec?.rpm : store.state.phases[p.id]} rpm</span>
        </button>
      {/each}
    </div>
    {#if isRotor}<p class="field-note">Rotor RPM is governed and stays near constant; the phase mostly changes the disc load, not the blur.</p>{/if}
  </div>

  <div class="grid3">
    <label class="field">
      <span class="label">{rpmLabel}</span>
      <input
        class="input num"
        type="number"
        min="0"
        max="40000"
        step="10"
        value={store.state.engineRpm}
        oninput={(e) => store.set({ engineRpm: Math.max(0, Number(e.currentTarget.value) || 0) })}
      />
    </label>
    <label class="field">
      <span class="label">Drive ratio</span>
      <input
        class="input num"
        type="number"
        min="0.01"
        max="1"
        step="0.001"
        value={store.state.gearRatio}
        oninput={(e) => store.set({ gearRatio: Math.max(0.01, Number(e.currentTarget.value) || 0.01) })}
      />
    </label>
    <div class="field">
      <span class="label">Blades</span>
      <div class="stepper">
        <button aria-label="One blade fewer" onclick={() => store.set({ blades: Math.max(1, store.state.blades - 1) })}>−</button>
        <span class="num">{store.state.blades}</span>
        <button aria-label="One blade more" onclick={() => store.set({ blades: Math.min(12, store.state.blades + 1) })}>+</button>
      </div>
    </div>
  </div>
  <p class="field-note ratio-note">{ratioHint}. Prop RPM = engine RPM × ratio = <strong class="num">{Math.round(store.rpm).toLocaleString('en-GB')} rpm</strong>.</p>

  <div class="source">
    <button class="source-head" onclick={() => (showNote = !showNote)} aria-expanded={showNote}>
      <span class="conf conf-{store.aircraft.confidence}">{sourceConfidenceLabel(store.aircraft.confidence)}</span>
      <span class="source-label">{store.aircraft.sourceLabel}</span>
      <Icon name="chevron" size={16} />
    </button>
    {#if showNote}
      <div class="source-body">
        <p>{store.aircraft.note}</p>
        {#if store.aircraft.sourceUrl}
          <button class="link" onclick={() => link(store.aircraft.sourceUrl)}>
            Open source <Icon name="external" size={14} />
          </button>
        {/if}
      </div>
    {/if}
  </div>

  <div class="control-actions">
    {#if store.isEdited}
      <button class="btn small" onclick={() => { store.applyPresetValues(); ui.say('Preset values restored', 'info'); }}>
        Reset to preset
      </button>
    {/if}
    {#if !saving}
      <button class="btn small" onclick={() => (saving = true)}>
        <Icon name="save" size={16} /> Save as mine
      </button>
    {:else}
      <div class="save-form">
        <input class="input" bind:value={newName} placeholder="Name, e.g. “My Spitfire pass”" maxlength="40" />
        <div class="row">
          <button class="btn small primary" onclick={saveMine}><Icon name="check" size={16} /> Save</button>
          <button class="btn small ghost" onclick={() => (saving = false)}>Cancel</button>
        </div>
      </div>
    {/if}
  </div>
</section>

<style>
  .control {
    padding: 15px;
  }
  .panel-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }
  .panel-head h2 {
    margin-top: 2px;
    font-size: 18px;
  }
  .edited {
    flex-shrink: 0;
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--accent-text);
    border: 1px solid var(--accent);
    border-radius: 999px;
    padding: 3px 7px;
  }
  .cats {
    display: flex;
    gap: 5px;
    overflow-x: auto;
    padding-bottom: 3px;
    margin-bottom: 12px;
    scrollbar-width: none;
  }
  .cats::-webkit-scrollbar {
    display: none;
  }
  .cats button {
    flex-shrink: 0;
    min-height: 36px;
    padding: 0 9px;
    border: 1px solid var(--line);
    background: var(--surface2);
    color: var(--muted);
    border-radius: var(--radius);
    font-size: 12px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .cats button.on {
    background: var(--text);
    color: var(--bg);
    border-color: var(--text);
  }
  .count {
    font-family: var(--font-num);
    font-size: 9.5px;
    opacity: 0.65;
  }
  .field {
    margin-bottom: 11px;
  }
  .select-wrap {
    position: relative;
  }
  .select-wrap select {
    appearance: none;
    padding-right: 36px;
    font-weight: 600;
  }
  .select-wrap :global(svg) {
    position: absolute;
    right: 10px;
    top: 50%;
    transform: translateY(-50%);
    pointer-events: none;
    color: var(--muted);
  }
  .engine {
    margin-top: 4px;
    font-size: 11.5px;
    color: var(--muted);
    font-family: var(--font-num);
  }
  .phases {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 5px;
  }
  .phases button {
    min-height: 54px;
    border: 1px solid var(--line);
    background: var(--surface2);
    border-radius: var(--radius);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 2px;
    padding: 5px 8px;
    text-align: left;
    font-size: 11.5px;
    font-weight: 650;
    line-height: 1.15;
  }
  .phases button .num {
    font-size: 10.5px;
    color: var(--muted);
    font-weight: 400;
  }
  .phases button.on {
    background: var(--accent);
    color: var(--on-accent);
    border-color: var(--accent);
  }
  .phases button.on .num {
    color: color-mix(in srgb, var(--on-accent) 76%, transparent);
  }
  .rotor-seg {
    display: flex;
  }
  .rotor-seg button {
    flex: 1;
    min-height: 42px;
    font-size: 12px;
    padding: 0 8px;
  }
  .seg-num {
    font-family: var(--font-num);
    font-size: 10px;
    opacity: 0.7;
    display: block;
  }
  .grid3 {
    display: grid;
    grid-template-columns: 1.2fr 1fr 0.9fr;
    gap: 7px;
  }
  .stepper {
    display: flex;
    align-items: stretch;
    min-height: var(--tap);
    border: var(--border) solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--surface2);
    overflow: hidden;
  }
  .stepper button {
    width: 38px;
    min-height: 42px;
    border: 0;
    background: transparent;
    font-size: 20px;
    line-height: 1;
    color: var(--accent-text);
  }
  .stepper .num {
    flex: 1;
    display: grid;
    place-items: center;
    font-size: 16px;
    font-weight: 600;
  }
  .field-note {
    margin: 3px 0 0;
    font-size: 11px;
    line-height: 1.35;
    color: var(--muted);
  }
  .ratio-note {
    margin: -2px 0 12px;
  }
  .ratio-note strong {
    color: var(--text);
  }
  .source {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface2);
    overflow: hidden;
    margin-bottom: 12px;
  }
  .source-head {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 9px;
    border: 0;
    background: transparent;
    text-align: left;
  }
  .source-label {
    flex: 1;
    font-size: 11px;
    color: var(--muted);
    line-height: 1.25;
  }
  .source-head :global(svg) {
    color: var(--muted);
    flex-shrink: 0;
  }
  .conf {
    flex-shrink: 0;
    font-size: 9px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    padding: 2px 5px;
    border-radius: 3px;
    border: 1px solid currentColor;
  }
  .conf-sourced {
    color: var(--ok);
  }
  .conf-mixed {
    color: var(--accent2);
  }
  .conf-approximate {
    color: var(--warn);
  }
  .source-body {
    padding: 0 9px 9px;
    font-size: 11.5px;
    line-height: 1.45;
  }
  .source-body p {
    margin: 0 0 7px;
    color: var(--muted);
  }
  .link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border: 0;
    background: transparent;
    color: var(--accent-text);
    font-size: 11.5px;
    font-weight: 700;
    padding: 3px 0;
  }
  .control-actions {
    display: flex;
    gap: 7px;
    flex-wrap: wrap;
  }
  .save-form {
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 100%;
  }
  .save-form .input {
    font-size: 13px;
  }
  @media (max-width: 400px) {
    .grid3 {
      grid-template-columns: 1fr 1fr;
    }
    .grid3 > :last-child {
      grid-column: span 2;
    }
    .stepper button {
      flex: 1;
    }
  }
</style>
