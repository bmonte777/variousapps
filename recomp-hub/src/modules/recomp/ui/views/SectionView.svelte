<script lang="ts">
  // One section of Shift Recomp Plan v7, as the plan shows it, with its interactive parts in place:
  // the calculator (Energy & Macros), the 7 menu days, the recipe book and the shopping list.
  // The Targets, Menu, Recipes and Shopping screens are sections 01, 04, 05 and 06 with a card on
  // top that ties them to today (the scale, and the meal times from Shifts).
  import { tick } from 'svelte';
  import Icon from '../../../../ui/Icon.svelte';
  import { openExternal } from '../../../../lib/platform';
  import { L } from '../../../../lib/tr.svelte';
  import { sectionHtml } from '../../lib/content';
  import { SECTIONS, sectionById, sectionOfAnchor, splitSlots } from '../../lib/sections';
  import { SECTION_SCREEN, ui } from '../../lib/ui.svelte';
  import Calc from '../Calc.svelte';
  import MenuDays from '../MenuDays.svelte';
  import PageHead from '../PageHead.svelte';
  import RecipeBook from '../RecipeBook.svelte';
  import ShopList from '../ShopList.svelte';
  import TodayMeals from '../TodayMeals.svelte';
  import TodayTargets from '../TodayTargets.svelte';
  import { ui as hub } from '../../../../lib/ui.svelte';
  import { linkPlanTeas, teaLink } from '../../../tea/lib/planlinks';
  import { tea } from '../../../tea/lib/store.svelte';
  import { ui as tt } from '../../../tea/lib/ui.svelte';

  let { id }: { id: string } = $props();
  const sec = $derived(sectionById(id)!);
  // section 07's tea table links to the matching teas in the Tea module
  const parts = $derived(splitSlots(id === 'supps' ? linkPlanTeas(sectionHtml(id)) : sectionHtml(id)));
  const idx = $derived(SECTIONS.findIndex((s) => s.id === id));
  const fromPlan = $derived(ui.view === 'plan');
  let root: HTMLElement | undefined = $state();

  function goSection(sid: string, anchor: string | null = null) {
    const screen = SECTION_SCREEN[sid];
    if (screen && !fromPlan) ui.go(screen, null, anchor);
    else ui.go('plan', sid, anchor);
  }

  // links inside the plan's text: to a recipe, another section, a table in this one, or the web
  function onClick(e: MouseEvent) {
    const a = (e.target as HTMLElement).closest('a');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (/^https?:/.test(href)) {
      e.preventDefault();
      void openExternal(href);
      return;
    }
    if (!href.startsWith('#')) return;
    e.preventDefault();
    const tl = teaLink(href);
    if (tl) {
      hub.go('tea');
      if ('id' in tl) tt.open(tl.id);
      else {
        tea.patch({ filter: tl.cat });
        tt.go('list');
      }
      return;
    }
    const target = sectionOfAnchor(href);
    if (!target) return;
    if (target === id) scrollTo(href.slice(1));
    else goSection(target, href.slice(1));
  }
  function scrollTo(anchor: string) {
    const el = root?.querySelector(`[id="${CSS.escape(anchor)}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (el instanceof HTMLElement && el.classList.contains('recipe-card')) {
      el.classList.add('flash');
      setTimeout(() => el.classList.remove('flash'), 1600);
    }
  }
  $effect(() => {
    const a = ui.anchor;
    if (!a) return;
    void tick().then(() => setTimeout(() => scrollTo(a), 60));
    ui.anchor = null;
  });
</script>

<div class="page">
  <PageHead title={L(sec.nav)} sub={`${L(sec.num)} · ${L(sec.title)}`} back={fromPlan} />

  {#if !fromPlan && id === 'energy'}<TodayTargets />{/if}
  {#if !fromPlan && id === 'mealplan'}<TodayMeals />{/if}

  <article class="card prose" bind:this={root} onclick={onClick} role="presentation">
    {#each parts as p, i (i)}
      {#if i % 2 === 0}{@html p}
      {:else if p === 'calc'}<Calc />
      {:else if p === 'menu'}<MenuDays />
      {:else if p === 'recipes'}<RecipeBook />
      {:else if p === 'shop'}<ShopList />
      {/if}
    {/each}
  </article>

  {#if fromPlan}
    <div class="row between wrap">
      {#if idx > 0}<button class="btn small" onclick={() => ui.go('plan', SECTIONS[idx - 1].id)}><Icon name="back" size={18} /> {L(SECTIONS[idx - 1].nav)}</button>{:else}<span></span>{/if}
      {#if idx < SECTIONS.length - 1}<button class="btn small" onclick={() => ui.go('plan', SECTIONS[idx + 1].id)}>{L(SECTIONS[idx + 1].nav)} <Icon name="next" size={18} /></button>{/if}
    </div>
  {:else}
    <button class="btn small ghost" onclick={() => ui.go('plan')}><Icon name="book" size={18} /> {L('The whole plan')}</button>
  {/if}
</div>
