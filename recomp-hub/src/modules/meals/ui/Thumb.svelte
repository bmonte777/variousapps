<script lang="ts">
  // A recipe's photo (TheMealDB, at most 25 KB), or the module colour with the plan code / initial.
  import { imgUrl } from '../lib/data';
  import type { LibRecipe } from '../lib/types';
  let { recipe, cls = 'thumb', label = '' }: { recipe: LibRecipe; cls?: string; label?: string } = $props();
  let failed = $state(false);
  const url = $derived(imgUrl(recipe));
</script>

<span class={cls} aria-hidden="true">
  {#if url && !failed}<img src={url} alt="" loading="lazy" decoding="async" onerror={() => (failed = true)} />
  {:else}<span class="ph">{label || recipe.plan?.code || recipe.name.en.slice(0, 1)}</span>{/if}
</span>
