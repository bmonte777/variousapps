<script lang="ts">
  import { onMount } from 'svelte';
  import { isAndroid } from './lib/platform';
  import { settings } from './lib/settings.svelte';
  import { store } from './lib/store.svelte';
  import { ui } from './lib/ui.svelte';
  import AircraftPanel from './ui/AircraftPanel.svelte';
  import Design from './ui/Design.svelte';
  import BlurPanel from './ui/BlurPanel.svelte';
  import Header from './ui/Header.svelte';
  import HeroResult from './ui/HeroResult.svelte';
  import HowItWorks from './ui/HowItWorks.svelte';
  import NdHelper from './ui/NdHelper.svelte';
  import PanningHelper from './ui/PanningHelper.svelte';
  import PropPreview from './ui/PropPreview.svelte';
  import Settings from './ui/Settings.svelte';
  import ShotPanel from './ui/ShotPanel.svelte';
  import ShutterTable from './ui/ShutterTable.svelte';

  $effect(() => {
    void settings.theme;
    void settings.mode;
    void settings.sun;
    void ui.systemDark;
    ui.apply();
  });

  // Exposed for the screenshot job and for a quick console check. Local only.
  (window as unknown as { propBlur: unknown }).propBlur = { store, ui, settings };

  onMount(() => {
    let remove: (() => void) | null = null;
    if (isAndroid) {
      import('@capacitor/app').then(({ App }) => {
        App.addListener('backButton', () => {
          if (ui.view !== 'calc') ui.go('calc');
          else App.minimizeApp();
        }).then((handle) => (remove = () => handle.remove()));
      });
    }
    return () => remove?.();
  });
</script>

<div class="app">
  {#if ui.view === 'design'}
    <Design />
  {:else}
    <Header />

    {#if ui.view === 'calc'}
    <main class="layout">
      <section class="stage">
        <HeroResult />
        <PropPreview />
      </section>

      <aside class="side" aria-label="Shot controls">
        <AircraftPanel />
        <BlurPanel />
        <ShotPanel />
      </aside>

      <section class="results">
        <ShutterTable />
        <div class="helpers">
          <PanningHelper />
          <NdHelper />
        </div>
        <footer class="foot">
          <span>Presets are starting points. Everything stays on this device.</span>
          <button class="foot-link" onclick={() => ui.go('how')}>How the maths works â†’</button>
        </footer>
      </section>
    </main>
    {:else if ui.view === 'settings'}
      <Settings />
    {:else}
      <HowItWorks />
    {/if}
  {/if}

  {#if ui.toast}
    <div class="toast {ui.toast.kind}" role="status">{ui.toast.text}</div>
  {/if}
</div>

<style>
  .app {
    min-height: 100%;
    background-color: var(--bg);
    background-image: var(--texture);
    background-attachment: fixed;
  }
  .layout {
    display: grid;
    grid-template-columns: 372px minmax(0, 1fr);
    grid-template-areas:
      'side stage'
      'side results';
    gap: 12px;
    align-items: start;
    max-width: 1560px;
    margin: 0 auto;
    padding: 12px 14px 34px;
  }
  .stage {
    grid-area: stage;
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }
  .side {
    grid-area: side;
    display: flex;
    flex-direction: column;
    gap: 10px;
    position: sticky;
    top: 76px;
    max-height: calc(100vh - 88px);
    overflow-y: auto;
    padding-right: 2px;
    scrollbar-width: thin;
  }
  .results {
    grid-area: results;
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }
  .helpers {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    align-items: start;
  }
  .foot {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 2px 2px 8px;
    font-size: 11px;
    color: var(--muted);
  }
  .foot-link {
    border: 0;
    background: transparent;
    color: var(--accent-text);
    font-size: 11px;
    font-weight: 650;
    padding: 0;
  }
  .toast {
    position: fixed;
    left: 50%;
    bottom: 22px;
    transform: translateX(-50%);
    z-index: 80;
    max-width: min(92vw, 540px);
    padding: 11px 15px;
    border-radius: var(--radius);
    background: var(--text);
    color: var(--bg);
    font-weight: 650;
    font-size: 13px;
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.3);
  }
  .toast.error {
    background: var(--danger);
    color: #fff;
  }
  .toast.ok {
    background: var(--ok);
    color: #fff;
  }
  @media (max-width: 1240px) {
    .layout {
      grid-template-columns: 340px minmax(0, 1fr);
    }
    .helpers {
      grid-template-columns: 1fr;
    }
  }
  @media (max-width: 919px) {
    .layout {
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas:
        'stage'
        'side'
        'results';
      gap: 10px;
      padding: 8px 10px 30px;
    }
    .side {
      position: static;
      max-height: none;
      overflow: visible;
      padding-right: 0;
    }
    .helpers {
      grid-template-columns: 1fr;
    }
  }
  :global([data-style='poster']) .app {
    background-attachment: scroll;
  }
</style>
