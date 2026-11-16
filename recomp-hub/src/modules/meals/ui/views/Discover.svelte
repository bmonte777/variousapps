<script lang="ts">
  // Discover new recipes on Spoonacular with your food rules as the filters (no red meat, nothing
  // longer than 45 min, no unswappable dairy or pasta), each answer checked here with the library's
  // own rules and nutrition, and saved to your library in one tap. The quota meter shows today's
  // points; searches are kept on this device, so the same search never costs twice.
  import { settings } from '../../../../lib/settings.svelte';
  import { L } from '../../../../lib/tr.svelte';
  import { ui as hub } from '../../../../lib/ui.svelte';
  import Icon from '../../../../ui/Icon.svelte';
  import { discover, type Result } from '../../lib/discover.svelte';
  import { PROTEIN_KEYS, proteinName } from '../../lib/library';
  import { SPOON_CUISINES, type SpoonMeal } from '../../lib/spoon';
  import type { Protein } from '../../lib/types';
  import { Ph } from '../../lib/phrase';
  import { ui } from '../../lib/ui.svelte';
  import PageHead from '../PageHead.svelte';
  import Quota from '../Quota.svelte';
  import ReasonList from '../ReasonList.svelte';

  const lang = $derived(settings.lang);
  const MEALS: [SpoonMeal, string][] = [
    ['main', Ph('Lunch or dinner')],
    ['breakfast', Ph('Breakfast')],
    ['soup', Ph('Soup')],
    ['salad', Ph('Salad')],
    ['snack', Ph('Snack')],
  ];
  const ERR: Record<string, string> = {
    'no-key': Ph('Paste your free Spoonacular key in Settings › Meals first.'),
    'bad-key': Ph('Spoonacular didn’t accept the key. Check it in Settings › Meals.'),
    quota: Ph('Today’s free Spoonacular points are used up. They start again at 00:00 UTC; saved searches still open.'),
    offline: Ph('No connection. Saved searches still open; try again when you are online.'),
    failed: Ph('Spoonacular didn’t answer as expected. Try again in a moment.'),
  };
  function go(e?: Event) {
    e?.preventDefault();
    void discover.run(false);
  }
  async function save(res: Result) {
    const id = await discover.save(res);
    if (id) hub.say(L('{0} saved to your recipes', res.c?.recipe.name[lang] ?? res.r.title));
    else if (discover.error) hub.say(L(ERR[discover.error] ?? ERR.failed), 'error');
  }
  const strVal = (e: Event) => (e.currentTarget as HTMLSelectElement).value;
</script>

<div class="page meals-list meals-discover">
  <PageHead title={L('Discover')} sub={L('New recipes from Spoonacular, filtered by your food rules')} />

  {#if !discover.hasKey}
    <section class="card">
      <h3 class="label" style="margin:0">{L('One step to switch it on')}</h3>
      <p class="small" style="margin:0">{L('Discover needs a free Spoonacular key. Paste it once in Settings › Meals; everything else in Meals works without it.')}</p>
      <button class="btn primary" type="button" onclick={() => hub.go('settings')}><Icon name="key" size={18} /> {L('Open Settings › Meals')}</button>
    </section>
  {:else}
    <form class="tools" onsubmit={go}>
      <label class="search"><Icon name="search" size={18} />
        <input type="search" placeholder={L('Search Spoonacular (in English): cod, curry, tray bake…')} autocomplete="off" bind:value={discover.q.query} />
      </label>
      <div class="mchips" role="tablist" aria-label={L('Protein')}>
        {#each ['all', ...PROTEIN_KEYS] as p (p)}
          <button class="chip" role="tab" type="button" aria-selected={discover.q.protein === p} onclick={() => (discover.q.protein = p as Protein | 'all')}>{p === 'all' ? L('All') : proteinName(p as Protein, lang)}</button>
        {/each}
      </div>
      <div class="row wrap tools-row">
        <label class="sortrow"><span>{L('Meal')}</span>
          <select value={discover.q.meal} onchange={(e) => (discover.q.meal = strVal(e) as SpoonMeal)}>
            {#each MEALS as [k, l] (k)}<option value={k}>{L(l)}</option>{/each}
          </select>
        </label>
        <label class="sortrow"><span>{L('Cuisine')}</span>
          <select value={discover.q.cuisine} onchange={(e) => (discover.q.cuisine = strVal(e))}>
            <option value="">{L('Any')}</option>
            {#each SPOON_CUISINES as c (c)}<option value={c}>{c}</option>{/each}
          </select>
        </label>
        <button class="btn primary small" type="submit" disabled={discover.busy}><Icon name="search" size={18} /> {discover.busy ? L('Searching…') : L('Search')}</button>
      </div>
      <p class="tiny muted" style="margin:0">{L('Always filtered: 45 min or less, no red meat, nothing your rules can’t swap. Each result is checked here with your rules and our nutrition.')}</p>
    </form>

    <Quota />

    {#if discover.error}<p class="warn small" role="alert">{L(ERR[discover.error] ?? ERR.failed)}</p>{/if}

    {#if discover.results.length}
      {#if discover.cached}<p class="tiny muted" style="margin:0">{L('From your saved searches: no points used.')}</p>{/if}
      <ul class="rlist">
        {#each discover.results as res (res.r.id)}
          {@const c = res.c}
          {@const saved = discover.isSaved(res.r.id)}
          <li class="dcard card">
            <div class="row" style="gap:12px;align-items:flex-start">
              <span class="thumb" aria-hidden="true">{#if res.r.image}<img src={res.r.image} alt="" loading="lazy" decoding="async" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.display = 'none')} />{:else}<span class="ph">{res.r.title.slice(0, 1)}</span>{/if}</span>
              <span class="txt grow">
                <span class="nm">{c ? c.recipe.name[lang] : res.r.title}</span>
                {#if lang === 'pt' && c}<span class="tiny muted">{res.r.title}</span>{/if}
                <span class="mt num small">{L('{0} min', res.r.readyInMinutes ?? '?')} · {res.r.servings === 1 ? L('Serves 1') : L('Serves {0}', res.r.servings ?? '?')}{#if c} · {L('{0} kcal', c.m.kcal)} · {L('{0} g protein', c.m.p)}{/if}</span>
                {#if c?.recipe.srcM}<span class="tiny muted num">{L('Spoonacular says {0} kcal · {1} g protein', c.recipe.srcM.kcal ?? '?', c.recipe.srcM.p ?? '?')}</span>{/if}
                <span class="badges">
                  {#if !c}<span class="tag soft">{L('Checked when you save it')}</span>
                  {:else if c.ok}<span class="tag ok"><Icon name="check" size={14} /> {L('Fits your food rules')}</span>{#if c.swaps.length}<span class="tag swap">{c.swaps.length === 1 ? L('1 swap') : L('{0} swaps', c.swaps.length)}</span>{/if}
                  {:else}<span class="tag warn">{L('Can’t fit your rules')}</span>{/if}
                </span>
              </span>
            </div>
            {#if c && !c.ok}<ReasonList reasons={c.reasons} />{/if}
            {#if c?.ok && c.lines.some((l) => !l.counted && !l.fromSrc)}<p class="tiny muted" style="margin:0">{L('Some ingredients aren’t in the food table and aren’t counted: {0}', c.lines.filter((l) => !l.counted && !l.fromSrc).map((l) => l.text).join(' · '))}</p>{/if}
            <div class="row wrap" style="gap:8px">
              {#if saved}
                <button class="btn small" type="button" onclick={() => ui.open(`sp-${res.r.id}`)}><Icon name="check" size={18} /> {L('Saved — open it')}</button>
              {:else}
                <button class="btn small primary" type="button" disabled={(c != null && !c.ok) || discover.saving === String(res.r.id)} onclick={() => save(res)}><Icon name="plus" size={18} /> {discover.saving === String(res.r.id) ? L('Saving…') : L('Save to my recipes')}</button>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
      {#if discover.results.length < discover.total}
        <button class="btn block" type="button" disabled={discover.busy} onclick={() => discover.run(true)}>{discover.busy ? L('Searching…') : L('More results')}</button>
      {/if}
    {:else if discover.searched && !discover.busy && !discover.error}
      <p class="empty">{L('Nothing found. Try other words or another meal.')}</p>
    {/if}
  {/if}

  <p class="small muted foot">{L('Recipes and photos from Spoonacular; the nutrition we count is worked out from USDA FoodData Central and Open Food Facts. Your key stays on this device.')}</p>
</div>
