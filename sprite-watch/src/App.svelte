<script lang="ts">
  import { App as CapApp } from '@capacitor/app';
  import { onMount } from 'svelte';
  import { boot, currentSite, data, isNight, live, refresh, restyle, saveSettings, settings, ui, watchSystemTheme, type Tab } from './lib/store.svelte.ts';
  import Icon from './ui/Icon.svelte';
  import SitesSheet from './ui/SitesSheet.svelte';
  import Guide from './ui/views/Guide.svelte';
  import MapTab from './ui/views/MapTab.svelte';
  import Settings from './ui/views/Settings.svelte';
  import Timeline from './ui/views/Timeline.svelte';
  import Tonight from './ui/views/Tonight.svelte';

  const tabs: { id: Tab; label: string; icon: 'bolt' | 'map' | 'clock' | 'book' | 'gear' }[] = [
    { id: 'tonight', label: 'Tonight', icon: 'bolt' },
    { id: 'map', label: 'Map', icon: 'map' },
    { id: 'timeline', label: 'Hours', icon: 'clock' },
    { id: 'guide', label: 'Guide', icon: 'book' },
    { id: 'settings', label: 'Settings', icon: 'gear' },
  ];

  onMount(() => {
    watchSystemTheme();
    void boot();
    // refresh when the app comes back and the forecast is getting old
    const sub = CapApp.addListener('resume', () => {
      if (data.forecast && Date.now() - data.forecast.fetchedAt > 30 * 60 * 1000) void refresh();
    });
    // Android back button: close the sheet, or go back to the Tonight tab, before leaving
    const back = CapApp.addListener('backButton', () => {
      if (ui.sites) ui.sites = false;
      else if (ui.tab !== 'tonight') ui.tab = 'tonight';
      else void CapApp.exitApp();
    });
    return () => {
      void sub.then((s) => s.remove());
      void back.then((s) => s.remove());
    };
  });

  let mainEl: HTMLElement | undefined = $state();
  $effect(() => {
    void ui.tab;
    mainEl?.scrollTo({ top: 0, behavior: 'instant' });
  });

  function toggleMode() {
    settings.mode = isNight() ? 'day' : 'night';
    saveSettings();
    restyle();
  }
</script>

<div class="shell">
  <header class="top">
    <div class="grow">
      <button class="site-chip" onclick={() => (ui.sites = true)} aria-label="Change observing site">
        <Icon name="pin" size={18} />
        <span>{currentSite().name}</span>
      </button>
    </div>
    <button class="icon-btn" onclick={refresh} aria-label="Refresh forecast" disabled={live.loading}>
      <span class:spin={live.loading} style="display:grid"><Icon name="refresh" size={20} /></span>
    </button>
    <button class="icon-btn" onclick={toggleMode} aria-label={isNight() ? 'Switch to day mode' : 'Switch to night mode'}>
      <Icon name={isNight() ? 'sun' : 'moon'} size={20} />
    </button>
  </header>

  <main class:flush={ui.tab === 'map'} bind:this={mainEl}>
    {#if ui.tab === 'tonight'}
      <Tonight />
    {:else if ui.tab === 'map'}
      <MapTab />
    {:else if ui.tab === 'timeline'}
      <Timeline />
    {:else if ui.tab === 'guide'}
      <Guide />
    {:else}
      <Settings />
    {/if}
  </main>

  <nav class="nav" aria-label="Sections">
    {#each tabs as t (t.id)}
      <button class:on={ui.tab === t.id} onclick={() => (ui.tab = t.id)} aria-current={ui.tab === t.id ? 'page' : undefined}>
        <Icon name={t.icon} size={22} />
        {t.label}
      </button>
    {/each}
  </nav>
</div>

{#if ui.sites}
  <SitesSheet onclose={() => (ui.sites = false)} />
{/if}
