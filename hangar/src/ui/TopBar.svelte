<script lang="ts">
  import { catalog } from '../lib/catalog.svelte';
  import { shared } from '../lib/settings.svelte';
  import { syncNow, syncState } from '../lib/sync.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  const modeIcon = $derived(shared.mode === 'auto' ? 'auto' : shared.mode === 'day' ? 'sun' : 'moon');
  const modeLabel = $derived(shared.mode === 'auto' ? 'Auto' : shared.mode === 'day' ? 'Day' : 'Night');
</script>

<header class="top">
  <button class="brand" onclick={() => ui.go('apps')} aria-label="Hangar — apps">
    <span class="mark"><Icon name="hangar" size={22} stroke={2.2} /></span>
    <span class="name">Hangar</span>
    {#if catalog.updatesReady}<span class="badge num" title="Updates ready">{catalog.updatesReady}</span>{/if}
  </button>
  <div class="grow"></div>
  <button class="icon-btn" title={catalog.scanning ? `${catalog.progress.stage} ${catalog.progress.done}/${catalog.progress.total}` : 'Check for new builds'} aria-label="Check for new builds" onclick={() => catalog.scan()}>
    <span class:spin={catalog.scanning}><Icon name="refresh" size={21} /></span>
  </button>
  <button class="icon-btn sync {syncState.status}" title={syncState.message} aria-label="Sync now: {syncState.message}" onclick={() => syncNow()}>
    <span class:spin={syncState.status === 'syncing'}><Icon name={syncState.status === 'offline' ? 'offline' : 'sync'} size={21} /></span>
  </button>
  <button class="mode" onclick={() => ui.cycleMode()} aria-label="Display mode: {modeLabel}. Tap to change." title="Day / Night / Auto">
    <Icon name={modeIcon} size={19} />
    <span>{modeLabel}</span>
  </button>
</header>

<style>
  .top {
    height: calc(var(--top-h) + var(--safe-top));
    padding: var(--safe-top) 8px 0 10px;
    display: flex;
    align-items: center;
    gap: 2px;
    background: var(--bar-bg);
    color: var(--bar-fg);
    border-bottom: 1px solid var(--line);
    flex: none;
    position: relative;
    z-index: 20;
  }
  :global([data-theme='shadow']) .top {
    border-bottom: 3px solid var(--line-strong);
  }
  :global([data-theme='bay']) .top {
    border-bottom: 6px solid transparent;
    border-image: repeating-linear-gradient(-45deg, #f4c20d 0 12px, #17191b 12px 24px) 0 0 6 0;
  }
  :global([data-theme='tag']) .top {
    border-bottom: 1px dashed var(--line-strong);
  }
  :global([data-theme='flap']) .top {
    border-bottom: 2px solid var(--accent);
  }
  :global([data-theme='plate']) .top {
    background-image: var(--texture);
    border-bottom: 1px solid var(--line-strong);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    border: 0;
    background: transparent;
    color: inherit;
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
  :global([data-theme='bay']) .mark {
    background: #f4c20d;
    color: #17191b;
  }
  .name {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-size: 21px;
    letter-spacing: var(--label-tracking);
    text-transform: var(--label-case);
  }
  :global([data-theme='bay']) .name {
    font-size: 27px;
  }
  :global([data-theme='plate']) .name {
    font-size: 16px;
  }
  .badge {
    min-width: 24px;
    height: 24px;
    padding: 0 6px;
    border-radius: 999px;
    display: grid;
    place-items: center;
    background: var(--up);
    color: var(--on-sem);
    font-size: 13px;
    font-weight: 700;
  }
  .sync.error {
    color: var(--fail);
  }
  .sync.ok {
    color: var(--ok);
  }
  .sync.off,
  .sync.offline {
    opacity: 0.6;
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
    margin-left: 4px;
    border-radius: var(--radius);
    border: 1.5px solid currentColor;
    background: transparent;
    color: inherit;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-family: var(--font-num);
    font-weight: 700;
    font-size: 13px;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  @media (max-width: 380px) {
    .name {
      display: none;
    }
  }
</style>
