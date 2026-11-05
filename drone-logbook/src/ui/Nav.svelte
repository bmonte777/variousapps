<script lang="ts">
  import { dueReminders } from '../lib/fleet';
  import { ui, type View } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  const tabs: { view: View; label: string; icon: string; match: View[] }[] = [
    { view: 'flights', label: 'Flights', icon: 'flights', match: ['flights', 'flight'] },
    { view: 'map', label: 'Sites', icon: 'map', match: ['map', 'site'] },
    { view: 'fleet', label: 'Fleet', icon: 'fleet', match: ['fleet', 'battery', 'aircraft', 'reminders', 'checklist', 'gear'] },
    { view: 'stats', label: 'Stats', icon: 'stats', match: ['stats'] },
    { view: 'settings', label: 'Settings', icon: 'settings', match: ['settings', 'import'] },
  ];
  const due = $derived(dueReminders().filter((d) => d.due).length);
</script>

<nav class:rail={ui.wide} class:bottom={!ui.wide}>
  {#each tabs as t (t.view)}
    <button class:on={t.match.includes(ui.route.view)} onclick={() => ui.go(t.view)}>
      <span class="ic">
        <Icon name={t.icon} size={22} />
        {#if t.view === 'fleet' && due}<span class="badge num">{due}</span>{/if}
      </span>
      <span class="lbl">{t.label}</span>
    </button>
  {/each}
</nav>

<style>
  nav {
    position: absolute;
    z-index: 30;
    display: flex;
    background-color: var(--surface);
    background-image: var(--panel-texture);
  }
  :global([data-theme='strip']) nav {
    background: #121314;
    color: #f1e8d0;
  }
  :global([data-theme='blueprint']) nav {
    background: var(--bg);
    background-image: var(--texture);
  }
  :global([data-theme='golden']) nav {
    background: var(--bg);
  }
  .rail {
    top: calc(var(--top-h) + var(--safe-top));
    bottom: 0;
    left: 0;
    width: var(--rail-w);
    flex-direction: column;
    padding: 10px 6px;
    gap: 6px;
    border-right: var(--border) solid var(--line-strong);
  }
  :global([data-theme='golden']) .rail {
    border-right: 0;
  }
  .bottom {
    left: 0;
    right: 0;
    bottom: 0;
    height: calc(var(--nav-h) + var(--safe-bottom));
    padding-bottom: var(--safe-bottom);
    border-top: var(--border) solid var(--line-strong);
    justify-content: space-around;
  }
  button {
    border: 0;
    background: transparent;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-height: 58px;
    min-width: 56px;
    border-radius: var(--radius);
    color: var(--muted);
    font-size: 11.5px;
    font-weight: 700;
    letter-spacing: var(--label-tracking);
    text-transform: var(--label-case);
    flex: 1 1 0;
  }
  .rail button {
    flex: 0 0 auto;
    min-height: 66px;
  }
  :global([data-theme='strip']) button {
    color: #a59d88;
  }
  button.on {
    color: var(--accent-text);
    background: color-mix(in srgb, var(--accent) 13%, transparent);
  }
  :global([data-theme='strip']) button.on {
    color: #f1e8d0;
    background: #2a2c2e;
    box-shadow: inset 4px 0 0 var(--accent2);
  }
  :global([data-theme='blueprint']) button.on {
    background: transparent;
    outline: 1px solid var(--accent);
    outline-offset: -4px;
  }
  :global([data-theme='altimeter']) button.on {
    background: transparent;
    box-shadow: inset 0 -3px 0 var(--accent);
  }
  :global([data-theme='altimeter']) .rail button.on {
    box-shadow: inset 3px 0 0 var(--accent);
  }
  .ic {
    position: relative;
    display: inline-flex;
  }
  .badge {
    position: absolute;
    top: -6px;
    right: -10px;
    min-width: 18px;
    height: 18px;
    border-radius: 9px;
    background: var(--danger);
    color: #fff;
    font-size: 11px;
    display: grid;
    place-items: center;
    padding: 0 4px;
  }
</style>
