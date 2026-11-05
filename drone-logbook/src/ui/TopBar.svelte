<script lang="ts">
  import { importState } from '../lib/importer.svelte';
  import { settings } from '../lib/settings.svelte';
  import { syncNow, syncState } from '../lib/sync.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  const modeIcon = $derived(settings.mode === 'auto' ? 'auto' : settings.mode === 'day' ? 'sun' : 'moon');
  const modeLabel = $derived(settings.mode === 'auto' ? 'Auto' : settings.mode === 'day' ? 'Day' : 'Night');
  const syncIcon = $derived(syncState.status === 'offline' ? 'offline' : 'sync');
</script>

<header class="top">
  <button class="brand" onclick={() => ui.go('flights')} aria-label="Flights">
    <span class="mark"><Icon name="drone" size={22} /></span>
    <span class="name">Drone Logbook</span>
  </button>
  <div class="grow"></div>
  {#if importState.running}
    <span class="busy num">{importState.done}/{importState.total}</span>
  {/if}
  <button class="icon-btn sync {syncState.status}" title={syncState.message || 'Sync'} aria-label="Sync now" onclick={() => syncNow()}>
    <span class:spin={syncState.status === 'syncing'}><Icon name={syncIcon} size={20} /></span>
  </button>
  <button class="btn small import" onclick={() => ui.go('import')}><Icon name="import" size={18} /><span class="hide-xs">Import</span></button>
  <button class="mode" onclick={() => ui.cycleMode()} aria-label="Display mode: {modeLabel}" title="Day / Night / Auto">
    <Icon name={modeIcon} size={19} />
    <span>{modeLabel}</span>
  </button>
</header>

<style>
  .top {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: calc(var(--top-h) + var(--safe-top));
    padding: var(--safe-top) 10px 0 12px;
    z-index: 30;
    display: flex;
    align-items: center;
    gap: 6px;
    background-color: var(--surface);
    background-image: var(--panel-texture);
    border-bottom: var(--border) solid var(--line-strong);
  }
  :global([data-theme='golden']) .top {
    border-bottom: 0;
    background: var(--bg);
  }
  :global([data-theme='strip']) .top {
    background: #121314;
    color: #f1e8d0;
    border-bottom: 2px solid #000;
  }
  :global([data-theme='blueprint']) .top {
    background: var(--bg);
    background-image: var(--texture);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    border: 0;
    background: transparent;
    min-height: 44px;
    padding: 0 4px;
  }
  .mark {
    width: 34px;
    height: 34px;
    display: grid;
    place-items: center;
    border-radius: var(--radius);
    background: var(--accent);
    color: var(--on-accent);
  }
  .name {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-size: 18px;
    letter-spacing: var(--label-tracking);
    text-transform: var(--label-case);
  }
  :global([data-theme='golden']) .name {
    font-size: 20px;
  }
  .busy {
    font-size: 13px;
    color: var(--muted);
  }
  .sync.error {
    color: var(--danger);
  }
  .sync.ok {
    color: var(--ok);
  }
  .sync.off,
  .sync.offline {
    color: var(--muted);
  }
  .spin {
    display: inline-flex;
    animation: spin 1.1s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .mode {
    min-height: 44px;
    min-width: 44px;
    padding: 0 12px;
    border-radius: 999px;
    border: var(--border) solid var(--line-strong);
    background: var(--surface2);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 700;
    font-size: 14px;
  }
  :global([data-theme='altimeter']) .mode,
  :global([data-theme='blueprint']) .mode,
  :global([data-theme='strip']) .mode {
    border-radius: var(--radius);
  }
  :global([data-theme='strip']) .mode {
    background: #2a2c2e;
    color: #f1e8d0;
  }
  @media (max-width: 420px) {
    .name {
      display: none;
    }
    .hide-xs {
      display: none;
    }
  }
</style>
