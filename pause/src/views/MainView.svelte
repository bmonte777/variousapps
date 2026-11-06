<script lang="ts">
  import { onMount } from 'svelte';
  import {
    EMPTY_SYSTEM,
    PauseEngine,
    type EngineEvent,
    type EngineSnapshot,
    type SystemSnapshot,
  } from '../lib/engine';
  import {
    REMINDER_META,
    REMINDER_ORDER,
    formatClock,
    formatFocus,
    intervalLabel,
    appLabel,
    type AppMode,
    type ReminderId,
    type ReminderStyle,
  } from '../lib/config';
  import {
    onOverlayAction,
    onSystemTick,
    onTrayAction,
    setAutostart,
    getAutostart,
    setHotkey,
    showBreak,
    showReminder,
    closeOverlays,
    setTrayState,
  } from '../lib/bridge';
  import { saveSettings, setMode, settings } from '../lib/settings.svelte';
  import { addWater, lastDays, observeFocus, recordOutcome, today, weekTotals } from '../lib/stats.svelte';
  import { themeById } from '../lib/themes';
  import { prefersDark } from '../lib/themes';
  import Icon from '../ui/Icon.svelte';
  import Glyph from '../ui/Glyph.svelte';
  import ProgressRing from '../ui/ProgressRing.svelte';
  import HeroArt from '../ui/HeroArt.svelte';
  import Glasses from '../ui/Glasses.svelte';
  import WeekChart from '../ui/WeekChart.svelte';
  import SettingsView from '../ui/SettingsView.svelte';

  type Tab = 'today' | 'week' | 'settings';

  const GREETINGS: Record<string, string> = {
    stillwater: 'Make room to breathe.',
    sunroom: 'Let the light in.',
    fernway: 'A slower field note.',
    nocturne: 'A softer orbit.',
    sumi: 'One quiet breath.',
  };
  const REMINDER_COLOR: Record<ReminderId, string> = {
    eyes: 'var(--water)',
    move: 'var(--accent)',
    water: 'var(--water)',
    posture: 'var(--accent-2)',
  };

  let engine: PauseEngine | null = null;
  let engineReady = $state(false);
  let snapshot = $state<EngineSnapshot | null>(null);
  let system = $state<SystemSnapshot>(EMPTY_SYSTEM);
  let now = $state(Date.now());
  let tab = $state<Tab>('today');
  let pauseMenu = $state(false);
  let notice = $state<{ id: number; message: string; tone: 'info' | 'warn' } | null>(null);
  let contentEl: HTMLElement;
  let appliedSettings = '';
  let noticeId = 0;
  let noticeTimer: ReturnType<typeof setTimeout> | null = null;
  let trayLastProgress = -1;
  let trayLastTooltip = '';
  let trayLastAt = 0;
  let startupError = $state('');

  const theme = $derived(themeById(settings.theme));
  const todayRow = $derived(today(now));
  const liveFocus = $derived(Math.max(todayRow.longestFocusSec, snapshot?.focusSec ?? 0));
  const week = $derived(weekTotals(now));
  const days = $derived(lastDays(7, now));
  const dateLabel = $derived(
    new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(now)),
  );
  const greeting = $derived(GREETINGS[settings.theme] || GREETINGS.stillwater);
  const active = $derived(snapshot?.active ?? null);
  const next = $derived(snapshot?.next ?? null);
  const nextMeta = $derived(next ? REMINDER_META[next.kind] : null);
  const paused = $derived(snapshot?.paused ?? false);
  const away = $derived(snapshot?.away ?? false);
  const quietReason = $derived(snapshot?.quietReason ?? null);
  const status = $derived.by(() => {
    if (away) return { short: 'Away', kind: 'quiet' as const };
    if (paused) return { short: 'Paused', kind: 'quiet' as const };
    if (active) return { short: 'On a break', kind: 'live' as const };
    if (quietReason) return { short: 'Quiet', kind: 'quiet' as const };
    if (!next) return { short: 'Off', kind: 'off' as const };
    return { short: 'Running', kind: 'live' as const };
  });
  const focusValue = $derived(formatFocus(liveFocus));
  const effectiveNight = $derived(
    settings.mode === 'night' || (settings.mode === 'auto' && prefersDark()),
  );

  function greetingLine(): string {
    if (paused) {
      if (snapshot?.pausedIndefinite) return 'Pause is resting until you resume.';
      return `Pause is held for ${Math.ceil((snapshot?.pauseRemainingSec ?? 0) / 60)} more minutes.`;
    }
    if (away) return 'The PC has been quiet. Your reminders will reset when you are back.';
    if (active) return `You are on a ${active.style === 'break' ? 'full' : ''} ${REMINDER_META[active.kind].label.toLowerCase()} break. ${mmss(remainingActive())} left.`.replace('  ', ' ');
    if (quietReason) return quietSentence();
    if (!next) return 'Every reminder is off. Enjoy the open space.';
    return `Next up: ${REMINDER_META[next.kind].label.toLowerCase()} in ${formatClockTime(next.remainingSec)}.`;
  }

  function quietSentence(): string {
    switch (quietReason) {
      case 'locked':
        return 'The screen is locked. Everything is paused.';
      case 'fullscreen':
        return 'A full-screen app is in front. I will stay silent.';
      case 'presentation':
        return 'Presentation mode is on. Reminders are waiting.';
      case 'busy':
        return 'Windows says it is busy. I will wait this out.';
      case 'quiet-app':
        return `${snapshot?.quietApp ? appLabel(snapshot.quietApp) : 'A quiet app'} is in front. I will stay silent.`;
      case 'dnd':
        return 'Do Not Disturb is on. Reminders are waiting.';
      default:
        return 'All quiet for now.';
    }
  }

  function mmss(totalSeconds: number): string {
    const s = Math.max(0, Math.round(totalSeconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function formatClockTime(totalSeconds: number): string {
    const s = Math.max(0, Math.round(totalSeconds));
    if (s < 60) return `${s} s`;
    const m = Math.ceil(s / 60);
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem ? `${h} h ${rem} min` : `${h} h`;
  }

  function remainingActive(): number {
    return active ? Math.max(0, (active.endsAt - now) / 1000) : 0;
  }

  function heroTitle(): string {
    if (paused) {
      if (snapshot?.pausedIndefinite) return 'On hold';
      return mmss(snapshot?.pauseRemainingSec ?? 0);
    }
    if (active) return mmss(remainingActive());
    if (!next) return 'â€”';
    return mmss(next.remainingSec);
  }

  function heroLabel(): string {
    if (active) return `${REMINDER_META[active.kind].label} break`;
    if (quietReason) return 'Held quietly';
    if (paused) return 'Pause is on';
    if (away) return 'Timers paused';
    if (nextMeta) return `Next Â· ${nextMeta.label}`;
    return 'No reminders';
  }

  function heroSub(): string {
    if (active) return 'Take the time. This is the useful part.';
    if (quietReason) return quietSentence();
    if (paused) return snapshot?.pausedIndefinite ? 'Until you resume.' : 'Reminders are frozen.';
    if (away) return 'Back at the PC, the clocks start fresh.';
    if (nextMeta) return nextMeta.instruction;
    return 'Turn something back on in Settings.';
  }

  function ringProgress(): number {
    if (paused || active) return paused ? 0 : 1;
    if (!next) return 0;
    return next.progress;
  }

  function showNotice(message: string, tone: 'info' | 'warn' = 'info') {
    noticeId += 1;
    notice = { id: noticeId, message, tone };
    if (noticeTimer) clearTimeout(noticeTimer);
    const myId = noticeId;
    noticeTimer = setTimeout(() => {
      if (notice?.id === myId) notice = null;
    }, 4200);
  }

  function refresh() {
    if (!engine) return;
    now = Date.now();
    snapshot = engine.snapshot(now);
    if (snapshot) observeFocus(snapshot.focusSec, now);
    syncTray();
  }

  function handleEvents(events: EngineEvent[]) {
    for (const event of events) {
      if (event.type === 'show') {
        if (event.mode === 'break') {
          void showBreak(event.active).catch((error) => showNotice(`Could not open break screen: ${error}`, 'warn'));
        } else {
          void showReminder(event.active).catch((error) => showNotice(`Could not open reminder: ${error}`, 'warn'));
        }
      } else if (event.type === 'hide') {
        void closeOverlays();
      } else if (event.type === 'stats') {
        recordOutcome(event.outcome, event.kind, event.focusSec, event.waterDelta, event.at);
      } else if (event.type === 'notice') {
        showNotice(event.message, event.tone);
      } else if (event.type === 'reset') {
        showNotice('Reminders reset after time away.', 'info');
      }
    }
    refresh();
  }

  function syncTray() {
    if (!snapshot) return;
    const at = Date.now();
    let progress = 0;
    let tooltip = 'Pause â€” reminders';
    let isPaused = snapshot.paused;
    const isActive = Boolean(snapshot.active);
    if (snapshot.paused) {
      progress = 0;
      tooltip = snapshot.pausedIndefinite
        ? 'Pause â€” paused until you resume'
        : `Pause â€” paused for ${Math.ceil(snapshot.pauseRemainingSec / 60)} min`;
    } else if (snapshot.active) {
      progress = 1;
      tooltip = `Pause â€” ${REMINDER_META[snapshot.active.kind].label.toLowerCase()} break`;
    } else if (snapshot.away) {
      progress = 0;
      tooltip = 'Pause â€” away, timers paused';
    } else if (snapshot.quietReason) {
      progress = snapshot.next?.progress ?? 0;
      tooltip = `Pause â€” quiet (${snapshot.quietReason.replace('-', ' ')})`;
    } else if (snapshot.next) {
      progress = snapshot.next.progress;
      tooltip = `Pause â€” ${REMINDER_META[snapshot.next.kind].label.toLowerCase()} in ${formatClockTime(snapshot.next.remainingSec)}`;
    } else {
      tooltip = 'Pause â€” reminders off';
    }
    if (Math.abs(progress - trayLastProgress) < 0.025 && tooltip === trayLastTooltip && at - trayLastAt < 20_000) return;
    trayLastProgress = progress;
    trayLastTooltip = tooltip;
    trayLastAt = at;
    void setTrayState({ progress, tooltip, paused: isPaused, active: isActive });
  }

  function tickFromSystem(nextSystem: SystemSnapshot) {
    system = nextSystem;
    if (!engine) return;
    const at = Date.now();
    const events = engine.tick(at, nextSystem);
    if (events.length) handleEvents(events);
    else {
      now = at;
      snapshot = engine.snapshot(at);
      if (snapshot) observeFocus(snapshot.focusSec, at);
      syncTray();
    }
  }

  function pauseFor(minutes: number | null) {
    if (!engine) return;
    pauseMenu = false;
    const events = engine.pause(Date.now(), minutes);
    handleEvents(events);
  }

  function resume() {
    if (!engine) return;
    const events = engine.resume(Date.now());
    handleEvents(events);
  }

  function takeBreak() {
    if (!engine) return;
    if (engine.snapshot().paused) {
      engine.resume(Date.now());
    }
    const events = engine.takeBreakNow('move', Date.now());
    handleEvents(events);
  }

  function onOverlayActionReceived(payload: { sessionId: string; action: 'snooze' | 'skip' | 'done' }) {
    if (!engine) return;
    const events = engine.act(payload.action, Date.now(), payload.sessionId);
    const accepted = events.some((event) => event.type === 'stats');
    if (accepted) void closeOverlays();
    handleEvents(events);
  }

  function cycleMode() {
    const order: AppMode[] = ['auto', 'day', 'night'];
    const idx = order.indexOf(settings.mode);
    setMode(order[(idx + 1) % order.length]);
  }

  function pauseOption(minutes: number | null) {
    pauseFor(minutes);
  }

  function styleLabel(style: ReminderStyle): string {
    return style === 'break' ? 'Break' : style === 'toast' ? 'Toast' : 'Card';
  }

  function handleGlobalKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      pauseMenu = false;
      return;
    }
    if (!pauseMenu) return;
    if (event.key === '1') pauseOption(30);
    else if (event.key === '2') pauseOption(60);
    else if (event.key === '3') pauseOption(null);
  }

  function openSettings() {
    tab = 'settings';
    pauseMenu = false;
    contentEl?.scrollTo({ top: 0 });
  }

  function goTab(nextTab: Tab) {
    tab = nextTab;
    contentEl?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  onMount(() => {
    const fresh = new PauseEngine(JSON.parse(JSON.stringify(settings)), Date.now());
    engine = fresh;
    appliedSettings = JSON.stringify(settings);
    engineReady = true;
    refresh();

    const unsubs: Array<() => void> = [];
    onSystemTick(tickFromSystem).then((fn) => unsubs.push(fn));
    onTrayAction((payload) => {
      if (!engine) return;
      if (payload.action === 'pause') {
        pauseFor(payload.minutes ?? null);
      } else if (payload.action === 'resume') {
        resume();
      } else if (payload.action === 'break') {
        takeBreak();
      } else if (payload.action === 'settings') {
        openSettings();
      }
    }).then((fn) => unsubs.push(fn));
    onOverlayAction(onOverlayActionReceived).then((fn) => unsubs.push(fn));

    setAutostart(settings.startWithWindows)
      .then(() => getAutostart())
      .then((actual) => {
        if (actual !== settings.startWithWindows) {
          settings.startWithWindows = actual;
          saveSettings();
        }
      })
      .catch(() => undefined);
    setHotkey(settings.hotkey)
      .then((ok) => {
        if (!ok) startupError = 'The global shortcut could not be registered.';
      })
      .catch(() => {
        startupError = 'The global shortcut could not be registered.';
      });

    return () => {
      for (const fn of unsubs) fn();
    };
  });

  $effect(() => {
    const serialized = JSON.stringify(settings);
    if (!engineReady || !engine) return;
    if (serialized === appliedSettings) return;
    appliedSettings = serialized;
    const events = engine.setSettings(JSON.parse(serialized), Date.now());
    if (events.length) handleEvents(events);
    else refresh();
  });
</script>

<svelte:window onkeydown={handleGlobalKey} />

<div class="shell" data-theme-name={theme.id}>
  <header class="masthead">
    <button class="brand" type="button" onclick={() => goTab('today')} aria-label="Pause â€” Today">
      <span class="brand-glyph"><Glyph theme={theme.id} size={30} /></span>
      <span class="brand-copy">
        <strong>Pause</strong>
        <small>{theme.name}</small>
      </span>
    </button>

    <div class="mast-actions">
      <span class="status-pill {status.kind}">
        <span class="status-dot {status.kind === 'quiet' ? 'quiet' : status.kind === 'off' ? 'off' : ''}"></span>
        {status.short}
      </span>
      <button
        class="icon-btn bordered"
        type="button"
        onclick={cycleMode}
        title={`Appearance: ${settings.mode}. Click to switch.`}
        aria-label={`Appearance: ${settings.mode}`}
      >
        <Icon name={settings.mode === 'auto' ? 'auto' : settings.mode === 'night' ? 'moon' : 'sun'} size={17} />
      </button>
    </div>
  </header>

  <nav class="tabs" aria-label="Sections">
    <button class="tab" class:active={tab === 'today'} onclick={() => goTab('today')} type="button">
      <Icon name="today" size={16} />
      Today
    </button>
    <button class="tab" class:active={tab === 'week'} onclick={() => goTab('week')} type="button">
      <Icon name="week" size={16} />
      Week
    </button>
    <button class="tab" class:active={tab === 'settings'} onclick={() => goTab('settings')} type="button">
      <Icon name="settings" size={16} />
      Settings
    </button>
    <span class="tabs-fill"></span>
    <button
      class="tab tab-break"
      type="button"
      onclick={takeBreak}
      title="Take a break now"
      aria-label="Take a break now"
    >
      <Icon name="play" size={14} />
      Break
    </button>
  </nav>

  <main class="content scroll" bind:this={contentEl}>
    {#if tab === 'today'}
      <section class="intro">
        <div class="intro-line">
          <span>{dateLabel}</span>
          <span class="intro-clock num">{formatClock(now)}</span>
        </div>
        <h1>{greeting}</h1>
        <p class="intro-copy">{greetingLine()}</p>
      </section>

      <section class="hero card" aria-label="Next break">
        <HeroArt art={theme.art} />
        <div class="hero-copy">
          <span class="label hero-label">{heroLabel()}</span>
          <div class="hero-status">
            <span class="hero-dot" class:quiet={quietReason || paused || away}></span>
            {heroSub()}
          </div>
          <div class="hero-actions">
            <button class="btn primary" type="button" onclick={takeBreak}>
              <Icon name="stretch" size={15} />
              Take a break
            </button>
            {#if paused}
              <button class="btn" type="button" onclick={resume}>
                <Icon name="play" size={14} />
                Resume
              </button>
            {:else}
              <div class="pause-wrap">
                <button
                  class="btn"
                  type="button"
                  onclick={() => (pauseMenu = !pauseMenu)}
                  aria-expanded={pauseMenu}
                  aria-haspopup="menu"
                >
                  <Icon name="pause" size={13} />
                  Pause
                  <Icon name="chevron" size={12} />
                </button>
                {#if pauseMenu}
                  <div class="pause-pop" role="menu">
                    <button type="button" role="menuitem" onclick={() => pauseOption(30)}>
                      <span>30 minutes</span><kbd>1</kbd>
                    </button>
                    <button type="button" role="menuitem" onclick={() => pauseOption(60)}>
                      <span>1 hour</span><kbd>2</kbd>
                    </button>
                    <button type="button" role="menuitem" onclick={() => pauseOption(null)}>
                      <span>Until I resume</span><kbd>3</kbd>
                    </button>
                  </div>
                {/if}
              </div>
            {/if}
          </div>
        </div>
        <div class="hero-ring">
          <ProgressRing progress={ringProgress()} size={134} stroke={3.5}>
            <span class="ring-value num" class:small={paused || active}>{heroTitle()}</span>
            <span class="ring-caption">{active ? 'remaining' : paused ? 'paused' : 'to next'}</span>
          </ProgressRing>
        </div>
      </section>

      <section class="metrics" aria-label="Today">
        <article class="metric card">
          <span class="label">Breaks</span>
          <div class="metric-value num">
            {todayRow.taken}
            <span class="metric-of">of {todayRow.taken + todayRow.skipped}</span>
          </div>
          <p class="metric-note">
            {todayRow.taken} taken Â· {todayRow.skipped} skipped
          </p>
        </article>
        <article class="metric card">
          <div class="metric-head">
            <span class="label">Water</span>
            <div class="water-controls">
              <button class="mini-round" type="button" onclick={() => addWater(-1, now)} aria-label="Remove one glass">
                <Icon name="minus" size={11} />
              </button>
              <button class="mini-round" type="button" onclick={() => addWater(1, now)} aria-label="Add one glass">
                <Icon name="plus" size={11} />
              </button>
            </div>
          </div>
          <div class="metric-value num">
            {todayRow.water}
            <span class="metric-of">of {settings.waterGoal}</span>
          </div>
          <Glasses count={todayRow.water} goal={settings.waterGoal} size={13} />
        </article>
        <article class="metric card">
          <span class="label">Longest stretch</span>
          <div class="metric-value num focus-value">{focusValue}</div>
          <p class="metric-note">without a break</p>
        </article>
      </section>

      <section class="rhythm card" aria-label="Your rhythm">
        {#each REMINDER_ORDER as id}
          {@const cfg = settings.reminders[id]}
          <button class="rhythm-item" type="button" onclick={openSettings}>
            <span class="rhythm-icon" style={`color:${REMINDER_COLOR[id]}`}>
              <Icon name={REMINDER_META[id].icon} size={17} />
            </span>
            <span class="rhythm-copy">
              <strong>{REMINDER_META[id].label}</strong>
              <small>{cfg.enabled ? intervalLabel(cfg.intervalMin) : 'Off'}</small>
            </span>
            {#if next?.kind === id && !paused && !quietReason}
              <span class="rhythm-next num">{mmss(next.remainingSec)}</span>
            {:else}
              <span class="rhythm-style">{cfg.enabled ? styleLabel(cfg.style) : 'â€”'}</span>
            {/if}
          </button>
        {/each}
      </section>

      <p class="tray-note">
        <Icon name="window" size={13} />
        Closing this window keeps Pause in the tray.
      </p>
    {:else if tab === 'week'}
      <section class="intro week-intro">
        <div class="intro-line">
          <span>The last seven days</span>
          <span class="intro-clock">{new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(new Date(now))}</span>
        </div>
        <h1>Your week, gently.</h1>
        <p class="intro-copy">
          {week.taken} breaks taken, {week.skipped} skipped and {week.water} glasses of water. Keep the rhythm soft.
        </p>
      </section>

      <section class="week-stats">
        <div class="week-stat card">
          <span class="label">Taken</span>
          <strong class="num">{week.taken}</strong>
        </div>
        <div class="week-stat card">
          <span class="label">Skipped</span>
          <strong class="num">{week.skipped}</strong>
        </div>
        <div class="week-stat card">
          <span class="label">Water</span>
          <strong class="num">{week.water}</strong>
        </div>
        <div class="week-stat card">
          <span class="label">Longest</span>
          <strong class="num small">{formatFocus(week.focus)}</strong>
        </div>
      </section>

      <section class="chart-card card">
        <div class="chart-head">
          <div>
            <span class="label">Breaks and water</span>
            <h2>Seven days at a glance</h2>
          </div>
          <span class="chip"><span class="dot"></span>{settings.waterGoal} glass goal</span>
        </div>
        <WeekChart {days} goal={settings.waterGoal} />
      </section>

      <section class="week-note card">
        <Glyph theme={theme.id} size={26} />
        <p>
          The aim is not a perfect row of bars. A break you take is worth more than three you plan.
        </p>
      </section>
    {:else}
      <SettingsView
        onTakeBreak={takeBreak}
        onNotice={(message, tone) => showNotice(message, tone)}
        {startupError}
        onStartupError={(message) => (startupError = message)}
      />
    {/if}
  </main>

  {#if notice}
    <div class="notice" class:warn={notice.tone === 'warn'} role="status">
      <span class="notice-mark"></span>
      {notice.message}
    </div>
  {/if}
</div>

<style>
  .shell {
    height: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;
    position: relative;
  }

  .masthead {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 18px 20px 10px;
    flex: 0 0 auto;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 0;
    background: transparent;
    border: 0;
    color: var(--text);
    text-align: left;
  }
  .brand-glyph {
    width: 38px;
    height: 38px;
    border-radius: var(--button-radius);
    display: grid;
    place-items: center;
    border: var(--border-width) solid var(--line);
    background: var(--surface);
    color: var(--accent);
    box-shadow: 0 3px 12px color-mix(in srgb, var(--text) 8%, transparent);
  }
  .brand-copy {
    display: flex;
    flex-direction: column;
    line-height: 1.05;
    gap: 3px;
  }
  .brand-copy strong {
    font-family: var(--font-display);
    font-size: 23px;
    font-weight: var(--display-weight);
    letter-spacing: -0.01em;
  }
  .brand-copy small {
    color: var(--muted);
    font-family: var(--font-num);
    font-size: 9px;
    letter-spacing: 0.13em;
    text-transform: uppercase;
  }
  .mast-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .status-pill {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 28px;
    padding: 0 10px;
    border-radius: var(--button-radius);
    border: var(--border-width) solid var(--line);
    background: color-mix(in srgb, var(--surface) 78%, transparent);
    color: var(--muted);
    font-size: 11px;
    font-weight: 650;
    letter-spacing: 0.02em;
  }
  .status-pill.live {
    color: var(--accent-text);
  }
  .status-pill.quiet {
    color: var(--warn);
  }
  .status-pill.off {
    color: var(--muted);
  }

  .tabs {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 0 16px;
    border-bottom: var(--border-width) solid var(--line);
    flex: 0 0 auto;
    min-height: 44px;
  }
  .tab {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 43px;
    padding: 0 12px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: var(--muted);
    font-size: 12px;
    font-weight: 650;
    letter-spacing: 0.01em;
    transition:
      color 160ms ease,
      border-color 160ms ease;
  }
  .tab:hover {
    color: var(--text);
  }
  .tab.active {
    color: var(--accent-text);
    border-bottom-color: var(--accent);
  }
  .tabs-fill {
    flex: 1;
  }
  .tab-break {
    color: var(--accent-text);
    padding-right: 4px;
  }

  .content {
    flex: 1 1 auto;
    min-height: 0;
    padding: 18px 20px 20px;
    position: relative;
  }

  .intro {
    margin-bottom: 15px;
  }
  .intro-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    color: var(--muted);
    font-size: 11px;
    letter-spacing: 0.02em;
    margin-bottom: 8px;
  }
  .intro-clock {
    font-family: var(--font-num);
    font-size: 10px;
    letter-spacing: 0.08em;
    color: var(--faint);
  }
  .intro h1 {
    font-size: clamp(27px, 5.6vw, 34px);
    line-height: 1.03;
    margin-bottom: 6px;
    color: var(--text);
  }
  .intro-copy {
    color: var(--muted);
    font-size: 12px;
    max-width: 48ch;
    line-height: 1.5;
  }

  .hero {
    min-height: 164px;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 17px 16px 16px 18px;
    overflow: hidden;
    margin-bottom: 12px;
  }
  .hero-copy {
    position: relative;
    z-index: 2;
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .hero-label {
    color: var(--accent-text);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.12em;
  }
  .hero-status {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    color: var(--text);
    font-size: 13px;
    line-height: 1.4;
    max-width: 32ch;
    position: relative;
    z-index: 1;
  }
  .hero-dot {
    width: 5px;
    height: 5px;
    margin-top: 6px;
    border-radius: 50%;
    background: var(--accent);
    flex: 0 0 auto;
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 14%, transparent);
  }
  .hero-dot.quiet {
    background: var(--warn);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--warn) 13%, transparent);
  }
  .hero-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    margin-top: 3px;
    position: relative;
    z-index: 3;
  }
  .pause-wrap {
    position: relative;
  }
  .pause-pop {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    min-width: 188px;
    background: var(--surface);
    border: var(--border-width) solid var(--line-strong);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
    padding: 5px;
    z-index: 20;
  }
  .pause-pop button {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border: 0;
    background: transparent;
    border-radius: calc(var(--radius) - 4px);
    min-height: 32px;
    padding: 0 8px;
    font-size: 11.5px;
    color: var(--text);
    text-align: left;
  }
  .pause-pop button:hover {
    background: var(--surface-2);
  }
  .pause-pop kbd {
    font-family: var(--font-num);
    color: var(--faint);
    font-size: 9px;
    border: 1px solid var(--line);
    padding: 1px 4px;
    border-radius: 3px;
  }
  .hero-ring {
    position: relative;
    z-index: 2;
    flex: 0 0 auto;
  }
  .ring-value {
    font-family: var(--font-num);
    font-size: 27px;
    font-weight: 500;
    letter-spacing: -0.06em;
    color: var(--text);
    line-height: 1;
  }
  .ring-value.small {
    font-size: 19px;
    letter-spacing: -0.03em;
  }
  .ring-caption {
    margin-top: 4px;
    font-family: var(--font-ui);
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--muted);
  }

  .metrics {
    display: grid;
    grid-template-columns: 1.06fr 1.04fr 1fr;
    gap: 8px;
    margin-bottom: 10px;
  }
  .metric {
    padding: 11px 12px;
    min-height: 104px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: space-between;
    gap: 4px;
    overflow: hidden;
  }
  .metric .label {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.09em;
  }
  .metric-value {
    color: var(--text);
    font-size: 27px;
    line-height: 1;
    font-weight: 500;
    letter-spacing: -0.07em;
    display: flex;
    align-items: baseline;
    gap: 4px;
  }
  .metric-of {
    font-family: var(--font-ui);
    font-size: 9px;
    font-weight: 500;
    letter-spacing: 0;
    color: var(--faint);
    white-space: nowrap;
  }
  .focus-value {
    font-size: 21px;
    letter-spacing: -0.05em;
    margin-top: 2px;
  }
  .metric-note {
    color: var(--muted);
    font-size: 9.5px;
    line-height: 1.35;
  }
  .metric-head {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
  }
  .water-controls {
    display: flex;
    gap: 2px;
  }
  .mini-round {
    width: 18px;
    height: 18px;
    display: grid;
    place-items: center;
    border: var(--border-width) solid var(--line);
    border-radius: 50%;
    background: var(--surface);
    color: var(--muted);
    padding: 0;
  }
  .mini-round:hover {
    color: var(--text);
    border-color: var(--line-strong);
  }
  .metric :global(.glasses) {
    margin-top: 2px;
  }

  .rhythm {
    display: flex;
    align-items: stretch;
    gap: 0;
    padding: 4px;
    margin-bottom: 12px;
    overflow: hidden;
  }
  .rhythm-item {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 7px 8px;
    border: 0;
    border-radius: calc(var(--radius-lg) - 6px);
    background: transparent;
    color: var(--text);
    text-align: left;
    position: relative;
  }
  .rhythm-item + .rhythm-item::before {
    content: '';
    position: absolute;
    left: -1px;
    top: 9px;
    bottom: 9px;
    width: 1px;
    background: var(--line);
  }
  .rhythm-item:hover {
    background: var(--surface-2);
  }
  .rhythm-icon {
    flex: 0 0 auto;
    opacity: 0.9;
  }
  .rhythm-copy {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.15;
  }
  .rhythm-copy strong {
    font-size: 11px;
    font-weight: 650;
  }
  .rhythm-copy small {
    color: var(--muted);
    font-size: 9px;
    margin-top: 2px;
    white-space: nowrap;
  }
  .rhythm-next,
  .rhythm-style {
    margin-left: auto;
    font-family: var(--font-num);
    font-size: 9px;
    color: var(--faint);
    letter-spacing: -0.03em;
    white-space: nowrap;
  }
  .rhythm-next {
    color: var(--accent-text);
  }

  .tray-note {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    color: var(--faint);
    font-size: 10px;
    margin: 10px 0 2px;
  }

  .week-intro h1 {
    font-size: clamp(28px, 5vw, 35px);
  }
  .week-stats {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 7px;
    margin-bottom: 10px;
  }
  .week-stat {
    padding: 10px 11px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    border-radius: var(--radius);
    min-height: 69px;
  }
  .week-stat strong {
    font-size: 21px;
    font-weight: 500;
    letter-spacing: -0.06em;
    color: var(--text);
  }
  .week-stat strong.small {
    font-size: 14px;
    letter-spacing: -0.03em;
    margin-top: 2px;
  }
  .chart-card {
    padding: 15px 15px 12px;
    margin-bottom: 10px;
  }
  .chart-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 8px;
  }
  .chart-head h2 {
    font-size: 19px;
    margin-top: 3px;
    letter-spacing: -0.02em;
  }
  .chart-head .chip {
    min-height: 24px;
    font-size: 9px;
    white-space: nowrap;
    padding: 0 8px;
  }
  .week-note {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 13px 14px;
    color: var(--muted);
    font-size: 11px;
    line-height: 1.5;
    font-family: var(--font-display);
    font-size: 13px;
  }

  .notice {
    position: absolute;
    left: 50%;
    bottom: 16px;
    transform: translateX(-50%);
    max-width: calc(100% - 32px);
    display: flex;
    align-items: center;
    gap: 8px;
    background: var(--text);
    color: var(--bg);
    border-radius: var(--button-radius);
    padding: 8px 13px;
    font-size: 10.5px;
    box-shadow: 0 10px 30px color-mix(in srgb, var(--text) 22%, transparent);
    z-index: 30;
    animation: notice-in 220ms ease both;
  }
  .notice.warn {
    background: var(--warn);
    color: #1b1308;
  }
  .notice-mark {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--accent);
    flex: 0 0 auto;
  }
  .notice.warn .notice-mark {
    background: currentColor;
  }
  @keyframes notice-in {
    from {
      opacity: 0;
      transform: translate(-50%, 6px);
    }
    to {
      opacity: 1;
      transform: translate(-50%, 0);
    }
  }

  /* --- theme-specific frame language --- */

  :global([data-theme='stillwater']) .masthead {
    padding-top: 20px;
  }
  :global([data-theme='stillwater']) .brand-glyph {
    border-radius: 50%;
    background: color-mix(in srgb, var(--accent-soft) 70%, var(--surface));
  }
  :global([data-theme='stillwater']) .tabs {
    border-bottom-color: color-mix(in srgb, var(--line) 70%, transparent);
  }
  :global([data-theme='stillwater']) .intro h1 {
    font-style: italic;
    letter-spacing: -0.03em;
  }

  :global([data-theme='sunroom']) .masthead {
    padding-bottom: 12px;
  }
  :global([data-theme='sunroom']) .brand-glyph {
    border-radius: 50% 50% 8px 8px;
    background: var(--accent-soft);
  }
  :global([data-theme='sunroom']) .intro h1 {
    font-variation-settings:
      'SOFT' 70,
      'WONK' 1;
    letter-spacing: -0.035em;
  }
  :global([data-theme='sunroom']) .tabs {
    border-bottom: 0;
    padding-top: 2px;
  }
  :global([data-theme='sunroom']) .tab.active {
    background: var(--surface-2);
    border-radius: 999px;
    border-bottom-color: transparent;
  }
  :global([data-theme='sunroom']) .hero {
    background-image:
      radial-gradient(85% 120% at 100% 10%, color-mix(in srgb, var(--accent) 11%, transparent), transparent 65%),
      var(--texture);
  }

  :global([data-theme='fernway']) .masthead {
    border-bottom: var(--border-width) solid var(--line);
    padding-bottom: 13px;
  }
  :global([data-theme='fernway']) .brand-copy strong {
    font-style: italic;
    font-size: 24px;
  }
  :global([data-theme='fernway']) .brand-glyph {
    border-radius: 3px;
    border-color: var(--line-strong);
    background: var(--surface-2);
  }
  :global([data-theme='fernway']) .tabs {
    border-bottom: var(--border-width) solid var(--line-strong);
    padding-left: 20px;
    min-height: 40px;
  }
  :global([data-theme='fernway']) .tab {
    height: 39px;
    text-transform: uppercase;
    letter-spacing: 0.12em;
    font-size: 9px;
    border: 1px solid transparent;
    border-bottom: 0;
    padding: 0 10px;
    margin-bottom: 0;
  }
  :global([data-theme='fernway']) .tab.active {
    background: var(--surface);
    border-color: var(--line-strong);
    border-bottom-color: var(--surface);
    margin-bottom: -1px;
  }
  :global([data-theme='fernway']) .intro h1 {
    letter-spacing: -0.025em;
  }
  :global([data-theme='fernway']) .metric,
  :global([data-theme='fernway']) .week-stat {
    border-color: var(--line-strong);
  }

  :global([data-theme='nocturne']) .brand-glyph {
    border-radius: 50%;
    border-color: color-mix(in srgb, var(--accent) 35%, var(--line));
    background: color-mix(in srgb, var(--surface) 76%, transparent);
  }
  :global([data-theme='nocturne']) .tabs {
    border-bottom-color: color-mix(in srgb, var(--line) 72%, transparent);
  }
  :global([data-theme='nocturne']) .tab {
    border-radius: 999px;
    height: 30px;
    margin: 6px 1px;
    border-bottom: 0;
  }
  :global([data-theme='nocturne']) .tab.active {
    background: var(--accent-soft);
    color: var(--accent-text);
  }
  :global([data-theme='nocturne']) .intro h1 {
    font-size: clamp(31px, 6vw, 39px);
  }
  :global([data-theme='nocturne']) .hero {
    background-image:
      var(--texture),
      linear-gradient(130deg, color-mix(in srgb, var(--accent) 8%, transparent), transparent 55%);
  }

  :global([data-theme='sumi']) .masthead {
    padding: 20px 20px 14px;
  }
  :global([data-theme='sumi']) .brand {
    gap: 13px;
  }
  :global([data-theme='sumi']) .brand-glyph {
    border-radius: 0;
    border: 0;
    background: transparent;
    box-shadow: none;
    color: var(--text);
    width: 30px;
    height: 38px;
  }
  :global([data-theme='sumi']) .brand-copy strong {
    font-size: 26px;
    letter-spacing: 0.02em;
  }
  :global([data-theme='sumi']) .brand-copy small {
    color: var(--accent-text);
  }
  :global([data-theme='sumi']) .tabs {
    border-bottom: var(--border-width) solid var(--line-strong);
    padding-left: 20px;
  }
  :global([data-theme='sumi']) .tab {
    height: 38px;
    text-transform: uppercase;
    letter-spacing: 0.15em;
    font-size: 8px;
    border-bottom-width: 1px;
  }
  :global([data-theme='sumi']) .tab.active {
    color: var(--accent-text);
    border-bottom-width: 3px;
  }
  :global([data-theme='sumi']) .status-pill {
    border-radius: 1px;
    text-transform: uppercase;
    letter-spacing: 0.09em;
    font-size: 9px;
  }
  :global([data-theme='sumi']) .intro {
    border-left: 2px solid var(--accent);
    padding-left: 12px;
  }
  :global([data-theme='sumi']) .intro h1 {
    font-size: clamp(30px, 6vw, 38px);
    font-weight: 450;
  }
  :global([data-theme='sumi']) .hero {
    border-radius: 1px;
  }
  :global([data-theme='sumi']) .metric {
    border-radius: 1px;
  }

  @media (max-width: 500px) {
    .masthead {
      padding-left: 16px;
      padding-right: 16px;
    }
    .content {
      padding-left: 16px;
      padding-right: 16px;
    }
    .tabs {
      padding-left: 10px;
      padding-right: 8px;
    }
    .tab {
      padding: 0 8px;
      font-size: 10.5px;
    }
    .tab :global(.icon) {
      display: none;
    }
    .metrics {
      grid-template-columns: 1fr 1fr;
    }
    .metrics .metric:last-child {
      grid-column: span 2;
      min-height: 72px;
    }
    .rhythm .rhythm-style {
      display: none;
    }
  }
</style>

