<script lang="ts">
  // Where the photos, recipes and nutrition come from.
  import { settings } from '../../../../lib/settings.svelte';
  import { openExternal } from '../../../../lib/platform';
  import { L } from '../../../../lib/tr.svelte';
  import { LIB } from '../../lib/data';
  import PageHead from '../PageHead.svelte';
  import Thumb from '../Thumb.svelte';

  const withPhoto = LIB.recipes.filter((r) => r.photo);
  function open(e: MouseEvent, url: string) {
    e.preventDefault();
    void openExternal(url);
  }
  const day = (iso: string) => new Date(iso).toLocaleDateString(settings.lang === 'pt' ? 'pt-PT' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
</script>

<div class="page">
  <PageHead title={L('Photo and nutrition credits')} back />
  <section class="card">
    <p class="small" style="margin:0">{L('Recipes and photos: TheMealDB (themealdb.com), adapted to your food rules and written in English and Portuguese for Recomp Hub.')}</p>
    <p class="small" style="margin:0">{L('Nutrition: USDA FoodData Central, SR Legacy (public domain), and Open Food Facts (Open Database Licence) for Portuguese products.')}</p>
    <p class="small muted" style="margin:0">{L('Library refreshed on {0}.', day(LIB.sources.mealdb))}</p>
    <div class="row wrap">
      <a href="https://www.themealdb.com" onclick={(e) => open(e, 'https://www.themealdb.com')}>themealdb.com</a>
      <a href="https://fdc.nal.usda.gov" onclick={(e) => open(e, 'https://fdc.nal.usda.gov')}>fdc.nal.usda.gov</a>
      <a href="https://world.openfoodfacts.org" onclick={(e) => open(e, 'https://world.openfoodfacts.org')}>openfoodfacts.org</a>
    </div>
  </section>
  <ul class="credits">
    {#each withPhoto as r (r.id)}
      <li class="card flat">
        <Thumb recipe={r} />
        <span class="ct"><b>{r.name[settings.lang]}</b> TheMealDB · <a href={r.photo!.url} onclick={(e) => open(e, r.photo!.url)}>{L('source')}</a></span>
      </li>
    {/each}
  </ul>
</div>
