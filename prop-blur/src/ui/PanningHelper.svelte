<script lang="ts">
  import { store } from '../lib/store.svelte';

  const pan = $derived(store.pan);
  const load = $derived(pan.load);
  const pos = $derived(
    Math.min(100, Math.max(0, ((Math.log(Math.max(0.2, load)) - Math.log(0.2)) / (Math.log(12) - Math.log(0.2))) * 100)),
  );
  const tips = [
    {
      n: '01',
      title: 'Stance',
      text: 'Feet shoulder-width, weight slightly forward, left elbow tucked into your chest. Turn from the hips, not the arms, and pre-turn toward the aircraft’s approach.',
    },
    {
      n: '02',
      title: 'Follow-through',
      text: 'Start the pan before the aircraft fills the frame and keep moving after the burst. Do not stop at the shutter — stopping is what smears the last frame.',
    },
    {
      n: '03',
      title: 'Continuous AF & tracking',
      text: 'AF-C, Real-time Tracking, Zone or Wide area. On the A7R V set Subject Recognition to Aircraft if your firmware has it. Keep tracking sensitivity around 2–3 so the AF does not jump to the background.',
    },
    {
      n: '04',
      title: 'Burst',
      text: 'Use Hi+ (about 10 fps), compressed RAW and the mechanical shutter. The electronic shutter can skew a fast prop. Fire 3–6 frame bursts, then re-frame.',
    },
    {
      n: '05',
      title: 'Image stabilisation',
      text: 'SteadyShot Standard for static aircraft; Panning mode for a level horizontal pass. Turn it off on a tripod. At 600 mm, every bit of steadying helps.',
    },
  ];
</script>

<section class="panel helper">
  <div class="helper-head">
    <div>
      <span class="label">Panning helper</span>
      <h2>How hard is this pan?</h2>
    </div>
    <span class="level level-{pan.level}">{pan.label}</span>
  </div>

  <div class="readout">
    <div class="big num">{load.toFixed(2)}</div>
    <div class="readout-copy">
      <strong>pan load</strong>
      <span>{store.state.focal} mm × {store.nearest.label} s</span>
    </div>
  </div>

  <div class="scale" aria-hidden="true">
    <div class="scale-bar"></div>
    <div class="scale-marker" style:left={`${pos}%`}></div>
    <div class="scale-labels">
      <span class="z-easy" style:width="49%">easy</span>
      <span class="z-tricky" style:width="24%">tricky</span>
      <span class="z-expert" style:width="27%">expert</span>
    </div>
  </div>
  <p class="verdict">{pan.note}</p>

  <div class="tips">
    {#each tips as tip}
      <details>
        <summary><span class="tip-n">{tip.n}</span><span>{tip.title}</span><span class="plus">+</span></summary>
        <p>{tip.text}</p>
      </details>
    {/each}
  </div>

  <p class="foot">
    Pan load is a rule of thumb: focal length (mm) × shutter time (s). Below 1.5 is easy, 1.5–4 is tricky, above 4 is expert. It assumes a normal airshow pass, not a cross-over at 50 ft.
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
    margin-bottom: 8px;
  }
  .helper-head h2 {
    margin-top: 2px;
    font-size: 18px;
  }
  .level {
    flex-shrink: 0;
    padding: 4px 9px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 750;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    border: 1px solid currentColor;
  }
  .level-easy {
    color: var(--ok);
  }
  .level-tricky {
    color: var(--warn);
  }
  .level-expert {
    color: var(--danger);
  }
  .readout {
    display: flex;
    align-items: baseline;
    gap: 9px;
    margin-bottom: 4px;
  }
  .readout .big {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-size: 34px;
    line-height: 1;
  }
  .readout-copy {
    display: flex;
    flex-direction: column;
    font-size: 11px;
    color: var(--muted);
  }
  .readout-copy strong {
    color: var(--text);
    font-size: 11.5px;
  }
  .scale {
    position: relative;
    margin: 8px 0 4px;
    padding-top: 8px;
  }
  .scale-bar {
    height: 8px;
    border-radius: 99px;
    background: linear-gradient(90deg, var(--ok) 0 49%, var(--warn) 49% 73%, var(--danger) 73% 100%);
    opacity: 0.9;
  }
  .scale-marker {
    position: absolute;
    top: 1px;
    width: 2px;
    height: 22px;
    background: var(--text);
    box-shadow: 0 0 0 2px var(--surface);
    transform: translateX(-1px);
  }
  .scale-labels {
    display: flex;
    font-size: 8.5px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
    padding-top: 3px;
  }
  .scale-labels span {
    text-align: center;
  }
  .verdict {
    margin: 4px 0 10px;
    font-size: 12px;
    line-height: 1.4;
  }
  .tips {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  details {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface2);
    overflow: hidden;
  }
  summary {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    padding: 5px 9px;
    cursor: pointer;
    list-style: none;
    font-size: 12.5px;
    font-weight: 650;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  .tip-n {
    font-family: var(--font-num);
    font-size: 9.5px;
    color: var(--accent-text);
  }
  .plus {
    margin-left: auto;
    color: var(--muted);
    font-family: var(--font-num);
  }
  details[open] .plus {
    transform: rotate(45deg);
  }
  details p {
    margin: 0;
    padding: 0 9px 9px 30px;
    font-size: 11.5px;
    line-height: 1.45;
    color: var(--muted);
  }
  .foot {
    margin: 9px 0 0;
    font-size: 10.5px;
    line-height: 1.4;
    color: var(--muted);
  }
  :global([data-style='gauge']) .level {
    border-radius: 2px;
  }
</style>
