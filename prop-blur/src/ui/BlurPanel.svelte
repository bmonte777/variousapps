<script lang="ts">
  import { BLUR_PRESETS, formatDegrees, formatShutter, fullDiscShutter } from '../lib/calc';
  import { store } from '../lib/store.svelte';

  const gap = $derived(store.gap);
  const presets = $derived(
    BLUR_PRESETS.map((p) => ({ ...p, degrees: p.id === 'full' ? gap : p.degrees })),
  );
  let slider = $state(store.targetAngle);
  $effect(() => {
    if (store.state.blurMode !== 'custom') slider = store.targetAngle;
  });
</script>

<section class="panel control">
  <div class="panel-head">
    <div>
      <span class="label">Wanted blur</span>
      <h2>How much arc?</h2>
    </div>
    <span class="readout num">{formatDegrees(store.targetAngle)}</span>
  </div>

  <div class="blur-options">
    {#each presets as p}
      <button class:on={store.state.blurMode === p.id} onclick={() => store.setBlurMode(p.id)}>
        <span class="b-name">{p.name}</span>
        <span class="b-deg num">{formatDegrees(p.degrees)}</span>
      </button>
    {/each}
  </div>

  <div class="slider-wrap">
    <div class="slider-head">
      <span class="label">Or set it exactly</span>
      <span class="num custom-val">{slider}°</span>
    </div>
    <input
      type="range"
      min="0"
      max="360"
      step="1"
      value={slider}
      aria-label="Wanted blur angle in degrees"
      oninput={(e) => {
        slider = Number(e.currentTarget.value);
        store.setAngle(slider);
      }}
    />
    <div class="slider-marks">
      <span>0°</span><span>90°</span><span>180°</span><span>270°</span><span>360°</span>
    </div>
  </div>

  <div class="blur-facts">
    <div>
      <span class="label">Gap per blade</span>
      <strong class="num">{formatDegrees(gap)}</strong>
    </div>
    <div>
      <span class="label">Full disc at</span>
      <strong class="num">{formatShutter(fullDiscShutter(store.rpm, store.state.blades))}</strong>
    </div>
  </div>
  <p class="hint">
    For {store.state.blades} blades, each blade must sweep {formatDegrees(gap)} to close the disc. A “strong arc” is 90°, which is already a full disc on a four-blade prop.
  </p>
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
    font-size: 25px;
    font-weight: 500;
    color: var(--accent-text);
    line-height: 1;
  }
  .blur-options {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    margin-bottom: 12px;
  }
  .blur-options button {
    min-height: 52px;
    border: 1px solid var(--line);
    background: var(--surface2);
    border-radius: var(--radius);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    padding: 6px 9px;
    text-align: left;
    gap: 1px;
  }
  .blur-options button.on {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
  }
  .b-name {
    font-size: 12px;
    font-weight: 650;
  }
  .b-deg {
    font-size: 13px;
    opacity: 0.8;
  }
  .slider-wrap {
    margin-bottom: 10px;
  }
  .slider-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-bottom: 2px;
  }
  .custom-val {
    color: var(--accent-text);
    font-size: 13px;
  }
  input[type='range'] {
    height: 44px;
    margin: 0;
  }
  .slider-marks {
    display: flex;
    justify-content: space-between;
    font-family: var(--font-num);
    font-size: 9.5px;
    color: var(--muted);
    margin-top: -4px;
  }
  .blur-facts {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 7px;
    margin-bottom: 8px;
  }
  .blur-facts > div {
    padding: 7px 9px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface2);
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .blur-facts strong {
    font-size: 15px;
    font-weight: 500;
  }
  .hint {
    margin: 0;
    font-size: 11px;
    line-height: 1.4;
    color: var(--muted);
  }
</style>
