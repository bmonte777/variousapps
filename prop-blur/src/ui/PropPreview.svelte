<script lang="ts">
  import { formatDegrees } from '../lib/calc';
  import { store } from '../lib/store.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  let paused = $state(false);
  let target = $state<'nearest' | 'exact'>('nearest');
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const angle = $derived(target === 'exact' ? store.targetAngle : store.actualAngle);
  const shutterLabel = $derived(target === 'exact' ? `${formatDegrees(angle)} target` : store.nearest.label);
  const kind = $derived(store.aircraft.category === 'helicopter' ? 'rotor' : store.aircraft.category === 'turboprop' ? 'turboprop' : 'prop');

  const blades = [
    // A broad, twisted warbird paddle. Drawn as one original path and repeated.
    'M0 -14 C 17 -32 30 -82 18 -136 C 13 -156 -13 -156 -18 -136 C -30 -82 -17 -32 0 -14 Z',
    // A slender helicopter blade.
    'M0 -12 C 10 -20 17 -74 12 -140 C 9 -158 -9 -158 -12 -140 C -17 -74 -10 -20 0 -12 Z',
    // A scimitar turboprop blade.
    'M0 -13 C 23 -28 39 -84 21 -140 C 14 -156 -4 -154 -12 -136 C -33 -86 -20 -31 0 -13 Z',
  ];
  const shapes = { prop: blades[0], rotor: blades[1], turboprop: blades[2] };
  const bladePath = $derived(shapes[kind]);
  const n = $derived(Math.max(1, Math.round(store.state.blades)));
  const step = $derived(360 / n);
  const ghosts = $derived(Math.min(20, Math.max(0, Math.ceil(angle / 7))));

  const cx = 320;
  const cy = 208;
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const point = (deg: number, r: number) => `${cx + Math.cos(rad(deg)) * r} ${cy + Math.sin(rad(deg)) * r}`;

  function sector(deg: number, r1: number, r2: number) {
    if (deg <= 0.15) return '';
    if (deg >= 359.5) {
      return `M ${cx} ${cy - r2} A ${r2} ${r2} 0 1 1 ${cx - 0.01} ${cy - r2} L ${cx - 0.01} ${cy - r1} A ${r1} ${r1} 0 1 0 ${cx} ${cy - r1} Z`;
    }
    const large = deg > 180 ? 1 : 0;
    return `M ${point(-deg, r2)} A ${r2} ${r2} 0 ${large} 1 ${point(0, r2)} L ${point(0, r1)} A ${r1} ${r1} 0 ${large} 0 ${point(-deg, r1)} Z`;
  }

  const progress = $derived(Math.min(1, angle / 360));
</script>

<section class="preview panel" aria-label="Animated propeller blur preview">
  <div class="preview-head">
    <div>
      <span class="label">Motion preview</span>
      <h2>{store.aircraft.short} <span class="muted">Â· {n} {kind === 'rotor' ? 'blades' : 'blades'}</span></h2>
    </div>
    <div class="preview-controls">
      <div class="seg small" role="group" aria-label="Preview shutter">
        <button class:on={target === 'nearest'} onclick={() => (target = 'nearest')}>Nearest</button>
        <button class:on={target === 'exact'} onclick={() => (target = 'exact')}>Target</button>
      </div>
      <button
        class="icon-btn play"
        aria-label={paused ? 'Play preview' : 'Pause preview'}
        onclick={() => (paused = !paused)}
      >
        <Icon name={paused ? 'play' : 'pause'} size={20} />
      </button>
    </div>
  </div>

  <div class="viewport" class:shot={ui.shot}>
    <svg viewBox="0 0 640 416" role="img" aria-label={`Propeller with a ${angle.toFixed(0)} degree blur arc`}>
      <defs>
        <radialGradient id="vignette" cx="50%" cy="42%" r="65%">
          <stop offset="0%" stop-color="var(--surface)" stop-opacity="0" />
          <stop offset="100%" stop-color="var(--bg)" stop-opacity="0.55" />
        </radialGradient>
        <linearGradient id="bladeShade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--blade-alt)" />
          <stop offset="55%" stop-color="var(--blade)" />
          <stop offset="100%" stop-color="var(--blade-alt)" />
        </linearGradient>
      </defs>

      <rect x="0" y="0" width="640" height="416" fill="var(--surface2)" opacity="0.35" />
      <rect x="0" y="0" width="640" height="416" fill="url(#vignette)" />

      <!-- viewfinder furniture -->
      <g class="vf" stroke="var(--line-strong)" fill="none">
        <path d="M26 52V30h26M588 52V30h-26M26 366v22h26M588 366v22h-26" stroke-width="2" />
        <path d="M320 34v14M320 370v14M32 208h18M590 208h18" stroke-width="1" opacity="0.7" />
        <circle cx="320" cy="208" r="3.2" fill="var(--accent)" stroke="none" />
      </g>
      <g class="vf-labels" fill="var(--muted)">
        <text x="34" y="24">AF-C</text>
        <text x="546" y="24">A7R V</text>
        <text x="34" y="400">ISO 100</text>
        <text x="520" y="400">f/{store.state.aperture}</text>
        <text x="320" y="24" text-anchor="middle">{shutterLabel}</text>
      </g>

      <!-- blur sectors, one per blade -->
      <g class="arcs">
        {#each Array(n) as _, i}
          <g transform={`rotate(${i * step} ${cx} ${cy})`}>
            {#if angle >= 359.5}
              <circle cx={cx} cy={cy} r="118" fill="none" stroke="var(--arc-soft)" stroke-width="94" />
              <circle cx={cx} cy={cy} r="164" fill="none" stroke="var(--arc)" stroke-width="1.6" opacity="0.7" />
            {:else}
              <path d={sector(angle, 62, 160)} fill="var(--arc-soft)" />
              <path d={sector(angle, 62, 160)} fill="none" stroke="var(--arc)" stroke-width="1.1" opacity="0.55" />
            {/if}
          </g>
        {/each}
      </g>

      <!-- ghost blades -->
      <g class:stopped={paused || reduced || ui.shot} class="rotor">
        <g transform={`rotate(18 ${cx} ${cy})`}>
          {#each Array(n) as _, b}
            {#each Array(ghosts) as _, g}
              {@const off = -angle * (g / Math.max(1, ghosts))}
              <g transform={`rotate(${off} ${cx} ${cy})`} opacity={0.28 * (1 - g / (ghosts + 1))}>
                <g transform={`rotate(${b * step} ${cx} ${cy})`}>
                  <path d={bladePath} transform={`translate(${cx} ${cy})`} fill="var(--arc)" />
                </g>
              </g>
            {/each}
          {/each}

          {#each Array(n) as _, b}
            <g transform={`rotate(${b * step} ${cx} ${cy})`}>
              <path d={bladePath} transform={`translate(${cx} ${cy})`} fill="url(#bladeShade)" stroke="var(--line-strong)" stroke-width="0.6" />
            </g>
          {/each}
        </g>
      </g>

      <!-- hub and spinner -->
      <circle cx={cx} cy={cy} r={kind === 'rotor' ? 17 : 21} fill="var(--hub)" stroke="var(--line-strong)" stroke-width="1.4" />
      <circle cx={cx} cy={cy} r={kind === 'rotor' ? 8 : 10} fill="var(--surface)" stroke="var(--arc)" stroke-width="2" />
      <circle cx={cx} cy={cy} r="2.4" fill="var(--accent)" />

      <!-- arc scale at the bottom -->
      <g class="scale">
        <line x1="190" y1="388" x2="450" y2="388" stroke="var(--line-strong)" stroke-width="1" />
        {#each [0, 0.25, 0.5, 0.75, 1] as t}
          <line x1={190 + t * 260} y1="384" x2={190 + t * 260} y2="392" stroke="var(--line-strong)" stroke-width="1" />
        {/each}
        <line x1={190 + progress * 260} y1="380" x2={190 + progress * 260} y2="396" stroke="var(--accent)" stroke-width="3" />
        <text x="190" y="382" text-anchor="middle">0</text>
        <text x="450" y="382" text-anchor="middle">360Â°</text>
        <text x="320" y="406" text-anchor="middle" class="scale-label">{formatDegrees(angle)} sweep at {shutterLabel}</text>
      </g>
    </svg>
  </div>

  <div class="preview-foot">
    <span><span class="label">Prop</span> <strong class="num">{Math.round(store.rpm).toLocaleString('en-GB')} rpm</strong></span>
    <span><span class="label">Full disc</span> <strong class="num">{formatDegrees(store.gap)}</strong></span>
    <span class="hint">Illustrative rotation, slowed for the screen.</span>
  </div>
</section>

<style>
  .preview {
    padding: 16px;
    overflow: hidden;
  }
  .preview-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 10px;
  }
  .preview-head h2 {
    margin-top: 3px;
    font-size: 18px;
  }
  .preview-controls {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .seg.small button {
    min-height: 36px;
    padding: 0 10px;
    font-size: 12px;
  }
  .play {
    border: 1px solid var(--line);
    background: var(--surface2);
  }
  .viewport {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
    background: var(--surface2);
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
  }
  .vf-labels text {
    font-family: var(--font-num);
    font-size: 9px;
    letter-spacing: 0.1em;
  }
  .scale text {
    fill: var(--muted);
    font-family: var(--font-num);
    font-size: 9px;
  }
  .scale .scale-label {
    fill: var(--text);
    font-size: 10px;
    letter-spacing: 0.03em;
  }
  .rotor {
    transform-origin: 320px 208px;
    transform-box: view-box;
    animation: rotor-spin 16s linear infinite;
  }
  .rotor.stopped {
    animation-play-state: paused;
  }
  @keyframes rotor-spin {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .rotor {
      animation: none;
    }
  }
  .preview-foot {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    align-items: baseline;
    margin-top: 10px;
    font-size: 12.5px;
  }
  .preview-foot strong {
    font-weight: 600;
  }
  .preview-foot .hint {
    margin-left: auto;
    color: var(--muted);
    font-size: 11.5px;
  }
  @media (max-width: 560px) {
    .preview {
      padding: 12px;
    }
    .preview-head h2 {
      font-size: 15px;
    }
    .preview-foot .hint {
      margin-left: 0;
      flex-basis: 100%;
    }
  }

  :global([data-style='poster']) .viewport {
    border: 2px solid var(--text);
    border-radius: 0;
  }
  :global([data-style='manual']) .viewport {
    border: 1px solid var(--line-strong);
    border-radius: 0;
  }
  :global([data-style='gauge']) .viewport {
    border-color: var(--line-strong);
    box-shadow: inset 0 0 30px rgba(0, 0, 0, 0.25);
  }
  :global([data-style='rivet']) .viewport {
    border: 2px solid var(--line-strong);
    border-radius: 2px;
  }
</style>
