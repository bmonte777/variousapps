<script lang="ts">
  import { THEMES } from '../lib/themes';
  import { saveSettings, settings, type Mode } from '../lib/store.svelte';
  import { isAndroid, isTauri, platformName } from '../lib/platform';
  import { player } from '../lib/player.svelte';

  const MODES: [Mode, string][] = [
    ['day', 'Day'],
    ['night', 'Night'],
    ['auto', 'Auto'],
  ];
  const where = isAndroid ? 'Documents › Pulsar' : isTauri ? 'Music › Pulsar' : 'your Downloads folder';
</script>

<h3>Design</h3>
<div class="themes">
  {#each THEMES as t (t.id)}
    {@const p = settings.mode === 'day' ? t.day : t.night}
    <button
      class="theme"
      class:active={settings.theme === t.id}
      onclick={() => {
        settings.theme = t.id;
        saveSettings();
      }}
      style={`--tb:${p.bg};--tt:${p.text};--ta:${p.accent};--tb2:${p.accent2};--tf:${t.fontDisplay};--tw:${t.displayWeight};--tc:${t.displayCase}`}
    >
      <span class="swatch"><i style="background:var(--ta)"></i><i style="background:var(--tb2)"></i><i style="background:{p.accent3}"></i></span>
      <span class="t-name">{t.name}</span>
      <span class="t-tag">{t.tagline}</span>
    </button>
  {/each}
</div>

<h3>Display mode</h3>
<div class="seg">
  {#each MODES as [m, label] (m)}
    <button
      class:active={settings.mode === m}
      onclick={() => {
        settings.mode = m;
        saveSettings();
      }}>{label}</button
    >
  {/each}
</div>

<h3>Recording</h3>
<div class="seg">
  <button
    class:active={settings.format === 'mp3'}
    onclick={() => {
      settings.format = 'mp3';
      saveSettings();
    }}>MP3 · small</button
  >
  <button
    class:active={settings.format === 'wav'}
    onclick={() => {
      settings.format = 'wav';
      saveSettings();
    }}>WAV · lossless</button
  >
</div>
<p class="note">Recordings capture exactly what you hear, knob moves included, and are saved to {where}. WAV recordings stop by themselves after 30 minutes.</p>

<h3>Arrangement</h3>
<label class="switch">
  <input type="checkbox" checked={settings.auto} onchange={(e) => player.setAuto(e.currentTarget.checked)} />
  <span class="track-sw"><span class="thumb"></span></span>
  <span>Auto-arrange — the song builds up, breaks down and changes by itself</span>
</label>
<p class="note">Turn it off to keep every layer playing all the time. The layer pads always work as mute buttons.</p>

{#if !isAndroid}
  <h3>Keyboard</h3>
  <ul class="keys">
    <li><kbd>Space</kbd> play / pause</li>
    <li><kbd>N</kbd> new track</li>
    <li><kbd>1</kbd>–<kbd>4</kbd> choose a style</li>
    <li><kbd>F</kbd> favourite · <kbd>R</kbd> record</li>
  </ul>
{/if}

<h3>About</h3>
<p class="note">
  Pulsar {__APP_VERSION__} · {platformName}. Every note is composed and synthesised live on this device — no samples, no internet, no account. Each
  track comes from a number (its seed), so favourites replay the exact same song.
</p>

<style>
  h3 {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    text-transform: var(--display-case);
    letter-spacing: var(--display-tracking);
    font-size: 14px;
    margin: 18px 0 8px;
    color: var(--muted);
  }
  h3:first-child {
    margin-top: 0;
  }
  .themes {
    display: grid;
    gap: 8px;
  }
  .theme {
    display: grid;
    grid-template-columns: auto 1fr;
    grid-template-rows: auto auto;
    column-gap: 12px;
    text-align: left;
    padding: 12px;
    border-radius: 12px;
    border: 2px solid transparent;
    background: var(--tb);
    color: var(--tt);
    box-shadow: 0 1px 0 var(--line);
  }
  .theme.active {
    border-color: var(--ta);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--ta) 30%, transparent);
  }
  .swatch {
    grid-row: span 2;
    display: flex;
    gap: 3px;
    align-items: center;
  }
  .swatch i {
    width: 10px;
    height: 30px;
    border-radius: 3px;
  }
  .t-name {
    font-family: var(--tf);
    font-weight: var(--tw);
    text-transform: var(--tc);
    font-size: 17px;
  }
  .t-tag {
    font-size: 12.5px;
    opacity: 0.75;
  }
  .seg {
    display: flex;
    border: 1px solid var(--line);
    border-radius: 10px;
    overflow: hidden;
  }
  .seg button {
    flex: 1;
    min-height: 44px;
    border: 0;
    background: var(--surface);
    color: var(--text);
  }
  .seg button + button {
    border-left: 1px solid var(--line);
  }
  .seg button.active {
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
  }
  .note {
    font-size: 13px;
    color: var(--muted);
    margin: 8px 0 0;
    line-height: 1.45;
  }
  .keys {
    margin: 0;
    padding-left: 18px;
    font-size: 13.5px;
    line-height: 1.9;
  }
  kbd {
    font-family: var(--font-mono);
    font-size: 12px;
    padding: 1px 6px;
    border: 1px solid var(--line);
    border-radius: 5px;
    background: var(--surface);
  }
</style>
