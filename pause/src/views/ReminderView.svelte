<script lang="ts">
  import { onMount } from 'svelte';
  import { getOverlayState, sendOverlayAction, type OverlaySnapshot } from '../lib/bridge';
  import { REMINDER_META } from '../lib/config';
  import { settings } from '../lib/settings.svelte';
  import { today } from '../lib/stats.svelte';
  import { themeById } from '../lib/themes';
  import Icon from '../ui/Icon.svelte';
  import Glyph from '../ui/Glyph.svelte';
  import Glasses from '../ui/Glasses.svelte';

  let overlay = $state<OverlaySnapshot | null>(null);
  let now = $state(Date.now());
  let loading = $state(true);
  let sending = $state(false);
  let error = $state('');

  const active = $derived(overlay?.active ?? null);
  const theme = $derived(themeById(settings.theme));
  const water = $derived(today(now).water);
  const progress = $derived(
    active ? Math.max(0, Math.min(1, (now - active.startedAt) / Math.max(1, active.endsAt - active.startedAt))) : 0,
  );

  onMount(() => {
    void (async () => {
      try {
        overlay = await getOverlayState(0);
      } catch (reason) {
        error = String(reason);
      } finally {
        loading = false;
      }
    })();
    const timer = setInterval(() => (now = Date.now()), 500);
    return () => clearInterval(timer);
  });

  async function act(action: 'snooze' | 'skip' | 'done') {
    if (!active || sending) return;
    sending = true;
    error = '';
    try {
      await sendOverlayAction(active.sessionId, action, 'overlay');
    } catch (reason) {
      sending = false;
      error = String(reason);
    }
  }
</script>

<div class="overlay" data-style={active?.style || 'card'}>
  <section class="reminder" class:loading>
    {#if active}
      <div class="accent-rail"></div>
      <header class="reminder-head">
        <span class="reminder-icon">
          <Icon name={REMINDER_META[active.kind].icon} size={19} />
        </span>
        <div class="reminder-title">
          <span class="kicker">Pause · {REMINDER_META[active.kind].label}</span>
          <h2>{active.title}</h2>
        </div>
        <span class="watermark"><Glyph theme={theme.id} size={26} /></span>
      </header>

      <p class="instruction">{active.instruction}</p>

      {#if active.kind === 'water'}
        <div class="water-line">
          <Glasses count={water} goal={active.waterGoal} size={14} />
          <span><strong class="num">{water}</strong> / {active.waterGoal} today</span>
        </div>
      {:else if active.kind === 'eyes'}
        <div class="small-detail">
          <span class="distance-marks"><i></i><i></i><i></i></span>
          6 m · 20 seconds
        </div>
      {:else if active.kind === 'move'}
        <div class="small-detail">
          <Icon name="stretch" size={13} />
          Neck · shoulders · wrists · back · hips
        </div>
      {:else}
        <div class="small-detail">
          <Icon name="posture" size={13} />
          Feet flat · shoulders soft
        </div>
      {/if}

      {#if error}<p class="failure">{error}</p>{/if}

      <footer class="reminder-actions">
        <button class="action" type="button" disabled={sending} onclick={() => act('snooze')}>
          <Icon name="snooze" size={13} />
          Snooze 5 min
        </button>
        <button class="action quiet" type="button" disabled={sending} onclick={() => act('skip')}>
          Skip
        </button>
        <button class="action done" type="button" disabled={sending} onclick={() => act('done')}>
          <Icon name="check" size={13} />
          Done
        </button>
        <span class="auto-time" aria-hidden="true"><i style={`transform:scaleX(${1 - progress})`}></i></span>
      </footer>
    {:else if loading}
      <p class="loading-copy">One quiet moment…</p>
    {:else}
      <p class="loading-copy">{error || 'This reminder has finished.'}</p>
    {/if}
  </section>
</div>

<style>
  .overlay {
    height: 100vh;
    width: 100vw;
    padding: 13px;
    display: flex;
    align-items: stretch;
    justify-content: center;
    pointer-events: none;
    color: var(--text);
  }
  .reminder {
    pointer-events: auto;
    position: relative;
    width: 100%;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 8px;
    padding: 14px 15px 12px 18px;
    background: color-mix(in srgb, var(--surface) 96%, transparent);
    border: var(--border-width) solid var(--line-strong);
    border-radius: var(--radius-lg);
    box-shadow:
      0 18px 50px color-mix(in srgb, var(--text) 24%, transparent),
      0 2px 0 color-mix(in srgb, #fff 30%, transparent) inset;
    backdrop-filter: blur(16px);
    overflow: hidden;
    animation: reminder-in 360ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .reminder.loading {
    align-items: center;
    justify-content: center;
    text-align: center;
  }
  .overlay[data-style='toast'] .reminder {
    background-image: var(--texture);
    background-size: 420px 320px;
    border-radius: calc(var(--radius-lg) + 2px);
  }
  .accent-rail {
    position: absolute;
    left: 0;
    top: 14px;
    bottom: 14px;
    width: 3px;
    border-radius: 0 3px 3px 0;
    background: var(--accent);
    opacity: 0.75;
  }
  .reminder-head {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    position: relative;
    z-index: 1;
  }
  .reminder-icon {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    background: var(--accent-soft);
    color: var(--accent-text);
    display: grid;
    place-items: center;
    flex: 0 0 auto;
    border: var(--border-width) solid color-mix(in srgb, var(--accent) 18%, transparent);
  }
  .reminder-title {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1;
  }
  .kicker {
    font-family: var(--font-num);
    font-size: 7.5px;
    letter-spacing: 0.11em;
    text-transform: uppercase;
    color: var(--muted);
  }
  h2 {
    font-family: var(--font-display);
    font-size: 26px;
    font-weight: var(--display-weight);
    letter-spacing: -0.025em;
    line-height: 1.05;
    color: var(--text);
  }
  .watermark {
    color: var(--accent);
    opacity: 0.48;
    margin-top: -1px;
    flex: 0 0 auto;
  }
  .instruction {
    color: var(--muted);
    font-size: 10.5px;
    line-height: 1.45;
    padding-left: 40px;
    margin-top: -2px;
    position: relative;
    z-index: 1;
  }
  .water-line,
  .small-detail {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-left: 40px;
    color: var(--muted);
    font-size: 9px;
    min-height: 17px;
    position: relative;
    z-index: 1;
  }
  .water-line span {
    white-space: nowrap;
  }
  .water-line strong {
    color: var(--text);
    font-weight: 500;
  }
  .distance-marks {
    display: inline-flex;
    align-items: flex-end;
    gap: 3px;
    height: 12px;
  }
  .distance-marks i {
    width: 1px;
    background: var(--accent);
    opacity: 0.5;
    height: 5px;
  }
  .distance-marks i:nth-child(2) {
    height: 8px;
  }
  .distance-marks i:nth-child(3) {
    height: 12px;
  }
  .reminder-actions {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-top: 2px;
    position: relative;
    z-index: 1;
    padding-top: 7px;
    border-top: var(--border-width) solid var(--line);
  }
  .action {
    min-height: 30px;
    border: var(--border-width) solid var(--line);
    border-radius: var(--button-radius);
    background: var(--surface-2);
    color: var(--text);
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 0 10px;
    font-size: 9.5px;
    font-weight: 650;
    white-space: nowrap;
  }
  .action:hover:not(:disabled) {
    border-color: var(--line-strong);
  }
  .action.quiet {
    border-color: transparent;
    background: transparent;
    color: var(--muted);
  }
  .action.quiet:hover {
    color: var(--text);
    background: var(--surface-2);
  }
  .action.done {
    margin-left: auto;
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
    min-width: 70px;
    justify-content: center;
  }
  .action:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .auto-time {
    position: absolute;
    left: 0;
    right: 0;
    bottom: -4px;
    height: 1px;
    overflow: hidden;
    opacity: 0.3;
  }
  .auto-time i {
    display: block;
    height: 100%;
    background: var(--accent);
    transform-origin: left center;
  }
  .failure {
    color: var(--danger);
    font-size: 9px;
    padding-left: 40px;
  }
  .loading-copy {
    font-family: var(--font-display);
    font-style: italic;
    color: var(--muted);
    font-size: 20px;
  }

  /* Toast mode is a slimmer, more glancing layer. */
  .overlay[data-style='toast'] .reminder {
    padding: 12px 13px 10px 16px;
    gap: 5px;
    border-color: color-mix(in srgb, var(--line-strong) 64%, transparent);
  }
  .overlay[data-style='toast'] h2 {
    font-size: 23px;
  }
  .overlay[data-style='toast'] .instruction {
    font-size: 9.5px;
  }
  .overlay[data-style='toast'] .small-detail,
  .overlay[data-style='toast'] .water-line {
    display: none;
  }
  .overlay[data-style='toast'] .reminder-actions {
    padding-top: 5px;
    margin-top: 0;
  }
  .overlay[data-style='toast'] .action {
    min-height: 27px;
    font-size: 9px;
  }

  :global([data-theme='sunroom']) .reminder {
    border-radius: 28px 28px 18px 18px;
    box-shadow:
      5px 6px 0 color-mix(in srgb, var(--accent) 10%, transparent),
      0 18px 50px color-mix(in srgb, var(--text) 20%, transparent);
  }
  :global([data-theme='fernway']) .reminder {
    border-radius: 4px;
    border-color: var(--line-strong);
    box-shadow: none;
    background-image:
      linear-gradient(90deg, transparent 0, transparent 13px, var(--line) 13px, var(--line) 14px, transparent 14px),
      var(--texture);
  }
  :global([data-theme='fernway']) .accent-rail {
    width: 1px;
    background: var(--accent);
  }
  :global([data-theme='nocturne']) .reminder {
    border-radius: 28px;
    background-image: var(--texture);
    background-size: 420px 320px;
    border-color: color-mix(in srgb, var(--accent) 25%, var(--line-strong));
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--accent) 8%, transparent),
      0 22px 60px color-mix(in srgb, var(--text) 28%, transparent);
  }
  :global([data-theme='sumi']) .reminder {
    border-radius: 1px;
    border-color: var(--line-strong);
    box-shadow: 5px 6px 0 color-mix(in srgb, var(--text) 8%, transparent);
    background-image: var(--texture);
  }
  :global([data-theme='sumi']) h2 {
    font-weight: 500;
  }
  :global([data-theme='sumi']) .reminder-icon {
    border-radius: 1px;
  }
  :global([data-theme='sumi']) .action,
  :global([data-theme='sumi']) .reminder {
    border-radius: 1px;
  }
  :global([data-theme='sumi']) .accent-rail {
    width: 2px;
    border-radius: 0;
  }
  :global([data-theme='stillwater']) .reminder {
    border-radius: 30px;
  }

  @keyframes reminder-in {
    from {
      opacity: 0;
      transform: translateY(9px) scale(0.99);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }
</style>
