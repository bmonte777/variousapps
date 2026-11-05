<script lang="ts">
  import type { Analysis } from '../lib/types.ts';
  import { scoreColor } from '../lib/themes.ts';
  import { live } from '../lib/store.svelte.ts';
  import { fmtWeekday } from '../lib/format.ts';

  let { analysis, selected, onselect }: { analysis: Analysis; selected: number; onselect: (i: number) => void } = $props();

  const W = 13;
  const H = 112;
  const AX = 24;
  const ramp = $derived(live.palette?.ramp ?? ['#3B3358', '#6C4FA3', '#C94F8A', '#FF5A3C', '#FFC15E']);
  const hours = $derived(analysis.hours);
  let box: HTMLDivElement | undefined = $state();

  $effect(() => {
    // keep the chosen hour visible when it changes from elsewhere (map slider, tapping a window)
    const i = selected;
    if (box) {
      const x = i * W;
      if (x < box.scrollLeft + 20 || x > box.scrollLeft + box.clientWidth - 40) box.scrollTo({ left: Math.max(0, x - box.clientWidth / 2), behavior: 'smooth' });
    }
  });
</script>

<div class="scroller" bind:this={box}>
  <svg width={hours.length * W} height={H + AX} role="img" aria-label="Hourly sprite chance for the coming hours">
    {#each hours as h, i (h.t)}
      <rect x={i * W} y="0" width={W} height={H} fill="var(--text)" opacity={0.02 + 0.07 * h.dark} />
      <rect
        x={i * W + 2}
        y={H - (h.overall / 100) * (H - 6)}
        width={W - 4}
        height={Math.max(1.5, (h.overall / 100) * (H - 6))}
        rx="2"
        fill={scoreColor(h.overall, ramp)}
      />
      {#if h.potential > 0}
        <rect x={i * W + 1} y={H - (h.potential / 100) * (H - 6) - 1} width={W - 2} height="2" rx="1" fill="var(--text)" opacity="0.7" />
      {/if}
      {@const d = new Date(h.t * 1000)}
      {#if d.getHours() === 0}
        <line x1={i * W} x2={i * W} y1="0" y2={H + 6} stroke="var(--line)" />
        <text x={i * W + 3} y={H + 20} class="axis">{fmtWeekday(h.t)}</text>
      {:else if d.getHours() % 6 === 0}
        <text x={i * W + W / 2} y={H + 17} text-anchor="middle" class="axis">{String(d.getHours()).padStart(2, '0')}</text>
      {/if}
    {/each}
    {#if hours[selected]}
      <rect x={selected * W} y="0" width={W} height={H} fill="none" stroke="var(--accent)" stroke-width="2" rx="3" />
    {/if}
    {#each hours as h, i (h.t)}
      <rect x={i * W} y="0" width={W} height={H + AX} fill="transparent" role="button" tabindex="-1" aria-label={`Hour ${i}`} onclick={() => onselect(i)} onkeydown={() => {}} />
    {/each}
  </svg>
</div>

<style>
  .scroller {
    overflow-x: auto;
    margin: 0 -4px;
    padding-bottom: 2px;
    -webkit-overflow-scrolling: touch;
  }
  svg {
    display: block;
  }
  .axis {
    font-size: 10px;
    fill: var(--muted);
    font-family: var(--font-num);
  }
</style>
