<script lang="ts">
  // Your 1–5 rating (tap the same star again to clear it), or a small read-only row.
  import { L } from '../../../lib/tr.svelte';
  let { value = 0, onrate, small = false }: { value?: number; onrate?: (n: number) => void; small?: boolean } = $props();
</script>

{#if onrate}
  <div class="stars" role="radiogroup" aria-label={L('Your rating')}>
    {#each [1, 2, 3, 4, 5] as n (n)}
      <button type="button" role="radio" aria-checked={value === n} aria-label={n === 1 ? L('1 star') : L('{0} stars', n)} class:on={n <= value} onclick={() => onrate(n)}>★</button>
    {/each}
  </div>
{:else if value}
  <span class="stars ro" class:small aria-label={value === 1 ? L('1 star') : L('{0} stars', value)}>{'★'.repeat(value)}<span class="off">{'★'.repeat(5 - value)}</span></span>
{/if}
