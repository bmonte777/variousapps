<script lang="ts">
  // Add recipe / Edit: name, servings, time, meal, cuisine, tags, the ingredients typed one per line
  // in English or Portuguese, the method, notes and a photo from the device. The rules check runs
  // as you type: each line shows what it was read as (or lets you pick the food), every swap, why
  // it can't fit yet, and the nutrition per serving. Saved on this device only.
  import { pickFiles } from '../../../../lib/platform';
  import { settings } from '../../../../lib/settings.svelte';
  import { L } from '../../../../lib/tr.svelte';
  import { ui as hub } from '../../../../lib/ui.svelte';
  import Icon from '../../../../ui/Icon.svelte';
  import { MAX_MINUTES, USER_TAGS } from '../../lib/draft';
  import { editor } from '../../lib/editor.svelte';
  import { cuisineName, mealName, ruleName, tagName } from '../../lib/library';
  import { mine } from '../../lib/mine.svelte';
  import { ingText } from '../../lib/qty';
  import type { MealSlot } from '../../lib/types';
  import { ui } from '../../lib/ui.svelte';
  import { week } from '../../lib/week.svelte';
  import { CUISINES } from '../../lib/words';
  import PageHead from '../PageHead.svelte';
  import ReasonList from '../ReasonList.svelte';

  const lang = $derived(settings.lang);
  const c = $derived(editor.check());
  const d = $derived(editor.draft);
  const MEAL_KEYS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
  const cuisineKeys = $derived(Object.keys(CUISINES).sort((a, b) => cuisineName(a, lang).localeCompare(cuisineName(b, lang))));
  const foodOptions = $derived(editor.table ? [...editor.table.list].filter((f) => !(f.kind || []).some((k) => k !== 'light-cheese' && k !== 'potato' && k !== 'processed-meat' && k !== 'sugar')).sort((a, b) => a[lang][0].localeCompare(b[lang][0], lang)) : []);
  let changing: string | null = $state(null);

  function toggleMeal(m: MealSlot) {
    editor.draft.meal = d.meal.includes(m) ? d.meal.filter((x) => x !== m) : [...d.meal, m];
  }
  function toggleTag(t: string) {
    editor.draft.tags = d.tags.includes(t) ? d.tags.filter((x) => x !== t) : [...d.tags, t];
  }
  function save() {
    const id = editor.save();
    if (!id) return;
    if (editor.editing) week.recipeChanged(id, false);
    hub.say(L('{0} saved to your recipes', c?.recipe.name[lang] ?? ''), 'ok');
    ui.back();
    ui.open(id);
  }
  function remove() {
    const id = editor.editing;
    if (!id) return;
    if (!confirm(L('Delete {0}? It leaves your library and your weeks.', c?.recipe.name[lang] ?? ''))) return;
    mine.remove(id);
    week.recipeChanged(id, true);
    hub.say(L('Deleted'), 'ok');
    ui.go('mine');
  }
  /** A photo from the device, made small (about 400 px, JPEG) so it fits on the device with the recipe. */
  async function photo() {
    const [f] = await pickFiles(['.jpg', '.jpeg', '.png', '.webp', '.heic'], false);
    if (!f) return;
    try {
      const blob = new Blob([(await f.bytes()) as BlobPart]);
      const bmp = await createImageBitmap(blob);
      const side = 420;
      const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * k);
      cv.height = Math.round(bmp.height * k);
      cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height);
      let q = 0.75;
      let url = cv.toDataURL('image/jpeg', q);
      while (url.length > 60_000 && q > 0.35) url = cv.toDataURL('image/jpeg', (q -= 0.1));
      editor.draft.img = url;
    } catch {
      hub.say(L('That photo couldn’t be read.'), 'error');
    }
  }
  const lineOut = (l: NonNullable<typeof c>['lines'][number]) => (l.line && c ? ingText(l.line, c.foods[l.line.f], lang) : '');
  const num = (e: Event) => Number((e.currentTarget as HTMLInputElement).value);
</script>

<div class="page meals-edit">
  <PageHead title={editor.editing ? L('Edit recipe') : L('Add recipe')} sub={L('On this device only')} back />

  <section class="card">
    <label class="field"><span>{L('Name in English')}</span><input type="text" bind:value={editor.draft.name.en} placeholder={!d.name.en && c ? c.recipe.name.en : ''} /></label>
    <label class="field"><span>{L('Name in Portuguese')}</span><input type="text" bind:value={editor.draft.name.pt} placeholder={!d.name.pt && c ? c.recipe.name.pt : ''} /></label>
    <span class="tiny muted">{L('Type one; the other is worked out (shown greyed) and you can change it.')}</span>
    <div class="grid2">
      <label class="field"><span>{L('Servings')}</span><input type="number" min="1" max="24" value={d.serves} oninput={(e) => (editor.draft.serves = num(e))} /></label>
      <label class="field"><span>{L('Minutes, start to plate')}</span><input type="number" min="1" max="600" value={d.time} oninput={(e) => (editor.draft.time = num(e))} /></label>
    </div>
    <label class="field"><span>{L('Marinating or soaking on top (optional)')}</span><input type="text" bind:value={editor.draft.wait} placeholder={L('e.g. 1 h marinating')} /></label>
    <div class="field"><span>{L('Meal')}</span>
      <div class="chips">{#each MEAL_KEYS as m (m)}<button type="button" class="chip" aria-pressed={d.meal.includes(m)} onclick={() => toggleMeal(m)}>{mealName(m, lang)}</button>{/each}</div>
    </div>
    <label class="field"><span>{L('Cuisine')}</span>
      <select value={d.cuisine} onchange={(e) => (editor.draft.cuisine = (e.currentTarget as HTMLSelectElement).value)}>
        {#each cuisineKeys as k (k)}<option value={k}>{cuisineName(k, lang)}</option>{/each}
      </select>
    </label>
    <div class="field"><span>{L('For the Week')}</span>
      <div class="chips">{#each USER_TAGS as t (t)}<button type="button" class="chip" aria-pressed={d.tags.includes(t)} onclick={() => toggleTag(t)}>{tagName(t, lang)}</button>{/each}</div>
      <span class="tiny muted">{L('Batch cook and Freezes let the Week cook it once for 2–3 meals; Takes to work and Night-shift box let it go to work with you.')}</span>
    </div>
  </section>

  <section class="card">
    <label class="field"><span>{L('Ingredients, one per line (English or Portuguese)')}</span>
      <textarea rows="8" bind:value={editor.ingText} placeholder={'2 cebolas picadas\n1 colher de sopa de azeite\n400 g grão-de-bico cozido\nsalt to taste'}></textarea>
    </label>
    {#if !editor.table}<span class="tiny muted">{L('Loading the food table…')}</span>
    {:else if c && c.lines.length}
      <ul class="lcheck">
        {#each c.lines as l, i (i + l.text)}
          <li class:miss={!l.counted}>
            <span class="src">{l.text}</span>
            {#if l.line}
              <span class="out">→ {lineOut(l)}{#if l.line.g} <span class="muted num">· {Math.round(l.line.g)} g</span>{/if}{#if l.line.swap} <span class="tag swap">{ruleName(l.line.swap.rule, lang)}</span>{/if}</span>
              {#if changing === l.text}
                <select onchange={(e) => { editor.pick(l.text, (e.currentTarget as HTMLSelectElement).value || null); changing = null; }}>
                  <option value="">{L('As read')}</option>
                  {#each foodOptions as f (f.key)}<option value={f.key}>{f[lang][0]}</option>{/each}
                </select>
              {:else}<button class="linkbtn tiny" type="button" onclick={() => (changing = l.text)}>{L('Change food')}</button>{/if}
            {:else}
              <span class="out warn">{l.why === 'no-weight' ? L('No weight for this amount: write it in g or ml') : l.fromSrc ? L('Not in the food table: counted with the source’s numbers') : L('Not in the food table: not counted')}</span>
              <select onchange={(e) => editor.pick(l.text, (e.currentTarget as HTMLSelectElement).value || null)}>
                <option value="">{L('Pick the food…')}</option>
                {#each foodOptions as f (f.key)}<option value={f.key}>{f[lang][0]}</option>{/each}
              </select>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  {#if c}
    <section class="card rules">
      {#if c.verdict.ok}
        <span class="tag ok"><Icon name="check" size={14} /> {L('Fits your food rules')}</span>
      {:else}<span class="label warn">{L('Can’t fit your rules yet')}</span>{/if}
      <ReasonList reasons={c.reasons} />
      {#if c.swaps.length}
        <ul class="swaps">
          {#each c.swaps as s, i (i)}<li><Icon name="swap" size={16} /> {s.from === 'fried-potato' ? L('fried potatoes') : (c.foods[s.from]?.[lang][0] ?? s.from)} → {s.rule === 'potato' ? L('boiled or oven-baked potatoes') : (c.foods[s.to]?.[lang][0] ?? s.to)} <span class="muted small">· {ruleName(s.rule, lang)}</span></li>{/each}
        </ul>
      {/if}
      {#if d.time > MAX_MINUTES}<span class="small muted">{L('Your rules: {0} min or less from start to plate.', MAX_MINUTES)}</span>{/if}
      <div class="mgrid">
        <div class="mstat"><b class="num">{c.m.kcal}</b><span>kcal</span></div>
        <div class="mstat"><b class="num">{c.m.p} g</b><span>{L('protein')}</span></div>
        <div class="mstat"><b class="num">{c.m.c} g</b><span>{L('carbs')}</span></div>
        <div class="mstat"><b class="num">{c.m.f} g</b><span>{L('fat')}</span></div>
      </div>
      <span class="tiny muted">{L('Per serving, from the food table (USDA FoodData Central, Open Food Facts).')}{#if d.srcM?.kcal} {L('The source says {0} kcal · {1} g protein.', d.srcM.kcal, d.srcM.p ?? '?')}{/if}</span>
    </section>
  {/if}

  <section class="card">
    <label class="field"><span>{L('Method, one step per line')}</span><textarea rows="6" bind:value={editor.stepText}></textarea></label>
    <div class="field"><span>{L('Method written in')}</span>
      <div class="seg" role="group">
        <button type="button" aria-pressed={d.stepsLang === 'en'} onclick={() => (editor.draft.stepsLang = 'en')}>English</button>
        <button type="button" aria-pressed={d.stepsLang === 'pt'} onclick={() => (editor.draft.stepsLang = 'pt')}>Português</button>
      </div>
    </div>
    <label class="field"><span>{L('Notes (optional)')}</span><textarea rows="2" bind:value={editor.draft.notes}></textarea></label>
    <div class="row wrap" style="gap:8px;align-items:center">
      {#if d.img}<span class="thumb"><img src={d.img} alt="" /></span>{/if}
      <button class="btn small" type="button" onclick={photo}><Icon name="plus" size={18} /> {d.img ? L('Change photo') : L('Add a photo')}</button>
      {#if d.img}<button class="btn small ghost" type="button" onclick={() => (editor.draft.img = undefined)}>{L('Remove photo')}</button>{/if}
    </div>
    {#if d.link}<span class="tiny muted">{L('From {0}', d.credit || d.link)}</span>{/if}
  </section>

  <div class="row wrap" style="gap:8px">
    <button class="btn primary" type="button" disabled={!c?.ok} onclick={save}><Icon name="check" size={18} /> {L('Save')}</button>
    <button class="btn" type="button" onclick={() => ui.back()}>{L('Cancel')}</button>
    {#if editor.editing}<button class="btn danger" type="button" onclick={remove}><Icon name="trash" size={18} /> {L('Delete')}</button>{/if}
  </div>
</div>
