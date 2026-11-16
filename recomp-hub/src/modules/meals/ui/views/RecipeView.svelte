<script lang="ts">
  // One recipe: photo (with its credit), time, servings, cuisine, the food rules it fits and what
  // they swapped, macros per serving against today's Recomp targets, the servings scaler, the
  // ingredients, the method and the notes; favourite and your rating.
  import { settings } from '../../../../lib/settings.svelte';
  import { openExternal } from '../../../../lib/platform';
  import { L } from '../../../../lib/tr.svelte';
  import { ui as hub } from '../../../../lib/ui.svelte';
  import Icon from '../../../../ui/Icon.svelte';
  import { targets } from '../../../recomp/lib/targets.svelte';
  import { ui as rc } from '../../../recomp/lib/ui.svelte';
  import { LIB, onDevice, recipeById } from '../../lib/data';
  import { hostOf } from '../../lib/draft';
  import { editor } from '../../lib/editor.svelte';
  import { mine } from '../../lib/mine.svelte';
  import { week } from '../../lib/week.svelte';
  import { againstTargets, cuisineName, ingredientLines, mealName, proteinName, ruleName, sourceName, tagName } from '../../lib/library';
  import { fmtNum, frac } from '../../lib/qty';
  import { meals } from '../../lib/store.svelte';
  import type { Rule } from '../../lib/types';
  import { ui } from '../../lib/ui.svelte';
  import PageHead from '../PageHead.svelte';
  import Stars from '../Stars.svelte';
  import Thumb from '../Thumb.svelte';

  let { id }: { id: string } = $props();
  const r = $derived(recipeById(id)!);
  const lang = $derived(settings.lang);
  const fav = $derived(meals.isFav(id));
  const servings = $derived(ui.servings[id] ?? r?.serves ?? 1);
  const lines = $derived(r ? ingredientLines(LIB, r, lang, servings) : []);
  const vs = $derived(r ? againstTargets(r.m, targets.kcal, targets.out.protMeal) : { kcalPct: 0, protPct: 0 });
  const RULE_ORDER: Rule[] = ['dairy', 'white-carbs', 'potato', 'protein', 'time'];
  const locale = $derived(lang === 'pt' ? 'pt-PT' : 'en-GB');
  const n0 = (x: number) => x.toLocaleString(locale);

  function setServings(n: number) {
    ui.servings = { ...ui.servings, [id]: Math.max(1, Math.min(24, n)) };
  }
  function toggleFav() {
    const on = meals.toggleFav(id);
    hub.say(on ? L('{0} added to favourites', r.name[lang]) : L('{0} removed from favourites', r.name[lang]));
  }
  function edit() {
    editor.start({ id });
    ui.go('edit');
  }
  function remove() {
    if (!confirm(L('Delete {0}? It leaves your library and your weeks.', r.name[lang]))) return;
    mine.remove(id);
    week.recipeChanged(id, true);
    hub.say(L('Deleted'), 'ok');
    ui.go('mine');
  }
  function openPlan() {
    hub.go('recomp');
    rc.go('recipes', null, r.id.replace(/^v7-/, ''));
  }
  /** "milk → unsweetened soy drink", in the language */
  function swapText(s: { from: string; to: string; rule: Rule }): string {
    const from = s.from === 'fried-potato' ? L('fried potatoes') : (LIB.foods[s.from]?.[lang][0] ?? s.from);
    const to = s.rule === 'potato' ? L('boiled or oven-baked potatoes') : (LIB.foods[s.to]?.[lang][0] ?? s.to);
    return `${from} → ${to}`;
  }
</script>

{#if r}
  <div class="page meals-recipe">
    <PageHead title={r.name[lang]} sub={r.desc?.[lang] ?? ''} back>
      {#snippet actions()}
        <button class="iconbtn fav" class:on={fav} aria-pressed={fav} aria-label={L('Favourite')} title={L('Favourite')} onclick={toggleFav}><Icon name="star" /></button>
      {/snippet}
    </PageHead>

    <div class="hero">
      <Thumb recipe={r} cls="heroimg" />
      {#if r.photo && r.photo.url}
        <div class="credit">{L('Photo and recipe: {0}', r.photo.by)} · <a href={r.photo.url} onclick={(e) => { e.preventDefault(); void openExternal(r.photo!.url); }}>{hostOf(r.photo.url)}</a></div>
      {:else if r.photo}
        <div class="credit">{L('Photo and recipe: {0}', r.photo.by)}</div>
      {:else if r.src === 'own'}
        <div class="credit">{L('Your recipe')}</div>
      {:else if r.plan}
        <div class="credit">{L('Shift Recomp Plan v7 · {0}', r.plan.code)}{#if lang === 'en'} · {r.plan.ptName}{/if}</div>
      {/if}
    </div>

    <div class="meta row wrap">
      <span class="tag"><Icon name="timer" size={16} /> {r.timeText ? r.timeText[lang] : L('{0} min', r.time)}</span>
      <span class="tag">{r.serves === 1 ? L('Serves 1') : L('Serves {0}', r.serves)}</span>
      <span class="tag">{cuisineName(r.cuisine, lang)}</span>
      {#if onDevice(r)}<span class="tag src">{sourceName(r.src, lang)}</span>{/if}
      {#each r.protein as p (p)}<span class="tag">{proteinName(p, lang)}</span>{/each}
      {#each r.meal as m (m)}<span class="tag soft">{mealName(m, lang)}</span>{/each}
      {#each r.tags as t (t)}<span class="tag soft">{tagName(t, lang)}</span>{/each}
    </div>

    <section class="card rules">
      <span class="label">{L('Fits your food rules')}</span>
      <div class="row wrap" style="gap:6px">
        {#each RULE_ORDER.filter((k) => k !== 'time' || r.time <= 45) as k (k)}<span class="tag ok"><Icon name="check" size={14} /> {ruleName(k, lang)}</span>{/each}
      </div>
      {#if r.swaps.length}
        <ul class="swaps">
          {#each r.swaps as s, i (i)}<li><Icon name="swap" size={16} /> {swapText(s)} <span class="muted small">· {ruleName(s.rule, lang)}</span></li>{/each}
        </ul>
      {:else}
        <span class="small muted">{r.src === 'v7' ? L('Written for the plan: nothing to swap.') : L('Fits as written: nothing to swap.')}</span>
      {/if}
      {#if r.uncounted?.length}
        <span class="small muted">{L('Not in the food table, so not counted: {0}', r.uncounted.join(' · '))}</span>
      {/if}
    </section>

    <section class="card macros">
      <div class="row" style="justify-content:space-between;align-items:baseline">
        <span class="label">{L('Per serving')}</span>
        <span class="small muted">{L('Today’s target: {0} kcal · {1} g protein a meal', n0(targets.kcal), targets.out.protMeal)}</span>
      </div>
      <div class="mgrid">
        <div class="mstat"><b class="num">{n0(r.m.kcal)}</b><span>kcal</span></div>
        <div class="mstat"><b class="num">{r.m.p} g</b><span>{L('protein')}</span></div>
        <div class="mstat"><b class="num">{r.m.c} g</b><span>{L('carbs')}</span></div>
        <div class="mstat"><b class="num">{r.m.f} g</b><span>{L('fat')}</span></div>
        <div class="mstat"><b class="num">{r.m.fib} g</b><span>{L('fibre')}</span></div>
        <div class="mstat"><b class="num">{fmtNum(r.m.sat, lang)} g</b><span>{L('sat fat')}</span></div>
      </div>
      <div class="bar" aria-label={L('{0} % of today’s kcal', vs.kcalPct)}>
        <span class="bl">{L('{0} % of today’s kcal', vs.kcalPct)}</span>
        <span class="track"><span class="fill" style={`width:${Math.min(100, vs.kcalPct)}%`}></span></span>
      </div>
      <div class="bar" aria-label={L('{0} % of the protein for a meal', vs.protPct)}>
        <span class="bl">{L('{0} % of the protein for a meal', vs.protPct)}</span>
        <span class="track"><span class="fill p" style={`width:${Math.min(100, vs.protPct)}%`}></span></span>
      </div>
      {#if r.src === 'mealdb' || onDevice(r)}<span class="small muted">{L('Worked out from USDA FoodData Central and Open Food Facts; carbs without fibre, as on Portuguese labels.')}</span>{/if}
      {#if r.srcM?.kcal}
        <span class="small muted num">{r.src === 'spoon' ? L('Spoonacular’s own numbers: {0} kcal · {1} g protein · {2} g carbs · {3} g fat', r.srcM.kcal, r.srcM.p ?? '?', r.srcM.c ?? '?', r.srcM.f ?? '?') : L('The page’s own numbers: {0} kcal · {1} g protein · {2} g carbs · {3} g fat', r.srcM.kcal, r.srcM.p ?? '?', r.srcM.c ?? '?', r.srcM.f ?? '?')}</span>
      {/if}
    </section>

    <section class="card">
      <div class="row" style="justify-content:space-between">
        <h3 class="label" style="margin:0">{L('Ingredients')}</h3>
        <div class="scaler row" role="group" aria-label={L('Servings')}>
          <button class="iconbtn" type="button" aria-label={L('Fewer servings')} disabled={servings <= 1} onclick={() => setServings(Math.ceil(servings) - 1)}><Icon name="minus" size={18} /></button>
          <span class="num">{servings === 1 ? L('1 serving') : L('{0} servings', Number.isInteger(servings) ? servings : frac(servings))}</span>
          <button class="iconbtn" type="button" aria-label={L('More servings')} onclick={() => setServings(Math.floor(servings) + 1)}><Icon name="plus" size={18} /></button>
        </div>
      </div>
      <ul class="ings">{#each lines as l, i (i)}<li>{l.replace(/[{}^]/g, '').replace(/\[[\w-]+\|([^\]]+)\]/g, '$1')}</li>{/each}</ul>
      {#if servings !== r.serves}<span class="small muted">{L('Scaled from {0}; the macros stay per serving.', r.serves)}</span>{/if}
    </section>

    <section class="card">
      <h3 class="label" style="margin:0">{L('Method')}</h3>
      {#if r.stepsLang && r.stepsLang !== lang}<span class="small muted">{r.stepsLang === 'en' ? (r.src === 'spoon' ? L('Method in English, as Spoonacular gives it.') : L('Method in English, as written.')) : L('Method in Portuguese, as written.')}</span>{/if}
      <ol class="steps">{#each r.steps[lang] as s, i (i)}<li>{s.replace(/[{}^]/g, '').replace(/\[[\w-]+\|([^\]]+)\]/g, '$1')}</li>{/each}</ol>
      {#if r.notes}<p class="note">{r.notes[lang]}</p>{/if}
    </section>

    <section class="card row wrap" style="justify-content:space-between">
      <span class="label">{L('Your rating')}</span>
      <Stars value={meals.rating(id)} onrate={(n) => meals.rate(id, n)} />
    </section>

    {#if r.plan}
      <button class="btn block" type="button" onclick={openPlan}><Icon name="book" size={18} /> {L('Open in Plan v7')}</button>
    {/if}
    {#if onDevice(r)}
      <div class="row wrap" style="gap:8px">
        <button class="btn" type="button" onclick={edit}><Icon name="edit" size={18} /> {L('Edit')}</button>
        <button class="btn danger" type="button" onclick={remove}><Icon name="trash" size={18} /> {L('Delete')}</button>
      </div>
      <span class="tiny muted">{L('On this device only. Export your recipes from Your recipes to keep a copy.')}</span>
    {/if}
  </div>
{/if}
