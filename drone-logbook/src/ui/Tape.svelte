<script lang="ts">
  // Glass-cockpit tape: a vertical scale that scrolls under a fixed readout box.
  let { value, unit, label, step = 10, span = 60, side = 'left' }: { value: number; unit: string; label: string; step?: number; span?: number; side?: 'left' | 'right' } = $props();

  const H = 168;
  const ticks = $derived.by(() => {
    const out: { y: number; v: number; major: boolean }[] = [];
    const minor = step / 2;
    const start = Math.floor((value - span) / minor) * minor;
    for (let v = start; v <= value + span; v += minor) {
      const y = H / 2 - ((v - value) / span) * (H / 2);
      if (y < -10 || y > H + 10) continue;
      out.push({ y, v: Math.round(v * 10) / 10, major: Math.abs(v / step - Math.round(v / step)) < 1e-6 });
    }
    return out;
  });
</script>

<div class="tape {side}">
  <div class="lbl">{label}</div>
  <svg viewBox="0 0 92 {H}" width="92" height={H} aria-hidden="true">
    <rect x="0" y="0" width="92" height={H} class="bgr" />
    {#each ticks as t (t.v)}
      <line x1={side === 'left' ? 66 : 0} x2={side === 'left' ? (t.major ? 92 : 82) : t.major ? 26 : 10} y1={t.y} y2={t.y} class="tk" />
      {#if t.major}
        <text x={side === 'left' ? 60 : 32} y={t.y + 4} text-anchor={side === 'left' ? 'end' : 'start'} class="tv">{Math.round(t.v)}</text>
      {/if}
    {/each}
  </svg>
  <div class="box num"><b>{Math.round(value)}</b><small>{unit}</small></div>
</div>

<style>
  .tape {
    position: relative;
    width: 92px;
    flex-shrink: 0;
  }
  .lbl {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--accent2);
    text-align: center;
    margin-bottom: 4px;
  }
  svg {
    display: block;
    border: 1px solid var(--line-strong);
    border-radius: 3px;
  }
  .bgr {
    fill: var(--bg);
  }
  .tk {
    stroke: var(--muted);
    stroke-width: 1.2;
  }
  .tv {
    fill: var(--text);
    font-family: var(--font-num);
    font-size: 12px;
  }
  .box {
    position: absolute;
    left: 6px;
    right: 6px;
    top: calc(18px + 84px - 17px);
    height: 34px;
    border: 2px solid var(--accent);
    background: var(--bg);
    color: var(--accent-text);
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 3px;
    padding-top: 4px;
    border-radius: 2px;
  }
  .box b {
    font-size: 20px;
  }
  .box small {
    font-size: 10px;
    color: var(--muted);
  }
</style>
