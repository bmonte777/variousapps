<script lang="ts">
  import { catalog } from '../lib/catalog.svelte';
  import { repos } from '../lib/repos.svelte';
  import { ui, type Tab } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  const items: { id: Tab; label: string; icon: string }[] = [
    { id: 'apps', label: 'Apps', icon: 'hangar' },
    { id: 'builds', label: 'Builds', icon: 'builds' },
    { id: 'quota', label: 'Quota', icon: 'quota' },
    { id: 'settings', label: 'Settings', icon: 'settings' },
  ];
</script>

<nav class="nav" aria-label="Sections">
  {#each items as it (it.id)}
    <button class:on={ui.tab === it.id} aria-current={ui.tab === it.id ? 'page' : undefined} onclick={() => ui.go(it.id)}>
      <span class="ic">
        <Icon name={it.icon} size={23} />
        {#if it.id === 'apps' && catalog.updatesReady}<i class="pip"></i>{/if}
        {#if it.id === 'builds' && repos.leftPublic.length}<i class="pip warn"></i>{/if}
      </span>
      <span class="lb">{it.label}</span>
    </button>
  {/each}
</nav>

<style>
  .nav {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    background: var(--bar-bg);
    color: var(--bar-fg);
    border-top: 1px solid var(--line);
    padding-bottom: var(--safe-bottom);
    flex: none;
  }
  :global(.wide) .nav {
    grid-template-columns: none;
    grid-auto-rows: min-content;
    gap: 6px;
    padding: 12px 8px;
    border-top: 0;
    border-right: 1px solid var(--line);
    width: var(--rail-w);
  }
  :global([data-theme='shadow']) .nav {
    border-color: var(--line-strong);
    border-width: 3px;
  }
  button {
    min-height: var(--nav-h);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    background: transparent;
    border: 0;
    color: inherit;
    opacity: 0.68;
    border-radius: var(--radius);
  }
  button.on {
    opacity: 1;
    color: var(--accent-text);
    box-shadow: inset 0 3px 0 var(--accent);
  }
  :global(.wide) button.on {
    box-shadow: inset 3px 0 0 var(--accent);
    background: color-mix(in srgb, var(--accent) 12%, transparent);
  }
  :global([data-theme='bay']) button.on,
  :global([data-theme='flap']) button.on,
  :global([data-mode='night']) button.on {
    color: var(--accent);
  }
  .ic {
    position: relative;
    display: inline-flex;
  }
  .pip {
    position: absolute;
    top: -2px;
    right: -5px;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--up);
    border: 1.5px solid var(--bar-bg);
  }
  .pip.warn {
    background: var(--fail);
  }
  .lb {
    font-family: var(--font-num);
    font-size: 11.5px;
    font-weight: 700;
    letter-spacing: 0.07em;
    text-transform: uppercase;
  }
</style>
