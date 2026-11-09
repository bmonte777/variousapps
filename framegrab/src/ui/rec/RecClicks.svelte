<script lang="ts">
  // Windows: rings where the mouse clicks, drawn over the recorded area (these are recorded).
  import { onMount } from 'svelte';
  import { isTauri } from '../../lib/platform';

  interface Ring {
    id: number;
    x: number;
    y: number;
    right: boolean;
  }

  let rings = $state<Ring[]>([]);
  let seq = 0;

  onMount(() => {
    let un: (() => void) | undefined;
    if (isTauri) {
      import('@tauri-apps/api/webviewWindow').then(async ({ getCurrentWebviewWindow }) => {
        un = await getCurrentWebviewWindow().listen<{ x: number; y: number; right: boolean }>('rec-click', (e) => {
          const dpr = window.devicePixelRatio || 1;
          const r = { id: ++seq, x: e.payload.x / dpr, y: e.payload.y / dpr, right: e.payload.right };
          rings = [...rings.slice(-8), r];
          setTimeout(() => (rings = rings.filter((x) => x.id !== r.id)), 650);
        });
      });
    }
    return () => un?.();
  });
</script>

<div class="layer">
  {#each rings as r (r.id)}
    <span class="ring" class:right={r.right} style="left:{r.x}px;top:{r.y}px"></span>
  {/each}
</div>

<style>
  .layer {
    position: fixed;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
  }
  .ring {
    position: absolute;
    width: 44px;
    height: 44px;
    margin: -22px 0 0 -22px;
    border-radius: 50%;
    border: 4px solid rgba(255, 196, 0, 0.95);
    background: rgba(255, 196, 0, 0.25);
    animation: ring 0.6s ease-out forwards;
  }
  .ring.right {
    border-color: rgba(70, 150, 255, 0.95);
    background: rgba(70, 150, 255, 0.22);
  }
  @keyframes ring {
    from {
      transform: scale(0.4);
      opacity: 1;
    }
    to {
      transform: scale(1.3);
      opacity: 0;
    }
  }
</style>
