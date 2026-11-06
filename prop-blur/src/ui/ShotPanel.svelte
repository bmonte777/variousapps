<script lang="ts">
  import { APERTURES } from '../lib/calc';
  import { store } from '../lib/store.svelte';

  const lenses = [
    { name: 'Sigma 20', mm: 20, note: '20 mm' },
    { name: 'Sony 24–105', mm: 85, note: '85 mm' },
    { name: 'Samyang 135', mm: 135, note: '135 mm' },
    { name: 'Sony 200–600', mm: 400, note: '400 mm' },
  ];
  const apIndex = $derived(Math.max(0, APERTURES.findIndex((a) => a >= store.state.aperture - 1e-6)));
  const common = [8, 11, 16];
</script>

<section class="panel control">
  <div class="panel-head">
    <div>
      <span class="label">Your kit</span>
      <h2>Lens and aperture</h2>
    </div>
    <span class="readout num">{store.state.focal} mm · f/{store.state.aperture}</span>
  </div>

  <div class="lenses">
    {#each lenses as l}
      <button class:on={store.state.focal === l.mm} onclick={() => store.setFocal(l.mm)} title={`Set ${l.note}`}>
        {l.name}
      </button>
    {/each}
  </div>

  <label class="field">
    <span class="label">Focal length <span class="num fnum">{store.state.focal} mm</span></span>
    <input
      type="range"
      min="20"
      max="600"
      step="1"
      value={store.state.focal}
      aria-label="Focal length in millimetres"
      oninput={(e) => store.setFocal(Number(e.currentTarget.value))}
    />
    <div class="marks"><span>20</span><span>135</span><span>300</span><span>600</span></div>
  </label>

  <div class="field">
    <span class="label">Aperture <span class="num">{`f/${store.state.aperture}`}</span></span>
    <div class="ap-row">
      {#each common as a}
        <button class="chip" class:on={store.state.aperture === a} onclick={() => store.setAperture(a)}>f/{a}</button>
      {/each}
    </div>
    <input
      type="range"
      min="0"
      max={APERTURES.length - 1}
      step="1"
      value={apIndex}
      aria-label="Aperture"
      oninput={(e) => store.setAperture(APERTURES[Number(e.currentTarget.value)])}
    />
    <div class="marks"><span>f/1.8</span><span>f/5.6</span><span>f/11</span><span>f/22</span></div>
  </div>

  <p class="hint">A7R V, 1/3-stop shutter steps, ISO 100 for the ND maths. Panning is judged from focal length and shutter time.</p>
</section>

<style>
  .control {
    padding: 15px;
  }
  .panel-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 10px;
  }
  .panel-head h2 {
    margin-top: 2px;
    font-size: 18px;
  }
  .readout {
    font-size: 13px;
    color: var(--accent-text);
    white-space: nowrap;
    padding-top: 3px;
  }
  .lenses {
    display: flex;
    gap: 5px;
    overflow-x: auto;
    margin-bottom: 12px;
    scrollbar-width: none;
  }
  .lenses::-webkit-scrollbar {
    display: none;
  }
  .lenses button {
    flex-shrink: 0;
    min-height: 44px;
    padding: 0 9px;
    border: 1px solid var(--line);
    background: var(--surface2);
    border-radius: var(--radius);
    font-size: 11.5px;
    font-weight: 600;
  }
  .lenses button.on {
    border-color: var(--accent);
    color: var(--accent-text);
    background: color-mix(in srgb, var(--accent) 12%, var(--surface2));
  }
  .field {
    margin-bottom: 9px;
  }
  .field .label {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  .fnum {
    color: var(--accent-text);
    font-size: 12px;
  }
  input[type='range'] {
    height: 44px;
    margin: 0;
  }
  .marks {
    display: flex;
    justify-content: space-between;
    font-family: var(--font-num);
    font-size: 9.5px;
    color: var(--muted);
    margin-top: -5px;
  }
  .ap-row {
    display: flex;
    gap: 6px;
    margin: 1px 0 2px;
  }
  .ap-row .chip {
    min-height: 44px;
    flex: 1;
    justify-content: center;
  }
  .hint {
    margin: 4px 0 0;
    font-size: 11px;
    line-height: 1.4;
    color: var(--muted);
  }
</style>
