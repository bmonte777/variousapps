<script lang="ts">
  // The screens inside Shifts and Workouts: a row of chips under the title on the phone,
  // a list under the module in the side panel on the tablet and PC.
  import { ui } from '../lib/ui.svelte';
  import { L } from '../lib/tr.svelte';
  import { ui as sc, type View as ScView } from '../modules/shiftclock/lib/ui.svelte';
  import { ui as kt, type View as KtView } from '../modules/kettle/lib/ui.svelte';
  import ScIcon from '../modules/shiftclock/ui/Icon.svelte';
  import KtIcon from '../modules/kettle/ui/Icon.svelte';

  let { side = false, module }: { side?: boolean; module?: 'shifts' | 'workouts' } = $props();
  const mod = $derived(module ?? (ui.route.view === 'shifts' || ui.route.view === 'workouts' ? ui.route.view : null));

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
{:else if mod === 'workouts'}
  <div class={side ? 'sub' : 'subnav'} role="navigation" aria-label={L('Workouts screens')} style="--mod:var(--m-workouts)">
    {#each KT as [v, l, ic] (v)}
      <button aria-current={ui.route.view === 'workouts' && ktCur === v ? 'page' : undefined} onclick={() => goKt(v)}>{#if !side}<KtIcon name={ic} size={18} />{/if}{L(l)}</button>
    {/each}
  </div>
{/if}
