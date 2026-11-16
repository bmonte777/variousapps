<script lang="ts">
  // Your recipes: the ones you added (typed, or read from a recipe link) and the ones saved from
  // Discover. They are part of the library everywhere (search, favourites, ratings, the Week, the
  // shopping list, tea) and stay on this device; Export and Import move them as a file.
  import { saveFile, pickFiles } from '../../../../lib/platform';
  import { settings } from '../../../../lib/settings.svelte';
  import { L } from '../../../../lib/tr.svelte';
  import { ui as hub } from '../../../../lib/ui.svelte';
  import Icon from '../../../../ui/Icon.svelte';
  import { LIB } from '../../lib/data';
  import { editor } from '../../lib/editor.svelte';
  import { visible, NO_FILTERS } from '../../lib/library';
  import { EXPORT_NAME } from '../../lib/mine';
  import { mine } from '../../lib/mine.svelte';
  import { meals } from '../../lib/store.svelte';
  import { ui } from '../../lib/ui.svelte';
  import PageHead from '../PageHead.svelte';
  import RecipeCard from '../RecipeCard.svelte';

  const lang = $derived(settings.lang);
  const rows = $derived(visible(LIB, { scope: 'mine', query: ui.query, filters: { ...NO_FILTERS }, sort: meals.p.sort, lang, favs: meals.p.favs, ratings: meals.p.ratings }));
  const own = $derived(mine.list().filter((x) => x.r.src === 'own').length);
  const spoon = $derived(mine.list().filter((x) => x.r.src === 'spoon').length);

  function add() {
    editor.start();
    ui.go('edit');
  }
  async function doExport() {
    try {
      const where = await saveFile(EXPORT_NAME, mine.exportText(), 'application/json');
      hub.say(L('Saved to {0}', where), 'ok');
    } catch (e) {
      if ((e as Error).message !== 'Save cancelled') hub.say((e as Error).message, 'error');
    }
  }
  async function doImport() {
    const [f] = await pickFiles(['.json'], false);
    if (!f) return;
    const r = mine.importText(new TextDecoder().decode(await f.bytes()));
    if (r.bad) hub.say(L('That file isn’t a Recomp Hub recipes file.'), 'error');
    else hub.say(L('Imported: {0} new, {1} updated, {2} already here', r.added, r.updated, r.kept), 'ok');
  }
</script>

<div class="page meals-list">
  <PageHead title={L('Your recipes')} sub={mine.list().length ? L('{0} yours · {1} from Discover', own, spoon) : L('On this device only')} />

  <div class="row wrap" style="gap:8px">
    <button class="btn primary" type="button" onclick={add}><Icon name="plus" size={18} /> {L('Add recipe')}</button>
    <button class="btn" type="button" onclick={() => ui.go('link')}><Icon name="globe" size={18} /> {L('Paste a recipe link')}</button>
    <button class="btn" type="button" onclick={() => ui.go('discover')}><Icon name="search" size={18} /> {L('Discover')}</button>
  </div>

  {#if mine.list().length > 6}
    <label class="search"><Icon name="search" size={18} />
      <input type="search" placeholder={L('Search recipes, ingredients, cuisines…')} autocomplete="off" bind:value={ui.query} />
    </label>
  {/if}

  {#if rows.length}
    <ul class="rlist">
      {#each rows as r (r.id)}<li><RecipeCard recipe={r} /></li>{/each}
    </ul>
  {:else if mine.list().length}
    <p class="empty">{L('No recipes match. Try another word or clear the filters.')}</p>
  {:else}
    <p class="empty">{L('Nothing here yet. Add a recipe you like, paste a link to one, or save some from Discover: they join the library and the Week straight away.')}</p>
  {/if}

  <section class="card">
    <span class="label">{L('Keep a copy')}</span>
    <p class="small muted" style="margin:0">{L('Your recipes stay on this device (no sync). Export them to a file to keep a copy or move them to another device, then Import it there.')}</p>
    <div class="row wrap" style="gap:8px">
      <button class="btn small" type="button" disabled={!mine.list().length} onclick={doExport}><Icon name="download" size={18} /> {L('Export')}</button>
      <button class="btn small" type="button" onclick={doImport}><Icon name="up" size={18} /> {L('Import')}</button>
    </div>
  </section>
</div>
