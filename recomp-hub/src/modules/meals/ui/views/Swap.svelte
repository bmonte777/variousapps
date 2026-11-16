<script lang="ts">
  // Swap a meal for a dish you pick: only dishes that meet the slot's rules (takes to work inside a
  // shift, quick before a day shift, light on a night box…), never one you rated 1 ★, the closest to
  // the meal it replaces first. Your pick is locked there, and the day's portions are fitted again.
  import { settings } from '../../../../lib/settings.svelte';
  import { L } from '../../../../lib/tr.svelte';
  import { ui as hub } from '../../../../lib/ui.svelte';
  import Icon from '../../../../ui/Icon.svelte';
  import { parseYmd } from '../../../shiftclock/lib/time';
  import { LIB, recipeById } from '../../lib/data';
  import { dishName } from '../../lib/dish';
  import { allowed, candidates, slotRole } from '../../lib/generator';
  import { fold } from '../../lib/library';
  import { meals } from '../../lib/store.svelte';
  import { ui } from '../../lib/ui.svelte';
  import { week } from '../../lib/week.svelte';
  import PageHead from '../PageHead.svelte';
  import Stars from '../Stars.svelte';
  import Thumb from '../Thumb.svelte';

  let { slotKey }: { slotKey: string } = $props();
  const lang = $derived(settings.lang);
  const ws = $derived(week.shown < week.thisWeek() ? week.thisWeek() : week.shown);
  const date = $derived(slotKey.split('|')[0]);
  const slotName = $derived(slotKey.split('|')[1]);
  const dayIn = $derived(week.days(ws).find((d) => d.date === date));
  const slotIn = $derived(dayIn?.slots.find((s) => s.slot === slotName));
  const current = $derived(week.plan(ws)?.days.find((d) => d.date === date)?.slots.find((s) => s.key === slotKey));
  let query = $state('');
  const ALL = candidates(LIB.recipes);
  const list = $derived.by(() => {
    if (!dayIn || !slotIn) return [];
    const role = slotRole(dayIn, slotIn);
    const want = current?.main?.m.kcal ?? 500;
    const q = fold(query.trim());
    return ALL.filter((c) => c.id !== current?.main?.id && (meals.p.ratings[c.id] ?? 0) !== 1 && allowed(c, dayIn, slotIn, role))
      .filter((c) => !q || fold(dishName(c, 'en') + ' ' + dishName(c, 'pt')).includes(q))
      .sort((a, b) => Math.abs(a.m.kcal - want) / want - (a.m.p * 4) / a.m.kcal - (Math.abs(b.m.kcal - want) / want - (b.m.p * 4) / b.m.kcal));
  });
  const when = $derived(`${parseYmd(date).toLocaleDateString(lang === 'pt' ? 'pt-PT' : 'en-GB', { weekday: 'long' })} · ${L(slotName)}`);
  function pick(kind: 'recipe' | 'block', id: string) {
    week.swap(ws, slotKey, { kind, id });
    hub.say(L('{0} is in, and locked', dishName({ kind, id }, lang)), 'ok');
    ui.back();
  }
</script>

<div class="page meals-swap">
  <PageHead title={L('Swap for another dish')} sub={when} back />
  <label class="search"><Icon name="search" size={18} />
    <input type="search" placeholder={L('Search recipes, ingredients, cuisines…')} autocomplete="off" bind:value={query} />
  </label>
  <p class="small muted">{slotIn?.onShift ? L('Only dishes that travel: this meal is during your shift.') : L('Dishes that fit this slot, closest to the meal it replaces first.')}</p>
  {#if list.length}
    <ul class="rlist">
      {#each list as c (c.id)}
        {@const r = c.kind === 'recipe' ? recipeById(c.id) : undefined}
        <li>
          <button class="rcard" type="button" onclick={() => pick(c.kind, c.id)}>
            {#if r}<Thumb recipe={r} />{:else}<span class="thumb" aria-hidden="true"><span class="ph">v7</span></span>{/if}
            <span class="txt">
              <span class="nm">{dishName(c, lang)}</span>
              <span class="mt num">{L('{0} kcal', Math.round(c.m.kcal))} · {L('{0} g protein', Math.round(c.m.p))}{r ? ' · ' + L('{0} min', r.time) : ''}</span>
              <Stars value={meals.rating(c.id)} small />
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty">{L('No recipes match. Try another word or clear the filters.')}</p>
  {/if}
</div>
