<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from './lib/i18n.svelte';
  import { isAndroid } from './lib/platform';
  import { settings } from './lib/settings.svelte';
  import { gistState } from './lib/synccheck.svelte';
  import { ui } from './lib/ui.svelte';
  import Nav from './ui/Nav.svelte';
  import ModuleView from './ui/views/ModuleView.svelte';
  import Settings from './ui/views/Settings.svelte';
  import Today from './ui/views/Today.svelte';

  $effect(() => {
    void settings.theme;
    void settings.mode;
    void ui.systemDark;
    ui.apply();
  });
  $effect(() => {
    document.documentElement.lang = settings.lang === 'pt' ? 'pt-PT' : 'en';
    document.title = t('app.name');
  });

  // hook for automated screenshots and tests (local only)
  (window as unknown as { recompHub: unknown }).recompHub = { ui, settings, gistState };

  onMount(() => {
    if (isAndroid) {
      import('@capacitor/app').then(({ App }) => {
        App.addListener('backButton', () => {
          if (!ui.back()) App.minimizeApp();
        });
      });
    }
  });
</script>

<div class="app" class:narrow={!ui.wide}>
  {#if ui.wide}<Nav />{/if}
  <main class="content">
    {#key ui.route.view}
      {#if ui.route.view === 'today'}<Today />
      {:else if ui.route.view === 'settings'}<Settings />
      {:else}<ModuleView id={ui.route.view} />
      {/if}
    {/key}
  </main>
  {#if !ui.wide}<Nav />{/if}
</div>

{#if ui.toast}
  <div class="toast" class:error={ui.toast.kind === 'error'} role="status">{ui.toast.text}</div>
{/if}
