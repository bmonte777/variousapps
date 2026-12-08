<script lang="ts">
  import { app, openEntry, selected, toggle, visibleEntries, reload, go, toast } from '../lib/app.svelte';
  import { settings, set } from '../lib/settings.svelte';
  import { sortEntries, plural, type SortKey } from '../lib/format';
  import { kindOf } from '../lib/paths';
  import Icon from './Icon.svelte';
  import Item from './Item.svelte';

  const list = $derived(sortEntries(visibleEntries(), settings.sortKey, settings.sortDesc, settings.foldersFirst));
  const hiddenCount = $derived((app.search ? app.search.results : app.entries).length - list.length);

  function sortBy(k: SortKey) {
    if (settings.sortKey === k) set('sortDesc', !settings.sortDesc);
    else {
      set('sortKey', k);
      set('sortDesc', k === 'date' || k === 'size');
    }
  }
  function menu(e: (typeof list)[number], x: number, y: number) {
    if (!selected.has(e.path)) {
      selected.clear();
      selected.add(e.path);
      app.selecting = true;
    }
    app.dialog = { type: 'menu', entry: e, x, y };
  }
  function emptyMenu(ev: MouseEvent) {
    if ((ev.target as HTMLElement).closest('.row, .tile')) return;
    ev.preventDefault();
    app.dialog = { type: 'menu', entry: null, x: ev.clientX, y: ev.clientY };
  }
</script>

<div class="list" role="listbox" aria-multiselectable="true" aria-label="Files" tabindex="-1" oncontextmenu={emptyMenu}>
  {#if app.loading && !app.entries.length}
    {#each Array(7) as _}<div class="skeleton"></div>{/each}
  {:else if app.error}
    <div class="state">
      <Icon name="info" size={36} />
      <h2>Can’t open this folder</h2>
      <p>{app.error}</p>
      <button class="btn" onclick={() => void reload()}>Try again</button>
    </div>
  {:else if app.search?.busy && !list.length}
    <div class="state"><Icon name="search" size={36} /><h2>Searching…</h2><p>Looking through this folder and the ones inside it.</p></div>
  {:else if !list.length}
    <div class="state">
      <Icon name={app.search ? 'search' : 'folder'} size={36} />
      <h2>{app.search ? 'Nothing found' : 'This folder is empty'}</h2>
      <p>{app.search ? `No file or folder here has “${app.search.q}” in its name.` : hiddenCount > 0 ? `${plural(hiddenCount, 'hidden item')} here. Turn on “Show hidden files” in the menu to see ${hiddenCount === 1 ? 'it' : 'them'}.` : kindOf(app.path) === 'archive' ? 'There is nothing inside this archive.' : 'Paste something here, or make a new folder from the menu.'}</p>
    </div>
  {:else}
    {#if app.search}
      <div class="state" style="padding:14px 18px 6px;place-items:start;text-align:left"><p>{plural(list.length, 'result')} for “{app.search.q}”{app.search.truncated ? ' (showing the first ones)' : ''}</p></div>
    {/if}
    {#if settings.view === 'list'}
      <div class="cols">
        <button onclick={() => sortBy('name')}>Name {#if settings.sortKey === 'name'}<Icon name={settings.sortDesc ? 'down' : 'up'} size={12} />{/if}</button>
        <button onclick={() => sortBy('date')}>Modified {#if settings.sortKey === 'date'}<Icon name={settings.sortDesc ? 'down' : 'up'} size={12} />{/if}</button>
        <button onclick={() => sortBy('size')} style="justify-content:flex-end">Size {#if settings.sortKey === 'size'}<Icon name={settings.sortDesc ? 'down' : 'up'} size={12} />{/if}</button>
      </div>
      {#each list as e (e.path)}
        <Item entry={e} selecting={app.selecting} selected={selected.has(e.path)} onopen={() => void openEntry(e)} ontoggle={() => toggle(e.path)} onmenu={(x, y) => menu(e, x, y)} />
      {/each}
    {:else}
      <div class="tiles">
        {#each list as e (e.path)}
          <Item grid entry={e} selecting={app.selecting} selected={selected.has(e.path)} onopen={() => void openEntry(e)} ontoggle={() => toggle(e.path)} onmenu={(x, y) => menu(e, x, y)} />
        {/each}
      </div>
    {/if}
  {/if}
</div>
