<script lang="ts">
  import { onMount } from 'svelte';
  import { App as CapApp } from '@capacitor/app';
  import { app, back, init, recheckPermission, refreshRoots, reload, selected, selectedEntries, copySelected, paste, deleteSelected, renameEntry, selectAll, visibleEntries, clearSelection, up, msg, toast } from './lib/app.svelte';
  import { settings, watchSynced } from './lib/settings.svelte';
  import { applyTheme, themeById } from './lib/themes';
  import { isAndroid } from './lib/platform';
  import { pull, push, syncConfigured } from './lib/sync';
  import Sidebar from './ui/Sidebar.svelte';
  import Toolbar from './ui/Toolbar.svelte';
  import FileList from './ui/FileList.svelte';
  import Dock from './ui/Dock.svelte';
  import Dialogs from './ui/Dialogs.svelte';
  import Viewer from './ui/Viewer.svelte';
  import Settings from './ui/Settings.svelte';
  import TrashView from './ui/TrashView.svelte';
  import Gate from './ui/Gate.svelte';

  let systemDark = $state(typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches);
  const mode = $derived(settings.mode === 'auto' ? (systemDark ? 'night' : 'day') : settings.mode);

  $effect(() => {
    applyTheme(themeById(settings.theme), mode);
  });

  let pushTimer: ReturnType<typeof setTimeout> | undefined;
  onMount(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onMq = () => (systemDark = mq.matches);
    mq.addEventListener('change', onMq);

    void init().catch((e) => toast(msg(e), 'error'));

    watchSynced(() => {
      if (!syncConfigured()) return;
      clearTimeout(pushTimer);
      pushTimer = setTimeout(() => void push().catch(() => {}), 2500);
    });
    if (syncConfigured()) void pull().catch(() => {});

    const resume = () => {
      void recheckPermission();
      void refreshRoots();
    };
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && resume());
    window.addEventListener('focus', resume);
    let h: { remove: () => void } | undefined;
    if (isAndroid) {
      void CapApp.addListener('backButton', () => {
        if (!back()) void CapApp.exitApp();
      }).then((x) => (h = x));
      void CapApp.addListener('resume', resume);
    }
    return () => {
      mq.removeEventListener('change', onMq);
      h?.remove();
    };
  });

  function key(e: KeyboardEvent) {
    const t = e.target as HTMLElement;
    if (t?.closest('input, textarea') && e.key !== 'Escape') return;
    if (app.viewer || app.dialog || app.settingsOpen) {
      if (e.key === 'Escape') {
        e.preventDefault();
        back();
      }
      return;
    }
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') back();
    else if (mod && e.key.toLowerCase() === 'a') (e.preventDefault(), selectAll(visibleEntries()));
    else if (mod && e.key.toLowerCase() === 'c') selectedEntries().length && (e.preventDefault(), copySelected(false));
    else if (mod && e.key.toLowerCase() === 'x') selectedEntries().length && (e.preventDefault(), copySelected(true));
    else if (mod && e.key.toLowerCase() === 'v') (e.preventDefault(), void paste());
    else if (e.key === 'Delete') void deleteSelected();
    else if (e.key === 'F2') selectedEntries().length === 1 && void renameEntry(selectedEntries()[0]);
    else if (e.key === 'F5') (e.preventDefault(), void reload());
    else if (e.altKey && e.key === 'ArrowLeft') (e.preventDefault(), back());
    else if (e.altKey && e.key === 'ArrowUp') (e.preventDefault(), void up());
    else if (e.key === 'Backspace') back();
  }
</script>

<svelte:window onkeydown={key} />

{#if !app.ready}
  <div class="state" style="height:100dvh"><h2>Drawer</h2><p>Opening your storage…</p></div>
{:else if app.gate}
  <Gate />
{:else}
  <div class="shell">
    <Sidebar />
    <div class="main">
      {#if app.view === 'trash'}
        <TrashView />
      {:else}
        <Toolbar />
        <FileList />
      {/if}
      <Dock />
    </div>
  </div>
  {#if app.settingsOpen}<Settings />{/if}
  <Viewer />
  <Dialogs />
{/if}

<div class="toasts" aria-live="polite">
  {#each app.toasts as t (t.id)}<div class="toast" class:error={t.kind === 'error'} role={t.kind === 'error' ? 'alert' : 'status'}>{t.text}</div>{/each}
</div>
