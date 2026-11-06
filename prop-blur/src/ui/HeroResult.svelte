<script lang="ts">
  import { formatDegrees, formatSeconds, formatShutter } from '../lib/calc';
  import { store } from '../lib/store.svelte';
  import GaugeDial from './GaugeDial.svelte';
</script>

<section class="hero" aria-live="polite">
  <div class="hero-main">
    <div class="hero-kicker">
      <span class="label">You want</span>
      <strong>{store.targetLabel}</strong>
      <span class="target-angle">{formatDegrees(store.targetAngle)}</span>
    </div>

    <div class="hero-grid">
      <div class="exact">
        <div class="label">Exact shutter</div>
        <div class="big num">{formatShutter(store.shutter)}</div>
        <div class="under num">{formatSeconds(store.shutter)}</div>
      </div>
      <div class="nearest">
        <div class="label">Nearest A7R V setting</div>
        <div class="big num">{store.nearest.label.replace(' s', '')}</div>
        <div class="under">
          <strong>{formatDegrees(store.actualAngle)}</strong> actual sweep
        </div>
      </div>
    </div>

    <div class="hero-meta">
      <span class="meta-pill"><span class="label">Prop</span><strong class="num">{Math.round(store.rpm).toLocaleString('en-GB')} rpm</strong></span>
      <span class="meta-pill"><span class="label">Blades</span><strong class="num">{store.state.blades}</strong></span>
      <span class="meta-pill"><span class="label">Gap</span><strong class="num">{formatDegrees(store.gap)}</strong></span>
      <span class="look-pill tone-{store.actualLook.tone}">{store.actualLook.name}</span>
    </div>

    {#if store.shutter > 1 / 30 + 1e-9}
      <p class="slow-note">
        This is slower than 1/30 s. The table stops there, but the shutter still works — brace harder or add an ND.
      </p>
    {/if}
  </div>

  <div class="hero-dial">
    <GaugeDial
      angle={store.actualAngle}
      label="BLUR ANGLE"
      sub={`${store.nearest.label} · ${store.state.blades} blades`}
      size={176}
    />
    <p class="dial-note">
      {store.actualLook.note}
    </p>
  </div>
</section>

<style>
  .hero {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 190px;
    gap: 18px;
    align-items: center;
    padding: 24px 26px;
    background: var(--surface);
    border: var(--border) solid var(--line);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow);
    overflow: hidden;
  }
  .hero::before {
    content: '';
    position: absolute;
    inset: 0;
    background-image: var(--panel-texture);
    opacity: 0.55;
    pointer-events: none;
  }
  .hero > * {
    position: relative;
  }
  .hero-kicker {
    display: flex;
    align-items: baseline;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 14px;
  }
  .hero-kicker strong {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-size: 21px;
  }
  .target-angle {
    font-family: var(--font-num);
    font-size: 13px;
    color: var(--accent-text);
    border: 1px solid var(--line);
    padding: 2px 7px;
    border-radius: 999px;
  }
  .hero-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: 12px;
    align-items: stretch;
  }
  .exact,
  .nearest {
    padding: 12px 14px;
    border-radius: var(--radius);
    min-width: 0;
  }
  .exact {
    background: var(--surface2);
    border: var(--border) solid var(--line);
  }
  .nearest {
    background: var(--accent);
    color: var(--on-accent);
    border: var(--border) solid var(--accent);
  }
  .nearest .label,
  .nearest .under {
    color: color-mix(in srgb, var(--on-accent) 82%, transparent);
  }
  .nearest .under strong {
    color: var(--on-accent);
  }
  .big {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-stretch: var(--display-stretch);
    font-size: clamp(44px, 5.2vw, 72px);
    line-height: 0.94;
    letter-spacing: -0.035em;
    margin: 6px 0 4px;
    white-space: nowrap;
  }
  .exact .big {
    color: var(--text);
  }
  .under {
    font-family: var(--font-num);
    font-size: 12.5px;
    color: var(--muted);
    letter-spacing: 0.01em;
  }
  .under strong {
    color: var(--accent-text);
  }
  .hero-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 14px;
    align-items: center;
  }
  .meta-pill {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    padding: 5px 9px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface2);
    font-size: 12.5px;
  }
  .meta-pill .label {
    font-size: 9.5px;
  }
  .meta-pill strong {
    font-weight: 600;
  }
  .look-pill {
    padding: 5px 11px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    background: var(--surface3);
    color: var(--text);
    border: 1px solid var(--line-strong);
  }
  .look-pill.tone-hint {
    background: color-mix(in srgb, var(--accent2) 20%, var(--surface));
    border-color: var(--accent2);
  }
  .look-pill.tone-arc {
    background: color-mix(in srgb, var(--accent) 18%, var(--surface));
    border-color: var(--accent);
  }
  .look-pill.tone-near,
  .look-pill.tone-disc {
    background: var(--accent);
    color: var(--on-accent);
    border-color: var(--accent);
  }
  .slow-note {
    margin: 12px 0 0;
    font-size: 12.5px;
    color: var(--warn);
    max-width: 58ch;
  }
  .hero-dial {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    width: 190px;
    min-width: 0;
  }
  .dial-note {
    margin: 0;
    max-width: 190px;
    text-align: center;
    font-size: 11.5px;
    line-height: 1.3;
    color: var(--muted);
  }
  @media (max-width: 1180px) {
    .hero {
      grid-template-columns: 1fr;
      gap: 8px;
    }
    .hero-dial {
      width: 100%;
      flex-direction: row;
      justify-content: flex-start;
      gap: 14px;
    }
    .hero-dial :global(.gauge) {
      width: 132px;
    }
    .dial-note {
      text-align: left;
      max-width: 36ch;
    }
  }
  @media (max-width: 760px) {
    .hero {
      grid-template-columns: 1fr;
      padding: 16px;
      gap: 10px;
    }
    .hero-dial {
      flex-direction: row;
      justify-content: flex-start;
      gap: 14px;
    }
    .hero-dial :global(.gauge) {
      width: 132px;
    }
    .dial-note {
      text-align: left;
      max-width: none;
      font-size: 11px;
    }
    .big {
      font-size: clamp(34px, 10vw, 52px);
    }
    .hero-grid {
      gap: 8px;
    }
    .exact,
    .nearest {
      padding: 10px 11px;
    }
  }
  @media (max-width: 420px) {
    .hero-grid {
      grid-template-columns: 1fr;
    }
    .big {
      font-size: 40px;
    }
  }

  /* Prop Dial: engraved plate, orange index */
  :global([data-style='dial']) .hero {
    background:
      linear-gradient(180deg, color-mix(in srgb, var(--surface) 90%, white), var(--surface));
  }
  :global([data-style='dial']) .exact {
    border-width: 2px;
    box-shadow: inset 0 1px 0 color-mix(in srgb, white 55%, transparent);
  }
  :global([data-style='dial']) .nearest {
    box-shadow: inset 0 1px 0 color-mix(in srgb, white 22%, transparent);
  }

  /* Airshow: a printed billboard */
  :global([data-style='poster']) .hero {
    border-width: 3px;
    border-color: var(--text);
    box-shadow: 8px 8px 0 color-mix(in srgb, var(--text) 24%, transparent);
  }
  :global([data-style='poster']) .hero-kicker strong {
    text-transform: uppercase;
    font-size: 30px;
    letter-spacing: 0.01em;
  }
  :global([data-style='poster']) .big {
    font-size: clamp(52px, 6vw, 84px);
    text-transform: uppercase;
  }
  :global([data-style='poster']) .nearest {
    border-color: var(--text);
  }
  :global([data-style='poster']) .look-pill {
    border-radius: 0;
    border-width: 2px;
  }

  /* Pilot's Notes: a boxed figure */
  :global([data-style='manual']) .hero {
    border: 1px solid var(--line-strong);
    box-shadow: none;
    background-image: linear-gradient(90deg, transparent 39px, color-mix(in srgb, var(--accent) 26%, transparent) 40px, transparent 41px);
  }
  :global([data-style='manual']) .hero-kicker strong {
    font-style: italic;
  }
  :global([data-style='manual']) .exact,
  :global([data-style='manual']) .nearest {
    border-radius: 0;
  }
  :global([data-style='manual']) .nearest {
    background: color-mix(in srgb, var(--surface2) 70%, var(--accent) 30%);
    color: var(--text);
    border: 1px solid var(--accent);
  }
  :global([data-style='manual']) .nearest .label,
  :global([data-style='manual']) .nearest .under {
    color: var(--muted);
  }
  :global([data-style='manual']) .nearest .under strong {
    color: var(--accent-text);
  }
  :global([data-style='manual']) .big {
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  /* Radium: the gauge is the hero */
  :global([data-style='gauge']) .hero {
    background:
      radial-gradient(ellipse at 82% 50%, color-mix(in srgb, var(--accent) 9%, transparent), transparent 55%),
      var(--surface);
    border-color: var(--line-strong);
    box-shadow: inset 0 1px 0 color-mix(in srgb, white 10%, transparent), var(--shadow);
  }
  :global([data-style='gauge']) .big {
    color: var(--accent-text);
    text-shadow: 0 0 18px color-mix(in srgb, var(--accent) 25%, transparent);
  }
  :global([data-style='gauge']) .nearest {
    background: color-mix(in srgb, var(--surface2) 80%, var(--accent) 20%);
    color: var(--text);
    border: 1px solid var(--accent);
  }
  :global([data-style='gauge']) .nearest .label,
  :global([data-style='gauge']) .nearest .under {
    color: var(--muted);
  }
  :global([data-style='gauge']) .nearest .under strong {
    color: var(--accent-text);
  }
  :global([data-style='gauge']) .look-pill {
    border-radius: 2px;
  }

  /* Rivet: a stencilled data plate */
  :global([data-style='rivet']) .hero {
    border-width: 2px;
    border-color: var(--line-strong);
    background-image: var(--panel-texture);
  }
  :global([data-style='rivet']) .hero-kicker strong {
    text-transform: uppercase;
    letter-spacing: 0.02em;
  }
  :global([data-style='rivet']) .exact {
    border: 2px solid var(--line-strong);
  }
  :global([data-style='rivet']) .nearest {
    border: 2px solid var(--text);
  }
  :global([data-style='rivet']) .big {
    text-transform: uppercase;
    letter-spacing: -0.01em;
  }
</style>
