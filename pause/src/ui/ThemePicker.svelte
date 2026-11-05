<script lang="ts">
  import { THEMES } from '../lib/themes';
  import { setTheme, settings } from '../lib/settings.svelte';
  import Glyph from './Glyph.svelte';

  let { night = false }: { night?: boolean } = $props();
</script>

<div class="theme-grid" role="radiogroup" aria-label="Theme">
  {#each THEMES as theme, i}
    {@const p = night ? theme.night : theme.day}
    <button
      type="button"
      class="theme-card"
      class:active={settings.theme === theme.id}
      class:last={i === THEMES.length - 1}
      role="radio"
      aria-checked={settings.theme === theme.id}
      onclick={() => setTheme(theme.id)}
      style={`--tile-bg:${p.breakBg};--tile-ink:${p.breakInk};--tile-surface:${p.surface};--tile-accent:${p.accent};--tile-line:${p.line};--tile-muted:${p.muted}`}
    >
      <span class="preview">
        <span class="preview-brand">Pause</span>
        <span class="preview-orbit">
          <Glyph theme={theme.id} size={34} />
        </span>
        <span class="preview-time">20:00</span>
        <span class="preview-line"></span>
      </span>
      <span class="meta">
        <strong>{theme.name}</strong>
        <small>{theme.tagline}</small>
      </span>
      {#if settings.theme === theme.id}
        <span class="chosen">Selected</span>
      {/if}
    </button>
  {/each}
</div>

<style>
  .theme-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .theme-card {
    position: relative;
    border: var(--border-width) solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--text);
    padding: 5px 5px 9px;
    text-align: left;
    min-width: 0;
    transition:
      border-color 160ms ease,
      box-shadow 160ms ease,
      transform 160ms ease;
  }
  .theme-card:hover {
    border-color: var(--line-strong);
    transform: translateY(-1px);
  }
  .theme-card.active {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .theme-card.last {
    grid-column: span 2;
    display: grid;
    grid-template-columns: 1.14fr 1fr;
    align-items: center;
    gap: 9px;
  }
  .preview {
    position: relative;
    display: block;
    border-radius: calc(var(--radius) - 5px);
    background: var(--tile-bg);
    color: var(--tile-ink);
    height: 76px;
    overflow: hidden;
    isolation: isolate;
  }
  .theme-card.last .preview {
    height: 82px;
  }
  .preview::after {
    content: '';
    position: absolute;
    inset: 0;
    background-image: var(--texture);
    opacity: 0.2;
    mix-blend-mode: screen;
    z-index: -1;
  }
  .preview-brand {
    position: absolute;
    left: 8px;
    top: 7px;
    font-family: var(--font-ui);
    font-size: 6.5px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    opacity: 0.8;
  }
  .preview-orbit {
    position: absolute;
    right: 6px;
    top: 4px;
    opacity: 0.8;
    color: var(--tile-ink);
  }
  .preview-time {
    position: absolute;
    left: 8px;
    bottom: 8px;
    font-family: var(--font-num);
    font-size: 18px;
    font-weight: 500;
    letter-spacing: -0.07em;
    line-height: 1;
  }
  .preview-line {
    position: absolute;
    right: 8px;
    bottom: 13px;
    width: 34%;
    height: 1px;
    background: var(--tile-ink);
    opacity: 0.3;
  }
  .meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 7px 5px 0;
    min-width: 0;
  }
  .theme-card.last .meta {
    padding: 0 6px 0 0;
  }
  .meta strong {
    font-family: var(--font-display);
    font-size: 15px;
    font-weight: var(--display-weight);
    line-height: 1.1;
  }
  .meta small {
    color: var(--muted);
    font-size: 8.5px;
    line-height: 1.35;
    overflow: hidden;
    display: -webkit-box;
    line-clamp: 2;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .chosen {
    position: absolute;
    right: 9px;
    top: 9px;
    z-index: 2;
    background: var(--accent);
    color: var(--on-accent);
    border-radius: 999px;
    padding: 2px 7px;
    font-size: 7px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  @media (max-width: 470px) {
    .theme-grid {
      grid-template-columns: 1fr;
    }
    .theme-card.last {
      grid-column: span 1;
      display: block;
    }
    .theme-card.last .preview {
      height: 76px;
    }
  }
</style>
