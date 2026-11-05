<script lang="ts">
  import { syncState } from '../lib/sync.svelte';
  import { ui, type View } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';
  import ModeToggle from './ModeToggle.svelte';

  const TABS: [View, string][] = [
    ['today', 'Today'],
    ['week', 'Week'],
    ['month', 'Month'],
    ['roster', 'Roster'],
    ['settings', 'Settings'],
  ];
</script>

{#if ui.wide}
  <nav class="side" aria-label="Main">
    <div class="brand">
      <span class="logo" aria-hidden="true"><Icon name="clock" size={26} /></span>
      <span class="bn">ShiftClock</span>
    </div>
    {#each TABS as [v, l] (v)}
      <button type="button" class="item" class:on={ui.view === v} aria-current={ui.view === v ? 'page' : undefined} onclick={() => ui.go(v)}>
        <Icon name={v} />{l}
      </button>
    {/each}
    <div class="foot">
      <ModeToggle />
      {#if syncState.status !== 'idle' && syncState.status !== 'off'}<span class="sync muted" class:err={syncState.status === 'error'}><Icon name="sync" size={16} />{syncState.message}</span>{/if}
    </div>
  </nav>
{:else}
  <nav class="tabs" aria-label="Main">
    {#each TABS as [v, l] (v)}
      <button type="button" class:on={ui.view === v} aria-current={ui.view === v ? 'page' : undefined} onclick={() => ui.go(v)}>
        <Icon name={v} />
        <span>{l}</span>
      </button>
    {/each}
  </nav>
{/if}

<style>
  .side {
    width: 220px;
    flex-shrink: 0;
    border-right: 1px solid var(--line);
    background: var(--surface);
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 16px 10px;
    height: 100%;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 10px 18px;
  }
  .logo {
    color: var(--accent);
    display: inline-flex;
  }
  .bn {
    font-family: var(--font-display);
    font-style: var(--display-style);
    font-weight: var(--display-weight);
    font-size: 20px;
  }
  .item {
    min-height: 48px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 12px;
    border: none;
    background: transparent;
    border-radius: var(--radius);
    font-weight: 600;
    color: var(--muted);
    text-transform: var(--label-case);
    letter-spacing: var(--label-tracking);
    font-size: 14px;
  }
  .item.on {
    background: var(--surface2);
    color: var(--text);
    box-shadow: inset 3px 0 0 var(--accent);
  }
  .foot {
    margin-top: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0 6px;
  }
  .sync {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
  }
  .sync.err {
    color: var(--danger);
  }
  .tabs {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 20;
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    background: var(--surface);
    border-top: 1px solid var(--line);
    padding: 4px 4px calc(6px + env(safe-area-inset-bottom));
  }
  .tabs button {
    min-height: 56px;
    border: none;
    background: transparent;
    color: var(--muted);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    font-size: 11px;
    font-weight: 600;
  }
  .tabs button.on {
    color: var(--accent);
  }
  :global([data-theme='lux']) .tabs button.on span,
  :global([data-theme='gnomon']) .tabs button.on span {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
</style>
