<script lang="ts">
  // The Meals module: the recipe library (TheMealDB recipes made to fit the food rules, in English
  // and Portuguese, plus the 19 Plan v7 recipes), favourites and ratings on this device.
  import { ui } from './lib/ui.svelte';
  import Credits from './ui/views/Credits.svelte';
  import Library from './ui/views/Library.svelte';
  import RecipeView from './ui/views/RecipeView.svelte';
</script>

<div class="meals" style="--mod:var(--m-meals)">
  {#key ui.view + (ui.id || '')}
    {#if ui.view === 'recipe' && ui.id}<RecipeView id={ui.id} />
    {:else if ui.view === 'credits'}<Credits />
    {:else}<Library scope={ui.view === 'plan' ? 'plan' : ui.view === 'favs' ? 'favs' : 'library'} />
    {/if}
  {/key}
</div>
