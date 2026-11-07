<script lang="ts">
  // The big capture launcher at the top of the library.
  import Icon from './Icon.svelte';
  import { platform } from '../lib/platform';
  import { settings, saveSettings } from '../lib/settings.svelte';
  import { ui } from '../lib/ui.svelte';
  import type { AndroidStatus } from '../lib/native';

  let {
    status,
    onCapture,
    onStart,
    onStop,
    onFix,
    onBubble,
  }: {
    status: AndroidStatus | null;
    onCapture: (mode: 'region' | 'full' | 'all', delay: number) => void;
    onStart: () => void;
    onStop: () => void;
    onFix: (what: 'overlay' | 'notifications' | 'xiaomi') => void;
    onBubble: (on: boolean) => void;
  } = $props();

  let delay = $state(0);
  const DELAYS = [0, 3, 5, 10];
</script>

<section class="panel" aria-label="Capture">
  <span class="c tl"></span><span class="c tr"></span><span class="c bl"></span><span class="c br"></span>

  {#if platform === 'windows'}
    <div class="main-row">
      <button class="hero" onclick={() => onCapture('region', delay)}>
        <span class="hero-icon"><Icon name="region" size={30} stroke={1.6} /></span>
        <span class="hero-text">
          <span class="hero-title">Capture an area</span>
          <span class="hero-sub">Drag across anything on screen, or click a window</span>
        </span>
      </button>
      <div class="side">
        <button class="ghost" onclick={() => onCapture('full', delay)}><Icon name="screen" size={18} />This screen</button>
        <button class="ghost" onclick={() => onCapture('all', delay)}><Icon name="screens" size={18} />All screens</button>
      </div>
    </div>
    <div class="row">
      <div class="delay" role="radiogroup" aria-label="Wait before capturing">
        <Icon name="timer" size={18} />
        <span>Wait</span>
        {#each DELAYS as d}
          <button class="chip" class:on={delay === d} role="radio" aria-checked={delay === d} onclick={() => (delay = d)}>{d === 0 ? 'No' : `${d} s`}</button>
        {/each}
      </div>
      <label class="switch">
        <input
          type="checkbox"
          checked={settings.showBubble}
          onchange={(e) => {
            settings.showBubble = (e.currentTarget as HTMLInputElement).checked;
            saveSettings();
            onBubble(settings.showBubble);
          }}
        />
        <span>Floating capture button</span>
      </label>
    </div>
    <p class="foot">The tray icon captures too: click it for an area, right-click for everything else.</p>
  {:else if !ui.sessionOn}
    <div class="main-row">
      <button class="hero" onclick={onStart}>
        <span class="hero-icon"><Icon name="power" size={28} stroke={1.7} /></span>
        <span class="hero-text">
          <span class="hero-title">Turn on capturing</span>
          <span class="hero-sub">Android asks once to allow screen capture. Then capture from the floating button, the notification or the Quick Settings tile.</span>
        </span>
      </button>
    </div>
    {#if status}
      <ul class="checks">
        <li class:ok={status.overlay}>
          <Icon name={status.overlay ? 'check' : 'bubble'} size={18} />
          <span>Floating button over other apps</span>
          {#if !status.overlay}<button class="ghost small" onclick={() => onFix('overlay')}>Allow</button>{/if}
        </li>
        <li class:ok={status.notifications}>
          <Icon name={status.notifications ? 'check' : 'bell'} size={18} />
          <span>Notification with Capture buttons</span>
          {#if !status.notifications}<button class="ghost small" onclick={() => onFix('notifications')}>Allow</button>{/if}
        </li>
        {#if status.xiaomi}
          <li>
            <Icon name="info" size={18} />
            <span>On Xiaomi, also allow “Display pop-up windows while running in the background” so the editor can open after a capture</span>
            <button class="ghost small" onclick={() => onFix('xiaomi')}>Open</button>
          </li>
        {/if}
      </ul>
    {/if}
  {:else}
    <div class="main-row">
      <div class="ready">
        <span class="hero-icon on"><Icon name="viewfinder" size={30} stroke={1.6} /></span>
        <span class="hero-text">
          <span class="hero-title">Ready to capture</span>
          <span class="hero-sub">Go to any app and tap the floating button, the Capture button in the notification, or the Screenshot tile in Quick Settings.</span>
        </span>
      </div>
    </div>
    <div class="row">
      <div class="delay" role="group" aria-label="Capture after leaving Framegrab">
        <Icon name="timer" size={18} />
        <span>Leave and capture in</span>
        {#each [3, 5, 10] as d}
          <button class="chip" onclick={() => onCapture('full', d)}>{d} s</button>
        {/each}
      </div>
    </div>
    <div class="row">
      <label class="switch">
        <input
          type="checkbox"
          checked={settings.showBubble}
          onchange={(e) => {
            settings.showBubble = (e.currentTarget as HTMLInputElement).checked;
            saveSettings();
            onBubble(settings.showBubble);
          }}
        />
        <span>Floating capture button</span>
      </label>
      <button class="ghost small" onclick={onStop}><Icon name="power" size={16} />Turn off</button>
    </div>
    {#if status && !status.overlay && settings.showBubble}
      <p class="foot warn">The floating button needs permission to show over other apps. <button class="link" onclick={() => onFix('overlay')}>Allow it</button></p>
    {/if}
    <p class="foot">Add the tile once: pull down Quick Settings, tap the pencil, and drag “Screenshot” into your tiles.</p>
  {/if}
</section>

<style>
  .panel {
    position: relative;
    padding: 22px 24px 18px;
    background: var(--surface);
    border-radius: var(--radius-lg);
    border: 1px solid var(--line);
  }
  /* viewfinder corners around the launcher */
  .c {
    position: absolute;
    width: 22px;
    height: 22px;
    border-color: var(--accent);
    border-style: solid;
    border-width: 0;
    pointer-events: none;
  }
  .tl {
    top: -1px;
    left: -1px;
    border-top-width: 3px;
    border-left-width: 3px;
    border-top-left-radius: var(--radius-lg);
  }
  .tr {
    top: -1px;
    right: -1px;
    border-top-width: 3px;
    border-right-width: 3px;
    border-top-right-radius: var(--radius-lg);
  }
  .bl {
    bottom: -1px;
    left: -1px;
    border-bottom-width: 3px;
    border-left-width: 3px;
    border-bottom-left-radius: var(--radius-lg);
  }
  .br {
    bottom: -1px;
    right: -1px;
    border-bottom-width: 3px;
    border-right-width: 3px;
    border-bottom-right-radius: var(--radius-lg);
  }
  .main-row {
    display: flex;
    gap: 14px;
    align-items: stretch;
    flex-wrap: wrap;
  }
  .hero,
  .ready {
    flex: 1 1 340px;
    display: flex;
    align-items: center;
    gap: 18px;
    text-align: left;
    padding: 18px 20px;
    border-radius: var(--radius-lg);
    font: inherit;
    color: inherit;
  }
  .hero {
    border: 0;
    background: var(--accent);
    color: var(--on-accent);
    cursor: pointer;
  }
  .hero:hover {
    filter: brightness(1.06);
  }
  .hero:active {
    transform: translateY(1px);
  }
  .ready {
    background: var(--surface-2);
  }
  .hero-icon {
    width: 56px;
    height: 56px;
    flex: none;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: color-mix(in srgb, var(--on-accent) 16%, transparent);
  }
  .hero-icon.on {
    background: var(--accent);
    color: var(--on-accent);
  }
  .hero-text {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .hero-title {
    font-size: clamp(22px, 3.2vw, 30px);
    font-weight: var(--display-weight);
    letter-spacing: -0.01em;
    line-height: 1.1;
  }
  .hero-sub {
    font-size: 15px;
    opacity: 0.85;
    line-height: 1.4;
    max-width: 62ch;
  }
  .side {
    display: flex;
    flex-direction: column;
    gap: 8px;
    flex: 0 1 200px;
    justify-content: center;
  }
  .side button {
    justify-content: flex-start;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 20px;
    margin-top: 16px;
  }
  .delay {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    font-size: 14px;
  }
  .delay span {
    margin-right: 4px;
  }
  .switch {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-size: 14.5px;
    cursor: pointer;
  }
  .switch input {
    width: 20px;
    height: 20px;
    accent-color: var(--accent);
  }
  .foot {
    margin: 14px 0 0;
    color: var(--muted);
    font-size: 13.5px;
    line-height: 1.45;
  }
  .foot.warn {
    color: var(--danger);
  }
  .link {
    border: 0;
    background: none;
    color: var(--accent);
    font: inherit;
    font-weight: 650;
    text-decoration: underline;
    cursor: pointer;
    padding: 0;
  }
  .checks {
    list-style: none;
    margin: 16px 0 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  .checks li {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 14.5px;
    color: var(--muted);
  }
  .checks li.ok {
    color: var(--text);
  }
  .checks li span {
    flex: 1;
  }
  @media (max-width: 600px) {
    .panel {
      padding: 16px;
    }
    .hero,
    .ready {
      padding: 16px;
      gap: 14px;
    }
    .hero-icon {
      width: 46px;
      height: 46px;
    }
    .side {
      flex-direction: row;
      flex: 1 1 100%;
    }
    .side button {
      flex: 1;
      justify-content: center;
    }
  }
</style>
