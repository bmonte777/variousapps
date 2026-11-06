<script lang="ts">
  interface Props {
    angle: number;
    label?: string;
    sub?: string;
    size?: number;
  }
  let { angle, label = 'SWEEP', sub = '', size = 220 }: Props = $props();

  const cx = 120;
  const cy = 120;
  const capped = $derived(Math.min(360, Math.max(0, angle)));
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const pt = (deg: number, r: number) => `${cx + Math.cos(rad(deg)) * r} ${cy + Math.sin(rad(deg)) * r}`;
  const arc = $derived.by(() => {
    if (capped >= 359.99) {
      return `M ${cx} ${cy - 88} A 88 88 0 1 1 ${cx - 0.01} ${cy - 88}`;
    }
    if (capped <= 0.1) return '';
    const large = capped > 180 ? 1 : 0;
    return `M ${pt(0, 88)} A 88 88 0 ${large} 1 ${pt(capped, 88)}`;
  });
  const ticks = Array.from({ length: 73 }, (_, i) => i * 5);
</script>

<div class="gauge" style:--gauge-size={`${size}px`}>
  <svg viewBox="0 0 240 240" role="img" aria-label={`${label}: ${angle.toFixed(1)} degrees`}>
    <circle class="g-bezel" cx="120" cy="120" r="111" />
    <circle class="g-face" cx="120" cy="120" r="103" />
    {#each ticks as t}
      {@const major = t % 30 === 0}
      <line
        class:major
        class="g-tick"
        x1={cx + Math.cos(rad(t)) * (major ? 72 : 77)}
        y1={cy + Math.sin(rad(t)) * (major ? 72 : 77)}
        x2={cx + Math.cos(rad(t)) * 84}
        y2={cy + Math.sin(rad(t)) * 84}
      />
    {/each}
    {#each [0, 90, 180, 270] as t}
      <text class="g-num" x={cx + Math.cos(rad(t)) * 60} y={cy + Math.sin(rad(t)) * 60 + 3.5} text-anchor="middle">{t}</text>
    {/each}
    {#if arc}
      <path class="g-arc" d={arc} />
    {/if}
    <line
      class="g-needle"
      x1={cx}
      y1={cy}
      x2={cx + Math.cos(rad(capped)) * 86}
      y2={cy + Math.sin(rad(capped)) * 86}
    />
    <circle class="g-hub" cx={cx} cy={cy} r="4" />
    <text class="g-value" x={cx} y={cy - 4} text-anchor="middle">{Math.round(angle)}°</text>
    <text class="g-label" x={cx} y={cy + 20} text-anchor="middle">{label}</text>
    {#if sub}<text class="g-sub" x={cx} y={cy + 38} text-anchor="middle">{sub}</text>{/if}
  </svg>
</div>

<style>
  .gauge {
    width: var(--gauge-size);
    max-width: 100%;
    aspect-ratio: 1;
    flex-shrink: 0;
  }
  svg {
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .g-bezel {
    fill: none;
    stroke: var(--line-strong);
    stroke-width: 1.2;
    opacity: 0.75;
  }
  .g-face {
    fill: color-mix(in srgb, var(--surface2) 70%, transparent);
    stroke: var(--line);
    stroke-width: 0.8;
  }
  .g-tick {
    stroke: var(--line-strong);
    stroke-width: 0.7;
    opacity: 0.55;
  }
  .g-tick.major {
    stroke-width: 1.6;
    opacity: 0.95;
  }
  .g-num {
    fill: var(--muted);
    font-family: var(--font-num);
    font-size: 8px;
    letter-spacing: 0.04em;
  }
  .g-arc {
    fill: none;
    stroke: var(--arc);
    stroke-width: 9;
    stroke-linecap: butt;
    filter: drop-shadow(0 0 4px color-mix(in srgb, var(--arc) 55%, transparent));
  }
  .g-needle {
    stroke: var(--text);
    stroke-width: 2.2;
    stroke-linecap: round;
  }
  .g-hub {
    fill: var(--accent);
    stroke: var(--surface);
    stroke-width: 1.2;
  }
  .g-value {
    fill: var(--text);
    font-family: var(--font-display);
    font-size: 23px;
    font-weight: var(--display-weight);
    letter-spacing: -0.02em;
  }
  .g-label {
    fill: var(--muted);
    font-family: var(--font-ui);
    font-size: 6.6px;
    font-weight: 700;
    letter-spacing: 0.16em;
  }
  .g-sub {
    fill: var(--accent-text);
    font-family: var(--font-num);
    font-size: 6.2px;
  }
</style>
