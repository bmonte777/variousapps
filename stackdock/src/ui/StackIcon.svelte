<script lang="ts">
  import { STACK_COLORS } from '../lib/types.ts';
  import type { Entry, Stack } from '../lib/types.ts';
  import FileIcon from './FileIcon.svelte';
  import Glyph from './Glyph.svelte';

  let {
    stack,
    size = 56,
    preview = [],
  }: { stack: Pick<Stack, 'color' | 'glyph' | 'style'>; size?: number; preview?: Entry[] } = $props();

  const color = $derived(stack.color || STACK_COLORS[0]);
  const items = $derived(preview.slice(0, 3));
  const pile = $derived(stack.style === 'pile' && items.length > 0);
  const rots = $derived(items.length === 1 ? [0] : items.length === 2 ? [-7, 7] : [-10, 0, 10]);
</script>

<span class="si" style:width="{size}px" style:height="{size}px" style:--c={color}>
  <span class="tile">
    {#if pile}
      {#each items as e, i (e.path)}
        <span
          class="card"
          style:transform="translateX({rots[i] * size * 0.006}px) rotate({rots[i]}deg)"
          style:z-index={10 - i}
        >
          <FileIcon entry={e} size={size * 0.6} thumb={true} />
        </span>
      {/each}
    {:else}
      <span class="g"><Glyph name={stack.glyph} size={size * 0.52} /></span>
    {/if}
  </span>
</span>

<style>
  .si {
    display: inline-block;
    position: relative;
  }
  .tile {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    border-radius: 24%;
    background:
      linear-gradient(180deg, rgba(255, 255, 255, 0.34), rgba(255, 255, 255, 0) 55%),
      linear-gradient(160deg, color-mix(in srgb, var(--c) 92%, #fff 8%), color-mix(in srgb, var(--c) 78%, #000 22%));
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.5),
      inset 0 -1px 0 rgba(0, 0, 0, 0.25),
      0 4px 10px rgba(0, 0, 0, 0.32);
  }
  .g {
    color: #fff;
    filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.3));
  }
  .card {
    position: absolute;
    display: grid;
    place-items: center;
    padding: 6%;
    border-radius: 14%;
    background: rgba(255, 255, 255, 0.92);
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
    transform-origin: 50% 90%;
    top: 14%;
  }
</style>
