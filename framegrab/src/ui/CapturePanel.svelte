<script lang="ts">
  // The capture launcher at the top of the library: screenshots or video, plus the live recording.
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import { platform } from '../lib/platform';
  import { settings, saveSettings, type SoundSetting } from '../lib/settings.svelte';
  import { ui } from '../lib/ui.svelte';
  import { recElapsed, type AndroidStatus } from '../lib/native';
  import { formatTime } from '../lib/video/vdoc';

  let {
    status,
    onCapture,
    onRecord,
    onStart,
    onStop,
    onFix,
    onBubble,
    onRecPause,
    onRecResume,
    onRecStop,
    onSound,
  }: {
    status: AndroidStatus | null;
    onCapture: (mode: 'region' | 'full' | 'all', delay: number) => void;
    onRecord: (mode: 'region' | 'window' | 'full') => void;
    onStart: () => void;
    onStop: () => void;
    onFix: (what: 'overlay' | 'notifications' | 'xiaomi' | 'mic') => void;
    onBubble: (on: boolean) => void;
    onRecPause: () => void;
    onRecResume: () => void;
    onRecStop: () => void;
    onSound: (s: SoundSetting) => void;
  } = $props();

  let delay = $state(0);
  const DELAYS = [0, 3, 5, 10];
  const SOUNDS: { id: SoundSetting; label: string; icon: string }[] = [
    { id: 'none', label: 'No sound', icon: 'mute' },
    { id: 'system', label: 'Device sound', icon: 'sound' },
    { id: 'both', label: 'Device sound and microphone', icon: 'mic' },
  ];

  const live = $derived(ui.rec.phase !== 'idle');
  let now = $state(Date.now());
  onMount(() => {
    const t = setInterval(() => (now = Date.now()), 250);
    return () => clearInterval(t);
  });
  const elapsed = $derived(recElapsed(ui.rec, now) / 1000);

  function setMode(m: 'shot' | 'video') {
    settings.homeMode = m;
    saveSettings();
  }

  function setSound(s: SoundSetting) {
    settings.recSound = s;
    saveSettings();
    onSound(s);
  }

  const needsMic = $derived(platform === 'android' && settings.recSound !== 'none' && status && !status.mic);
</script>

<section class="panel" aria-label="Capture">
  <span class="c tl"></span><span class="c tr"></span><span class="c bl"></span><span class="c br"></span>

  {#if live}
    <!-- a recording is under way -->
    <div class="liverow">
      <span class="recdot" class:paused={ui.rec.phase === 'paused'} aria-hidden="true"></span>
      <div class="livetext">
        {#if ui.rec.phase === 'countdown'}
          <span class="hero-title">Recording in {ui.rec.count}</span>
          <span class="hero-sub">Get the screen ready.</span>
        {:else if ui.rec.phase === 'finishing'}
          <span class="hero-title">Saving the video</span>
          <span class="hero-sub">It opens here when it is ready.</span>
        {:else}
          <span class="hero-title clock">{formatTime(elapsed)}</span>
          <span class="hero-sub">{ui.rec.phase === 'paused' ? 'Paused' : 'Recording'}{ui.rec.sound ? ' with sound' : ''}</span>
        {/if}
      </div>
      <div class="liveactions">
        {#if ui.rec.phase === 'recording'}
          <button class="ghost" onclick={onRecPause}><Icon name="pause" size={18} />Pause</button>
        {:else if ui.rec.phase === 'paused'}
          <button class="ghost" onclick={onRecResume}><Icon name="rec" size={18} />Resume</button>
        {/if}
        {#if ui.rec.phase !== 'finishing'}
          <button class="stopbtn" onclick={onRecStop}><Icon name="stop" size={18} />{ui.rec.phase === 'countdown' ? 'Cancel' : 'Stop'}</button>
        {/if}
      </div>
    </div>
  {:else}
    <div class="modes" role="tablist" aria-label="What to capture">
      <button role="tab" aria-selected={settings.homeMode === 'shot'} class:on={settings.homeMode === 'shot'} onclick={() => setMode('shot')}><Icon name="camera" size={18} />Screenshot</button>
      <button role="tab" aria-selected={settings.homeMode === 'video'} class:on={settings.homeMode === 'video'} onclick={() => setMode('video')}><Icon name="video" size={18} />Video</button>
    </div>

    {#if platform === 'android' && !ui.sessionOn}
      <div class="main-row">
        <button class="hero" onclick={onStart}>
          <span class="hero-icon"><Icon name="power" size={28} stroke={1.7} /></span>
          <span class="hero-text">
            <span class="hero-title">Turn on capturing</span>
            <span class="hero-sub">Android asks once to allow screen capture. Then capture or record from the floating button, the notification or the Quick Settings tiles.</span>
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
            <span>Notification with Capture and Record buttons</span>
            {#if !status.notifications}<button class="ghost small" onclick={() => onFix('notifications')}>Allow</button>{/if}
          </li>
          {#if status.xiaomi}
            <li>
              <Icon name="info" size={18} />
              <span>On Xiaomi, also allow “Display pop-up windows while running in the background” so Framegrab can open after a capture</span>
              <button class="ghost small" onclick={() => onFix('xiaomi')}>Open</button>
            </li>
          {/if}
        </ul>
      {/if}
    {:else if settings.homeMode === 'shot'}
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
        </div>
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
      {/if}
    {:else}
      <!-- video -->
      {#if platform === 'windows'}
        <div class="main-row">
          <button class="hero rec" onclick={() => onRecord('region')}>
            <span class="hero-icon"><Icon name="rec" size={30} stroke={1.6} /></span>
            <span class="hero-text">
              <span class="hero-title">Record an area</span>
              <span class="hero-sub">Drag across what you want to record, then a 3, 2, 1 countdown</span>
            </span>
          </button>
          <div class="side">
            <button class="ghost" onclick={() => onRecord('window')}><Icon name="window" size={18} />Record a window</button>
            <button class="ghost" onclick={() => onRecord('full')}><Icon name="screen" size={18} />Record this screen</button>
          </div>
        </div>
      {:else}
        <div class="main-row">
          <button class="hero rec" onclick={() => onRecord('full')}>
            <span class="hero-icon"><Icon name="rec" size={30} stroke={1.6} /></span>
            <span class="hero-text">
              <span class="hero-title">Record the screen</span>
              <span class="hero-sub">Framegrab steps aside, counts down 3, 2, 1 and records until you tap Stop</span>
            </span>
          </button>
          <div class="side">
            <button class="ghost" onclick={() => onRecord('region')}><Icon name="region" size={18} />Record an area</button>
          </div>
        </div>
      {/if}
      <div class="row">
        <div class="delay" role="radiogroup" aria-label="Sound">
          {#each SOUNDS as so}
            <button class="chip" class:on={settings.recSound === so.id} role="radio" aria-checked={settings.recSound === so.id} onclick={() => setSound(so.id)}>
              <Icon name={so.icon} size={16} />{so.id === 'both' ? 'Device and mic' : so.label}
            </button>
          {/each}
        </div>
      </div>
      {#if needsMic}
        <p class="foot warn">Android needs permission to record sound. <button class="link" onclick={() => onFix('mic')}>Allow it</button></p>
      {/if}
      {#if platform === 'android'}
        <p class="foot">Also from anywhere: long-press the floating button, tap Record in the notification, or add the “Record screen” tile in Quick Settings. Some apps keep their sound out of recordings.</p>
      {:else}
        <p class="foot">While recording, a small bar next to the area has Pause and Stop. It stays out of the video. The tray icon turns red; click it to stop.</p>
      {/if}
    {/if}

    {#if !(platform === 'android' && !ui.sessionOn)}
      <div class="row tail">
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
        {#if platform === 'android'}
          <button class="ghost small" onclick={onStop}><Icon name="power" size={16} />Turn off</button>
        {/if}
      </div>
      {#if platform === 'android' && status && !status.overlay && settings.showBubble}
        <p class="foot warn">The floating button needs permission to show over other apps. <button class="link" onclick={() => onFix('overlay')}>Allow it</button></p>
      {/if}
    {/if}
  {/if}
</section>

<style>
  .panel {
    position: relative;
    padding: 18px 24px 18px;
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
  .modes {
    display: inline-flex;
    gap: 3px;
    padding: 3px;
    margin-bottom: 14px;
    border-radius: calc(var(--radius) + 3px);
    background: var(--surface-2);
  }
  .modes button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 38px;
    padding: 0 16px;
    border: 0;
    border-radius: var(--radius);
    background: transparent;
    color: var(--muted);
    font: 650 14.5px var(--font);
    cursor: pointer;
  }
  .modes button.on {
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14);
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
  .hero.rec .hero-icon {
    color: #fff;
    background: #e5322d;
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
    flex: 0 1 210px;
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
  .row.tail {
    padding-top: 14px;
    border-top: 1px solid var(--line);
  }
  .delay {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    font-size: 14px;
  }
  .delay > span {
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
    margin: 12px 0 0;
    color: var(--muted);
    font-size: 13.5px;
    line-height: 1.45;
    max-width: 90ch;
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
  /* live recording */
  .liverow {
    display: flex;
    align-items: center;
    gap: 18px;
    flex-wrap: wrap;
  }
  .recdot {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #e5322d;
    box-shadow: 0 0 0 6px color-mix(in srgb, #e5322d 22%, transparent);
    animation: pulse 1.4s ease-in-out infinite;
  }
  .recdot.paused {
    background: #b7791f;
    box-shadow: 0 0 0 6px color-mix(in srgb, #b7791f 22%, transparent);
    animation: none;
  }
  @keyframes pulse {
    50% {
      box-shadow: 0 0 0 12px color-mix(in srgb, #e5322d 8%, transparent);
    }
  }
  .livetext {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1;
    min-width: 180px;
  }
  .clock {
    font-variant-numeric: tabular-nums;
  }
  .liveactions {
    display: flex;
    gap: 8px;
  }
  .stopbtn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding: 0 20px;
    border: 0;
    border-radius: var(--radius);
    background: #e5322d;
    color: #fff;
    font: 700 15px var(--font);
    cursor: pointer;
  }
  @media (max-width: 600px) {
    .panel {
      padding: 14px;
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
    .modes {
      display: flex;
    }
    .modes button {
      flex: 1;
      justify-content: center;
    }
  }
</style>
