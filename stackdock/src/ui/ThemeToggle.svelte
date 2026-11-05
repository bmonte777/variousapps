<script lang="ts">
  import { store } from '../lib/settings.svelte.ts';
  import type { Theme } from '../lib/types.ts';
  import Glyph from './Glyph.svelte';

  let { compact = false }: { compact?: boolean } = $props();

  const options: { id: Theme; label: string; glyph: string }[] = [
    { id: 'day', label: 'Day', glyph: 'sun' },
    { id: 'night', label: 'Night', glyph: 'moon' },
    { id: 'auto', label: 'Auto', glyph: 'auto' },
  ];

  const current = $derived(store.s.theme);
  const nextTheme = $derived<Theme>(current === 'night' ? 'day' : 'night');
</script>

{#if compact}
  <button
    class="icon-btn"
    title={current === 'night' ? 'Switch to Day mode' : 'Switch to Night mode'}
    onclick={() => store.setTheme(nextTheme)}
  >
    <Glyph name={current === 'day' ? 'sun' : current === 'night' ? 'moon' : 'auto'} size={18} />
  </button>
{:else}
  <div class="seg tight" role="group" aria-label="Display mode">
    {#each options as o}
      <button class:on={current === o.id} onclick={() => store.setTheme(o.id)} title="{o.label} mode">
        <Glyph name={o.glyph} size={15} />{o.label}
      </button>
    {/each}
  </div>
{/if}

<style>
  .seg.tight button {
    padding: 0 10px;
    gap: 5px;
  }
</style>
