<script lang="ts">
  import { onMount } from 'svelte';
  import { detectView, onThemeMediaChange } from './lib/bridge';
  import { settings } from './lib/settings.svelte';
  import { applyTheme, prefersDark, resolveNight } from './lib/themes';
  import MainView from './views/MainView.svelte';
  import BreakView from './views/BreakView.svelte';
  import ReminderView from './views/ReminderView.svelte';
  import QuickPause from './views/QuickPause.svelte';

  const route = detectView();
  document.documentElement.dataset.view = route.view;

  let systemDark = $state(prefersDark());
  const night = $derived(resolveNight(settings.mode, systemDark));

  $effect(() => {
    applyTheme(settings.theme, night);
    document.documentElement.dataset.view = route.view;
  });

  onMount(() => {
    let dispose: (() => void) | undefined;
    onThemeMediaChange((dark) => {
      systemDark = dark;
    }).then((fn) => (dispose = fn));
    return () => dispose?.();
  });
</script>

{#if route.view === 'break'}
  <BreakView monitorIndex={route.monitorIndex} />
{:else if route.view === 'reminder'}
  <ReminderView />
{:else if route.view === 'quickpause'}
  <QuickPause />
{:else}
  <MainView />
{/if}
