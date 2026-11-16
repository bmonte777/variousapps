<script lang="ts">
  // One recipe in a list: photo, name, time, kcal and protein per serving, plan code or swaps,
  // favourite and your rating.
  import { settings } from '../../../lib/settings.svelte';
  import { L } from '../../../lib/tr.svelte';
  import { cuisineName, sourceName } from '../lib/library';
  import { meals } from '../lib/store.svelte';
  import type { LibRecipe } from '../lib/types';
  import { ui } from '../lib/ui.svelte';
  import Stars from './Stars.svelte';
  import Thumb from './Thumb.svelte';
  let { recipe: r }: { recipe: LibRecipe } = $props();
  const lang = $derived(settings.lang);
</script>

<button class="rcard" type="button" onclick={() => ui.open(r.id)}>
  <Thumb recipe={r} />
  <span class="txt">
    <span class="nm">{r.name[lang]}{#if meals.isFav(r.id)}<span class="fav-dot" aria-label={L('favourite')}>★</span>{/if}</span>
    <span class="mt num">{L('{0} min', r.time)} · {L('{0} kcal', r.m.kcal)} · {L('{0} g protein', r.m.p)}</span>
    <span class="badges">
      {#if r.plan}<span class="tag plan">{L('Plan v7')} · {r.plan.code}</span>{:else}<span class="tag">{cuisineName(r.cuisine, lang)}</span>{/if}
      {#if r.src === 'own' || r.src === 'spoon'}<span class="tag src">{sourceName(r.src, lang)}</span>{/if}
      {#if r.swaps.length}<span class="tag swap">{r.swaps.length === 1 ? L('1 swap') : L('{0} swaps', r.swaps.length)}</span>{/if}
      <Stars value={meals.rating(r.id)} small />
    </span>
  </span>
</button>
