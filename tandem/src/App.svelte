<script lang="ts">
  import { onMount } from 'svelte';
  import { api, onFileDrop, setAlwaysOnTop, setFullscreen } from './lib/api';
  import { applyTheme } from './lib/themes';
  import { app, closeTab, deviceName, initApp, isTablet, saveSettings, settings, toast } from './lib/state.svelte';
  import Icon from './ui/Icon.svelte';
  import HomeView from './views/HomeView.svelte';
  import DeviceView from './views/DeviceView.svelte';
  import SettingsDialog from './ui/SettingsDialog.svelte';
  import TransferTray from './ui/TransferTray.svelte';
  import Toasts from './ui/Toasts.svelte';

  // ---- theme: Day / Night / follow Windows
  let systemDark = $state(typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches);
  const mode = $derived(settings.mode === 'auto' ? (systemDark ? 'night' : 'day') : settings.mode);
  $effect(() => applyTheme(settings.theme, mode));
  $effect(() => {
    JSON.stringify(settings);
    saveSettings();
  });

  function cycleMode() {
    settings.mode = settings.mode === 'auto' ? (systemDark ? 'day' : 'night') : settings.mode === 'day' ? 'night' : settings.mode === 'night' ? 'auto' : 'day';
  }
  const modeLabel = $derived(settings.mode === 'auto' ? 'Following Windows' : settings.mode === 'day' ? 'Day' : 'Night');

  // ---- files dragged in from Explorer
  let dropTarget = $state<HTMLElement | null>(null);

  function targetAt(x: number, y: number): HTMLElement | null {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    return (el?.closest('[data-drop]') as HTMLElement | null) ?? null;
  }

  async function handleDrop(paths: string[], target: HTMLElement | null) {
    if (!target || !paths.length) {
      if (paths.length) toast('Drop files on a device\'s screen or its file list.', 'info');
      return;
    }
    const [kind, serial, ...rest] = (target.dataset.drop ?? '').split('|');
    const dir = rest.join('|');
    if (kind === 'screen') {
      const apks = paths.filter((p) => p.toLowerCase().endsWith('.apk'));
      const others = paths.filter((p) => !p.toLowerCase().endsWith('.apk'));
      for (const apk of apks) {
        toast(`Installing ${apk.split(/[\\/]/).pop()}…`);
        api
          .installApk(serial, apk)
          .then(() => toast(`Installed ${apk.split(/[\\/]/).pop()}`, 'ok'))
          .catch((e) => toast(String(e), 'error'));
      }
      if (others.length) {
        await api.upload(serial, others, '/sdcard/Download');
        toast(`Copying to Downloads on ${deviceName(serial)}`, 'info');
      }
    } else if (kind === 'files' || kind === 'folder') {
      await api.upload(serial, paths, dir);
    }
  }

  onMount(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onMq = () => (systemDark = mq.matches);
    mq.addEventListener('change', onMq);
    initApp().catch((e) => toast(String(e), 'error'));
    let unlisten: (() => void) | null = null;
    onFileDrop((e) => {
      if (e.type === 'leave') {
        dropTarget?.classList.remove('drop-hover');
        dropTarget = null;
        return;
      }
      const t = targetAt(e.x, e.y);
      if (t !== dropTarget) {
        dropTarget?.classList.remove('drop-hover');
        t?.classList.add('drop-hover');
        dropTarget = t;
      }
      if (e.type === 'drop') {
        dropTarget?.classList.remove('drop-hover');
        handleDrop(e.paths, t);
        dropTarget = null;
      }
    }).then((u) => (unlisten = u));

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.ctrlKey && e.key === 'Tab') {
        e.preventDefault();
        const ids = ['home', ...app.tabs.map((t) => t.serial)];
        const i = ids.indexOf(app.active);
        app.active = ids[(i + (e.shiftKey ? ids.length - 1 : 1)) % ids.length];
      } else if (e.key === 'Escape' && app.fullscreen) {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      mq.removeEventListener('change', onMq);
      window.removeEventListener('keydown', onKey);
      unlisten?.();
    };
  });

  async function toggleFullscreen() {
    app.fullscreen = !app.fullscreen;
    await setFullscreen(app.fullscreen);
  }

  async function toggleOnTop() {
    app.onTop = !app.onTop;
    await setAlwaysOnTop(app.onTop);
  }

  const onlineCount = $derived(app.devices.filter((d) => d.state === 'device').length);
  const isOnline = (serial: string) => app.devices.some((d) => d.serial === serial && d.state === 'device');
</script>

<div class="shell" class:fullscreen={app.fullscreen}>
  {#if !app.fullscreen}
    <header class="topbar">
      <div class="brand">
        <img src="./icon.png" alt="" width="22" height="22" />
        <span>Tandem</span>
      </div>
      <nav class="tabs" aria-label="Devices">
        <button class="tab" class:active={app.active === 'home'} onclick={() => (app.active = 'home')}>
          <Icon name="usb" size={16} />
          <span>Devices</span>
          <span class="count mono">{onlineCount}</span>
        </button>
        {#each app.tabs as tab (tab.serial)}
          <div class="tab device" class:active={app.active === tab.serial} class:offline={!isOnline(tab.serial)}>
            <button class="tab-main" onclick={() => (app.active = tab.serial)} title={isOnline(tab.serial) ? '' : 'Disconnected — plug the cable back in'}>
              <Icon name={isTablet(tab.serial) ? 'tablet' : 'phone'} size={16} />
              <span class="name">{deviceName(tab.serial)}</span>
              {#if tab.session?.state === 'live'}<span class="live" title="Mirroring"></span>{/if}
              {#if tab.session?.recording}<span class="rec" title="Recording"></span>{/if}
            </button>
            <button class="tab-close" aria-label="Close tab" onclick={() => closeTab(tab.serial)}><Icon name="x" size={13} /></button>
          </div>
        {/each}
      </nav>
      <div class="actions">
        <button class="icon-btn" class:on={app.onTop} onclick={toggleOnTop} title="Keep Tandem above other windows">
          <Icon name="pin" />
        </button>
        <button class="mode" onclick={cycleMode} title="Display mode: {modeLabel}">
          <Icon name={settings.mode === 'auto' ? 'auto' : settings.mode === 'day' ? 'sun' : 'moon'} size={16} />
          <span>{settings.mode === 'auto' ? 'Auto' : settings.mode === 'day' ? 'Day' : 'Night'}</span>
        </button>
        <button class="icon-btn" onclick={() => (app.settingsOpen = true)} title="Settings"><Icon name="gear" /></button>
      </div>
    </header>
  {/if}

  <main>
    <div class="view" hidden={app.active !== 'home'}>
      <HomeView />
    </div>
    {#each app.tabs as tab (tab.serial)}
      <div class="view" hidden={app.active !== tab.serial}>
        <DeviceView {tab} visible={app.active === tab.serial} online={isOnline(tab.serial)} {toggleFullscreen} />
      </div>
    {/each}
  </main>

  <TransferTray />
  <Toasts />
  {#if app.settingsOpen}<SettingsDialog onclose={() => (app.settingsOpen = false)} />{/if}
</div>

<style>
  .shell {
    height: 100%;
    display: grid;
    grid-template-rows: var(--topbar) 1fr;
  }
  .shell.fullscreen {
    grid-template-rows: 1fr;
  }
  .topbar {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 8px 0 14px;
    background: var(--surface);
    border-bottom: 1px solid var(--line);
    min-width: 0;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
    font-family: var(--font-display);
    font-weight: 700;
    letter-spacing: -0.01em;
    font-size: 15px;
    padding-right: 8px;
  }
  .tabs {
    display: flex;
    align-items: stretch;
    gap: 2px;
    height: 100%;
    overflow-x: auto;
    flex: 1;
    min-width: 0;
    scrollbar-width: none;
  }
  .tab {
    position: relative;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
    border: none;
    background: none;
    color: var(--text-2);
    font-weight: 550;
    white-space: nowrap;
  }
  .tab.device {
    padding: 0 4px 0 0;
  }
  .tab-main {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 100%;
    padding: 0 6px 0 12px;
    border: none;
    background: none;
    color: inherit;
    font-weight: inherit;
  }
  .tab .name {
    max-width: 180px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .tab:hover {
    color: var(--text);
  }
  .tab.active {
    color: var(--text);
  }
  .tab.active::after {
    content: '';
    position: absolute;
    left: 10px;
    right: 10px;
    bottom: 0;
    height: 2px;
    border-radius: 2px;
    background: var(--accent);
  }
  .tab.offline .tab-main {
    opacity: 0.55;
  }
  .tab-close {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: 6px;
    border: none;
    background: none;
    color: var(--text-2);
    opacity: 0.6;
  }
  .tab-close:hover {
    background: var(--surface-2);
    opacity: 1;
  }
  .count {
    font-size: 11px;
    min-width: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background: var(--surface-2);
    text-align: center;
  }
  .live,
  .rec {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--ok);
  }
  .rec {
    background: var(--danger);
    animation: blink 1.2s steps(2, start) infinite;
  }
  @keyframes blink {
    to {
      visibility: hidden;
    }
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .mode {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    padding: 0 10px;
    border-radius: 15px;
    border: 1px solid var(--line);
    background: var(--bg);
    color: var(--text);
    font-size: 12.5px;
    font-weight: 600;
  }
  main {
    position: relative;
    min-height: 0;
  }
  .view {
    position: absolute;
    inset: 0;
  }
  .view[hidden] {
    display: block !important;
    visibility: hidden;
    pointer-events: none;
  }
</style>
