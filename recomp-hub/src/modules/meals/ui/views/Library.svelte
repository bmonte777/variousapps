<script lang="ts">
  // The library (or the Plan v7 recipes, or your favourites): search in English or Portuguese, the
  // protein chips with counts, filters (time, kcal and protein per serving, cuisine, meal, the food
  // rules' swaps), sort, and the recipes as cards.
  import { settings } from '../../../../lib/settings.svelte';
  import { L } from '../../../../lib/tr.svelte';
  import Icon from '../../../../ui/Icon.svelte';
  import { LIB } from '../../lib/data';
  import { counts, cuisineName, cuisines, KCAL_STEPS, mealName, PROT_STEPS, PROTEIN_KEYS, proteinName, ruleName, SORTS, TIME_STEPS, visible, type Filters, type Sort } from '../../lib/library';
  import { meals } from '../../lib/store.svelte';
  import type { MealSlot, Protein, Rule } from '../../lib/types';
  import { ui } from '../../lib/ui.svelte';
  import PageHead from '../PageHead.svelte';
  import RecipeCard from '../RecipeCard.svelte';

  let { scope }: { scope: 'library' | 'plan' | 'favs' } = $props();
  const lang = $derived(settings.lang);
  const q = $derived({ scope, query: ui.query, filters: ui.filters, sort: meals.p.sort, lang, favs: meals.p.favs, ratings: meals.p.ratings });
  const rows = $derived(visible(LIB, q));
  const protCounts = $derived(counts(LIB, q, 'protein', ['all', ...PROTEIN_KEYS] as Filters['protein'][]));
  const total = $derived(scope === 'plan' ? LIB.recipes.filter((r) => r.src === 'v7').length : scope === 'favs' ? meals.p.favs.length : LIB.recipes.length);
  const title = $derived(scope === 'plan' ? L('Plan v7 recipes') : scope === 'favs' ? L('Favourites') : L('Recipe library'));
  const SWAPS: [Filters['swap'], string][] = [
    ['all', 'Any'],
    ['swapped', 'Changed by the rules'],
    ['none', 'Fits as written'],
    ['dairy', 'Dairy swapped'],
    ['white-carbs', 'White rice or pasta swapped'],
    ['potato', 'Fried potatoes swapped'],
    ['protein', 'Meat swapped'],
  ];
  const SOURCES: [Filters['src'], string][] = [
    ['all', 'Any'],
    ['v7', 'Plan v7'],
    ['mealdb', 'TheMealDB'],
    ['spoon', 'Saved from Discover'],
    ['own', 'Your recipes'],
  ];
  const MEAL_KEYS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
  function set<K extends keyof Filters>(k: K, v: Filters[K]) {
    ui.filters = { ...ui.filters, [k]: v };
  }
  const numVal = (e: Event) => Number((e.currentTarget as HTMLSelectElement).value);
  const strVal = (e: Event) => (e.currentTarget as HTMLSelectElement).value;
</script>

<div class="page meals-list">
  <PageHead {title} sub={rows.length === total ? (total === 1 ? L('1 recipe') : L('{0} recipes', total)) : L('{0} of {1} recipes', rows.length, total)} />

  <div class="tools">
    <label class="search"><Icon name="search" size={18} />
      <input type="search" placeholder={L('Search recipes, ingredients, cuisines…')} autocomplete="off" bind:value={ui.query} />
    </label>
    <div class="mchips" role="tablist" aria-label={L('Protein')}>
      {#each ['all', ...PROTEIN_KEYS] as p (p)}
        <button class="chip" role="tab" type="button" aria-selected={ui.filters.protein === p} onclick={() => set('protein', p as Protein | 'all')}>
          {p === 'all' ? L('All') : proteinName(p as Protein, lang)}<span class="n">{protCounts.get(p as Filters['protein']) ?? 0}</span>
        </button>
      {/each}
    </div>
    <div class="row wrap tools-row">
      <button class="btn small" type="button" aria-expanded={ui.showFilters} onclick={() => (ui.showFilters = !ui.showFilters)}>
        <Icon name="targets" size={18} /> {ui.filtered ? L('Filters ({0})', ui.filtered) : L('Filters')}
      </button>
      <label class="sortrow"><span>{L('Sort')}</span>
        <select value={meals.p.sort} onchange={(e) => meals.setSort(strVal(e) as Sort)}>
          {#each SORTS as [k, l] (k)}<option value={k}>{L(l)}</option>{/each}
        </select>
      </label>
    </div>
    {#if ui.showFilters}
      <div class="card filters">
        <label><span class="label">{L('Cooking time')}</span>
          <select value={ui.filters.time} onchange={(e) => set('time', numVal(e))}>
            {#each TIME_STEPS as v (v)}<option value={v}>{v ? L('{0} min or less', v) : L('Any')}</option>{/each}
          </select>
        </label>
        <label><span class="label">{L('kcal per serving')}</span>
          <select value={ui.filters.kcal} onchange={(e) => set('kcal', numVal(e))}>
            {#each KCAL_STEPS as v (v)}<option value={v}>{v ? L('{0} kcal or less', v) : L('Any')}</option>{/each}
          </select>
        </label>
        <label><span class="label">{L('Protein per serving')}</span>
          <select value={ui.filters.prot} onchange={(e) => set('prot', numVal(e))}>
            {#each PROT_STEPS as v (v)}<option value={v}>{v ? L('{0} g or more', v) : L('Any')}</option>{/each}
          </select>
        </label>
        <label><span class="label">{L('Cuisine')}</span>
          <select value={ui.filters.cuisine} onchange={(e) => set('cuisine', strVal(e))}>
            <option value="all">{L('Any')}</option>
            {#each cuisines(LIB, lang) as c (c)}<option value={c}>{cuisineName(c, lang)}</option>{/each}
          </select>
        </label>
        <label><span class="label">{L('Meal')}</span>
          <select value={ui.filters.meal} onchange={(e) => set('meal', strVal(e))}>
            <option value="all">{L('Any')}</option>
            {#each MEAL_KEYS as m (m)}<option value={m}>{mealName(m, lang)}</option>{/each}
          </select>
        </label>
        <label><span class="label">{L('Food rules')}</span>
          <select value={ui.filters.swap} onchange={(e) => set('swap', strVal(e) as Filters['swap'])}>
            {#each SWAPS as [v, l] (v)}<option value={v}>{L(l)}</option>{/each}
          </select>
        </label>
        <label><span class="label">{L('Source')}</span>
          <select value={ui.filters.src} onchange={(e) => set('src', strVal(e) as Filters['src'])}>
            {#each SOURCES as [v, l] (v)}<option value={v}>{L(l)}</option>{/each}
          </select>
        </label>
        <button class="btn small" type="button" disabled={!ui.filtered} onclick={() => ui.reset()}>{L('Clear filters')}</button>
      </div>
    {/if}
  </div>

  {#if rows.length}
    <ul class="rlist">
      {#each rows as r (r.id)}<li><RecipeCard recipe={r} /></li>{/each}
    </ul>
  {:else if scope === 'favs' && !meals.p.favs.length}
    <p class="empty">{L('No favourites yet. Tap ★ on a recipe to keep it here.')}</p>
  {:else}
    <p class="empty">{L('No recipes match. Try another word or clear the filters.')}</p>
  {/if}

  <p class="small muted foot">
    {L('Every recipe fits your food rules: {0}.', [ruleName('dairy' as Rule, lang), ruleName('white-carbs' as Rule, lang), ruleName('potato' as Rule, lang), ruleName('protein' as Rule, lang), ruleName('time' as Rule, lang)].join(' · '))}
    <button class="linkbtn" type="button" onclick={() => ui.go('credits')}>{L('Photo and nutrition credits')}</button>
  </p>
</div>
