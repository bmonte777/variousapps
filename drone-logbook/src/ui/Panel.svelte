<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ui, type SheetSize } from '../lib/ui.svelte';

  let { children }: { children: Snippet } = $props();

  let dragY = $state<number | null>(null);
  let startY = 0;
  let startH = 0;
  let moved = false;
  let vh = $state(window.innerHeight);

  const heights = (): Record<SheetSize, number> => ({ peek: 150, half: Math.round(vh * 0.5), full: Math.round(vh - 64 - 72) });
  const height = $derived(dragY ?? heights()[ui.sheet]);

  function down(e: PointerEvent) {
    startY = e.clientY;
    startH = heights()[ui.sheet];
    dragY = startH;
    moved = false;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (dragY == null) return;
    if (Math.abs(e.clientY - startY) > 5) moved = true;
    dragY = Math.max(110, Math.min(heights().full, startH + (startY - e.clientY)));
  }
  function up() {
    if (dragY == null) return;
    if (!moved) {
      dragY = null;
      return;
    }
    const h = heights();
    const order: SheetSize[] = ['peek', 'half', 'full'];
    let best: SheetSize = 'peek';
    let bd = Infinity;
    for (const k of order) {
      const d = Math.abs(h[k] - dragY);
      if (d < bd) {
        bd = d;
        best = k;
      }
    }
    if (dragY - startH > 40 && best === ui.sheet) best = order[Math.min(2, order.indexOf(ui.sheet) + 1)];
    if (startH - dragY > 40 && best === ui.sheet) best = order[Math.max(0, order.indexOf(ui.sheet) - 1)];
    ui.sheet = best;
    dragY = null;
  }

  $effect(() => {
    const r = document.documentElement.style;
    if (ui.wide) {
      r.setProperty('--map-pad-bottom', '0px');
      r.setProperty('--map-pad-left', 'calc(var(--rail-w) + var(--side-w))');
    } else {
      r.setProperty('--map-pad-bottom', `${heights()[ui.sheet]}px`);
      r.setProperty('--map-pad-left', '0px');
    }
  });

  $effect(() => {
    const on = () => (vh = window.innerHeight);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  });
</script>

{#if ui.wide}
  <aside class="side">
    <div class="inner scroll">{@render children()}</div>
  </aside>
{:else}
  <div class="sheet" class:dragging={dragY != null} style="height:{height}px">
    <button
      class="grab"
      aria-label="Resize panel"
      onpointerdown={down}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={up}
      onclick={() => {
        if (!moved) ui.sheet = ui.sheet === 'full' ? 'half' : ui.sheet === 'half' ? 'full' : 'half';
      }}><span></span></button
    >
    <div class="inner scroll" class:locked={ui.sheet === 'peek'}>{@render children()}</div>
  </div>
{/if}

<style>
  .side {
    position: absolute;
    top: calc(var(--top-h) + var(--safe-top));
    left: var(--rail-w);
    bottom: 0;
    width: var(--side-w);
    z-index: 20;
    background-color: var(--surface);
    background-image: var(--panel-texture);
    border-right: var(--border) solid var(--line-strong);
    display: flex;
    flex-direction: column;
  }
  :global([data-theme='golden']) .side {
    top: calc(var(--top-h) + var(--safe-top) + 8px);
    left: calc(var(--rail-w) + 8px);
    bottom: 8px;
    border: 0;
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow);
    overflow: hidden;
  }
  :global([data-theme='strip']) .side {
    background: var(--bg);
    color: #f3ead3;
    border-right: 2px solid #111;
  }
  .inner {
    flex: 1 1 auto;
    min-height: 0;
    padding: 16px 16px 28px;
  }
  .sheet {
    position: absolute;
    left: 0;
    right: 0;
    bottom: calc(var(--nav-h) + var(--safe-bottom));
    z-index: 20;
    background-color: var(--surface);
    background-image: var(--panel-texture);
    border-top: var(--border) solid var(--line-strong);
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    box-shadow: 0 -6px 22px rgba(0, 0, 0, 0.14);
    display: flex;
    flex-direction: column;
    transition: height 0.22s cubic-bezier(0.2, 0.8, 0.2, 1);
    max-height: calc(100% - var(--nav-h) - var(--safe-bottom) - 8px);
  }
  :global([data-theme='strip']) .sheet {
    background: var(--bg);
    color: #f3ead3;
  }
  .sheet.dragging {
    transition: none;
  }
  .grab {
    height: 28px;
    flex-shrink: 0;
    border: 0;
    background: transparent;
    display: flex;
    align-items: center;
    justify-content: center;
    touch-action: none;
  }
  .grab span {
    width: 44px;
    height: 5px;
    border-radius: 3px;
    background: var(--line-strong);
  }
  .sheet .inner {
    padding-top: 0;
  }
  .inner.locked {
    overflow: hidden;
  }
</style>
