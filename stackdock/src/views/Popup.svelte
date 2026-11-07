<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { bridge, EVENTS, inTauri, on } from '../lib/bridge.ts';
  import type { PopupRequest } from '../lib/bridge.ts';
  import { store, useTheme } from '../lib/settings.svelte.ts';
  import ControlsPanel from '../ui/ControlsPanel.svelte';
  import StackPanel from '../ui/StackPanel.svelte';

  useTheme();

  const PAD = 18;

  let request = $state<PopupRequest | null>(null);
  let open = $state(false);
  let wrapEl = $state<HTMLElement>();
  let seq = $state(0);

  const stack = $derived(
    request?.kind === 'stack' ? store.s.stacks.find((s) => s.id === request?.stackId) : undefined,
  );

  let placeQueued = false;
  async function place() {
    if (!open || !wrapEl || placeQueued) return;
    placeQueued = true;
    await tick();
    requestAnimationFrame(() => {
      placeQueued = false;
      if (!open || !wrapEl) return;
      const r = wrapEl.getBoundingClientRect();
      void bridge.popupPlace(Math.ceil(r.width), Math.ceil(r.height));
    });
  }

  function close() {
    open = false;
    void bridge.popupHide();
  }

  onMount(() => {
    void store.init();
    const offs: (() => void)[] = [];
    void on<PopupRequest>(EVENTS.popup, (req) => {
      request = req;
      seq++;
      open = true;
      void place();
    }).then((off) => offs.push(off));
    if (inTauri) {
      // A taskbar pin may have asked for a stack before this view was listening.
      void bridge.takePendingPopup().then((id) => {
        if (!id) return;
        request = { kind: 'stack', stackId: id };
        seq++;
        open = true;
        void place();
      });
      void getCurrentWindow()
        .onFocusChanged(({ payload }) => {
          if (!payload) open = false;
        })
        .then((off) => offs.push(off));
    } else {
      // Browser preview: show whichever panel the address asks for.
      const q = new URLSearchParams(location.search);
      const kind = q.get('kind') === 'controls' ? 'controls' : 'stack';
      request = { kind, stackId: q.get('stack') };
      open = true;
    }
    const ro = new ResizeObserver(() => void place());
    if (wrapEl) ro.observe(wrapEl);
    return () => {
      ro.disconnect();
      offs.forEach((f) => f());
    };
  });

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') close();
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="wrap" bind:this={wrapEl} style:padding="{PAD}px">
  <div class="panel">
    {#if request?.kind === 'controls'}
      <ControlsPanel {open} onready={place} />
    {:else if stack}
      {#key `${stack.id}:${seq}`}
        <StackPanel {stack} {open} onready={place} onclose={close} />
      {/key}
    {:else if request}
      <div class="gone">This stack no longer exists.</div>
    {/if}
  </div>
</div>

<style>
  .wrap {
    position: fixed;
    top: 0;
    left: 0;
    width: max-content;
  }
  .panel {
    border-radius: 20px;
    background: var(--panel);
    border: 1px solid var(--line);
    box-shadow: var(--shadow);
    overflow: hidden;
    animation: rise 0.16s var(--ease);
  }
  .gone {
    padding: 28px;
    color: var(--muted);
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(6px) scale(0.985);
    }
  }
</style>
