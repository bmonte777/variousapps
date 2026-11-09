<script lang="ts">
  // Windows: the control bar beside the recorded area. It is kept out of the recording.
  import { onMount } from 'svelte';
  import Icon from '../Icon.svelte';
  import { IDLE, recElapsed, recPause, recResume, recStop, recStatus, type RecStatus } from '../../lib/native';
  import { formatTime } from '../../lib/video/vdoc';
  import { isTauri } from '../../lib/platform';

  let s = $state<RecStatus>({ ...IDLE, phase: 'countdown', count: 3 });
  let now = $state(Date.now());
  let busy = $state(false);

  onMount(() => {
    const t = setInterval(() => (now = Date.now()), 250);
    let un: (() => void) | undefined;
    if (isTauri) {
      import('@tauri-apps/api/event').then(async ({ listen }) => {
        un = await listen<RecStatus>('rec-state', (e) => (s = e.payload));
      });
      recStatus().then((v) => (s = v)).catch(() => {});
    }
    return () => {
      clearInterval(t);
      un?.();
    };
  });

  const elapsed = $derived(recElapsed(s, now) / 1000);

  async function act(f: () => Promise<unknown>) {
    if (busy) return;
    busy = true;
    try {
      await f();
    } finally {
      busy = false;
    }
  }

  async function drag(e: PointerEvent) {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    if (!isTauri) return;
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    getCurrentWindow().startDragging();
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="bar" onpointerdown={drag}>
  <span class="dot" class:paused={s.phase === 'paused'} class:wait={s.phase === 'countdown' || s.phase === 'finishing'} aria-hidden="true"></span>
  <span class="time">
    {#if s.phase === 'countdown'}Starting in {s.count}{:else if s.phase === 'finishing'}Saving…{:else}{formatTime(elapsed)}{/if}
  </span>
  {#if s.sound && (s.phase === 'recording' || s.phase === 'paused')}
    <span class="snd" title="Recording sound"><Icon name="sound" size={15} /></span>
  {/if}
  <span class="grow"></span>
  {#if s.phase === 'recording'}
    <button class="b" onclick={() => act(recPause)} disabled={busy} title="Pause"><Icon name="pause" size={16} />Pause</button>
  {:else if s.phase === 'paused'}
    <button class="b" onclick={() => act(recResume)} disabled={busy} title="Resume"><Icon name="rec" size={16} />Resume</button>
  {/if}
  {#if s.phase !== 'finishing'}
    <button class="b stop" onclick={() => act(recStop)} disabled={busy} title={s.phase === 'countdown' ? 'Cancel' : 'Stop and save'}>
      <Icon name={s.phase === 'countdown' ? 'close' : 'stop'} size={16} />{s.phase === 'countdown' ? 'Cancel' : 'Stop'}
    </button>
  {/if}
</div>

<style>
  .bar {
    position: fixed;
    inset: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 8px 0 14px;
    border-radius: 14px;
    background: rgba(20, 21, 25, 0.94);
    color: #f2f2f2;
    font-family: var(--font);
    user-select: none;
    cursor: grab;
    border: 1px solid rgba(255, 255, 255, 0.12);
  }
  .dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #e5322d;
    animation: blink 1.2s ease-in-out infinite;
    flex: none;
  }
  .dot.paused {
    background: #e0a43a;
    animation: none;
  }
  .dot.wait {
    background: #8a8f98;
    animation: none;
  }
  @keyframes blink {
    50% {
      opacity: 0.35;
    }
  }
  .time {
    font-size: 16px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .snd {
    opacity: 0.7;
    display: inline-flex;
  }
  .grow {
    flex: 1;
  }
  .b {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 36px;
    padding: 0 12px;
    border: 0;
    border-radius: 9px;
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
    font: 650 14px var(--font);
    cursor: pointer;
  }
  .b:hover {
    background: rgba(255, 255, 255, 0.18);
  }
  .b.stop {
    background: #e5322d;
  }
  .b.stop:hover {
    background: #f04a45;
  }
  .b:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 1px;
  }
  @media (prefers-reduced-motion: reduce) {
    .dot {
      animation: none;
    }
  }
</style>
