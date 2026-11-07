<script lang="ts">
  // Windows floating button: click to capture, drag to move, right-click for more.
  import { onMount } from 'svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { emitTo } from '@tauri-apps/api/event';
  import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { settings, reloadSettings } from '../lib/settings.svelte';

  let count = $state(0);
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
    if (wasClick && count === 0) emitTo('main', 'action', 'bubble-click');
  }

  function menu(e: MouseEvent) {
    e.preventDefault();
    invoke('bubble_menu');
  }

  onMount(() => {
    const w = getCurrentWebviewWindow();
    const un1 = w.listen<number>('countdown', (e) => (count = e.payload));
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
    title="Click to capture. Drag to move. Right-click for more."
    aria-label="Take a screenshot"
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
  >
    {#if count > 0}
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
  @media (prefers-reduced-motion: reduce) {
    .bubble {
      transition: none;
    }
  }
</style>
