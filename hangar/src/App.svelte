<script lang="ts">
  import { onMount } from 'svelte';
  import { catalog } from './lib/catalog.svelte';
  import { catchUpReminders, ensurePermission, scheduleQuotaReminders } from './lib/notify';
  import { isAndroid, isTauri, setCloseToTray } from './lib/platform';
  import { repos } from './lib/repos.svelte';
  import { device, shared } from './lib/settings.svelte';
  import { store } from './lib/store.svelte';
  import { startSync } from './lib/sync.svelte';
  import { auth, loadToken } from './lib/token.svelte';
  import { ui } from './lib/ui.svelte';
  import Confirm from './ui/Confirm.svelte';
  import Nav from './ui/Nav.svelte';
  import Toast from './ui/Toast.svelte';
  import TopBar from './ui/TopBar.svelte';
  import Apps from './ui/views/Apps.svelte';
  import Builds from './ui/views/Builds.svelte';
  import Quota from './ui/views/Quota.svelte';
  import Settings from './ui/views/Settings.svelte';

  $effect(() => {
    void shared.theme;
    void shared.mode;
    void ui.systemDark;
    ui.apply();
  });

  // Quota reminders follow every change to the list (scheduled on Android, caught up on Windows).
  let remTimer: ReturnType<typeof setTimeout> | null = null;
  $effect(() => {
    const list = $state.snapshot(store.liveQuota);
    if (remTimer) clearTimeout(remTimer);
    remTimer = setTimeout(() => {
      scheduleQuotaReminders(list);
      catchUpReminders(list);
    }, 1500);
  });

  // Hooks for automated screenshots and tests (local only).
  (window as unknown as { hangar: unknown }).hangar = { catalog, store, ui, repos, shared, device };

  const STALE = 20 * 60 * 1000;

  onMount(() => {
    (async () => {
      await loadToken();
      store.seedQuota();
      startSync();
      if (catalog.apps.length) {
        await catalog.refreshInstalled();
        void catalog.loadIcons();
      }
      if (auth.hasToken && Date.now() - device.lastScan > STALE) await catalog.scan(true);
      else if (auth.hasToken) void catalog.pushWatch();
      if (auth.hasToken && device.notifyBuilds) void ensurePermission();
    })();

    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      catalog.refreshInstalled();
      if (auth.hasToken && Date.now() - device.lastScan > STALE) catalog.scan(true);
    };
    document.addEventListener('visibilitychange', onVisible);

    let timer: ReturnType<typeof setInterval> | null = null;
    let unlisten: (() => void) | null = null;
    if (isTauri) {
      setCloseToTray(device.closeToTray);
      // Windows: keep checking while Hangar runs (also when hidden in the tray).
      timer = setInterval(() => {
        if (auth.hasToken) catalog.scan(true);
        catchUpReminders(store.liveQuota);
      }, 30 * 60 * 1000);
      import('@tauri-apps/api/event').then(async ({ listen }) => {
        unlisten = await listen('tray-check', () => catalog.scan());
      });
    }
    if (isAndroid) {
      import('@capacitor/app').then(({ App }) => {
        App.addListener('backButton', () => {
          if (!ui.back()) App.minimizeApp();
        });
        App.addListener('resume', onVisible);
      });
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      if (timer) clearInterval(timer);
      unlisten?.();
    };
  });
</script>

<div class="app" class:wide={ui.wide}>
  <TopBar />
  <div class="body">
    {#if ui.wide}<Nav />{/if}
    <main class="main">
      {#if ui.tab === 'apps'}
        <Apps />
      {:else if ui.tab === 'builds'}
        <Builds />
      {:else if ui.tab === 'quota'}
        <Quota />
      {:else}
        <Settings />
      {/if}
    </main>
  </div>
  {#if !ui.wide}<Nav />{/if}
  <Toast />
  <Confirm />
</div>

<style>
  .app {
    height: 100%;
    display: flex;
    flex-direction: column;
    background-color: var(--bg);
    background-image: var(--texture);
    background-size: var(--texture-size);
  }
  .body {
    flex: 1;
    min-height: 0;
    display: flex;
  }
  .main {
    flex: 1;
    min-width: 0;
    min-height: 0;
  }
  :global(.scroll) {
    height: 100%;
  }
</style>
