<script lang="ts">
  import { onMount } from 'svelte';
  import { getCurrentWebview } from '@tauri-apps/api/webview';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { Menu, MenuItem, PredefinedMenuItem } from '@tauri-apps/api/menu';
  import { ask, message } from '@tauri-apps/plugin-dialog';
  import { bridge, EVENTS, inTauri, on } from '../lib/bridge.ts';
  import { pinStack, unpinStack } from '../lib/pins.ts';
  import { store, useTheme } from '../lib/settings.svelte.ts';
  import { baseName, loadStack, makeStack, newId } from '../lib/stackdata.ts';
  import type { Anchor, Entry, Stack } from '../lib/types.ts';
  import Glyph from '../ui/Glyph.svelte';
  import StackIcon from '../ui/StackIcon.svelte';

  useTheme();

  // Tell the native side whether the dock should hide behind other apps.
  $effect(() => {
    if (store.ready && inTauri) void bridge.setSmartHide(store.s.smartHide);
  });

  // ------------------------------------------------------------ moving the dock
  // Press the dock's background (not an icon) and drag: the window follows the pointer.
  // When the movement stops, the dock snaps to the nearest screen edge and remembers the spot.
  let moving = false;
  let movedWhileDragging = false;
  let moveTimer: ReturnType<typeof setTimeout> | undefined;

  function startMove(e: PointerEvent) {
    if (!inTauri || e.button !== 0 || e.target !== pillEl) return;
    moving = true;
    movedWhileDragging = false;
    clearTimeout(moveTimer);
    // A press without any movement is just a click: stop waiting for a drag.
    moveTimer = setTimeout(() => {
      if (!movedWhileDragging) moving = false;
    }, 600);
    void getCurrentWindow().startDragging().catch(() => (moving = false));
  }

  async function endMove() {
    try {
      // The window stays where it was dropped; this only records where that is.
      const placed = await bridge.dockDrop();
      store.s.edge = placed.edge;
      store.s.dockX = placed.posX;
      store.s.dockY = placed.posY;
      store.saveNow();
    } catch (err) {
      console.error('StackDock: could not keep the dock position', err);
    } finally {
      moving = false;
    }
  }

  onMount(() => {
    if (!inTauri) return;
    let unlisten: (() => void) | undefined;
    void getCurrentWindow()
      .onMoved(() => {
        if (!moving) return;
        movedWhileDragging = true;
        clearTimeout(moveTimer);
        moveTimer = setTimeout(() => void endMove(), 450);
      })
      .then((fn) => (unlisten = fn));
    return () => {
      unlisten?.();
      clearTimeout(moveTimer);
    };
  });

  const SHADOW = 20;
  const MARGIN = 10;
  const STRIP = 6;

  let pillEl = $state<HTMLElement>();
  let pillW = $state(0);
  let pillH = $state(0);
  let itemEls = $state<(HTMLElement | undefined)[]>([]);
  let hovered = $state(false);
  let hoverIdx = $state(-1);
  let dropIdx = $state(-1);
  let tip = $state<{ text: string; along: number } | null>(null);
  let previews = $state<Record<string, Entry[]>>({});
  let leaveTimer: ReturnType<typeof setTimeout> | undefined;
  let lastRefresh = 0;

  const edge = $derived(store.s.edge);
  const horizontal = $derived(edge === 'bottom' || edge === 'top');
  const size = $derived(store.s.iconSize);
  const headroom = $derived(store.s.magnify ? (store.s.magnification - 1) * size : 0);
  const mode = $derived<'active' | 'rest' | 'hidden'>(hovered ? 'active' : store.s.autoHide ? 'hidden' : 'rest');
  const stacks = $derived(store.s.stacks);
  const controlsIdx = $derived(stacks.length === 0 ? 1 : stacks.length);

  // ------------------------------------------------------------- window size
  $effect(() => {
    if (!store.ready || !pillW || !pillH) return;
    if (moving) return; // the window is being dragged: the drop position decides where it goes
    const along = horizontal ? pillW : pillH;
    const cross = horizontal ? pillH : pillW;
    const label = horizontal ? 34 : 190;
    let a: number;
    let c: number;
    if (mode === 'active') {
      a = along + 2 * (SHADOW + headroom / 2 + 8);
      c = cross + MARGIN + SHADOW + headroom + label;
    } else if (mode === 'hidden') {
      a = along + 2 * SHADOW;
      c = STRIP;
    } else {
      a = along + 2 * SHADOW;
      c = cross + MARGIN + SHADOW;
    }
    void bridge.dockLayout(Math.ceil(horizontal ? a : c), Math.ceil(horizontal ? c : a), store.s.dockX, store.s.dockY);
  });

  // -------------------------------------------------------- stack previews
  async function refreshPreviews() {
    lastRefresh = Date.now();
    const next: Record<string, Entry[]> = {};
    await Promise.all(
      $state.snapshot(store.s.stacks).map(async (st) => {
        if (st.style !== 'pile') return;
        next[st.id] = (await loadStack(st, bridge)).slice(0, 3);
      }),
    );
    previews = next;
  }

  $effect(() => {
    void JSON.stringify($state.snapshot(store.s.stacks));
    void refreshPreviews();
  });

  // ------------------------------------------------------------- hover logic
  function enter() {
    clearTimeout(leaveTimer);
    hovered = true;
    if (Date.now() - lastRefresh > 5000) void refreshPreviews();
  }

  function leave() {
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(() => {
      hovered = false;
      hoverIdx = -1;
      tip = null;
      resetScales();
    }, 220);
  }

  function resetScales() {
    for (const el of itemEls) el?.style.setProperty('--s', '1');
  }

  function centerOf(el: HTMLElement): number {
    return horizontal ? el.offsetLeft + el.offsetWidth / 2 : el.offsetTop + el.offsetHeight / 2;
  }

  function onMove(e: PointerEvent) {
    if (!pillEl || !store.s.magnify) return;
    const r = pillEl.getBoundingClientRect();
    const p = horizontal ? e.clientX - r.left : e.clientY - r.top;
    const reach = size * 2.4;
    for (const el of itemEls) {
      if (!el) continue;
      const d = Math.abs(p - centerOf(el)) / reach;
      const f = d >= 1 ? 0 : (1 + Math.cos(d * Math.PI)) / 2;
      el.style.setProperty('--s', String(1 + (store.s.magnification - 1) * f));
    }
  }

  function showTip(i: number, text: string) {
    const el = itemEls[i];
    if (!el || !pillEl) return;
    hoverIdx = i;
    const base = horizontal ? pillEl.offsetLeft : pillEl.offsetTop;
    tip = { text, along: base + 1 + centerOf(el) };
  }

  function hideTip() {
    hoverIdx = -1;
    tip = null;
  }

  const tipStyle = $derived.by(() => {
    if (!tip) return '';
    const gap = MARGIN + (horizontal ? pillH : pillW) + headroom + 8;
    switch (edge) {
      case 'top': return `left:${tip.along}px;top:${gap}px;transform:translateX(-50%)`;
      case 'left': return `top:${tip.along}px;left:${gap}px;transform:translateY(-50%)`;
      case 'right': return `top:${tip.along}px;right:${gap}px;transform:translateY(-50%)`;
      default: return `left:${tip.along}px;bottom:${gap}px;transform:translateX(-50%)`;
    }
  });

  // ---------------------------------------------------------------- popups
  function anchorFor(el: HTMLElement): Anchor {
    let x = (pillEl?.offsetLeft ?? 0) + 1 + el.offsetLeft;
    let y = (pillEl?.offsetTop ?? 0) + 1 + el.offsetTop;
    let w = el.offsetWidth;
    let h = el.offsetHeight;
    const hr = headroom + 4;
    if (edge === 'bottom') { y -= hr; h += hr; }
    else if (edge === 'top') { h += hr; }
    else if (edge === 'left') { w += hr; }
    else { x -= hr; w += hr; }
    return { x, y, w, h };
  }

  function openStack(i: number) {
    const el = itemEls[i];
    const stack = stacks[i];
    if (!el || !stack) return;
    hideTip();
    void bridge.popupShow(`stack:${stack.id}`, 'stack', stack.id, anchorFor(el), edge);
  }

  function openControls() {
    const el = itemEls[controlsIdx];
    if (!el) return;
    hideTip();
    void bridge.popupShow('controls', 'controls', null, anchorFor(el), edge);
  }

  // ----------------------------------------------------------- native menus
  type Spec = { text?: string; action?: () => void; sep?: boolean };

  async function showMenu(specs: Spec[]) {
    if (!inTauri) return;
    const items = await Promise.all(
      specs.map((s) =>
        s.sep
          ? PredefinedMenuItem.new({ item: 'Separator' })
          : MenuItem.new({ text: s.text ?? '', action: s.action }),
      ),
    );
    const menu = await Menu.new({ items });
    await menu.popup();
  }

  function newStackAndEdit() {
    const st = makeStack('New stack', store.s.stacks.length);
    store.s.stacks.push(st);
    store.saveNow();
    void bridge.openSettings(st.id);
  }

  function stackMenu(e: MouseEvent, i: number) {
    e.preventDefault();
    e.stopPropagation();
    const st = stacks[i];
    if (!st) return;
    const firstFolder = st.sources.find((s) => s.kind === 'contents') ?? st.sources[0];
    void showMenu([
      { text: 'Open stack', action: () => openStack(i) },
      ...(firstFolder
        ? [{ text: 'Open in File Explorer', action: () => void bridge.openPath(firstFolder.path) }]
        : []),
      { sep: true },
      st.pinnedPath
        ? { text: 'Show taskbar shortcut', action: () => void bridge.revealPath(st.pinnedPath ?? '') }
        : { text: 'Create taskbar shortcut', action: () => void pinStack(st.id).catch(reportError) },
      st.pinnedPath
        ? { text: 'Delete taskbar shortcut', action: () => void unpinStack(st.id).catch(reportError) }
        : { sep: true },
      { text: 'Edit stack…', action: () => void bridge.openSettings(st.id) },
      {
        text: 'Remove stack',
        action: async () => {
          const ok = await ask(`Remove the stack “${st.name}”? Your files are not touched.`, {
            title: 'StackDock',
            kind: 'warning',
          });
          if (!ok) return;
          if (st.pinnedPath) await unpinStack(st.id).catch(() => {});
          const idx = store.s.stacks.findIndex((x) => x.id === st.id);
          if (idx >= 0) store.s.stacks.splice(idx, 1);
          store.saveNow();
        },
      },
    ]);
  }

  function dockMenu(e: MouseEvent) {
    e.preventDefault();
    void showMenu([
      { text: 'New stack…', action: newStackAndEdit },
      { text: 'Settings…', action: () => void bridge.openSettings(null) },
      { sep: true },
      { text: 'Day mode', action: () => store.setTheme('day') },
      { text: 'Night mode', action: () => store.setTheme('night') },
      { text: 'Follow Windows (auto)', action: () => store.setTheme('auto') },
      { sep: true },
      { text: 'Hide the dock', action: () => void bridge.setDockVisible(false) },
      { text: 'Quit StackDock', action: () => void bridge.quit() },
    ]);
  }

  // --------------------------------------------------------- drag and drop
  function hitStack(x: number, y: number): number {
    if (!pillEl) return -1;
    const px = pillEl.offsetLeft + 1;
    const py = pillEl.offsetTop + 1;
    for (let i = 0; i < stacks.length; i++) {
      const el = itemEls[i];
      if (!el) continue;
      const l = px + el.offsetLeft;
      const t = py + el.offsetTop;
      if (x >= l - 6 && x <= l + el.offsetWidth + 6 && y >= t - 6 && y <= t + el.offsetHeight + 6) return i;
    }
    return -1;
  }

  async function handleDrop(paths: string[], idx: number) {
    if (!paths.length) return;
    const info = await bridge.statPaths(paths);
    if (!info.length) return;
    const sources = info.map((e) => ({
      id: newId(),
      path: e.path,
      kind: e.isDir ? ('contents' as const) : ('item' as const),
    }));
    const target: Stack | undefined = idx >= 0 ? store.s.stacks[idx] : undefined;
    if (target) {
      for (const s of sources) {
        if (!target.sources.some((x) => x.path.toLowerCase() === s.path.toLowerCase())) target.sources.push(s);
      }
    } else {
      const name = info.length === 1 ? baseName(info[0].path) : 'New stack';
      store.s.stacks.push(makeStack(name, store.s.stacks.length, sources));
    }
    store.saveNow();
  }

  function reportError(err: unknown) {
    console.error('StackDock:', err);
    void message(String(err), { title: 'StackDock', kind: 'error' });
  }

  onMount(() => {
    void store.init();
    if (!inTauri) return;
    const offs: (() => void)[] = [];
    // A taskbar pin that is already running sends the stack ID here.
    void on<string>(EVENTS.openStack, (id) => void bridge.openStackAtCursor(id)).then((off) => offs.push(off));
    // Started by a taskbar pin: open its stack once the dock is ready.
    void bridge.takeLaunchStack().then((id) => {
      if (id) void bridge.openStackAtCursor(id);
    });
    let off: (() => void) | undefined;
    getCurrentWebview()
      .onDragDropEvent((event) => {
        const p = event.payload;
        const dpr = window.devicePixelRatio || 1;
        if (p.type === 'enter') {
          enter();
        } else if (p.type === 'over') {
          dropIdx = hitStack(p.position.x / dpr, p.position.y / dpr);
        } else if (p.type === 'drop') {
          const idx = hitStack(p.position.x / dpr, p.position.y / dpr);
          dropIdx = -1;
          void handleDrop(p.paths, idx);
        } else {
          dropIdx = -1;
          leave();
        }
      })
      .then((fn) => (off = fn));
    return () => {
      off?.();
      offs.forEach((f) => f());
    };
  });
</script>

<div
  class="root"
  data-edge={edge}
  data-mode={mode}
  style:--size="{size}px"
  style:--margin="{MARGIN}px"
  role="toolbar"
  tabindex="-1"
  onpointerenter={enter}
  onpointerleave={leave}
  oncontextmenu={dockMenu}
>
  {#if tip}
    <div class="tip" style={tipStyle}>{tip.text}</div>
  {/if}

  <div
    class="pill"
    class:vertical={!horizontal}
    bind:this={pillEl}
    bind:clientWidth={pillW}
    bind:clientHeight={pillH}
    onpointermove={onMove}
    onpointerdown={startMove}
  >
    {#each stacks as stack, i (stack.id)}
      <button
        class="item"
        class:drop={dropIdx === i}
        bind:this={itemEls[i]}
        onclick={() => openStack(i)}
        oncontextmenu={(e) => stackMenu(e, i)}
        onpointerenter={() => showTip(i, stack.name)}
        onpointerleave={hideTip}
        aria-label={stack.name}
      >
        <StackIcon {stack} {size} preview={previews[stack.id] ?? []} />
      </button>
    {/each}

    {#if stacks.length === 0}
      <button
        class="item"
        bind:this={itemEls[0]}
        onclick={newStackAndEdit}
        onpointerenter={() => showTip(0, 'Add your first stack')}
        onpointerleave={hideTip}
        aria-label="Add a stack"
      >
        <span class="add" style:width="{size}px" style:height="{size}px"><Glyph name="plus" size={size * 0.46} /></span>
      </button>
    {/if}

    {#if store.s.showControls}
      <span class="sep" aria-hidden="true"></span>
      <button
        class="item"
        bind:this={itemEls[controlsIdx]}
        onclick={openControls}
        onpointerenter={() => showTip(controlsIdx, 'Controls')}
        onpointerleave={hideTip}
        aria-label="Controls"
      >
        <span class="ctl" style:width="{size}px" style:height="{size}px">
          <Glyph name="sliders" size={size * 0.46} />
        </span>
      </button>
    {/if}
  </div>
</div>

<style>
  .root {
    position: fixed;
    inset: 0;
    display: flex;
    overflow: hidden;
  }
  .root[data-edge='bottom'] { align-items: flex-end; justify-content: center; padding-bottom: var(--margin); }
  .root[data-edge='top'] { align-items: flex-start; justify-content: center; padding-top: var(--margin); }
  .root[data-edge='left'] { align-items: center; justify-content: flex-start; padding-left: var(--margin); }
  .root[data-edge='right'] { align-items: center; justify-content: flex-end; padding-right: var(--margin); }

  .pill {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    border-radius: 26px;
    background: var(--glass);
    border: 1px solid var(--glass-edge);
    box-shadow:
      inset 0 1px 0 var(--glass-shine),
      0 10px 30px rgba(0, 0, 0, 0.35);
    transition: transform 0.24s var(--ease), opacity 0.2s;
  }
  .pill.vertical {
    flex-direction: column;
    padding: 14px 10px;
  }

  .root[data-mode='hidden'][data-edge='bottom'] .pill { transform: translateY(calc(100% + 40px)); }
  .root[data-mode='hidden'][data-edge='top'] .pill { transform: translateY(calc(-100% - 40px)); }
  .root[data-mode='hidden'][data-edge='left'] .pill { transform: translateX(calc(-100% - 40px)); }
  .root[data-mode='hidden'][data-edge='right'] .pill { transform: translateX(calc(100% + 40px)); }

  .item {
    --s: 1;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 24%;
    background: none;
    cursor: pointer;
    transition: transform 0.09s ease-out;
    transform: scale(var(--s));
  }
  .root[data-edge='bottom'] .item { transform-origin: 50% 100%; }
  .root[data-edge='top'] .item { transform-origin: 50% 0; }
  .root[data-edge='left'] .item { transform-origin: 0 50%; }
  .root[data-edge='right'] .item { transform-origin: 100% 50%; }
  .item:active { filter: brightness(0.85); }
  .item.drop { outline: 2px dashed var(--accent); outline-offset: 4px; }

  .sep {
    align-self: stretch;
    width: 1px;
    margin: 4px 0;
    background: var(--line);
  }
  .pill.vertical .sep { width: auto; height: 1px; margin: 0 4px; align-self: stretch; }

  .add,
  .ctl {
    display: grid;
    place-items: center;
    border-radius: 24%;
    color: var(--text);
    background: var(--field);
    border: 1px solid var(--line);
  }
  .add { border-style: dashed; color: var(--muted); }

  .tip {
    position: absolute;
    z-index: 5;
    padding: 5px 12px;
    border-radius: 9px;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    color: var(--tip-text);
    background: var(--tip);
    border: 1px solid var(--line);
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
    pointer-events: none;
  }
</style>
