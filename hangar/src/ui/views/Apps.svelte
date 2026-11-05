<script lang="ts">
  import { ago } from '../../lib/core/dates';
  import { catalog } from '../../lib/catalog.svelte';
  import { platformName } from '../../lib/platform';
  import { repos } from '../../lib/repos.svelte';
  import { device } from '../../lib/settings.svelte';
  import { auth } from '../../lib/token.svelte';
  import { ui } from '../../lib/ui.svelte';
  import AppCard from '../AppCard.svelte';
  import DueSoon from '../DueSoon.svelte';
  import Icon from '../Icon.svelte';
  import PublicBanner from '../PublicBanner.svelte';
  import AppDetail from './AppDetail.svelte';

  const sel = $derived(catalog.byId(ui.selApp));
</script>

<div class="split" class:detail-open={!!sel}>
  <section class="list scroll" aria-label="Apps">
    <div class="pad stack">
      <PublicBanner />
      <DueSoon />

      {#if auth.loaded && !auth.hasToken}
        <div class="panel stack">
          <h2>Welcome to Hangar</h2>
          <p class="muted">Hangar needs a GitHub token to find your apps and their builds. It stays on this device only.</p>
          <button class="btn primary" onclick={() => { ui.tab = 'settings'; ui.settingsSection = 'github'; }}><Icon name="key" />Add a GitHub token</button>
        </div>
      {/if}

      <div class="row bar-row">
        <label class="search grow">
          <span class="sr">Find an app</span>
          <Icon name="search" size={18} />
          <input type="search" placeholder="Find an app" bind:value={ui.filter} />
        </label>
      </div>

      {#if catalog.scanning}
        <div class="small muted num" role="status">{catalog.progress.stage}{catalog.progress.total ? ` · ${catalog.progress.done}/${catalog.progress.total}` : '…'}</div>
      {:else if device.lastScan}
        <div class="small muted">Checked {ago(device.lastScan)} · {catalog.apps.length} apps · this device: {platformName}{repos.leftPublic.length ? '' : ''}</div>
      {/if}
      {#each catalog.errors.slice(0, 2) as e (e)}
        <div class="small err">{e}</div>
      {/each}

      <div class="cards">
        {#each catalog.ordered as app, i (app.id)}
          <AppCard {app} index={i} selected={ui.wide && ui.selApp === app.id} />
        {:else}
          {#if auth.hasToken && !catalog.scanning}
            <div class="empty">No apps yet. <button class="btn small" onclick={() => catalog.scan()}>Look for apps</button></div>
          {/if}
        {/each}
      </div>
    </div>
  </section>
  <section class="detail scroll" aria-label="App details">
    {#if sel}
      <AppDetail app={sel} />
    {:else if ui.wide}
      <div class="empty hint">
        <Icon name="hangar" size={56} stroke={1.4} />
        <p>Pick an app to see its builds, what changed and the Update button.</p>
      </div>
    {/if}
  </section>
</div>

<style>
  .split {
    height: 100%;
    display: grid;
    grid-template-columns: 1fr;
    min-height: 0;
  }
  :global(.wide) .split {
    grid-template-columns: var(--list-w) 1fr;
  }
  .list,
  .detail {
    min-height: 0;
    height: 100%;
  }
  .detail {
    display: none;
  }
  :global(.wide) .detail {
    display: block;
    border-left: 1px solid var(--line);
    background: color-mix(in srgb, var(--bg) 60%, var(--surface));
  }
  :global(.wide) .list {
    background-color: var(--bg);
    background-image: var(--texture);
    background-size: var(--texture-size);
  }
  .split.detail-open .list {
    display: none;
  }
  .split.detail-open .detail {
    display: block;
  }
  :global(.wide) .split.detail-open .list {
    display: block;
  }
  .pad {
    padding: 14px 14px 28px;
  }
  .cards {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  :global([data-theme='bay']) .cards {
    gap: 0;
    border-bottom: 3px solid var(--line);
  }
  :global([data-theme='flap']) .cards {
    gap: 4px;
  }
  .search {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
    min-height: 44px;
    border-radius: var(--radius);
    border: 1.5px solid var(--line-strong);
    background: var(--surface);
    color: var(--text);
  }
  .search input {
    border: 0;
    background: transparent;
    min-height: 40px;
    padding: 0;
    outline: none;
  }
  .err {
    color: var(--fail);
    font-weight: 600;
  }
  .hint {
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    max-width: 360px;
    margin: 0 auto;
  }
</style>
