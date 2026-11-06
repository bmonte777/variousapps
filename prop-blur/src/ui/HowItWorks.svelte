<script lang="ts">
  import { CATEGORIES, PRESETS, sourceConfidenceLabel } from '../lib/aircraft';
  import { A7R_V_SHUTTERS, LIGHT_LEVELS } from '../lib/calc';
  import { openExternal } from '../lib/platform';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  const grouped = CATEGORIES.map((c) => ({ ...c, list: PRESETS.filter((a) => a.category === c.id) }));

  function source(url: string) {
    if (url) void openExternal(url);
  }
</script>

<div class="page">
  <div class="page-head">
    <button class="btn ghost back" onclick={() => ui.go('calc')} aria-label="Back to calculator">
      <Icon name="back" size={20} /> Back
    </button>
    <div>
      <span class="label">Prop-Blur Calc</span>
      <h1>How it works</h1>
    </div>
  </div>

  <section class="block intro">
    <p class="kicker">The propeller is a clock. The shutter is how long you let it run.</p>
    <p class="lead">
      A propeller turns at a known speed. During an exposure it keeps turning, so each blade paints an arc across the frame. Decide how far a blade should travel — 30°, 90°, all the way to the next blade — and the shutter speed follows directly. No guessing, no trial-and-error contact sheets.
    </p>
  </section>

  <section class="block">
    <span class="label">01 · The two equations</span>
    <h2>From engine to arc</h2>

    <div class="eq">
      <div class="eq-main">prop RPM = engine RPM × reduction ratio</div>
      <p>
        The engine and propeller are usually separated by a reduction gear. A Merlin turns the prop at about half engine speed. For a direct-drive engine the ratio is 1.0. Turboprops and rotors are different: their RPM is governed at the propeller or rotor, so the app enters that RPM directly with a ratio of 1.0.
      </p>
    </div>

    <div class="eq">
      <div class="eq-main">θ = <span class="frac"><span>prop RPM</span><span>60</span></span> × 360° × t = 6 × prop RPM × t</div>
      <p>
        <var>θ</var> is the angle the prop turns during the exposure in degrees, and <var>t</var> is the shutter time in seconds. One revolution is 360°, so RPM ÷ 60 gives revolutions per second.
      </p>
    </div>

    <div class="eq">
      <div class="eq-main">t = θ ÷ (6 × prop RPM)</div>
      <p>This is the number the app puts on screen. It is also the number the nearest-setting card rounds to your camera’s 1/3-stop list.</p>
    </div>

    <div class="eq accent">
      <div class="eq-main">full disc: θ ≥ 360° ÷ blade count</div>
      <p>
        A full disc needs each blade to sweep the gap to the next blade. Four blades → 90°; three → 120°; five → 72°. More blades close the disc with less angle, which is why a six-blade turboprop looks like a disc at a much faster shutter than a two-blade trainer.
      </p>
    </div>
  </section>

  <section class="block">
    <span class="label">02 · Worked example</span>
    <h2>Merlin, four blades, 3,000 rpm, ratio 0.477</h2>
    <div class="steps">
      <div class="step">
        <span class="n">1</span>
        <div><strong>Prop RPM</strong><code>3,000 × 0.477 = 1,431 rpm</code></div>
      </div>
      <div class="step">
        <span class="n">2</span>
        <div><strong>Full-disc angle</strong><code>360° ÷ 4 = 90°</code></div>
      </div>
      <div class="step">
        <span class="n">3</span>
        <div><strong>Shutter time</strong><code>90 ÷ (6 × 1,431) = 0.01048 s = 1/95.4 s</code></div>
      </div>
      <div class="step">
        <span class="n">4</span>
        <div><strong>Nearest A7R V setting</strong><code>1/100 s → 6 × 1,431 × 0.01 = 85.9°</code></div>
      </div>
    </div>
    <p class="note">
      The exact answer is 1/95.4 s. The nearest 1/3-stop setting is 1/100 s, and that setting gives 85.9° — close enough to a full disc, with a little air still showing between the blades.
    </p>
  </section>

  <section class="block">
    <span class="label">03 · Reading the output</span>
    <h2>Exact, nearest, and what you will see</h2>
    <p class="lead">
      The <strong>exact</strong> shutter is the mathematical answer. The <strong>nearest</strong> setting is the closest of the A7R V’s 1/3-stop values, measured in stops (log time), with ties going to the faster shutter. The actual sweep is recomputed at that setting, so the preview and table never pretend the camera can hit an in-between value.
    </p>
    <p class="lead">
      The look labels compare the sweep to the blade gap: under 4% is sharp, under half the gap is a hint of blur, under 90% is a strong arc, then near-full and full disc. This is why “strong arc” at 90° is already a full disc on a four-blade prop but still an arc on a three-blade one.
    </p>
  </section>

  <section class="block">
    <span class="label">04 · Panning</span>
    <h2>The rule of thumb behind easy / tricky / expert</h2>
    <p class="lead">
      Panning difficulty is mostly focal length multiplied by exposure time. The app calls that <strong>pan load = focal length (mm) × shutter time (s)</strong>. Under 1.5 is easy, 1.5–4 is tricky, above 4 is expert. It is deliberately simple and assumes a normal airshow pass, not a low cross-over.
    </p>
    <div class="mini-table">
      <div><span>600 mm at 1/500</span><strong>1.20 · easy</strong></div>
      <div><span>600 mm at 1/250</span><strong>2.40 · tricky</strong></div>
      <div><span>600 mm at 1/100</span><strong>6.00 · expert</strong></div>
      <div><span>135 mm at 1/100</span><strong>1.35 · easy</strong></div>
    </div>
    <p class="note">The five tips in the calculator are the ones that actually move the hit rate: stance, follow-through, AF tracking, burst discipline and stabilisation mode.</p>
  </section>

  <section class="block">
    <span class="label">05 · ND</span>
    <h2>Making the light agree with the shutter</h2>
    <p class="lead">
      At ISO 100, exposure value is <strong>EV = log₂(N² ÷ t)</strong>, where N is the f-number and t is the shutter time. The app subtracts the EV the target shutter needs from the ambient EV. The difference is the number of ND stops.
    </p>
    <div class="eq">
      <div class="eq-main">ND stops = ambient EV − log₂(N² ÷ t)</div>
    </div>
    <div class="mini-table">
      {#each LIGHT_LEVELS as l}
        <div><span>{l.name}</span><strong>EV {l.ev}</strong></div>
      {/each}
    </div>
    <p class="note">
      Standard filters: ND2 = 1 stop, ND4 = 2, ND8 = 3, ND16 = 4, ND32 = 5, ND64 = 6, ND128 = 7, ND256 = 8, ND512 = 9, ND1024 = 10. A stronger filter than needed gives a slower shutter than target; a weaker one gives a faster shutter. The app shows both neighbouring standard filters and the shutter each one lands on.
    </p>
  </section>

  <section class="block">
    <span class="label">06 · Your camera</span>
    <h2>A7R V, 1/3-stop shutters</h2>
    <p class="lead">
      The setting list is the A7R V’s 1/3-stop stills sequence. The table covers 1/1000 to 1/30 because that is the useful prop-blur range for the aircraft here. The full list continues to 30 s for slow rotors and night shots.
    </p>
    <div class="shutter-strip">
      {#each A7R_V_SHUTTERS.slice(9, 25) as s}
        <span class="num">{s.label}</span>
      {/each}
    </div>
    <p class="note">
      Lenses: Sigma 20 mm, Sony 24–105 mm f/4, Samyang 135 mm f/1.8, Sony 200–600 mm. The lens chips set a representative focal length; the slider covers 20–600 mm. ISO is fixed at 100 for the ND maths.
    </p>
  </section>

  <section class="block">
    <span class="label">07 · Sources</span>
    <h2>Where the numbers come from</h2>
    <p class="lead">
      Each preset carries a source and a confidence label. <strong>Sourced core</strong> means the max RPM, ratio or rotor speed is stated by the source; phase RPMs are still typical values. <strong>Partly approximate</strong> means at least one core value is a representative figure rather than a type-specific one. Everything is editable, and the source note explains exactly what is what.
    </p>

    {#each grouped as g}
      <div class="source-group">
        <h3>{g.name}</h3>
        <div class="source-list">
          {#each g.list as a}
            <div class="source-row">
              <div class="source-name">
                <strong>{a.name}</strong>
                <span class="conf conf-{a.confidence}">{sourceConfidenceLabel(a.confidence)}</span>
              </div>
              <div class="source-meta">
                <span class="num">{a.engineRpm} rpm × {a.gearRatio} · {a.blades} blades</span>
                <button class="link" onclick={() => source(a.sourceUrl)} disabled={!a.sourceUrl}>
                  {a.sourceLabel} <Icon name="external" size={13} />
                </button>
              </div>
              <p>{a.note}</p>
            </div>
          {/each}
        </div>
      </div>
    {/each}
  </section>

  <section class="block">
    <span class="label">08 · Honest limits</span>
    <h2>What this calculator cannot know</h2>
    <p class="lead">
      RPM is not constant. It changes with throttle, propeller pitch, density altitude, windmilling and how the pilot flies the pass. Phase RPMs here are typical airshow values, not a POH. Some reduction ratios are representative rather than exact for every mark. Use the source note, edit the numbers, and treat the first pass as a calibration.
    </p>
    <p class="lead">
      The app is offline and private: settings, custom aircraft and the last setup live in this device’s local storage. There is no account, no sync and no telemetry. Export a backup to move them.
    </p>
  </section>
</div>

<style>
  .page {
    max-width: 940px;
    margin: 0 auto;
    padding: 18px 18px 60px;
  }
  .page-head {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 18px;
  }
  .page-head h1 {
    font-size: 30px;
    margin-top: 2px;
  }
  .back {
    margin-left: -8px;
  }
  .block {
    background: var(--surface);
    border: var(--border) solid var(--line);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow);
    padding: 20px;
    margin-bottom: 14px;
  }
  .block h2 {
    margin: 4px 0 12px;
    font-size: 22px;
  }
  .intro {
    border-left: 4px solid var(--accent);
  }
  .kicker {
    margin: 0 0 8px;
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-stretch: var(--display-stretch);
    font-size: clamp(22px, 3vw, 30px);
    line-height: 1.15;
    color: var(--accent-text);
  }
  .lead {
    margin: 0 0 10px;
    font-size: 13.5px;
    line-height: 1.55;
    color: var(--text);
    max-width: 72ch;
  }
  .note {
    margin: 10px 0 0;
    font-size: 12px;
    line-height: 1.5;
    color: var(--muted);
    max-width: 72ch;
  }
  .eq {
    border: 1px solid var(--line);
    border-left: 3px solid var(--line-strong);
    background: var(--surface2);
    border-radius: var(--radius);
    padding: 11px 13px;
    margin: 10px 0;
  }
  .eq.accent {
    border-left-color: var(--accent);
  }
  .eq-main {
    font-family: var(--font-num);
    font-size: clamp(14px, 1.7vw, 18px);
    line-height: 1.4;
    color: var(--text);
  }
  .eq p {
    margin: 6px 0 0;
    font-size: 12px;
    line-height: 1.5;
    color: var(--muted);
  }
  .frac {
    display: inline-flex;
    flex-direction: column;
    vertical-align: middle;
    text-align: center;
    font-size: 0.72em;
    line-height: 1.15;
    padding: 0 3px;
    border-bottom: 1px solid currentColor;
  }
  .frac span:first-child {
    border-bottom: 1px solid currentColor;
  }
  .steps {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .step {
    display: flex;
    gap: 9px;
    align-items: flex-start;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface2);
    padding: 9px 10px;
  }
  .step .n {
    width: 22px;
    height: 22px;
    flex-shrink: 0;
    border-radius: 50%;
    background: var(--accent);
    color: var(--on-accent);
    display: grid;
    place-items: center;
    font-family: var(--font-num);
    font-size: 11px;
  }
  .step div {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }
  .step strong {
    font-size: 12px;
  }
  code {
    font-family: var(--font-num);
    font-size: 11.5px;
    color: var(--accent-text);
    overflow-wrap: anywhere;
  }
  .mini-table {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 5px;
    margin: 8px 0;
  }
  .mini-table div {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    border-bottom: 1px dotted var(--line-strong);
    padding: 4px 0;
    font-size: 12px;
  }
  .mini-table strong {
    font-family: var(--font-num);
    font-weight: 500;
    white-space: nowrap;
    color: var(--accent-text);
  }
  .shutter-strip {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 8px 0;
  }
  .shutter-strip span {
    border: 1px solid var(--line);
    background: var(--surface2);
    padding: 3px 6px;
    border-radius: 3px;
    font-size: 10.5px;
  }
  .source-group {
    margin-top: 16px;
  }
  .source-group h3 {
    margin: 0 0 7px;
    font-size: 15px;
    border-bottom: 1px solid var(--line);
    padding-bottom: 5px;
  }
  .source-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .source-row {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 8px 10px;
    background: var(--surface2);
  }
  .source-name {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .source-name strong {
    font-size: 12.5px;
  }
  .conf {
    font-size: 8.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    padding: 2px 5px;
    border: 1px solid currentColor;
    border-radius: 3px;
    white-space: nowrap;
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
  .source-meta {
    display: flex;
    align-items: baseline;
    gap: 8px;
    flex-wrap: wrap;
    margin: 2px 0;
  }
  .source-meta .num {
    font-size: 10.5px;
    color: var(--muted);
  }
  .link {
    border: 0;
    background: transparent;
    color: var(--accent-text);
    font-size: 10.5px;
    font-weight: 650;
    padding: 0;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    text-align: left;
  }
  .link:disabled {
    color: var(--muted);
  }
  .source-row p {
    margin: 3px 0 0;
    font-size: 11px;
    line-height: 1.4;
    color: var(--muted);
  }
  @media (max-width: 640px) {
    .page {
      padding: 12px 12px 50px;
    }
    .block {
      padding: 15px;
    }
    .steps,
    .mini-table {
      grid-template-columns: 1fr;
    }
    .page-head h1 {
      font-size: 24px;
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
  :global([data-style='manual']) .kicker {
    font-style: italic;
  }
  :global([data-style='gauge']) .block {
    border-color: var(--line-strong);
  }
</style>
