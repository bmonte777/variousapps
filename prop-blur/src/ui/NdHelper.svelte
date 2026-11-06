<script lang="ts">
  import { LIGHT_LEVELS, formatShutter, ndVerdict } from '../lib/calc';
  import { store } from '../lib/store.svelte';

  const nd = $derived(store.nd);
  const lightName = $derived(LIGHT_LEVELS.find((l) => l.id === store.state.lightPreset)?.name || 'Metered');
  const apertureCommon = [8, 11, 16];
</script>

<section class="panel helper">
  <div class="helper-head">
    <div>
      <span class="label">ND helper</span>
      <h2>Reach that shutter in daylight</h2>
    </div>
    <span class="iso">ISO 100</span>
  </div>

  <div class="light-row" role="group" aria-label="Light">
    {#each LIGHT_LEVELS as l}
      <button
        class:on={store.state.lightMode === 'preset' && store.state.lightPreset === l.id}
        onclick={() => store.setLightPreset(l.ev)}
        title={l.note}
      >
        {l.name}
        <span class="ev num">EV {l.ev}</span>
      </button>
    {/each}
  </div>

  <label class="meter">
    <span class="label">Or meter it <span class="num evval">EV {store.state.ev.toFixed(1)}</span></span>
    <input
      type="range"
      min="6"
      max="18"
      step="0.1"
      value={store.state.ev}
      aria-label="Metered EV at ISO 100"
      oninput={(e) => store.setEv(Number(e.currentTarget.value))}
    />
  </label>

  <div class="ap-row">
    <span class="label">Aperture</span>
    {#each apertureCommon as a}
      <button class="chip" class:on={store.state.aperture === a} onclick={() => store.setAperture(a)}>f/{a}</button>
    {/each}
    <span class="ap-now num">f/{store.state.aperture}</span>
  </div>

  <div class="result" class:zero={!nd.needed}>
    <div class="stops">
      <span class="label">{nd.needed ? 'ND needed' : 'Filter'}</span>
      <strong class="num">{nd.needed ? ndVerdict(nd.stops) : 'None'}</strong>
    </div>
    <div class="filter">
      <span class="label">{nd.needed ? 'Closest standard' : 'Your light'}</span>
      <strong>{nd.needed ? nd.nearest?.label : `${lightName} · EV ${store.state.ev.toFixed(1)}`}</strong>
    </div>
  </div>

  <p class="verdict">{nd.message}</p>

  {#if nd.needed && nd.lower}
    <div class="outcomes">
      <div>
        <span class="label">{nd.lower.label} · {nd.lower.stops} stops</span>
        <strong class="num">{nd.lowerShutter ? formatShutter(nd.lowerShutter) : '—'}</strong>
        <span class="sub">at f/{store.state.aperture}</span>
      </div>
      {#if nd.upper}
        <div>
          <span class="label">{nd.upper.label} · {nd.upper.stops} stops</span>
          <strong class="num">{nd.upperShutter ? formatShutter(nd.upperShutter) : '—'}</strong>
          <span class="sub">at f/{store.state.aperture}</span>
        </div>
      {/if}
    </div>
  {/if}

  <p class="foot">
    Stops = ambient EV − log₂(N² ÷ t). A filter that is stronger than needed gives a slower shutter than target; weaker gives a faster one. The exact target is <strong class="num">{formatShutter(store.shutter)}</strong>.
  </p>
</section>

<style>
  .helper {
    padding: 15px;
  }
  .helper-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 9px;
  }
  .helper-head h2 {
    margin-top: 2px;
    font-size: 18px;
  }
  .iso {
    font-family: var(--font-num);
    font-size: 10px;
    border: 1px solid var(--line-strong);
    padding: 3px 6px;
    border-radius: 3px;
    color: var(--muted);
  }
  .light-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 4px;
    margin-bottom: 7px;
  }
  .light-row button {
    min-height: 44px;
    border: 1px solid var(--line);
    background: var(--surface2);
    border-radius: var(--radius);
    font-size: 10.5px;
    font-weight: 650;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: flex-start;
    padding: 5px 6px;
    gap: 1px;
    text-align: left;
  }
  .light-row button.on {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 14%, var(--surface2));
    color: var(--accent-text);
  }
  .ev {
    font-size: 9px;
    color: var(--muted);
  }
  .light-row button.on .ev {
    color: var(--accent-text);
    opacity: 0.8;
  }
  .meter {
    display: block;
    margin-bottom: 6px;
  }
  .meter .label {
    display: flex;
    justify-content: space-between;
  }
  .evval {
    color: var(--accent-text);
    font-size: 11.5px;
  }
  input[type='range'] {
    height: 40px;
    margin: 0;
  }
  .ap-row {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-bottom: 10px;
  }
  .ap-row .label {
    margin-right: 2px;
  }
  .ap-row .chip {
    min-height: 44px;
    padding: 0 9px;
  }
  .ap-now {
    margin-left: auto;
    font-size: 11px;
    color: var(--muted);
  }
  .result {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 7px;
    margin-bottom: 7px;
  }
  .result > div {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 8px 9px;
    background: var(--surface2);
    min-width: 0;
  }
  .result strong {
    display: block;
    font-size: 21px;
    font-weight: 650;
    line-height: 1.1;
    color: var(--accent-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .result .filter strong {
    font-size: 16px;
    color: var(--text);
  }
  .result.zero strong {
    color: var(--ok);
  }
  .verdict {
    margin: 0 0 9px;
    font-size: 11.5px;
    line-height: 1.4;
    color: var(--muted);
  }
  .outcomes {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    margin-bottom: 7px;
  }
  .outcomes > div {
    border-left: 2px solid var(--accent);
    padding: 2px 0 2px 7px;
    display: flex;
    flex-direction: column;
  }
  .outcomes strong {
    font-size: 15px;
    font-weight: 550;
  }
  .sub {
    font-size: 9.5px;
    color: var(--muted);
  }
  .foot {
    margin: 0;
    font-size: 10.5px;
    line-height: 1.4;
    color: var(--muted);
  }
  .foot strong {
    color: var(--text);
  }
  @media (max-width: 380px) {
    .light-row {
      grid-template-columns: 1fr 1fr;
    }
  }
  :global([data-style='poster']) .result > div {
    border-width: 2px;
    border-color: var(--text);
    border-radius: 0;
  }
  :global([data-style='gauge']) .result strong {
    text-shadow: 0 0 12px color-mix(in srgb, var(--accent) 20%, transparent);
  }
</style>
