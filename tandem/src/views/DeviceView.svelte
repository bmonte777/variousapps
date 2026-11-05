<script lang="ts">
  import { app, deviceName, settings, startMirror, stopMirror, type Tab, type TabView } from '../lib/state.svelte';
  import Icon from '../ui/Icon.svelte';
  import ScreenStage from '../ui/ScreenStage.svelte';
  import FilesPane from '../ui/FilesPane.svelte';

  let { tab, visible, online, toggleFullscreen }: { tab: Tab; visible: boolean; online: boolean; toggleFullscreen: () => void } = $props();

  const views: { id: TabView; label: string; icon: string }[] = [
    { id: 'screen', label: 'Screen', icon: 'mirror' },
    { id: 'split', label: 'Both', icon: 'split' },
    { id: 'files', label: 'Files', icon: 'folder' },
  ];

  const showStage = $derived(tab.view !== 'files' || app.fullscreen);
  const showFiles = $derived(tab.view !== 'screen' && !app.fullscreen);
  const s = $derived(tab.session);

  // Drag the divider to size the files panel.
  let dragging = $state(false);
  function startResize(e: PointerEvent) {
    dragging = true;
    const startX = e.clientX;
    const startW = settings.filesWidth;
    const move = (ev: PointerEvent) => {
      settings.filesWidth = Math.max(320, Math.min(window.innerWidth - 360, startW - (ev.clientX - startX)));
    };
    const up = () => {
      dragging = false;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
</script>

<div class="device-view" class:resizing={dragging}>
  {#if !app.fullscreen}
    <div class="strip">
      <div class="seg" role="tablist" aria-label="Layout">
        {#each views as v}
          <button role="tab" aria-selected={tab.view === v.id} class:on={tab.view === v.id} onclick={() => (tab.view = v.id)}>
            <Icon name={v.icon} size={15} />{v.label}
          </button>
        {/each}
      </div>
      <div class="status">
        {#if !online}
          <span class="pill warn"><Icon name="plug" size={14} />Disconnected — plug {deviceName(tab.serial)} back in</span>
        {:else if s?.state === 'live'}
          <span class="pill ok"><span class="dot"></span>Live</span>
          <span class="mono stat" title="Frames per second">{s.fps} fps</span>
          <span class="mono stat" title="Picture size">{s.frame.width} × {s.frame.height}</span>
          <span class="mono stat" title="Data over the cable">{s.mbps.toFixed(1)} Mbit/s</span>
          <span class="stat muted">{s.codecLabel}</span>
          {#if s.audio === 'on'}<span class="stat muted">Sound on</span>{:else if s.audio === 'unavailable'}<span class="stat muted" title="Sound needs Android 11 or newer">No sound</span>{/if}
        {:else if s?.state === 'starting'}
          <span class="pill">Connecting…</span>
        {/if}
      </div>
      <div class="end">
        {#if online}
          {#if s && (s.state === 'live' || s.state === 'starting')}
            <button class="btn" onclick={() => stopMirror(tab)}><Icon name="stop" size={15} />Stop mirroring</button>
          {:else}
            <button class="btn primary" onclick={() => { startMirror(tab); }}><Icon name="mirror" size={15} />Mirror screen</button>
          {/if}
        {/if}
      </div>
    </div>
  {/if}

  <div class="panes" style:--files-w="{settings.filesWidth}px" class:split={showStage && showFiles} class:only-files={!showStage}>
    <section class="stage-pane" class:gone={!showStage}>
      <ScreenStage {tab} {visible} {online} {toggleFullscreen} />
    </section>
    {#if showStage && showFiles}
      <div class="divider" role="separator" aria-orientation="vertical" onpointerdown={startResize}></div>
    {/if}
    {#if showFiles}
      <section class="files-pane">
        <FilesPane {tab} {online} wide={!showStage} />
      </section>
    {/if}
  </div>
</div>

<style>
  .device-view {
    height: 100%;
    display: grid;
    grid-template-rows: auto 1fr;
    min-height: 0;
  }
  .device-view.resizing {
    cursor: col-resize;
    user-select: none;
  }
  .strip {
    display: flex;
    align-items: center;
    gap: 16px;
    height: 46px;
    padding: 0 12px;
    border-bottom: 1px solid var(--line);
    background: color-mix(in srgb, var(--surface) 70%, var(--bg));
  }
  .seg {
    display: flex;
    padding: 3px;
    gap: 2px;
    border-radius: calc(var(--radius) * 0.8);
    background: var(--bg);
    border: 1px solid var(--line);
  }
  .seg button {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 12px;
    border: none;
    border-radius: calc(var(--radius) * 0.6);
    background: none;
    color: var(--text-2);
    font-weight: 550;
    font-size: 13px;
  }
  .seg button.on {
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 1px 2px color-mix(in srgb, var(--text) 18%, transparent);
  }
  .status {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    font-size: 12.5px;
  }
  .stat {
    color: var(--text);
  }
  .stat.muted {
    color: var(--text-2);
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    border-radius: 12px;
    background: var(--surface-2);
    font-weight: 600;
    font-size: 12px;
  }
  .pill.ok {
    color: var(--ok);
    background: color-mix(in srgb, var(--ok) 13%, transparent);
  }
  .pill.warn {
    color: var(--danger);
    background: color-mix(in srgb, var(--danger) 12%, transparent);
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: currentColor;
  }
  .panes {
    display: grid;
    grid-template-columns: 1fr;
    min-height: 0;
  }
  .panes.split {
    grid-template-columns: 1fr 6px var(--files-w);
  }
  .stage-pane,
  .files-pane {
    min-width: 0;
    min-height: 0;
    position: relative;
  }
  .stage-pane.gone {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    visibility: hidden;
  }
  .divider {
    cursor: col-resize;
    background: var(--line);
    background-clip: content-box;
    padding: 0 2.5px;
  }
  .divider:hover {
    background-color: var(--accent);
  }
  .files-pane {
    background: var(--surface);
  }
</style>
