<script lang="ts">
  import { settings } from '../lib/settings.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  const modeIcon = $derived(settings.mode === 'auto' ? 'auto' : ui.night ? 'moon' : 'sun');
  const modeLabel = $derived(settings.mode === 'auto' ? 'Auto theme' : settings.mode === 'day' ? 'Day' : 'Night');
</script>

<header class="topbar">
  <button class="brand" onclick={() => ui.go('calc')} aria-label="Prop-Blur Calc home">
    <span class="mark"><Icon name="prop" size={30} /></span>
    <span class="wordmark">
      <span class="name">Prop-Blur<span class="dot">·</span>Calc</span>
      <span class="tag">shutter for the blur you want</span>
    </span>
  </button>

  <div class="top-actions">
    <span class="theme-name" title="Change in Settings">{ui.theme.name}</span>
    <button class="icon-btn mode" onclick={() => ui.cycleMode()} aria-label={`Theme mode: ${modeLabel}. Change`} title={`Theme: ${modeLabel}`}>
      <Icon name={modeIcon} size={21} />
    </button>
    <button class="icon-btn" onclick={() => ui.go('how')} aria-label="How it works" title="How it works">
      <Icon name="info" size={22} />
    </button>
    <button class="icon-btn" onclick={() => ui.go('settings')} aria-label="Settings" title="Settings">
      <Icon name="settings" size={22} />
    </button>
  </div>
</header>

<style>
  .topbar {
    position: sticky;
    top: 0;
    z-index: 30;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 64px;
    padding: calc(8px + var(--safe-top)) 16px 8px;
    background: color-mix(in srgb, var(--bg) 90%, transparent);
    backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--line);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 9px;
    border: 0;
    background: transparent;
    color: var(--text);
    text-align: left;
    padding: 0;
    min-height: 44px;
  }
  .mark {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    border: 1px solid var(--line-strong);
    background: var(--surface2);
    display: grid;
    place-items: center;
    color: var(--accent);
    flex-shrink: 0;
  }
  .wordmark {
    display: flex;
    flex-direction: column;
    line-height: 1;
    gap: 4px;
  }
  .name {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-stretch: var(--display-stretch);
    font-size: 22px;
    letter-spacing: -0.02em;
    white-space: nowrap;
  }
  .dot {
    color: var(--accent);
    padding: 0 1px;
  }
  .tag {
    font-size: 10.5px;
    color: var(--muted);
    letter-spacing: 0.02em;
    white-space: nowrap;
  }
  .top-actions {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .theme-name {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: var(--muted);
    padding-right: 7px;
    white-space: nowrap;
  }
  .icon-btn {
    color: var(--muted);
    border-radius: 50%;
  }
  .icon-btn:hover,
  .icon-btn:focus-visible {
    background: var(--surface2);
    color: var(--text);
  }
  .mode {
    color: var(--accent-text);
  }
  @media (max-width: 620px) {
    .topbar {
      padding-left: 12px;
      padding-right: 8px;
    }
    .tag,
    .theme-name {
      display: none;
    }
    .name {
      font-size: 19px;
    }
    .mark {
      width: 38px;
      height: 38px;
    }
  }
  @media (max-width: 380px) {
    .name {
      font-size: 17px;
    }
  }
  :global([data-style='poster']) .name {
    text-transform: uppercase;
    font-size: 24px;
    letter-spacing: 0;
  }
  :global([data-style='manual']) .name {
    font-style: italic;
  }
  :global([data-style='rivet']) .name {
    text-transform: uppercase;
    letter-spacing: 0.02em;
  }
  :global([data-style='gauge']) .mark {
    border-color: var(--accent);
    color: var(--accent);
    box-shadow: 0 0 14px color-mix(in srgb, var(--accent) 18%, transparent);
  }
</style>
