<script lang="ts">
  import { onMount } from 'svelte';
  import {
    REMINDER_META,
    REMINDER_ORDER,
    appLabel,
    intervalLabel,
    type ReminderStyle,
  } from '../lib/config';
  import {
    patchSettings,
    removeAppFromList,
    saveSettings,
    setHotkey as storeHotkey,
    settings,
    setIdleResetMin,
    setMode,
    setMoveMinutes,
    setWaterGoal,
    updateReminder,
  } from '../lib/settings.svelte';
  import { onThemeMediaChange, setAutostart, setHotkey } from '../lib/bridge';
  import { prefersDark, resolveNight } from '../lib/themes';
  import Icon from './Icon.svelte';
  import Toggle from './Toggle.svelte';
  import ThemePicker from './ThemePicker.svelte';
  import HotkeyField from './HotkeyField.svelte';
  import AppPicker from './AppPicker.svelte';

  let {
    onTakeBreak,
    onNotice,
    startupError = '',
    onStartupError,
  }: {
    onTakeBreak: () => void;
    onNotice: (message: string, tone?: 'info' | 'warn') => void;
    startupError?: string;
    onStartupError?: (message: string) => void;
  } = $props();

  let pickerTarget = $state<'quietApps' | 'gentleApps' | null>(null);
  let systemDark = $state(prefersDark());
  let autostartBusy = $state(false);
  let autostartError = $state('');

  const night = $derived(resolveNight(settings.mode, systemDark));
  const intervalOptions = [5, 10, 15, 20, 25, 30, 40, 45, 50, 60, 90, 120];
  const idleOptions = [2, 3, 5, 10, 15, 20];
  const styleOptions: Array<{ id: ReminderStyle; label: string }> = [
    { id: 'toast', label: 'Toast' },
    { id: 'card', label: 'Card' },
    { id: 'break', label: 'Break' },
  ];
  const modes = [
    { id: 'auto' as const, label: 'Auto', icon: 'auto' },
    { id: 'day' as const, label: 'Day', icon: 'sun' },
    { id: 'night' as const, label: 'Night', icon: 'moon' },
  ];

  onMount(() => {
    let dispose: (() => void) | undefined;
    onThemeMediaChange((dark) => {
      systemDark = dark;
    }).then((fn) => (dispose = fn));
    return () => dispose?.();
  });

  function optionsFor(current: number): number[] {
    return Array.from(new Set([...intervalOptions, current])).sort((a, b) => a - b);
  }

  async function changeStartup(enabled: boolean) {
    if (autostartBusy) return;
    autostartBusy = true;
    autostartError = '';
    const before = settings.startWithWindows;
    settings.startWithWindows = enabled;
    saveSettings();
    try {
      const actual = await setAutostart(enabled);
      if (actual !== enabled) {
        settings.startWithWindows = before;
        saveSettings();
        autostartError = 'Windows did not accept the startup change.';
        onStartupError?.(autostartError);
      } else {
        onNotice(enabled ? 'Pause will start with Windows.' : 'Pause will no longer start with Windows.');
      }
    } catch {
      settings.startWithWindows = before;
      saveSettings();
      autostartError = 'Windows did not accept the startup change.';
      onStartupError?.(autostartError);
    } finally {
      autostartBusy = false;
    }
  }

  async function applyHotkey(next: string): Promise<boolean> {
    const before = settings.hotkey;
    storeHotkey(next);
    try {
      const ok = await setHotkey(next);
      if (!ok) {
        storeHotkey(before);
        onNotice('That shortcut is already taken.', 'warn');
        return false;
      }
      onStartupError?.('');
      onNotice(`Global shortcut is now ${next}.`);
      return true;
    } catch {
      storeHotkey(before);
      onNotice('That shortcut could not be registered.', 'warn');
      return false;
    }
  }

  function addIdle(minutes: number) {
    setIdleResetMin(minutes);
    onNotice(`Away timer set to ${minutes} min.`);
  }

  function appRemove(which: 'quietApps' | 'gentleApps', exe: string) {
    removeAppFromList(which, exe);
  }
</script>

<div class="settings">
  <section class="settings-intro">
    <div class="intro-line">
      <span>Settings</span>
      <span class="save-note">Saved as you go</span>
    </div>
    <h1>Make it yours.</h1>
    <p>Five rooms, your own rhythm. Auto follows Windows for Day and Night.</p>
  </section>

  <section class="settings-section">
    <div class="section-head">
      <div>
        <span class="label">Appearance</span>
        <h2>A room to rest in</h2>
      </div>
      <div class="mode-toggle" role="group" aria-label="Appearance mode">
        {#each modes as item}
          <button
            type="button"
            class:on={settings.mode === item.id}
            onclick={() => {
              setMode(item.id);
              if (item.id === 'auto') onNotice('Pause will follow Windows Day or Night.');
            }}
            title={item.id === 'auto' ? 'Follow Windows' : item.label}
          >
            <Icon name={item.icon} size={13} />
            <span>{item.label}</span>
          </button>
        {/each}
      </div>
    </div>
    <ThemePicker {night} />
    <p class="section-note">
      <Icon name="auto" size={12} />
      {settings.mode === 'auto'
        ? 'Day and Night follow the Windows app theme automatically.'
        : settings.mode === 'day'
          ? 'Always in the lighter palette.'
          : 'Always in the darker palette.'}
    </p>
  </section>

  <section class="settings-section">
    <div class="section-head">
      <div>
        <span class="label">Reminders</span>
        <h2>Your own rhythm</h2>
      </div>
      <span class="section-count num">{REMINDER_ORDER.filter((id) => settings.reminders[id].enabled).length} on</span>
    </div>
    <p class="section-lede">Every reminder has its own interval, switch and voice.</p>

    <div class="reminder-list">
      {#each REMINDER_ORDER as id}
        {@const cfg = settings.reminders[id]}
        <article class="reminder-item card" class:off={!cfg.enabled}>
          <div class="reminder-top">
            <span class="reminder-icon">
              <Icon name={REMINDER_META[id].icon} size={18} />
            </span>
            <div class="reminder-name">
              <div class="name-line">
                <h3>{REMINDER_META[id].label}</h3>
                {#if id === 'posture' && !cfg.enabled}
                  <span class="optional">Optional</span>
                {/if}
              </div>
              <p>{REMINDER_META[id].short} · {intervalLabel(cfg.intervalMin)}</p>
            </div>
            <Toggle
              checked={cfg.enabled}
              label={`${REMINDER_META[id].label} reminders`}
              onchange={(enabled) => updateReminder(id, { enabled })}
            />
          </div>

          <div class="reminder-controls">
            <label class="control">
              <span class="label">Every</span>
              <select
                class="mini-select"
                value={cfg.intervalMin}
                onchange={(event) => updateReminder(id, { intervalMin: Number(event.currentTarget.value) })}
                aria-label={`${REMINDER_META[id].label} interval`}
              >
                {#each optionsFor(cfg.intervalMin) as minutes}
                  <option value={minutes}>{minutes} min</option>
                {/each}
              </select>
            </label>
            <div class="control style-control">
              <span class="label">Style</span>
              <div class="style-seg">
                {#each styleOptions as style}
                  <button
                    type="button"
                    class:on={cfg.style === style.id}
                    onclick={() => updateReminder(id, { style: style.id })}
                    aria-pressed={cfg.style === style.id}
                  >
                    {style.label}
                  </button>
                {/each}
              </div>
            </div>
          </div>

          {#if id === 'water'}
            <div class="extra-row">
              <span class="extra-copy">Daily water goal</span>
              <div class="quick-stepper">
                <button
                  type="button"
                  onclick={() => setWaterGoal(settings.waterGoal - 1)}
                  aria-label="Lower daily water goal"
                ><Icon name="minus" size={11} /></button>
                <span class="num">{settings.waterGoal}</span>
                <button
                  type="button"
                  onclick={() => setWaterGoal(settings.waterGoal + 1)}
                  aria-label="Raise daily water goal"
                ><Icon name="plus" size={11} /></button>
              </div>
            </div>
          {:else if id === 'move'}
            <div class="extra-row">
              <label class="inline-toggle">
                <Toggle
                  checked={Boolean(cfg.strict)}
                  label="Strict move break"
                  onchange={(strict) => updateReminder(id, { strict })}
                />
                <span>
                  <strong>Strict</strong>
                  <small>First 30 s cannot be dismissed</small>
                </span>
              </label>
              <label class="length">
                <span class="label">Length</span>
                <select
                  class="mini-select"
                  value={settings.moveMinutes}
                  onchange={(event) => setMoveMinutes(Number(event.currentTarget.value))}
                  aria-label="Move break length"
                >
                  {#each [2, 3, 4, 5] as minutes}
                    <option value={minutes}>{minutes} min</option>
                  {/each}
                </select>
              </label>
            </div>
          {/if}
        </article>
      {/each}
    </div>
  </section>

  <section class="settings-section">
    <div class="section-head">
      <div>
        <span class="label">Smart quiet</span>
        <h2>Be quiet when it matters</h2>
      </div>
    </div>

    <div class="quiet-card card">
      <div class="setting-row">
        <div class="setting-copy">
          <strong>Reset after time away</strong>
          <p>Using Windows' last-input time. No reminders while the PC is idle.</p>
        </div>
        <select
          class="mini-select"
          value={settings.idleResetMin}
          onchange={(event) => addIdle(Number(event.currentTarget.value))}
          aria-label="Reset reminders after being away"
        >
          {#each Array.from(new Set([...idleOptions, settings.idleResetMin])).sort((a, b) => a - b) as minutes}
            <option value={minutes}>{minutes} min</option>
          {/each}
        </select>
      </div>
      <hr class="rule" />
      <div class="setting-row">
        <div class="setting-copy">
          <strong>Respect Do Not Disturb</strong>
          <p>Hold reminders while Windows Focus or quiet time is on.</p>
        </div>
        <Toggle
          checked={settings.respectDnd}
          label="Respect Do Not Disturb"
          onchange={(respectDnd) => {
            patchSettings({ respectDnd });
            onNotice(respectDnd ? 'Do Not Disturb is respected.' : 'Do Not Disturb will be ignored.');
          }}
        />
      </div>
      <hr class="rule" />
      <div class="quiet-info">
        <Icon name="monitor" size={16} />
        <div>
          <strong>Full screen, games and presentations</strong>
          <p>
            Pause asks Windows for its notification state. Direct3D full screen, presentation mode and busy
            states are held until you leave. Nothing pops over MSFS.
          </p>
        </div>
      </div>
    </div>

    <div class="app-lists">
      <div class="app-list-card card">
        <div class="app-list-head">
          <div>
            <span class="label">Quiet apps</span>
            <h3>Invisible while these are in front</h3>
          </div>
          <button class="btn tiny" type="button" onclick={() => (pickerTarget = 'quietApps')}>
            <Icon name="plus" size={11} />
            Add app
          </button>
        </div>
        <div class="app-tags">
          {#each settings.quietApps as exe}
            <span class="app-tag">
              <span class="tag-copy">
                <strong>{appLabel(exe)}</strong>
                <small>{exe}</small>
              </span>
              <button type="button" onclick={() => appRemove('quietApps', exe)} aria-label={`Remove ${exe}`}>
                <Icon name="close" size={10} />
              </button>
            </span>
          {/each}
        </div>
        <p class="app-note">Prefilled with MSFS 2024 and MSFS 2020.</p>
      </div>

      <div class="app-list-card card">
        <div class="app-list-head">
          <div>
            <span class="label">Gentle apps</span>
            <h3>Toast only, never a takeover</h3>
          </div>
          <button class="btn tiny" type="button" onclick={() => (pickerTarget = 'gentleApps')}>
            <Icon name="plus" size={11} />
            Add app
          </button>
        </div>
        <div class="app-tags">
          {#each settings.gentleApps as exe}
            <span class="app-tag">
              <span class="tag-copy">
                <strong>{appLabel(exe)}</strong>
                <small>{exe}</small>
              </span>
              <button type="button" onclick={() => appRemove('gentleApps', exe)} aria-label={`Remove ${exe}`}>
                <Icon name="close" size={10} />
              </button>
            </span>
          {/each}
        </div>
        <p class="app-note">Lightroom, Affinity Photo and NINA are already here.</p>
      </div>
    </div>
  </section>

  <section class="settings-section">
    <div class="section-head">
      <div>
        <span class="label">General</span>
        <h2>Small conveniences</h2>
      </div>
    </div>
    <div class="general-card card">
      <div class="setting-row">
        <div class="setting-copy">
          <strong>Start with Windows</strong>
          <p>Pause opens quietly in the tray. No window in the way.</p>
        </div>
        <Toggle
          checked={settings.startWithWindows}
          label="Start with Windows"
          disabled={autostartBusy}
          onchange={changeStartup}
        />
      </div>
      {#if autostartError}
        <p class="inline-error">{autostartError}</p>
      {/if}
      <hr class="rule" />
      <div class="setting-row">
        <div class="setting-copy">
          <strong>Global shortcut</strong>
          <p>Pause 30 minutes, 1 hour or until you resume.</p>
        </div>
        <HotkeyField value={settings.hotkey} apply={applyHotkey} />
      </div>
      {#if startupError && !autostartError}
        <p class="inline-error">{startupError}</p>
      {/if}
      <hr class="rule" />
      <div class="setting-row">
        <div class="setting-copy">
          <strong>Try a move break</strong>
          <p>Opens the full break screen right now, across every monitor.</p>
        </div>
        <button class="btn" type="button" onclick={onTakeBreak}>
          <Icon name="play" size={13} />
          Take a break now
        </button>
      </div>
    </div>
    <p class="version-line">Pause {__APP_VERSION__} · Windows 11 · Single instance · Lives in the tray</p>
  </section>

  <p class="settings-foot">
    <Icon name="lock" size={12} />
    Everything is local. No account, no cloud, no telemetry.
  </p>
</div>

{#if pickerTarget}
  <AppPicker
    target={pickerTarget}
    onclose={() => (pickerTarget = null)}
    onadded={(label) => onNotice(`${label} added.`)}
  />
{/if}

<style>
  .settings {
    display: flex;
    flex-direction: column;
    gap: 17px;
    padding-bottom: 10px;
  }
  .settings-intro {
    margin-bottom: 0;
  }
  .intro-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    color: var(--muted);
    font-size: 10px;
    letter-spacing: 0.02em;
    margin-bottom: 7px;
  }
  .save-note {
    font-family: var(--font-num);
    color: var(--faint);
    font-size: 8px;
    letter-spacing: 0.06em;
  }
  .settings-intro h1 {
    font-size: clamp(28px, 5vw, 34px);
    margin-bottom: 5px;
  }
  .settings-intro p {
    color: var(--muted);
    font-size: 11px;
    max-width: 44ch;
    line-height: 1.5;
  }
  .settings-section {
    display: flex;
    flex-direction: column;
    gap: 9px;
  }
  .section-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
  }
  .section-head h2 {
    font-size: 21px;
    margin-top: 2px;
    letter-spacing: -0.02em;
  }
  .section-count {
    color: var(--faint);
    font-size: 9px;
    padding-bottom: 3px;
  }
  .section-lede {
    color: var(--muted);
    font-size: 10px;
    margin-top: -3px;
  }
  .section-note {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--faint);
    font-size: 8.5px;
    padding: 0 2px;
  }
  .mode-toggle {
    display: inline-flex;
    padding: 3px;
    border-radius: var(--button-radius);
    background: var(--surface-2);
    border: var(--border-width) solid var(--line);
    gap: 2px;
    flex: 0 0 auto;
  }
  .mode-toggle button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 25px;
    padding: 0 7px;
    border: 0;
    border-radius: inherit;
    background: transparent;
    color: var(--muted);
    font-size: 9px;
    font-weight: 650;
  }
  .mode-toggle button.on {
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 1px 4px color-mix(in srgb, var(--text) 9%, transparent);
  }

  .reminder-list {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .reminder-item {
    padding: 11px 12px;
    border-radius: var(--radius);
    display: flex;
    flex-direction: column;
    gap: 9px;
    transition: opacity 160ms ease;
  }
  .reminder-item.off {
    opacity: 0.64;
  }
  .reminder-top {
    display: flex;
    align-items: center;
    gap: 9px;
  }
  .reminder-icon {
    width: 31px;
    height: 31px;
    flex: 0 0 auto;
    border-radius: var(--button-radius);
    background: var(--surface-2);
    color: var(--accent-text);
    display: grid;
    place-items: center;
    border: var(--border-width) solid var(--line);
  }
  .reminder-name {
    flex: 1;
    min-width: 0;
  }
  .name-line {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .name-line h3 {
    font-family: var(--font-ui);
    font-size: 12.5px;
    font-weight: 700;
    letter-spacing: 0;
  }
  .optional {
    font-family: var(--font-ui);
    font-size: 7.5px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--faint);
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 1px 5px;
  }
  .reminder-name p {
    color: var(--muted);
    font-size: 9px;
    margin-top: 2px;
    line-height: 1.3;
  }
  .reminder-controls {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 10px;
    padding-top: 8px;
    border-top: var(--border-width) solid var(--line);
  }
  .control {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .control .label {
    font-size: 7.5px;
    letter-spacing: 0.1em;
    font-weight: 700;
  }
  .style-control {
    align-items: flex-end;
  }
  .style-seg {
    display: inline-flex;
    padding: 2px;
    border-radius: var(--button-radius);
    border: var(--border-width) solid var(--line);
    background: var(--surface-2);
    gap: 1px;
  }
  .style-seg button {
    border: 0;
    border-radius: inherit;
    background: transparent;
    color: var(--muted);
    font-size: 8.5px;
    font-weight: 650;
    padding: 3px 7px;
    min-height: 22px;
  }
  .style-seg button.on {
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 1px 3px color-mix(in srgb, var(--text) 8%, transparent);
  }
  .mini-select {
    appearance: none;
    min-height: 27px;
    padding: 0 23px 0 8px;
    border: var(--border-width) solid var(--line);
    border-radius: var(--button-radius);
    background-color: var(--surface);
    background-image: linear-gradient(45deg, transparent 50%, var(--muted) 50%),
      linear-gradient(135deg, var(--muted) 50%, transparent 50%);
    background-position:
      calc(100% - 11px) 11px,
      calc(100% - 7px) 11px;
    background-size:
      4px 4px,
      4px 4px;
    background-repeat: no-repeat;
    color: var(--text);
    font-family: var(--font-num);
    font-size: 8.5px;
    cursor: pointer;
  }
  .extra-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-top: 7px;
    border-top: var(--border-width) dashed var(--line);
  }
  .extra-copy {
    color: var(--muted);
    font-size: 9.5px;
  }
  .quick-stepper {
    display: inline-flex;
    align-items: center;
    border: var(--border-width) solid var(--line);
    border-radius: var(--button-radius);
    overflow: hidden;
  }
  .quick-stepper button {
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    border: 0;
    background: transparent;
    color: var(--muted);
  }
  .quick-stepper button:hover {
    background: var(--surface-2);
    color: var(--text);
  }
  .quick-stepper span {
    min-width: 25px;
    text-align: center;
    font-size: 9px;
  }
  .inline-toggle {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
  }
  .inline-toggle span {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .inline-toggle strong {
    font-size: 9.5px;
    font-weight: 650;
  }
  .inline-toggle small {
    color: var(--faint);
    font-size: 8px;
  }
  .length {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .length .label {
    font-size: 7.5px;
  }

  .quiet-card,
  .general-card {
    border-radius: var(--radius);
    padding: 4px 12px;
  }
  .setting-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 15px;
    padding: 10px 0;
  }
  .setting-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .setting-copy strong {
    font-size: 10.5px;
    font-weight: 650;
  }
  .setting-copy p {
    color: var(--muted);
    font-size: 8.5px;
    line-height: 1.4;
    max-width: 40ch;
  }
  .quiet-info {
    display: flex;
    gap: 9px;
    align-items: flex-start;
    padding: 10px 0 9px;
    color: var(--muted);
  }
  .quiet-info > :global(.icon) {
    color: var(--accent-text);
    flex: 0 0 auto;
    margin-top: 1px;
  }
  .quiet-info strong {
    display: block;
    color: var(--text);
    font-size: 10px;
    font-weight: 650;
    margin-bottom: 2px;
  }
  .quiet-info p {
    font-size: 8.5px;
    line-height: 1.45;
    max-width: 46ch;
  }
  .app-lists {
    display: grid;
    grid-template-columns: 1fr;
    gap: 7px;
  }
  .app-list-card {
    padding: 11px 12px;
    border-radius: var(--radius);
  }
  .app-list-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 8px;
  }
  .app-list-head h3 {
    font-family: var(--font-ui);
    font-size: 10.5px;
    font-weight: 650;
    letter-spacing: 0;
    margin-top: 2px;
  }
  .app-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .app-tag {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 5px 4px 8px;
    border: var(--border-width) solid var(--line);
    border-radius: var(--button-radius);
    background: var(--surface-2);
    max-width: 100%;
  }
  .tag-copy {
    display: flex;
    align-items: baseline;
    gap: 5px;
    min-width: 0;
  }
  .tag-copy strong {
    font-size: 9.5px;
    font-weight: 650;
    white-space: nowrap;
  }
  .tag-copy small {
    font-family: var(--font-num);
    font-size: 7.5px;
    color: var(--faint);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 130px;
  }
  .app-tag button {
    border: 0;
    background: transparent;
    color: var(--faint);
    width: 17px;
    height: 17px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    padding: 0;
  }
  .app-tag button:hover {
    background: var(--line);
    color: var(--danger);
  }
  .app-note {
    color: var(--faint);
    font-size: 8px;
    margin-top: 6px;
  }

  .inline-error {
    color: var(--danger);
    font-size: 8.5px;
    padding: 0 0 7px;
  }
  .version-line {
    text-align: center;
    color: var(--faint);
    font-family: var(--font-num);
    font-size: 7.5px;
    letter-spacing: 0.04em;
    margin-top: 3px;
  }
  .settings-foot {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    color: var(--faint);
    font-size: 8.5px;
    padding: 7px 0 14px;
    border-top: var(--border-width) solid var(--line);
  }

  @media (max-width: 500px) {
    .mode-toggle button span {
      display: none;
    }
    .section-head {
      align-items: flex-start;
      flex-wrap: wrap;
    }
    .reminder-controls {
      flex-wrap: wrap;
    }
    .setting-row {
      align-items: flex-start;
    }
  }
</style>
