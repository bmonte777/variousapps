<script lang="ts">
  let {
    count = 0,
    goal = 8,
    size = 18,
  }: {
    count?: number;
    goal?: number;
    size?: number;
  } = $props();

  const shown = $derived(Math.max(goal, Math.min(12, count)));
</script>

<div class="glasses" aria-label={`${count} of ${goal} glasses`}>
  {#each Array(shown) as _, i}
    <span class="glass" class:full={i < count} class:over={i >= goal && i < count} style={`--glass-size:${size}px`}>
      <svg viewBox="0 0 16 22" width={size} height={Math.round(size * 1.3)} aria-hidden="true">
        <path d="M2.4 1.8h11.2l-1 16.1a2 2 0 0 1-2 1.9H5.4a2 2 0 0 1-2-1.9L2.4 1.8Z" />
        <path d="M3.3 7.2c2-1.6 3.2 1 5 .1 1.7-.8 2.8 1.1 4.6 0" />
        {#if i < count}
          <path class="water-fill" d="M3.2 9.5h9.6l-.5 8.2a1 1 0 0 1-1 .9H4.7a1 1 0 0 1-1-.9l-.5-8.2Z" />
        {/if}
      </svg>
    </span>
  {/each}
</div>

<style>
  .glasses {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 3px;
  }
  .glass {
    display: inline-flex;
    color: var(--line-strong);
    opacity: 0.6;
  }
  .glass.full {
    color: var(--water);
    opacity: 1;
  }
  .glass.over {
    color: var(--accent-2);
    opacity: 0.85;
  }
  .glass svg path {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.15;
    stroke-linecap: round;
  }
  .glass svg .water-fill {
    fill: currentColor;
    fill-opacity: 0.18;
    stroke: none;
  }
</style>
