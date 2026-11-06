<script lang="ts">
  import { onMount } from 'svelte';
  import {
    getOverlayState,
    sendOverlayAction,
    type OverlaySnapshot,
  } from '../lib/bridge';
  import { REMINDER_META } from '../lib/config';
  import { settings } from '../lib/settings.svelte';
  import { today } from '../lib/stats.svelte';
  import { themeById } from '../lib/themes';
  import Icon from '../ui/Icon.svelte';
  import Glyph from '../ui/Glyph.svelte';
  import ProgressRing from '../ui/ProgressRing.svelte';
  import Glasses from '../ui/Glasses.svelte';
  import StretchArt from '../ui/StretchArt.svelte';
  import Ambient from '../ui/Ambient.svelte';

  let { monitorIndex = 0 }: { monitorIndex?: number } = $props();

  const stretches = [
    { id: 'neck' as const, label: 'Neck', note: 'Ear toward shoulder, breathe.' },
    { id: 'shoulders' as const, label: 'Shoulders', note: 'Roll them back, slowly.' },
    { id: 'wrists' as const, label: 'Wrists', note: 'Gentle circles, both ways.' },
    { id: 'back' as const, label: 'Back', note: 'Turn from the ribs.' },
    { id: 'hips' as const, label: 'Hips', note: 'Shift your weight, settle.' },
  ];

  let overlay = $state<OverlaySnapshot | null>(null);
  let now = $state(Date.now());
  let loading = $state(true);
  let error = $state('');
  let sending = $state(false);

  const theme = $derived(themeById(settings.theme));
  const active = $derived(overlay?.active ?? null);
  const total = $derived(active ? Math.max(1, active.durationSec) : 1);
  const remaining = $derived(active ? Math.max(0, (active.endsAt - now) / 1000) : 0);
  const elapsed = $derived(active ? Math.max(0, (now - active.startedAt) / 1000) : 0);
  const progress = $derived(1 - Math.min(1, remaining / total));
  const strictLeft = $derived(active?.strictUntil ? Math.max(0, Math.ceil((active.strictUntil - now) / 1000)) : 0);
  const done = $derived(active !== null && remaining <= 0.15);
  const stage = $derived(
    active && active.kind === 'move'
      ? Math.min(stretches.length - 1, Math.floor((elapsed / total) * stretches.length))
      : 0,
  );
  const water = $derived(today(now).water);
  const screenNote = $derived(
    overlay && overlay.monitorCount > 1 ? `Screen ${monitorIndex + 1} of ${overlay.monitorCount}` : '',
  );

  function mmss(value: number): string {
    const s = Math.max(0, Math.ceil(value));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function periodLabel(): string {
    if (!active) return '';
    if (active.kind === 'eyes') return '20 seconds · 20-20-20';
    if (active.kind === 'move') return `${active.moveMinutes} minutes · stand and stretch`;
    if (active.kind === 'water') return 'a glass of water';
    return 'one posture check';
  }

  async function load() {
    loading = true;
    error = '';
    try {
      overlay = await getOverlayState(monitorIndex);
    } catch (reason) {
      error = `The break could not be loaded. ${String(reason)}`;
    } finally {
      loading = false;
    }
  }

  async function act(action: 'snooze' | 'skip' | 'done') {
    if (!active || sending || strictLeft > 0) return;
    sending = true;
    error = '';
    try {
      await sendOverlayAction(active.sessionId, action, 'break');
    } catch (reason) {
      sending = false;
      error = String(reason);
    }
  }

  onMount(() => {
    void load();
    const timer = setInterval(() => (now = Date.now()), 250);
    return () => clearInterval(timer);
  });
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape') event.preventDefault();
  }}
/>

<div class="break-screen" data-kind={active?.kind || 'eyes'}>
  <Ambient art={theme.art} seed={monitorIndex} />

  <header class="break-head">
    <div class="break-brand">
      <span class="brand-mark"><Glyph theme={theme.id} size={24} /></span>
      <span class="brand-name">Pause</span>
      <span class="brand-sep"></span>
      <span class="brand-kind">{active ? REMINDER_META[active.kind].label : 'A quiet pause'}</span>
    </div>
    <div class="break-meta">
      {#if screenNote}<span>{screenNote}</span>{/if}
      <span class="clock num">{new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(now))}</span>
    </div>
  </header>

  {#if loading}
    <main class="break-stage loading-stage">
      <p class="loading-copy">Making a little room…</p>
    </main>
  {:else if !active}
    <main class="break-stage empty-stage">
      <p class="eyebrow">All clear</p>
      <h1>This rest is already over.</h1>
      <p class="instruction">You can return to what you were doing.</p>
    </main>
  {:else}
    <main class="break-stage">
      <div class="stage-copy">
        <p class="eyebrow">
          <span class="eyebrow-mark"></span>
          {REMINDER_META[active.kind].label} · {periodLabel()}
        </p>
        <h1>{active.title}</h1>
        <p class="instruction">{active.instruction}</p>

        {#if active.kind === 'eyes'}
          <div class="kind-detail distance-detail">
            <span class="distance-line"><i></i><i></i><i></i></span>
            <span><strong>6 m</strong> away. Let the near focus go.</span>
          </div>
        {:else if active.kind === 'water'}
          <div class="kind-detail water-detail">
            <Glasses count={water} goal={active.waterGoal} size={18} />
            <span><strong class="num">{water}</strong> of {active.waterGoal} glasses today</span>
          </div>
        {:else if active.kind === 'posture'}
          <div class="kind-detail posture-detail">
            <Icon name="posture" size={22} />
            <span>Feet flat · shoulders soft · screen near eye level</span>
          </div>
        {/if}
      </div>

      <div class="stage-timer">
        <ProgressRing progress={progress} size={active.kind === 'move' ? 196 : 224} stroke={2.5}>
          <span class="timer-value num" class:complete={done}>{done ? 'rest' : mmss(remaining)}</span>
          <span class="timer-caption">{done ? 'complete' : strictLeft > 0 ? 'settle in' : 'left in this pause'}</span>
        </ProgressRing>
        {#if active.kind === 'eyes'}
          <span class="timer-note">blink slowly</span>
        {:else if active.kind === 'move'}
          <span class="timer-note">breathe out longer than in</span>
        {:else if active.kind === 'water'}
          <span class="timer-note">no rush</span>
        {:else}
          <span class="timer-note">let your jaw loosen</span>
        {/if}
      </div>
    </main>

    {#if active.kind === 'move'}
      <section class="stretch-panel" aria-label="Short stretch sequence">
        <div class="stretch-list">
          {#each stretches as item, i}
            <article class="stretch" class:current={i === stage}>
              <span class="stretch-number num">{String(i + 1).padStart(2, '0')}</span>
              <StretchArt kind={item.id} active={i === stage} size={112} />
              <div class="stretch-copy">
                <strong>{item.label}</strong>
                <span>{item.note}</span>
              </div>
            </article>
          {/each}
        </div>
        <p class="stretch-hint">Move through them at your own pace. Nothing needs to be perfect.</p>
      </section>
    {/if}

    <footer class="break-foot">
      <div class="strict-slot">
        {#if active.strictUntil !== null}
          {#if strictLeft > 0}
            <span class="strict-note locked">
              <Icon name="lock" size={13} />
              Strict break · unlocks in <strong class="num">{strictLeft}s</strong>
            </span>
          {:else}
            <span class="strict-note">
              <Icon name="lock" size={12} />
              Strict first 30 seconds complete
            </span>
          {/if}
        {/if}
      </div>
      <div class="break-actions">
        <button
          class="break-btn"
          type="button"
          disabled={strictLeft > 0 || sending}
          onclick={() => act('snooze')}
        >
          <Icon name="snooze" size={15} />
          Snooze 5 min
        </button>
        <button
          class="break-btn quiet"
          type="button"
          disabled={strictLeft > 0 || sending}
          onclick={() => act('skip')}
        >
          <Icon name="skip" size={14} />
          Skip
        </button>
        <button
          class="break-btn done"
          type="button"
          disabled={strictLeft > 0 || sending}
          onclick={() => act('done')}
        >
          <Icon name="check" size={15} />
          {done ? 'Finish' : 'Done'}
        </button>
      </div>
      {#if error}
        <p class="break-error" role="alert">{error}</p>
      {/if}
    </footer>
  {/if}
</div>

<style>
  .break-screen {
    position: fixed;
    inset: 0;
    z-index: 1;
    display: flex;
    flex-direction: column;
    padding: clamp(20px, 3.3vw, 46px) clamp(24px, 5vw, 74px);
    color: var(--break-ink);
    overflow: hidden;
    user-select: none;
  }

  .break-head {
    position: relative;
    z-index: 3;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    flex: 0 0 auto;
  }
  .break-brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    opacity: 0.84;
  }
  .brand-mark {
    color: var(--break-ink);
    opacity: 0.8;
  }
  .brand-name {
    font-family: var(--font-display);
    font-size: 21px;
    font-weight: var(--display-weight);
    letter-spacing: -0.01em;
  }
  .brand-sep {
    width: 28px;
    height: 1px;
    background: currentColor;
    opacity: 0.35;
  }
  .brand-kind {
    font-family: var(--font-num);
    font-size: 9px;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    opacity: 0.78;
  }
  .break-meta {
    display: flex;
    align-items: center;
    gap: 16px;
    font-family: var(--font-num);
    font-size: 9px;
    letter-spacing: 0.11em;
    text-transform: uppercase;
    opacity: 0.72;
  }
  .clock {
    font-size: 11px;
    letter-spacing: 0.03em;
    opacity: 0.9;
  }

  .break-stage {
    position: relative;
    z-index: 2;
    flex: 1 1 auto;
    min-height: 0;
    width: min(1240px, 100%);
    margin: 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: clamp(30px, 6vw, 100px);
    padding: clamp(12px, 3vh, 40px) clamp(0px, 2vw, 28px);
  }
  .stage-copy {
    flex: 1 1 auto;
    max-width: 700px;
    min-width: 0;
  }
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--break-ink);
    opacity: 0.7;
    font-family: var(--font-num);
    font-size: 9.5px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    margin-bottom: 15px;
  }
  .eyebrow-mark {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 12%, transparent);
  }
  h1 {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-size: clamp(46px, 6.6vw, 92px);
    letter-spacing: -0.035em;
    line-height: 0.96;
    max-width: 10ch;
    margin-bottom: 16px;
    color: var(--break-ink);
  }
  .instruction {
    font-family: var(--font-ui);
    font-size: clamp(13px, 1.35vw, 16px);
    line-height: 1.55;
    color: color-mix(in srgb, var(--break-ink) 72%, transparent);
    max-width: 46ch;
  }
  .kind-detail {
    margin-top: 24px;
    color: color-mix(in srgb, var(--break-ink) 75%, transparent);
    font-family: var(--font-ui);
    font-size: 11px;
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  .kind-detail strong {
    font-family: var(--font-num);
    font-weight: 500;
    color: var(--break-ink);
  }
  .distance-line {
    display: inline-flex;
    align-items: flex-end;
    gap: 4px;
    height: 16px;
  }
  .distance-line i {
    display: block;
    width: 1px;
    height: 7px;
    background: currentColor;
    opacity: 0.45;
  }
  .distance-line i:nth-child(2) {
    height: 12px;
  }
  .distance-line i:nth-child(3) {
    height: 16px;
  }
  .water-detail {
    flex-wrap: nowrap;
  }
  .posture-detail :global(.icon) {
    color: var(--accent);
  }

  .stage-timer {
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
  }
  .timer-value {
    font-family: var(--font-num);
    font-size: 42px;
    font-weight: 400;
    letter-spacing: -0.075em;
    line-height: 1;
    color: var(--break-ink);
  }
  .timer-value.complete {
    font-family: var(--font-display);
    font-size: 38px;
    letter-spacing: -0.02em;
    font-style: italic;
  }
  .timer-caption,
  .timer-note {
    font-family: var(--font-ui);
    font-size: 9px;
    letter-spacing: 0.13em;
    text-transform: uppercase;
    color: var(--break-ink);
    opacity: 0.54;
  }
  .timer-caption {
    margin-top: 5px;
  }
  .timer-note {
    opacity: 0.44;
    font-family: var(--font-num);
    font-size: 8.5px;
    letter-spacing: 0.09em;
    text-transform: none;
  }

  .stretch-panel {
    position: relative;
    z-index: 2;
    flex: 0 0 auto;
    width: min(1240px, 100%);
    margin: 0 auto;
    padding-bottom: 8px;
  }
  .stretch-list {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: clamp(6px, 1vw, 12px);
  }
  .stretch {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    padding: 9px 8px 10px;
    border-radius: var(--radius);
    border: 1px solid color-mix(in srgb, var(--break-ink) 19%, transparent);
    background: color-mix(in srgb, var(--surface) 47%, transparent);
    backdrop-filter: blur(9px);
    transition:
      background 400ms ease,
      border-color 400ms ease;
  }
  .stretch.current {
    border-color: color-mix(in srgb, var(--accent) 65%, transparent);
    background: color-mix(in srgb, var(--surface) 68%, transparent);
  }
  .stretch :global(.stretch-art) {
    max-height: 76px;
    width: auto;
    color: var(--break-ink);
  }
  .stretch-number {
    position: absolute;
    left: 8px;
    top: 7px;
    font-family: var(--font-num);
    font-size: 8.5px;
    opacity: 0.48;
  }
  .stretch-copy {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    text-align: center;
    color: var(--break-ink);
  }
  .stretch-copy strong {
    font-family: var(--font-ui);
    font-size: 11px;
    font-weight: 700;
  }
  .stretch-copy span {
    font-size: 9px;
    opacity: 0.72;
    line-height: 1.4;
  }
  .stretch-hint {
    text-align: center;
    color: var(--break-ink);
    opacity: 0.52;
    font-family: var(--font-ui);
    font-size: 9.5px;
    margin-top: 9px;
  }

  .break-foot {
    position: relative;
    z-index: 3;
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 9px;
    padding-top: 10px;
  }
  .strict-slot {
    min-height: 22px;
    display: flex;
    align-items: center;
  }
  .strict-note {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--break-ink);
    opacity: 0.66;
    font-size: 10px;
    font-family: var(--font-ui);
    letter-spacing: 0.02em;
  }
  .strict-note.locked {
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 10%, transparent);
    border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
    border-radius: 999px;
    opacity: 1;
    padding: 4px 10px;
    font-size: 10px;
  }
  .strict-note strong {
    font-weight: 500;
  }
  .break-actions {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 3px;
  }
  .break-btn {
    min-height: 43px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--break-ink) 28%, transparent);
    background: color-mix(in srgb, var(--surface) 48%, transparent);
    color: var(--break-ink);
    backdrop-filter: blur(12px);
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 0 19px;
    font-family: var(--font-ui);
    font-size: 12px;
    font-weight: 650;
    letter-spacing: 0.01em;
    transition:
      background 160ms ease,
      opacity 160ms ease,
      transform 160ms ease;
  }
  .break-btn:hover:not(:disabled) {
    background: color-mix(in srgb, var(--surface) 70%, transparent);
    transform: translateY(-1px);
  }
  .break-btn.quiet {
    border-color: transparent;
    background: transparent;
    color: color-mix(in srgb, var(--break-ink) 65%, transparent);
  }
  .break-btn.done {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
    min-width: 102px;
    box-shadow: 0 8px 24px color-mix(in srgb, var(--accent) 24%, transparent);
  }
  .break-btn.done:hover:not(:disabled) {
    background: color-mix(in srgb, var(--accent) 90%, var(--break-ink));
  }
  .break-btn:disabled {
    opacity: 0.36;
    cursor: default;
  }
  .break-error {
    color: var(--danger);
    font-size: 9px;
    text-align: center;
    max-width: 60ch;
  }
  .loading-stage,
  .empty-stage {
    align-items: center;
    justify-content: center;
    flex-direction: column;
    text-align: center;
  }
  .loading-copy,
  .empty-stage h1 {
    color: var(--break-ink);
  }
  .loading-copy {
    opacity: 0.55;
    font-family: var(--font-display);
    font-size: 28px;
    font-style: italic;
  }
  .empty-stage h1 {
    font-size: clamp(36px, 5vw, 64px);
  }
  .empty-stage .instruction {
    margin-top: 12px;
  }

  /* Theme-specific staging: some rooms centre, others sit to one side. */
  :global([data-theme='stillwater']) .break-stage,
  :global([data-theme='sunroom']) .break-stage,
  :global([data-theme='nocturne']) .break-stage {
    flex-direction: column;
    justify-content: center;
    text-align: center;
    gap: clamp(22px, 3vh, 34px);
  }
  :global([data-theme='stillwater']) .stage-copy,
  :global([data-theme='sunroom']) .stage-copy,
  :global([data-theme='nocturne']) .stage-copy {
    max-width: 760px;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  :global([data-theme='stillwater']) .eyebrow,
  :global([data-theme='sunroom']) .eyebrow,
  :global([data-theme='nocturne']) .eyebrow {
    justify-content: center;
  }
  :global([data-theme='stillwater']) h1,
  :global([data-theme='sunroom']) h1,
  :global([data-theme='nocturne']) h1 {
    max-width: 16ch;
    font-size: clamp(52px, 7vw, 96px);
  }
  :global([data-theme='stillwater']) h1 {
    font-style: italic;
  }
  :global([data-theme='sunroom']) h1 {
    font-variation-settings:
      'SOFT' 80,
      'WONK' 1;
  }
  :global([data-theme='nocturne']) h1 {
    font-size: clamp(56px, 8vw, 108px);
  }
  :global([data-theme='stillwater']) .stage-timer,
  :global([data-theme='sunroom']) .stage-timer,
  :global([data-theme='nocturne']) .stage-timer {
    margin-top: 2px;
  }
  :global([data-theme='stillwater']) .kind-detail,
  :global([data-theme='sunroom']) .kind-detail,
  :global([data-theme='nocturne']) .kind-detail {
    justify-content: center;
  }
  :global([data-theme='sunroom']) .break-screen {
    padding-left: clamp(20px, 4vw, 58px);
    padding-right: clamp(20px, 4vw, 58px);
  }
  :global([data-theme='sunroom']) h1 {
    max-width: 13ch;
  }
  :global([data-theme='fernway']) .break-screen {
    padding-left: clamp(30px, 7vw, 110px);
  }
  :global([data-theme='fernway']) h1 {
    font-size: clamp(50px, 7vw, 98px);
    font-style: italic;
    max-width: 9ch;
  }
  :global([data-theme='fernway']) .stage-copy {
    padding-top: 8px;
  }
  :global([data-theme='sumi']) .break-stage {
    justify-content: flex-start;
    gap: clamp(36px, 9vw, 150px);
  }
  :global([data-theme='sumi']) .break-screen {
    padding-left: clamp(38px, 9vw, 150px);
  }
  :global([data-theme='sumi']) h1 {
    font-size: clamp(54px, 8vw, 112px);
    letter-spacing: -0.02em;
    max-width: 8ch;
  }
  :global([data-theme='sumi']) .eyebrow {
    letter-spacing: 0.22em;
  }
  :global([data-theme='sumi']) .stage-copy {
    border-left: 2px solid var(--accent);
    padding-left: clamp(18px, 2.5vw, 30px);
  }
  :global([data-theme='sumi']) .timer-value {
    font-family: var(--font-ui);
    font-weight: 300;
    font-size: 36px;
    letter-spacing: -0.03em;
  }
  :global([data-theme='sumi']) .break-btn,
  :global([data-theme='sumi']) .stretch {
    border-radius: 1px;
  }
  :global([data-theme='sumi']) .break-btn.done {
    box-shadow: none;
  }
  :global([data-theme='fernway']) .stretch {
    border-radius: 3px;
    background: color-mix(in srgb, var(--surface) 42%, transparent);
  }
  :global([data-theme='nocturne']) .stretch {
    border-radius: 18px;
    background: color-mix(in srgb, var(--surface) 24%, transparent);
  }
  :global([data-theme='sunroom']) .break-btn {
    border-color: color-mix(in srgb, var(--break-ink) 32%, transparent);
  }
  :global([data-theme='sunroom']) .stretch {
    border-radius: 20px 20px 8px 8px;
  }

  @media (max-height: 800px) {
    .break-screen {
      padding-top: 20px;
      padding-bottom: 16px;
    }
    .break-stage {
      padding-top: 5px;
      padding-bottom: 5px;
    }
    h1 {
      font-size: clamp(42px, 5.8vw, 72px);
      margin-bottom: 10px;
    }
    :global([data-theme='stillwater']) h1,
    :global([data-theme='sunroom']) h1,
    :global([data-theme='nocturne']) h1 {
      font-size: clamp(46px, 6.2vw, 76px);
    }
    :global([data-theme='sumi']) h1,
    :global([data-theme='fernway']) h1 {
      font-size: clamp(44px, 6vw, 80px);
    }
    .stretch :global(.stretch-art) {
      max-height: 54px;
    }
    .stretch {
      padding-top: 6px;
      padding-bottom: 7px;
    }
    .break-foot {
      padding-top: 6px;
    }
    .timer-value {
      font-size: 36px;
    }
    .stage-timer :global(.progress-ring) {
      transform: scale(0.9);
      margin: -10px;
    }
  }
  @media (max-width: 820px) {
    .break-stage {
      flex-direction: column;
      text-align: center;
      align-items: center;
      gap: 18px;
    }
    .stage-copy {
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    h1 {
      font-size: clamp(40px, 9vw, 68px);
      max-width: 16ch;
    }
    .eyebrow {
      justify-content: center;
    }
    .stretch-list {
      grid-template-columns: repeat(3, 1fr);
    }
    :global([data-theme='sumi']) .break-screen,
    :global([data-theme='fernway']) .break-screen {
      padding-left: clamp(24px, 6vw, 52px);
    }
    :global([data-theme='sumi']) .stage-copy {
      text-align: left;
      align-items: flex-start;
      border-left: 2px solid var(--accent);
    }
    :global([data-theme='sumi']) .eyebrow {
      justify-content: flex-start;
    }
    :global([data-theme='sumi']) .break-stage {
      align-items: flex-start;
    }
  }
  @media (max-width: 560px) {
    .break-screen {
      padding: 18px;
    }
    .break-brand .brand-sep,
    .break-meta span:first-child {
      display: none;
    }
    .stretch-list {
      grid-template-columns: repeat(3, 1fr);
    }
    .stretch-copy span {
      display: none;
    }
    .break-actions {
      gap: 5px;
    }
    .break-btn {
      min-height: 39px;
      padding: 0 12px;
      font-size: 10px;
    }
    .break-btn.quiet {
      padding: 0 8px;
    }
  }
</style>
