<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from './ui/Icon.svelte';
  import CapturePanel from './ui/CapturePanel.svelte';
  import Library from './ui/Library.svelte';
  import Editor from './ui/Editor.svelte';
  import Settings from './ui/Settings.svelte';
  import RegionPicker from './ui/RegionPicker.svelte';
  import { ui, go, toast, errText, refreshLibrary, entryById, isNight, toggleDayNight, refreshTheme } from './lib/ui.svelte';
  import { settings, saveSettings, fileName, idDate } from './lib/settings.svelte';
  import { isAndroid, isTauri, isPreview, platform } from './lib/platform';
  import { themeById } from './lib/themes';
  import {
    Framegrab,
    captureWindows,
    copyOriginal,
    cropCaptureFile,
    removeCaptures,
    reveal,
    saveExport,
    saveOriginal,
    tauriInvoke,
    type AndroidStatus,
  } from './lib/native';
  import { encodeEntry, formatInfo } from './lib/editor/export';

  let status = $state<AndroidStatus | null>(null);
  const night = $derived(isNight());

  // ---------------------------------------------------------------- capture
  async function capture(mode: 'region' | 'full' | 'all', delay: number) {
    try {
      if (isAndroid) {
        if (!ui.sessionOn) return startSession();
        await Framegrab.capture({ delay: Math.max(1, delay), leave: true });
      } else if (isTauri) {
        await captureWindows(mode, delay, settings.afterCapture === 'save');
      } else {
        toast('In the browser preview there is nothing to capture: open a sample below instead.');
      }
    } catch (e) {
      toast(errText(e), 'error');
    }
  }

  async function onCaptured(id: string, instant: boolean) {
    await refreshLibrary();
    if (isAndroid) return; // Android opens the picker through the "open" event
    if (instant) {
      const e = entryById(id);
      try {
        if (settings.copyOnSave) await copyOriginal(id);
        const info = formatInfo(settings.exportFormat);
        const name = fileName(settings.nameTemplate, info.ext, idDate(id));
        const r =
          settings.exportFormat === 'png' && settings.scale === 1
            ? await saveOriginal(id, name, settings.exportDir)
            : e
              ? await saveExport(await encodeEntry(e, settings.exportFormat, settings.quality, settings.scale), name, settings.exportDir)
              : null;
        if (r) toast(`Saved ${name}${settings.copyOnSave ? ' and copied it' : ''}`, 'ok', r.path ? { label: 'Show in folder', run: () => reveal(r.path!) } : undefined);
      } catch (err) {
        toast(`Could not save the screenshot: ${errText(err)}`, 'error');
      }
      return;
    }
    go({ name: 'editor', id });
  }

  // ---------------------------------------------------------------- Android session
  async function refreshStatus() {
    if (!isAndroid) return;
    try {
      status = await Framegrab.status();
      ui.sessionOn = status.running;
      if (status.pending && (status.pending.id || status.pending.action)) handleOpen(status.pending);
    } catch {
      /* plugin missing in preview */
    }
  }

  async function startSession() {
    try {
      await pushAndroidPrefs();
      const r = await Framegrab.startSession();
      if (!r.granted) {
        toast(r.error ? `Capturing could not start: ${r.error}` : 'Capturing stays off until you allow it.', r.error ? 'error' : 'ok');
      } else {
        ui.sessionOn = true;
        toast('Capturing is on. Go to any app and use the floating button or the notification.');
      }
      setTimeout(refreshStatus, 600);
    } catch (e) {
      toast(errText(e), 'error');
    }
  }

  async function stopSession() {
    await Framegrab.stopSession();
    ui.sessionOn = false;
    setTimeout(refreshStatus, 400);
  }

  async function fix(what: 'overlay' | 'notifications' | 'xiaomi') {
    if (what === 'overlay') await Framegrab.openOverlaySettings();
    else if (what === 'xiaomi') await Framegrab.openXiaomiPermissions();
    else {
      await Framegrab.requestNotifications();
      setTimeout(async () => {
        await refreshStatus();
        if (status && !status.notifications) Framegrab.openAppSettings();
      }, 1500);
    }
  }

  const handled = new Set<string>();
  async function handleOpen(p: { id?: string; pick?: boolean; action?: string }) {
    if (p.action === 'start' && !ui.sessionOn) startSession();
    if (p.id && !handled.has(p.id)) {
      handled.add(p.id);
      await refreshLibrary();
      if (!entryById(p.id)) return;
      go(p.pick ? { name: 'pick', id: p.id } : { name: 'editor', id: p.id });
    }
  }

  async function pushAndroidPrefs() {
    if (!isAndroid) return;
    const n = themeById(settings.theme).night;
    await Framegrab.configure({
      afterCapture: settings.afterCapture,
      bubble: settings.showBubble,
      bubbleSize: settings.bubbleSize,
      bubbleOpacity: settings.bubbleOpacity,
      bubbleDelay: settings.bubbleDelay,
      bubbleBg: n.surface,
      bubbleFg: n.text,
      bubbleAccent: n.accent,
    });
  }

  // ---------------------------------------------------------------- Windows floating button
  async function syncBubble() {
    if (isAndroid) return pushAndroidPrefs();
    if (!isTauri) return;
    let pos: { x?: number; y?: number } = {};
    try {
      pos = JSON.parse(localStorage.getItem('framegrab.bubblePos') || '{}');
    } catch {
      /* default spot */
    }
    try {
      await tauriInvoke('bubble_set', { show: settings.showBubble, x: pos.x ?? null, y: pos.y ?? null, size: settings.bubbleSize });
    } catch (e) {
      toast(`Floating button: ${errText(e)}`, 'error');
    }
  }

  function onAction(a: string) {
    switch (a) {
      case 'region':
      case 'full':
      case 'all':
        return capture(a, 0);
      case 'delay3':
        return capture('region', 3);
      case 'delay5':
        return capture('region', 5);
      case 'delay10':
        return capture('region', 10);
      case 'tray':
        return capture(settings.trayClick, 0);
      case 'bubble-click':
        return capture(settings.bubbleClick, settings.bubbleDelay);
      case 'bubble':
        settings.showBubble = !settings.showBubble;
        saveSettings();
        return syncBubble();
    }
  }

  // ---------------------------------------------------------------- Android area picker
  const pickEntry = $derived(ui.view.name === 'pick' ? entryById(ui.view.id) : undefined);

  $effect(() => {
    if (isAndroid) Framegrab.setImmersive({ on: ui.view.name === 'pick' }).catch(() => {});
  });

  async function pickDone(r: { x: number; y: number; w: number; h: number }) {
    const e = pickEntry;
    if (!e) return go({ name: 'home' });
    try {
      if (!(r.x === 0 && r.y === 0 && r.w >= e.width && r.h >= e.height)) {
        await cropCaptureFile(e.id, r);
        await refreshLibrary();
      }
      go({ name: 'editor', id: e.id });
    } catch (err) {
      toast(`Could not keep that area: ${errText(err)}`, 'error');
      go({ name: 'editor', id: e.id });
    }
  }

  async function pickCancel() {
    const e = pickEntry;
    go({ name: 'home' });
    if (e) {
      await removeCaptures([e.id]);
      await refreshLibrary();
    }
    if (isAndroid) Framegrab.moveToBack();
  }

  // ---------------------------------------------------------------- start
  onMount(() => {
    refreshTheme();
    refreshLibrary();
    const cleanups: (() => void)[] = [];

    if (isTauri) {
      (async () => {
        const { getCurrentWebviewWindow } = await import('@tauri-apps/api/webviewWindow');
        const w = getCurrentWebviewWindow();
        const un = await Promise.all([
          w.listen<string>('action', (e) => onAction(e.payload)),
          w.listen<{ id: string; instant: boolean }>('captured', (e) => onCaptured(e.payload.id, e.payload.instant)),
          w.listen<string>('capture-error', (e) => toast(`Capture failed: ${e.payload}`, 'error')),
        ]);
        cleanups.push(...un);
        tauriInvoke('set_close_to_tray', { on: settings.closeToTray }).catch(() => {});
        syncBubble();
      })();
    }

    if (isAndroid) {
      refreshStatus();
      pushAndroidPrefs();
      (async () => {
        const { App } = await import('@capacitor/app');
        const subs = await Promise.all([
          Framegrab.addListener('captured', (d: { id: string; instant: boolean }) => onCaptured(d.id, d.instant)),
          Framegrab.addListener('open', (d) => handleOpen(d)),
          Framegrab.addListener('session', (d: { running: boolean }) => {
            ui.sessionOn = d.running;
            refreshStatus();
          }),
          App.addListener('resume', () => {
            refreshStatus();
            refreshLibrary();
          }),
          App.addListener('backButton', () => {
            if (ui.view.name === 'pick') pickCancel();
            else if (ui.view.name !== 'home') go({ name: 'home' });
            else App.minimizeApp();
          }),
        ]);
        cleanups.push(...subs.map((s) => () => s.remove()));
      })();
    }

    if (isPreview) {
      const v = new URLSearchParams(location.search).get('view');
      if (v === 'settings') go({ name: 'settings' });
      if (v === 'pick') refreshLibrary().then(() => ui.entries[0] && go({ name: 'pick', id: ui.entries[0].id }));
    }
    return () => cleanups.forEach((f) => f());
  });
</script>

{#if ui.view.name === 'editor'}
  {@const entry = entryById(ui.view.id)}
  {#if entry}
    {#key entry.id}
      <Editor {entry} onClose={() => go({ name: 'home' })} />
    {/key}
  {:else}
    <div class="center">That screenshot is no longer in the library. <button class="ghost" onclick={() => go({ name: 'home' })}>Back</button></div>
  {/if}
{:else if ui.view.name === 'pick' && pickEntry}
  <RegionPicker src={pickEntry.src} imgW={pickEntry.width} imgH={pickEntry.height} confirm={settings.pickerConfirm} loupe={false} onDone={pickDone} onCancel={pickCancel} />
{:else if ui.view.name === 'settings'}
  <Settings onBack={() => go({ name: 'home' })} onBubbleChange={syncBubble} />
{:else}
  <main class="home">
    <header class="top">
      <span class="mark" aria-hidden="true"><Icon name="viewfinder" size={26} stroke={2.2} /></span>
      <h1>Framegrab</h1>
      <div class="grow"></div>
      <button class="icon-btn" onclick={toggleDayNight} aria-label={night ? 'Switch to Day' : 'Switch to Night'} title={night ? 'Day' : 'Night'}>
        <Icon name={night ? 'sun' : 'moon'} />
      </button>
      <button class="icon-btn" onclick={() => go({ name: 'settings' })} aria-label="Settings" title="Settings"><Icon name="settings" /></button>
    </header>
    <CapturePanel {status} onCapture={capture} onStart={startSession} onStop={stopSession} onFix={fix} onBubble={() => syncBubble()} />
    <Library onOpen={(id) => go({ name: 'editor', id })} />
  </main>
{/if}

{#if ui.toast}
  <div class="toast" class:error={ui.toast.kind === 'error'} role="status" aria-live="polite">
    <span>{ui.toast.text}</span>
    {#if ui.toast.action}
      <button
        onclick={() => {
          ui.toast?.action?.run();
          ui.toast = null;
        }}>{ui.toast.action.label}</button
      >
    {/if}
    <button class="x" onclick={() => (ui.toast = null)} aria-label="Dismiss"><Icon name="close" size={16} /></button>
  </div>
{/if}

<style>
  .home {
    max-width: 1180px;
    margin: 0 auto;
    padding: calc(8px + env(safe-area-inset-top)) 24px calc(40px + env(safe-area-inset-bottom));
  }
  .top {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 0 18px;
  }
  .mark {
    color: var(--accent);
  }
  h1 {
    margin: 0;
    font-size: 26px;
    font-weight: var(--display-weight);
    letter-spacing: -0.02em;
  }
  .grow {
    flex: 1;
  }
  .center {
    min-height: 100vh;
    display: grid;
    place-content: center;
    gap: 12px;
    color: var(--muted);
    text-align: center;
  }
  .toast {
    position: fixed;
    z-index: 100;
    left: 50%;
    bottom: calc(24px + env(safe-area-inset-bottom));
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 12px;
    max-width: calc(100vw - 24px);
    padding: 10px 10px 10px 16px;
    border-radius: var(--radius-lg);
    background: var(--text);
    color: var(--bg);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
    font-size: 14.5px;
  }
  .toast.error {
    background: var(--danger);
    color: #fff;
  }
  .toast button {
    border: 0;
    background: transparent;
    color: inherit;
    font: 700 14px var(--font);
    cursor: pointer;
    text-decoration: underline;
  }
  .toast .x {
    text-decoration: none;
    opacity: 0.7;
    display: grid;
    place-items: center;
  }
  @media (max-width: 600px) {
    .home {
      padding-left: 14px;
      padding-right: 14px;
    }
    .top {
      padding-bottom: 12px;
    }
  }
</style>
