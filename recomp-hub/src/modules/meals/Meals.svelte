<script lang="ts">
  // The Meals module: the week from the generator (first), the recipe library (TheMealDB recipes
  // made to fit the food rules, in English and Portuguese, plus the 19 Plan v7 recipes), favourites
  // and ratings, your own recipes (typed or from a link), Discover (Spoonacular) and the week's
  // shopping list — all on this device.
  import { ui } from './lib/ui.svelte';
  import Credits from './ui/views/Credits.svelte';
  import Discover from './ui/views/Discover.svelte';
  import Edit from './ui/views/Edit.svelte';
  import Link from './ui/views/Link.svelte';
  import Mine from './ui/views/Mine.svelte';
  import Library from './ui/views/Library.svelte';
  import RecipeView from './ui/views/RecipeView.svelte';
  import Shop from './ui/views/Shop.svelte';
  import Swap from './ui/views/Swap.svelte';
  import Week from './ui/views/Week.svelte';
</script>

<div class="meals" style="--mod:var(--m-meals)">
  {#key ui.view + (ui.id || '')}
    {#if ui.view === 'recipe' && ui.id}<RecipeView id={ui.id} />
    {:else if ui.view === 'credits'}<Credits />
    {:else if ui.view === 'week'}<Week />
    {:else if ui.view === 'shop'}<Shop />
    {:else if ui.view === 'swap' && ui.id}<Swap slotKey={ui.id} />
    {:else if ui.view === 'mine'}<Mine />
    {:else if ui.view === 'discover'}<Discover />
    {:else if ui.view === 'edit'}<Edit />
    {:else if ui.view === 'link'}<Link />
    {:else}<Library scope={ui.view === 'plan' ? 'plan' : ui.view === 'favs' ? 'favs' : 'library'} />
    {/if}
  {/key}
</div>
