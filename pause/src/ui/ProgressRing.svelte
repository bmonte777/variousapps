<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    progress = 0,
    size = 132,
    stroke = 4,
    color = 'var(--accent)',
    track = 'var(--line)',
    children,
    dashed = false,
  }: {
    progress?: number;
    size?: number;
    stroke?: number;
    color?: string;
    track?: string;
    children?: Snippet;
    dashed?: boolean;
  } = $props();

  const radius = $derived((size - stroke) / 2);
  const circumference = $derived(2 * Math.PI * radius);
  const clamped = $derived(Math.max(0, Math.min(1, progress)));
  const offset = $derived(circumference * (1 - clamped));
</script>

<div class="progress-ring" style={`--ring-size:${size}px`}>
  <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
    <circle
      cx={size / 2}
      cy={size / 2}
      r={radius}
      fill="none"
      stroke={track}
      stroke-width={stroke}
      stroke-linecap="round"
      stroke-dasharray={dashed ? '1 7' : undefined}
    />
    <circle
      cx={size / 2}
      cy={size / 2}
      r={radius}
      fill="none"
      stroke={color}
      stroke-width={stroke}
      stroke-linecap="round"
      stroke-dasharray={circumference}
      stroke-dashoffset={offset}
      transform={`rotate(-90 ${size / 2} ${size / 2})`}
      class="ring-progress"
    />
  </svg>
  <div class="ring-content">
    {@render children?.()}
  </div>
</div>

<style>
  .progress-ring {
    position: relative;
    width: var(--ring-size);
    height: var(--ring-size);
    flex: 0 0 auto;
  }
  svg {
    display: block;
    overflow: visible;
  }
  .ring-progress {
    transition: stroke-dashoffset 800ms linear;
  }
  .ring-content {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
  }
  @media (prefers-reduced-motion: reduce) {
    .ring-progress {
      transition: none;
    }
  }
</style>
