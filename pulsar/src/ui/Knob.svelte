<script lang="ts">
  let {
    label,
    value,
    display,
    hint = '',
    reset = 0.5,
    onchange,
  }: { label: string; value: number; display: string; hint?: string; reset?: number; onchange: (v: number) => void } = $props();

  const SWEEP = 270;
  const START = 135;
  let dragging = $state(false);
  let startY = 0;
  let startX = 0;
  let startV = 0;
  let el: HTMLDivElement;

  const angle = $derived(START + SWEEP * value);
  const r = 34;
  const cx = 44;
  const cy = 44;

  function polar(a: number, rad = r) {
    const t = (a * Math.PI) / 180;
    return [cx + rad * Math.cos(t), cy + rad * Math.sin(t)];
  }
  function arc(a0: number, a1: number) {
    const [x0, y0] = polar(a0);
    const [x1, y1] = polar(a1);
    const large = a1 - a0 > 180 ? 1 : 0;
    return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
  }

  function down(e: PointerEvent) {
    dragging = true;
    startY = e.clientY;
    startX = e.clientX;
    startV = value;
    el.setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  function move(e: PointerEvent) {
    if (!dragging) return;
    const fine = e.shiftKey ? 0.25 : 1;
    const d = (startY - e.clientY + (e.clientX - startX) * 0.5) / 180;
    onchange(Math.max(0, Math.min(1, startV + d * fine)));
  }
  function up(e: PointerEvent) {
    dragging = false;
    try {
      el.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
  }
  function wheel(e: WheelEvent) {
    e.preventDefault();
    onchange(Math.max(0, Math.min(1, value - Math.sign(e.deltaY) * 0.03)));
  }
  function key(e: KeyboardEvent) {
    const step = e.shiftKey ? 0.1 : 0.03;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') onchange(Math.min(1, value + step));
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') onchange(Math.max(0, value - step));
    else if (e.key === 'Home') onchange(0);
    else if (e.key === 'End') onchange(1);
    else return;
    e.preventDefault();
  }
</script>

<div class="knob" class:dragging>
  <div
    class="dial"
    bind:this={el}
    role="slider"
    tabindex="0"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={Math.round(value * 100)}
    aria-valuetext={display}
    title={`${label} — drag up/down, scroll, or double-tap to reset${hint ? `. ${hint}` : ''}`}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}
    ondblclick={() => onchange(reset)}
    onwheel={wheel}
    onkeydown={key}
  >
    <svg viewBox="0 0 88 88" aria-hidden="true">
      <path d={arc(START, START + SWEEP)} class="track" />
      {#if value > 0.001}<path d={arc(START, angle)} class="fill" />{/if}
      <circle {cx} {cy} r="25" class="face" />
      {#each Array(11) as _, i (i)}
        {@const [x0, y0] = polar(START + (SWEEP * i) / 10, 41.5)}
        {@const [x1, y1] = polar(START + (SWEEP * i) / 10, 43.5)}
        <line x1={x0} y1={y0} x2={x1} y2={y1} class="tick" />
      {/each}
      {#each [polar(angle, 9)] as p0 (0)}
        {@const p1 = polar(angle, 21)}
        <line x1={p0[0]} y1={p0[1]} x2={p1[0]} y2={p1[1]} class="mark" />
      {/each}
    </svg>
  </div>
  <div class="label">{label}</div>
  <div class="value">{display}</div>
</div>

<style>
  .knob {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-width: 0;
    user-select: none;
  }
  .dial {
    width: var(--knob-size, 84px);
    height: var(--knob-size, 84px);
    touch-action: none;
    cursor: ns-resize;
    border-radius: 50%;
    outline: none;
  }
  .dial:focus-visible {
    box-shadow: 0 0 0 3px var(--glow);
  }
  svg {
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .track {
    fill: none;
    stroke: var(--knob-track);
    stroke-width: 6;
    stroke-linecap: round;
  }
  .fill {
    fill: none;
    stroke: var(--knob-ring);
    stroke-width: 6;
    stroke-linecap: round;
    filter: drop-shadow(0 0 5px var(--glow));
  }
  .face {
    fill: var(--knob-face);
    stroke: var(--line);
    stroke-width: 1;
    filter: drop-shadow(0 3px 4px rgba(0, 0, 0, 0.25));
  }
  .tick {
    stroke: var(--muted);
    stroke-width: 1.4;
    opacity: 0.6;
  }
  .mark {
    stroke: var(--knob-ring);
    stroke-width: 4;
    stroke-linecap: round;
  }
  :global([data-theme='modular']) .mark {
    stroke: #fff;
  }
  .label {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    letter-spacing: var(--display-tracking);
    text-transform: var(--display-case);
    font-size: 13px;
    color: var(--text);
    max-width: 100%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  @media (max-width: 560px) {
    .label {
      font-size: 11px;
      letter-spacing: 0.02em;
    }
  }
  .value {
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .dragging .value {
    color: var(--accent);
  }
</style>
