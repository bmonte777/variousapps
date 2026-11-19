<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from './lib/i18n';
  import { settings, saveSettings } from './lib/settings.svelte';
  import { data, loadAll } from './lib/store.svelte';
  import { startSync, sync, syncNow } from './lib/sync.svelte';
  import { addSample } from './lib/sample';
  import { applyTheme, goHome, initUi, themeNow, ui } from './lib/ui.svelte';
  import Icon from './ui/common/Icon.svelte';
  import Today from './ui/field/Today.svelte';
  import JobFile from './ui/field/JobFile.svelte';
  import Console from './ui/field/Console.svelte';
  import Batteries from './ui/field/Batteries.svelte';
  import Permissions from './ui/field/Permissions.svelte';
  import Office from './ui/office/Office.svelte';
  import Settings from './ui/Settings.svelte';

  // test hook (local only)
  (window as unknown as { spanlumeOps: unknown }).spanlumeOps = { ui, settings, data, addSample };

  onMount(async () => {
    initUi();
    await loadAll();
    goHome();
    startSync();
  });

  $effect(() => {
    void settings.theme;
    void settings.uiLang;
    void ui.systemDark;
    applyTheme();
  });

  function setTheme(v: 'day' | 'night') {
    settings.theme = v;
    saveSettings();
  }
  function setMode(m: 'field' | 'office') {
    settings.mode = m;
    saveSettings();
    goHome();
  }
  const syncLabel = $derived(
    sync.running
      ? t('Syncing…')
      : sync.lastError
        ? t('Sync problem')
        : data.queue.length
          ? t('{n} to send', { n: data.queue.length })
          : sync.lastAt
            ? t('Synced {time}', { time: new Date(sync.lastAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) })
            : t('Not connected'),
  );
  const syncClass = $derived(sync.lastError ? 'sp-chip sp-chip--warn' : data.queue.length ? 'sp-chip sp-chip--due' : sync.lastAt ? 'sp-chip sp-chip--ok' : 'sp-chip');
</script>

<div class="shell">
  <header class="top">
    <button class="brand" onclick={goHome} aria-label={t('Home')}>
      <Icon name="logo" size={30} />
      <span class="word"><span>span</span><b>lume</b></span>
      <span class="app">Ops</span>
    </button>
    <div class="sp-seg" role="group" aria-label={t('Mode')}>
      <button aria-pressed={settings.mode === 'field'} onclick={() => setMode('field')}><Icon name="field" size={18} /><span class="lbl">{t('Field')}</span></button>
      <button aria-pressed={settings.mode === 'office'} onclick={() => setMode('office')}><Icon name="office" size={18} /><span class="lbl">{t('Office')}</span></button>
    </div>
    <span class="sp-spacer"></span>
    <button class={syncClass} onclick={() => void syncNow()} title={sync.lastError || t('Sync now')}><Icon name="sync" size={14} />{syncLabel}</button>
    <div class="sp-toggle" role="group" aria-label={t('Day or Night mode')}>
      <button class="day" aria-pressed={themeNow() === 'day'} aria-label={t('Day')} onclick={() => setTheme('day')}><Icon name="day" size={17} /></button>
      <button class="night" aria-pressed={themeNow() === 'night'} aria-label={t('Night')} onclick={() => setTheme('night')}><Icon name="night" size={17} /></button>
    </div>
    <button class="sp-btn sp-btn--secondary sp-btn--sm" aria-label={t('Settings')} onclick={() => (ui.view = 'settings')}><Icon name="settings" size={18} /></button>
  </header>

  <main class="body">
    {#if !data.ready}
      <div class="sp-empty">{t('Opening…')}</div>
    {:else if ui.view === 'settings'}
      <Settings />
    {:else if ui.view === 'office'}
      <Office />
    {:else if ui.view === 'job'}
      <JobFile />
    {:else if ui.view === 'console'}
      <Console />
    {:else if ui.view === 'batteries'}
      <Batteries />
    {:else if ui.view === 'permissions'}
      <Permissions />
    {:else}
      <Today />
    {/if}
  </main>

  {#if ui.toast}
    <div class="sp-toast" role="status">{ui.toast}</div>
  {/if}
</div>

<style>
  .shell { height: 100%; display: flex; flex-direction: column; }
  .top { flex: none; display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 0 16px; padding-top: env(safe-area-inset-top); border-bottom: 1px solid var(--line); background: var(--surface); flex-wrap: wrap; }
  .brand { display: flex; align-items: center; gap: 8px; background: none; border: 0; cursor: pointer; padding: 6px 4px; color: var(--ink); }
  .word { font: 400 19px/1 var(--font-display); letter-spacing: -0.01em; }
  .word b { font-weight: 800; }
  .app { font: 600 11px/1 var(--font-sans); letter-spacing: .08em; text-transform: uppercase; color: var(--ink-muted); border: 1px solid var(--line-strong); border-radius: 4px; padding: 3px 5px; }
  .sp-seg { display: inline-flex; border: 1px solid var(--line-strong); border-radius: var(--radius-md); overflow: hidden; }
  .sp-seg button { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px; border: 0; background: var(--surface-raised); color: var(--ink); font: 600 14px/1 var(--font-sans); cursor: pointer; }
  .sp-seg button + button { border-left: 1px solid var(--line-strong); }
  .sp-seg button[aria-pressed='true'] { background: var(--ink); color: var(--surface); }
  .body { flex-grow: 1; min-height: 0; display: flex; flex-direction: column; }
  button.sp-chip { cursor: pointer; }
  @media (max-width: 640px) { .lbl, .app { display: none; } .word { font-size: 16px; } }
</style>
