<script lang="ts">
  // Windows floating button: click to capture, drag to move, right-click for more.
  import { onMount } from 'svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { emitTo, listen } from '@tauri-apps/api/event';
  import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { settings, reloadSettings } from '../lib/settings.svelte';
  import { IDLE, recElapsed, recStatus, type RecStatus } from '../lib/native';
  import { formatTime } from '../lib/video/vdoc';

  let count = $state(0);
  let rec = $state<RecStatus>({ ...IDLE });
  let now = $state(Date.now());
  const recording = $derived(rec.phase === 'recording' || rec.phase === 'paused' || rec.phase === 'countdown');
  let pressed = $state(false);
  let downAt: { x: number; y: number } | null = null;
  let dragging = false;

  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    downAt = { x: e.screenX, y: e.screenY };
    dragging = false;
    pressed = true;
  }

  async function move(e: PointerEvent) {
    if (!downAt || dragging || (e.buttons & 1) === 0) return;
    if (Math.hypot(e.screenX - downAt.x, e.screenY - downAt.y) > 4) {
      dragging = true;
      pressed = false;
      downAt = null;
      await getCurrentWindow().startDragging();
    }
  }

  function up(e: PointerEvent) {
    const wasClick = downAt && !dragging && e.button === 0;
    downAt = null;
    pressed = false;
    if (!wasClick) return;
    // While recording, the button stops the recording (it is kept out of the video).
    if (recording) invoke('rec_stop');
    else if (count === 0) emitTo('main', 'action', 'bubble-click');
  }

  function menu(e: MouseEvent) {
    e.preventDefault();
    invoke('bubble_menu');
  }

  onMount(() => {
    const w = getCurrentWebviewWindow();
    const un1 = w.listen<number>('countdown', (e) => (count = e.payload));
    const un3 = listen<RecStatus>('rec-state', (e) => (rec = e.payload));
    recStatus().then((v) => (rec = v)).catch(() => {});
    const tick = setInterval(() => (now = Date.now()), 500);
    let t: ReturnType<typeof setTimeout> | undefined;
    const un2 = getCurrentWindow().onMoved(({ payload }) => {
      clearTimeout(t);
      t = setTimeout(async () => {
        const s = await getCurrentWindow().scaleFactor();
        try {
          localStorage.setItem('framegrab.bubblePos', JSON.stringify({ x: payload.x / s, y: payload.y / s }));
        } catch {
          /* ignore */
        }
      }, 300);
    });
    const onStorage = () => reloadSettings();
    window.addEventListener('storage', onStorage);
    return () => {
      un1.then((f) => f());
      un2.then((f) => f());
      un3.then((f) => f());
      clearInterval(tick);
      window.removeEventListener('storage', onStorage);
    };
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="wrap" style="opacity:{settings.bubbleOpacity}" oncontextmenu={menu}>
  <button
    class="bubble"
    class:pressed
    class:counting={count > 0}
    class:rec={recording}
    class:paused={rec.phase === 'paused'}
    title={recording ? 'Click to stop recording. Drag to move.' : 'Click to capture. Drag to move. Right-click for more.'}
    aria-label={recording ? 'Stop recording' : 'Take a screenshot'}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
  >
    {#if recording}
      <span class="recface">
        {#if rec.phase === 'countdown'}
          <span class="n white">{rec.count}</span>
        {:else}
          <span class="sq"></span>
          <span class="t">{formatTime(recElapsed(rec, now) / 1000)}</span>
        {/if}
      </span>
    {:else if count > 0}
      <span class="n">{count}</span>
    {:else}
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 9V6h3M15 6h3v3M18 15v3h-3M9 18H6v-3" />
        <circle cx="12" cy="12" r="1.7" />
      </svg>
    {/if}
  </button>
</div>

<style>
  .wrap {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
  }
  .bubble {
    width: calc(100% - 10px);
    height: calc(100% - 10px);
    border-radius: 50%;
    border: 0;
    padding: 0;
    display: grid;
    place-items: center;
    background: var(--bubble-bg);
    color: var(--bubble-fg);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
    cursor: pointer;
    transition: transform 0.12s ease;
  }
  .bubble:hover {
    transform: scale(1.05);
  }
  .bubble.pressed {
    transform: scale(0.94);
  }
  svg {
    width: 58%;
    height: 58%;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  circle {
    fill: var(--bubble-accent);
    stroke: none;
  }
  .n {
    font: 800 26px var(--font);
    color: var(--bubble-accent);
    font-variant-numeric: tabular-nums;
  }
  .bubble.rec {
    background: #e5322d;
    color: #fff;
  }
  .bubble.rec.paused {
    background: #b7791f;
  }
  .recface {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
  }
  .sq {
    width: 14px;
    height: 14px;
    border-radius: 3px;
    background: #fff;
  }
  .t {
    font: 700 11px var(--font);
    font-variant-numeric: tabular-nums;
  }
  .n.white {
    color: #fff;
  }
  @media (prefers-reduced-motion: reduce) {
    .bubble {
      transition: none;
    }
  }
</style>
