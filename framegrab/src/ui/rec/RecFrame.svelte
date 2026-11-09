<script lang="ts">
  // Windows: a frame drawn just outside the recorded area (left out of the recording),
  // with the 3, 2, 1 countdown in the middle.
  import { onMount } from 'svelte';
  import { IDLE, recStatus, type RecStatus } from '../../lib/native';
  import { isTauri } from '../../lib/platform';

  let s = $state<RecStatus>({ ...IDLE, phase: 'countdown', count: 3 });

  onMount(() => {
    let un: (() => void) | undefined;
    if (isTauri) {
      import('@tauri-apps/api/event').then(async ({ listen }) => {
        un = await listen<RecStatus>('rec-state', (e) => (s = e.payload));
      });
      recStatus().then((v) => (s = v)).catch(() => {});
    }
    return () => un?.();
  });
</script>

<div class="frame" class:paused={s.phase === 'paused'} class:live={s.phase === 'recording' || s.phase === 'starting'}>
  {#if s.phase === 'countdown' && s.count > 0}
    {#key s.count}
      <div class="count">{s.count}</div>
    {/key}
  {/if}
</div>

<style>
  .frame {
    position: fixed;
    inset: 0;
    border: 3px dashed rgba(229, 50, 45, 0.9);
    border-radius: 4px;
    pointer-events: none;
  }
  .frame.live {
    border-style: solid;
    border-width: 3px;
  }
  .frame.paused {
    border-color: rgba(224, 164, 58, 0.95);
  }
  .count {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 140px;
    height: 140px;
    margin: -70px 0 0 -70px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: rgba(18, 18, 20, 0.72);
    color: #fff;
    font: 800 76px var(--font);
    font-variant-numeric: tabular-nums;
    animation: pop 0.9s ease-out;
  }
  @keyframes pop {
    from {
      transform: scale(1.25);
      opacity: 0;
    }
    25% {
      transform: scale(1);
      opacity: 1;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .count {
      animation: none;
    }
  }
</style>
