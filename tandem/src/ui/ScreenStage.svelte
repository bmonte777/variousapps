<script lang="ts">
  import { onMount } from 'svelte';
  import { api, readClipboard } from '../lib/api';
  import { duration } from '../lib/format';
  import { ACTION, BUTTON, KEY, classifyKey, fitSize, mapPoint } from '../lib/protocol';
  import { QUALITY, app, deviceName, folderFor, settings, startMirror, toast, type Tab } from '../lib/state.svelte';
  import Icon from './Icon.svelte';
  import { copyReport } from '../lib/report';

  async function report() {
    try {
      await copyReport();
      toast('Connection report copied — paste it into the chat with Claude', 'ok', { label: 'Open log folder', run: () => api.openLogFolder() });
    } catch (e) {
      toast(`Couldn't build the report: ${e}`, 'error');
    }
  }

  let { tab, visible, online, toggleFullscreen }: { tab: Tab; visible: boolean; online: boolean; toggleFullscreen: () => void } = $props();

  let stageEl: HTMLDivElement;
  let canvas = $state<HTMLCanvasElement | null>(null);
  let keys = $state<HTMLTextAreaElement | null>(null);
  let box = $state({ width: 0, height: 0 });
  let focused = $state(false);
  let flash = $state(false);
  let now = $state(Date.now());

  const s = $derived(tab.session);
  const RAIL = 52;
  const GAP = 14;
  const PAD = 22;
  const BEZEL = 9;

  // Picture proportions: the live frame, or the device's screen until the first frame arrives.
  const frame = $derived.by(() => {
    if (s && s.frame.width) return s.frame;
    const scr = app.infos[tab.serial]?.screen;
    if (scr) {
      const [w, h] = scr.split('x').map(Number);
      if (w && h) return { width: Math.min(w, h), height: Math.max(w, h) };
    }
    return { width: 1080, height: 2400 };
  });
  const fit = $derived(
    fitSize(
      {
        width: Math.max(0, box.width - PAD * 2 - (app.fullscreen ? 0 : RAIL + GAP) - BEZEL * 2),
        height: Math.max(0, box.height - PAD * 2 - BEZEL * 2),
      },
      frame,
    ),
  );

  // Start a session that was just created (the canvas is needed first).
  const started = new WeakSet<object>();
  $effect(() => {
    if (s && canvas && s.state === 'starting' && !started.has(s)) {
      started.add(s);
      s.attach(canvas);
      s.start();
    }
  });

  onMount(() => {
    const ro = new ResizeObserver(([e]) => (box = { width: e.contentRect.width, height: e.contentRect.height }));
    ro.observe(stageEl);
    const t = setInterval(() => (now = Date.now()), 500);
    return () => {
      ro.disconnect();
      clearInterval(t);
    };
  });

  const live = $derived(!!s && s.state === 'live');

  // ---------------------------------------------------------------- mouse, touch, pen
  let mouseButtons = 0;

  function pos(e: { clientX: number; clientY: number }) {
    const r = canvas!.getBoundingClientRect();
    return mapPoint(e.clientX, e.clientY, r, frame);
  }

  function onPointerDown(e: PointerEvent) {
    if (!live || !s) return;
    keys?.focus({ preventScroll: true });
    e.preventDefault();
    canvas!.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse') {
      if (e.button === 0) {
        mouseButtons |= BUTTON.primary;
        s.mouse(ACTION.down, pos(e), mouseButtons, BUTTON.primary);
      } else if (e.button === 2) {
        if (settings.rightClick === 'back') s.back();
        else if (settings.rightClick === 'menu') s.key(KEY.menu);
      } else if (e.button === 1) {
        if (settings.middleClick === 'home') s.home();
        else if (settings.middleClick === 'recents') s.recents();
      } else if (e.button === 3) {
        s.back();
      } else if (e.button === 4) {
        s.recents();
      }
    } else {
      s.pointer(ACTION.down, BigInt(e.pointerId), pos(e), e.pressure || 1, 0, 0);
    }
  }

  function onPointerMove(e: PointerEvent) {
    if (!live || !s) return;
    if (e.pointerType === 'mouse') {
      if (mouseButtons & BUTTON.primary) {
        for (const ev of e.getCoalescedEvents?.() ?? [e]) s.mouse(ACTION.move, pos(ev), mouseButtons);
      }
    } else if (e.buttons || e.pressure > 0) {
      s.pointer(ACTION.move, BigInt(e.pointerId), pos(e), e.pressure || 1, 0, 0);
    }
  }

  function onPointerUp(e: PointerEvent) {
    if (!live || !s) return;
    if (e.pointerType === 'mouse') {
      if (e.button === 0 && mouseButtons & BUTTON.primary) {
        mouseButtons &= ~BUTTON.primary;
        s.mouse(ACTION.up, pos(e), mouseButtons, BUTTON.primary);
      }
    } else {
      s.pointer(ACTION.up, BigInt(e.pointerId), pos(e), 0, 0, 0);
    }
  }

  function onWheel(e: WheelEvent) {
    if (!live || !s) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 3 : e.deltaMode === 2 ? 0.1 : 100;
    const h = Math.max(-16, Math.min(16, e.deltaX / unit));
    const v = Math.max(-16, Math.min(16, -e.deltaY / unit));
    s.scroll(pos(e), h, v);
  }

  // ---------------------------------------------------------------- keyboard
  const held = new Map<string, { keycode: number; meta: number }>();

  async function onKeyDown(e: KeyboardEvent) {
    if (!s || !live) return;
    // Tandem's own shortcuts: Alt + letter, like scrcpy.
    if (e.altKey && !e.ctrlKey && !e.shiftKey) {
      const act: Record<string, () => void> = {
        KeyH: () => s.home(),
        KeyB: () => s.back(),
        KeyS: () => s.recents(),
        KeyP: () => s.power(),
        KeyO: () => s.setScreenOff(!s.screenOff),
        KeyR: () => s.rotate(),
        KeyN: () => s.notifications(),
        KeyF: () => toggleFullscreen(),
        ArrowUp: () => s.volumeUp(),
        ArrowDown: () => s.volumeDown(),
      };
      if (act[e.code]) {
        e.preventDefault();
        act[e.code]();
        return;
      }
    }
    if (e.key === 'F11' || (e.ctrlKey && e.key === 'Tab')) return; // window shortcuts
    if (e.key === 'Escape' && app.fullscreen) return;
    if (e.ctrlKey && !e.altKey && e.code === 'KeyV') {
      e.preventDefault();
      s.paste(await readClipboard());
      return;
    }
    const k = classifyKey(e);
    if (k.kind === 'keycode') {
      e.preventDefault();
      held.set(e.code, { keycode: k.keycode, meta: k.meta });
      s.keyDown(k.keycode, k.meta, e.repeat ? 1 : 0);
    }
    // 'text' falls through to the hidden text field (keeps the PC keyboard layout, accents, dead keys).
  }

  function onKeyUp(e: KeyboardEvent) {
    const k = held.get(e.code);
    if (k && s) {
      e.preventDefault();
      held.delete(e.code);
      s.keyUp(k.keycode, k.meta);
    }
  }

  let composing = false;
  function onInput() {
    if (!keys || composing) return;
    const t = keys.value;
    keys.value = '';
    if (t && s) s.text(t);
  }
  function onCompositionEnd(e: CompositionEvent) {
    composing = false;
    if (keys) keys.value = '';
    if (e.data && s) s.text(e.data);
  }
  function onBlur() {
    focused = false;
    if (s) for (const k of held.values()) s.keyUp(k.keycode, k.meta);
    held.clear();
  }

  // ---------------------------------------------------------------- capture
  async function screenshot() {
    if (!s) return;
    const path = await s.screenshot(folderFor('screenshots'), deviceName(tab.serial)).catch((e) => {
      toast(String(e), 'error');
      return null;
    });
    if (!path) return;
    flash = true;
    setTimeout(() => (flash = false), 260);
    toast('Screenshot saved', 'ok', { label: 'Show', run: () => api.reveal(path) });
  }

  async function toggleRecord() {
    if (!s) return;
    if (s.recording) {
      const path = await s.stopRecording();
      if (path) toast('Recording saved', 'ok', { label: 'Show', run: () => api.reveal(path) });
    } else {
      try {
        s.startRecording(folderFor('recordings'), deviceName(tab.serial));
      } catch (e) {
        toast(`Couldn't start recording: ${e}`, 'error');
      }
    }
  }

  const qualityNote = $derived(settings.quality === 'custom' ? 'Custom quality' : `${QUALITY[settings.quality].label} quality`);
</script>

<div class="stage" bind:this={stageEl} data-drop="screen|{tab.serial}" class:fullscreen={app.fullscreen}>
  <div class="rig" style:--w="{fit.width}px" style:--h="{fit.height}px">
    <div class="bezel" class:focused class:flash class:off={!live}>
      <canvas
        bind:this={canvas}
        class:hidden={!live}
        onpointerdown={onPointerDown}
        onpointermove={onPointerMove}
        onpointerup={onPointerUp}
        onpointercancel={onPointerUp}
        oncontextmenu={(e) => e.preventDefault()}
        onwheel={onWheel}
        onauxclick={(e) => e.preventDefault()}
      ></canvas>

      {#if !online}
        <div class="overlay"><Icon name="plug" size={30} /><p>{deviceName(tab.serial)} is disconnected. Plug the cable back in to continue.</p></div>
      {:else if !s}
        <div class="overlay">
          <button class="btn primary big" onclick={() => startMirror(tab)}><Icon name="mirror" size={18} />Mirror screen</button>
          <p class="muted">{qualityNote} · change in Settings</p>
        </div>
      {:else if s.state === 'starting'}
        <div class="overlay"><span class="spinner"></span><p>{s.message}</p></div>
      {:else if s.state === 'error' || s.state === 'ended'}
        <div class="overlay">
          <Icon name={s.state === 'error' ? 'alert' : 'info'} size={28} />
          <p>{s.message}</p>
          <div class="row">
            <button class="btn primary" onclick={() => { tab.session = null; startMirror(tab); }}><Icon name="refresh" size={16} />Try again</button>
            <button class="btn" onclick={report}><Icon name="doc" size={16} />Copy report</button>
            <button class="btn" onclick={() => api.deviceAction(tab.serial, 'open-developer-options').catch(() => {})}>Open Developer options</button>
          </div>
        </div>
      {/if}
    </div>

    {#if !app.fullscreen}
      <div class="rail" role="toolbar" aria-label="Device buttons" aria-orientation="vertical">
        <div class="group">
          <button class="icon-btn" disabled={!live} onclick={() => s?.back()} title="Back (right click · Alt+B)"><Icon name="back" /></button>
          <button class="icon-btn" disabled={!live} onclick={() => s?.home()} title="Home (middle click · Alt+H)"><Icon name="home" /></button>
          <button class="icon-btn" disabled={!live} onclick={() => s?.recents()} title="Recent apps (Alt+S)"><Icon name="recents" /></button>
        </div>
        <div class="group">
          <button class="icon-btn" disabled={!live} onclick={() => s?.volumeUp()} title="Volume up (Alt+↑)"><Icon name="volUp" /></button>
          <button class="icon-btn" disabled={!live} onclick={() => s?.volumeDown()} title="Volume down (Alt+↓)"><Icon name="volDown" /></button>
          <button class="icon-btn" disabled={!live} onclick={() => s?.power()} title="Power button (Alt+P)"><Icon name="power" /></button>
        </div>
        <div class="group">
          <button class="icon-btn" disabled={!live} onclick={() => s?.rotate()} title="Rotate (Alt+R)"><Icon name="rotate" /></button>
          <button class="icon-btn" disabled={!live} onclick={() => s?.notifications()} title="Notifications (Alt+N)"><Icon name="bell" /></button>
          <button class="icon-btn" disabled={!live} onclick={() => s?.quickSettings()} title="Quick settings"><Icon name="sliders" /></button>
        </div>
        <div class="group">
          <button class="icon-btn" class:on={s?.screenOff} disabled={!live} onclick={() => s?.setScreenOff(!s.screenOff)} title={s?.screenOff ? 'Turn the device screen back on (Alt+O)' : 'Turn the device screen off and keep mirroring (Alt+O)'}>
            <Icon name={s?.screenOff ? 'screenOff' : 'screenOn'} />
          </button>
          <button class="icon-btn" class:on={s?.muted} disabled={!live || s?.audio !== 'on'} onclick={() => s?.toggleMute()} title={s?.audio === 'on' ? (s.muted ? 'Unmute' : 'Mute on this PC') : 'No sound from this device'}>
            <Icon name={s?.muted || s?.audio !== 'on' ? 'speakerOff' : 'speaker'} />
          </button>
        </div>
        <div class="group">
          <button class="icon-btn" disabled={!live} onclick={screenshot} title="Screenshot to {folderFor('screenshots')}"><Icon name="camera" /></button>
          <button class="icon-btn rec" class:on={s?.recording} disabled={!live} onclick={toggleRecord} title={s?.recording ? 'Stop recording' : 'Record the screen'}>
            <Icon name={s?.recording ? 'stop' : 'record'} />
          </button>
        </div>
        <div class="group">
          <button class="icon-btn" disabled={!live} onclick={toggleFullscreen} title="Full screen (F11 · Alt+F)"><Icon name="fullscreen" /></button>
        </div>
      </div>
    {/if}
  </div>

  {#if s?.recording}
    <div class="badge rec-badge"><span class="dot"></span><span class="mono">{duration(now - s.recordStarted)}</span></div>
  {/if}
  {#if focused && live && !app.fullscreen}
    <div class="badge typing"><Icon name="keyboard" size={15} />Typing goes to the device</div>
  {/if}
  {#if s?.warning}
    <div class="warning"><Icon name="alert" size={16} /><span>{s.warning}</span><button class="icon-btn" onclick={() => s && (s.warning = '')} aria-label="Dismiss"><Icon name="x" size={14} /></button></div>
  {/if}
  {#if app.fullscreen}
    <button class="exit-full" onclick={toggleFullscreen} title="Leave full screen (Esc or F11)"><Icon name="exitFullscreen" size={16} /></button>
  {/if}

  <textarea
    bind:this={keys}
    class="keys"
    aria-label="Keyboard input for the device"
    autocomplete="off"
    spellcheck="false"
    onkeydown={onKeyDown}
    onkeyup={onKeyUp}
    oninput={onInput}
    oncompositionstart={() => (composing = true)}
    oncompositionend={onCompositionEnd}
    onfocus={() => (focused = true)}
    onblur={onBlur}
  ></textarea>
</div>

<style>
  .stage {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    overflow: hidden;
    background:
      linear-gradient(var(--grid) 1px, transparent 1px) 0 0 / 32px 32px,
      linear-gradient(90deg, var(--grid) 1px, transparent 1px) 0 0 / 32px 32px,
      var(--stage);
  }
  .stage.fullscreen {
    background: #000;
  }
  .rig {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .bezel {
    position: relative;
    width: calc(var(--w) + 18px);
    height: calc(var(--h) + 18px);
    padding: 9px;
    border-radius: 26px;
    background: #050608;
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--text) 22%, transparent),
      0 30px 60px -28px rgba(0, 0, 0, 0.55);
    transition: box-shadow 140ms;
  }
  .fullscreen .bezel {
    border-radius: 0;
    box-shadow: none;
    background: #000;
  }
  .bezel.focused {
    box-shadow:
      0 0 0 2px var(--accent),
      0 30px 60px -28px rgba(0, 0, 0, 0.55);
  }
  .bezel.flash::after {
    content: '';
    position: absolute;
    inset: 9px;
    border-radius: 17px;
    background: #fff;
    animation: flash 260ms ease-out forwards;
    pointer-events: none;
  }
  @keyframes flash {
    from {
      opacity: 0.85;
    }
    to {
      opacity: 0;
    }
  }
  canvas {
    display: block;
    width: var(--w);
    height: var(--h);
    border-radius: 17px;
    touch-action: none;
    cursor: default;
    background: #000;
  }
  .fullscreen canvas {
    border-radius: 0;
  }
  canvas.hidden {
    visibility: hidden;
  }
  .overlay {
    position: absolute;
    inset: 9px;
    border-radius: 17px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 14px;
    padding: 24px;
    text-align: center;
    color: #e8ecf2;
    background: radial-gradient(120% 90% at 50% 20%, #1b2029, #07080b);
  }
  .overlay p {
    margin: 0;
    max-width: 34ch;
    line-height: 1.5;
  }
  .overlay .muted {
    color: #9aa4b4;
    font-size: 13px;
  }
  .overlay .row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: center;
  }
  .overlay .btn:not(.primary) {
    background: #1d232d;
    border-color: #2d3542;
    color: #e8ecf2;
  }
  .big {
    min-height: 44px;
    padding: 0 22px;
    font-size: 15px;
  }
  .spinner {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    border: 3px solid rgba(255, 255, 255, 0.15);
    border-top-color: var(--accent);
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .rail {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 6px;
    max-height: calc(var(--h) + 18px);
    overflow-y: auto;
    scrollbar-width: none;
    border-radius: 14px;
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow);
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .group + .group {
    padding-top: 8px;
    border-top: 1px solid var(--line);
  }
  .rail .icon-btn {
    width: 38px;
    height: 38px;
  }
  .rail .rec:not(:disabled) {
    color: var(--danger);
  }
  .rail .rec.on {
    background: color-mix(in srgb, var(--danger) 14%, transparent);
  }
  .badge {
    position: absolute;
    top: 14px;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 12px;
    border-radius: 16px;
    font-size: 12.5px;
    font-weight: 600;
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow);
  }
  .typing {
    left: 14px;
    transform: none;
    color: var(--text-2);
    font-weight: 500;
  }
  .rec-badge {
    color: var(--danger);
  }
  .rec-badge .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--danger);
    animation: blink 1.2s steps(2, start) infinite;
  }
  @keyframes blink {
    to {
      visibility: hidden;
    }
  }
  .warning {
    position: absolute;
    top: 12px;
    left: 12px;
    right: 12px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 8px 8px 14px;
    border-radius: var(--radius);
    background: var(--surface);
    border: 1px solid var(--danger);
    color: var(--text);
    font-size: 13px;
    box-shadow: var(--shadow);
  }
  .warning :global(svg) {
    color: var(--danger);
  }
  .warning span {
    flex: 1;
  }
  .exit-full {
    position: absolute;
    top: 10px;
    right: 10px;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: none;
    color: #fff;
    background: rgba(255, 255, 255, 0.08);
    opacity: 0.25;
  }
  .exit-full:hover {
    opacity: 1;
  }
  .keys {
    position: absolute;
    left: 0;
    top: 0;
    width: 1px;
    height: 1px;
    opacity: 0;
    border: 0;
    padding: 0;
    resize: none;
    pointer-events: none;
  }
  :global(.drop-hover) .bezel,
  .stage:global(.drop-hover) .bezel {
    box-shadow:
      0 0 0 3px var(--accent),
      0 30px 60px -28px rgba(0, 0, 0, 0.55);
  }
</style>
