<script lang="ts">
  // The screens inside Shifts and Workouts: a row of chips under the title on the phone,
  // a list under the module in the side panel on the tablet and PC.
  import { ui } from '../lib/ui.svelte';
  import { L } from '../lib/tr.svelte';
  import { ui as sc, type View as ScView } from '../modules/shiftclock/lib/ui.svelte';
  import { ui as kt, type View as KtView } from '../modules/kettle/lib/ui.svelte';
  import ScIcon from '../modules/shiftclock/ui/Icon.svelte';
  import KtIcon from '../modules/kettle/ui/Icon.svelte';

  import { ui as rc, type View as RcView } from '../modules/recomp/lib/ui.svelte';
  import { ui as tt, type View as TtView } from '../modules/tea/lib/ui.svelte';
  import { ui as ml, type View as MlView } from '../modules/meals/lib/ui.svelte';
  import Icon from './Icon.svelte';
  import { isTauri } from '../lib/platform';

  let { side = false, module }: { side?: boolean; module?: 'shifts' | 'workouts' | 'recomp' | 'tea' | 'meals' } = $props();
  const mod = $derived(module ?? (ui.route.view === 'shifts' || ui.route.view === 'workouts' || ui.route.view === 'recomp' || ui.route.view === 'tea' || ui.route.view === 'meals' ? ui.route.view : null));
  const ML: [MlView, string, string][] = [
    ['week', 'Week', 'plan'],
    ['library', 'Library', 'library'],
    ['plan', 'Plan v7', 'book'],
    ['favs', 'Favourites', 'star'],
    ['mine', 'Your recipes', 'edit'],
    ['discover', 'Discover', 'search'],
    ['shop', 'Shopping', 'shop'],
  ];
  const mlCur = $derived(ml.view === 'recipe' ? ml.from : ml.view === 'credits' ? 'library' : ml.view === 'swap' ? 'week' : ml.view === 'edit' || ml.view === 'link' ? 'mine' : ml.view);
  function goMl(v: MlView) {
    if (ui.route.view !== 'meals') ui.go('meals');
    ml.go(v);
  }
  const TT: [TtView, string, string][] = [
    ['list', 'Teas', 'tea'],
    ['timer', 'Timer', 'timer'],
    ['settings', 'Settings', 'settings'],
  ];
  const ttParent: Partial<Record<TtView, TtView>> = { detail: 'list', credits: 'settings' };
  const ttCur = $derived(ttParent[tt.view] ?? tt.view);
  function goTt(v: TtView) {
    if (ui.route.view !== 'tea') ui.go('tea');
    tt.go(v);
  }
  const RC: [RcView, string, string][] = [
    ['log', 'Daily log', 'log'],
    // Track (GPS walks and bike rides) is Android only (and the browser, for development)
    ...(isTauri ? [] : ([['track', 'Track', 'route']] as [RcView, string, string][])),
    ['targets', 'Targets', 'targets'],
    ['menu', 'Menu', 'menu'],
    ['recipes', 'Recipes', 'recipes'],
    ['shop', 'Shopping', 'shop'],
    ['plan', 'Plan v7', 'book'],
  ];
  function goRc(v: RcView) {
    if (ui.route.view !== 'recomp') ui.go('recomp');
    rc.go(v);
  }

  const SC: [ScView, string][] = [
    ['today', 'Today'],
    ['week', 'Week'],
    ['month', 'Month'],
    ['roster', 'Roster'],
    ['settings', 'Settings'],
  ];
  const KT: [KtView, string, string][] = [
    ['today', 'Today', 'today'],
    ['plan', 'Week plan', 'plan'],
    ['train', 'Train', 'train'],
    ['library', 'Library', 'library'],
    ['progress', 'Progress', 'progress'],
    ['body', 'Body log', 'body'],
    ['equipment', 'Equipment', 'equipment'],
    ['settings', 'Settings', 'settings'],
  ];
  const ktParent: Partial<Record<KtView, KtView>> = { preview: 'train', 'programme-new': 'train', programme: 'train', exercise: 'library', 'exercise-edit': 'library', session: 'progress', more: 'today' };
  const ktCur = $derived(ktParent[kt.route.view] ?? kt.route.view);

  function goSc(v: ScView) {
    if (ui.route.view !== 'shifts') ui.go('shifts');
    sc.go(v);
  }
  function goKt(v: KtView) {
    if (ui.route.view !== 'workouts') ui.go('workouts');
    kt.go(v);
  }
</script>

{#if mod === 'shifts'}
  <div class={side ? 'sub' : 'subnav'} role="navigation" aria-label={L('Shifts screens')} style="--mod:var(--m-shifts)">
    {#each SC as [v, l] (v)}
      <button aria-current={ui.route.view === 'shifts' && sc.view === v ? 'page' : undefined} onclick={() => goSc(v)}>{#if !side}<ScIcon name={v} size={18} />{/if}{L(l)}</button>
    {/each}
  </div>
{:else if mod === 'recomp'}
  <div class={side ? 'sub' : 'subnav'} role="navigation" aria-label={L('Recomp screens')} style="--mod:var(--m-recomp)">
    {#each RC as [v, l, ic] (v)}
      <button aria-current={ui.route.view === 'recomp' && rc.view === v ? 'page' : undefined} onclick={() => goRc(v)}>{#if !side}<Icon name={ic} size={18} />{/if}{L(l)}</button>
    {/each}
  </div>
{:else if mod === 'tea'}
  <div class={side ? 'sub' : 'subnav'} role="navigation" aria-label={L('Tea screens')} style="--mod:var(--m-tea)">
    {#each TT as [v, l, ic] (v)}
      <button aria-current={ui.route.view === 'tea' && ttCur === v ? 'page' : undefined} onclick={() => goTt(v)}>{#if !side}<Icon name={ic} size={18} />{/if}{L(l)}</button>
    {/each}
  </div>
{:else if mod === 'meals'}
  <div class={side ? 'sub' : 'subnav'} role="navigation" aria-label={L('Meals screens')} style="--mod:var(--m-meals)">
    {#each ML as [v, l, ic] (v)}
      <button aria-current={ui.route.view === 'meals' && mlCur === v ? 'page' : undefined} onclick={() => goMl(v)}>{#if !side}<Icon name={ic} size={18} />{/if}{L(l)}</button>
    {/each}
  </div>
{:else if mod === 'workouts'}
  <div class={side ? 'sub' : 'subnav'} role="navigation" aria-label={L('Workouts screens')} style="--mod:var(--m-workouts)">
    {#each KT as [v, l, ic] (v)}
      <button aria-current={ui.route.view === 'workouts' && ktCur === v ? 'page' : undefined} onclick={() => goKt(v)}>{#if !side}<KtIcon name={ic} size={18} />{/if}{L(l)}</button>
    {/each}
  </div>
{/if}
