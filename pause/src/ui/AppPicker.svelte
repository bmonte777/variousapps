<script lang="ts">
  import { tick } from 'svelte';
  import { listRunningApps, type RunningApp } from '../lib/bridge';
  import { addAppToList, settings } from '../lib/settings.svelte';
  import { appLabel, normalizeExe } from '../lib/config';
  import Icon from './Icon.svelte';

  let {
    target,
    onclose,
    onadded,
  }: {
    target: 'quietApps' | 'gentleApps';
    onclose: () => void;
    onadded?: (label: string) => void;
  } = $props();

  let apps = $state<RunningApp[]>([]);
  let loading = $state(true);
  let search = $state('');
  let manual = $state('');
  let manualError = $state('');
  let searchInput: HTMLInputElement;

  const targetLabel = $derived(target === 'quietApps' ? 'Quiet apps' : 'Gentle apps');
  const targetNote = $derived(
    target === 'quietApps'
      ? 'Pause stays completely silent while one of these is in front.'
      : 'These only ever receive a toast, even if a break screen is configured.',
  );
  const existing = $derived(new Set(settings[target].map(normalizeExe)));
  const filtered = $derived(
    apps.filter((app) => {
      const q = search.trim().toLowerCase();
      return !q || app.exe.toLowerCase().includes(q) || app.title.toLowerCase().includes(q);
    }),
  );

  $effect(() => {
    void (async () => {
      loading = true;
      try {
        apps = await listRunningApps();
      } finally {
        loading = false;
      }
    })();
  });

  $effect(() => {
    if (searchInput) void tick().then(() => searchInput?.focus());
  });

  function add(exe: string) {
    if (!exe.trim()) return;
    addAppToList(target, exe.trim());
    onadded?.(appLabel(exe.trim()));
    onclose();
  }

  function addManual() {
    const clean = manual.trim();
    if (!clean) {
      manualError = 'Type an executable name.';
      return;
    }
    const exe = /\.exe$/i.test(clean) ? clean : `${clean}.exe`;
    if (existing.has(normalizeExe(exe))) {
      manualError = 'That app is already in this list.';
      return;
    }
    add(exe);
  }

  function key(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onclose();
    }
  }
</script>

<svelte:window onkeydown={key} />

<div class="picker-layer" role="presentation" onclick={(event) => event.target === event.currentTarget && onclose()}>
  <div class="picker card" role="dialog" aria-modal="true" aria-label={`Add an app to ${targetLabel}`}>
    <header class="picker-head">
      <div>
        <span class="label">Add a running app</span>
        <h2>{targetLabel}</h2>
        <p>{targetNote}</p>
      </div>
      <button class="icon-btn" type="button" onclick={onclose} aria-label="Close">
        <Icon name="close" size={17} />
      </button>
    </header>

    <div class="search-row">
      <Icon name="eye" size={15} />
      <input
        class="search"
        bind:this={searchInput}
        bind:value={search}
        placeholder="Filter running apps"
        aria-label="Filter running apps"
      />
    </div>

    <div class="app-list scroll">
      {#if loading}
        <p class="empty">Looking at open windows…</p>
      {:else if filtered.length === 0}
        <p class="empty">No matching app windows. Add the executable below.</p>
      {:else}
        {#each filtered as app}
          <button class="app-row" type="button" onclick={() => add(app.exe)} disabled={existing.has(normalizeExe(app.exe))}>
            <span class="app-avatar">{appLabel(app.exe).slice(0, 1).toUpperCase()}</span>
            <span class="app-copy">
              <strong>{appLabel(app.exe)}</strong>
              <small>{app.exe}{app.title ? ` · ${app.title}` : ''}</small>
            </span>
            <span class="app-add">{existing.has(normalizeExe(app.exe)) ? 'Added' : 'Add'}</span>
          </button>
        {/each}
      {/if}
    </div>

    <div class="manual">
      <label class="label" for="manual-exe">Or type an executable</label>
      <div class="manual-row">
        <input
          id="manual-exe"
          class="input"
          bind:value={manual}
          placeholder="e.g. Resolve.exe"
          onkeydown={(event) => event.key === 'Enter' && addManual()}
        />
        <button class="btn" type="button" onclick={addManual}>Add</button>
      </div>
      {#if manualError}<p class="manual-error">{manualError}</p>{/if}
    </div>
  </div>
</div>

<style>
  .picker-layer {
    position: fixed;
    inset: 0;
    z-index: 80;
    background: color-mix(in srgb, var(--text) 35%, transparent);
    backdrop-filter: blur(5px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 22px;
    animation: layer-in 160ms ease both;
  }
  .picker {
    width: min(100%, 470px);
    max-height: calc(100vh - 44px);
    display: flex;
    flex-direction: column;
    gap: 13px;
    padding: 17px;
    box-shadow: 0 26px 80px color-mix(in srgb, var(--text) 30%, transparent);
    animation: picker-in 200ms cubic-bezier(0.22, 0.8, 0.3, 1) both;
  }
  .picker-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 14px;
  }
  .picker-head h2 {
    font-size: 26px;
    margin: 4px 0 3px;
  }
  .picker-head p {
    color: var(--muted);
    font-size: 10.5px;
    line-height: 1.45;
    max-width: 36ch;
  }
  .search-row {
    display: flex;
    align-items: center;
    gap: 8px;
    border: var(--border-width) solid var(--line);
    border-radius: var(--button-radius);
    background: var(--surface-2);
    padding: 0 11px;
    color: var(--muted);
  }
  .search {
    border: 0;
    background: transparent;
    width: 100%;
    min-height: 34px;
    outline: none;
    font-size: 11.5px;
  }
  .app-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 270px;
    min-height: 72px;
    overflow-y: auto;
    padding-right: 3px;
  }
  .app-row {
    display: flex;
    align-items: center;
    gap: 9px;
    width: 100%;
    border: var(--border-width) solid transparent;
    border-radius: var(--radius);
    padding: 7px 8px;
    background: transparent;
    text-align: left;
    color: var(--text);
  }
  .app-row:hover:not(:disabled) {
    background: var(--surface-2);
    border-color: var(--line);
  }
  .app-row:disabled {
    opacity: 0.46;
  }
  .app-avatar {
    width: 27px;
    height: 27px;
    border-radius: calc(var(--radius) - 4px);
    background: var(--accent-soft);
    color: var(--accent-text);
    display: grid;
    place-items: center;
    font-family: var(--font-display);
    font-size: 14px;
    flex: 0 0 auto;
  }
  .app-copy {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
    flex: 1;
  }
  .app-copy strong {
    font-size: 11.5px;
    font-weight: 650;
  }
  .app-copy small {
    color: var(--faint);
    font-size: 8.5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .app-add {
    font-family: var(--font-num);
    font-size: 8.5px;
    color: var(--accent-text);
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 2px 7px;
  }
  .empty {
    color: var(--muted);
    font-size: 10.5px;
    text-align: center;
    padding: 24px 12px;
  }
  .manual {
    border-top: var(--border-width) solid var(--line);
    padding-top: 10px;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .manual-row {
    display: flex;
    gap: 6px;
  }
  .manual-row .input {
    flex: 1;
  }
  .manual-error {
    color: var(--danger);
    font-size: 9px;
  }
  @keyframes layer-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }
  @keyframes picker-in {
    from {
      opacity: 0;
      transform: translateY(8px) scale(0.985);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }
</style>
