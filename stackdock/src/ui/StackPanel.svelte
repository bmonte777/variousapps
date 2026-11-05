<script lang="ts">
  import { Menu, MenuItem, PredefinedMenuItem } from '@tauri-apps/api/menu';
  import { bridge, inTauri } from '../lib/bridge.ts';
  import { store } from '../lib/settings.svelte.ts';
  import {
    baseName, displayName, formatDate, formatSize, loadStack, sortEntries,
  } from '../lib/stackdata.ts';
  import type { Entry, SortKey, Stack } from '../lib/types.ts';
  import FileIcon from './FileIcon.svelte';
  import Glyph from './Glyph.svelte';
  import StackIcon from './StackIcon.svelte';
  import ThemeToggle from './ThemeToggle.svelte';

  let {
    stack,
    open,
    onready,
    onclose,
  }: { stack: Stack; open: boolean; onready: () => void; onclose: () => void } = $props();

  const CELL = 100;
  const GAP = 6;

  let entries = $state<Entry[]>([]);
  let loading = $state(true);
  let nav = $state<string[]>([]); // folders entered inside the stack
  let filter = $state('');
  let message = $state('');

  const live = $derived(store.s.stacks.find((s) => s.id === stack.id) ?? stack);
  const inFolder = $derived(nav.length > 0);
  const title = $derived(inFolder ? baseName(nav[nav.length - 1]) : live.name);

  const shown = $derived.by(() => {
    const q = filter.trim().toLowerCase();
    return q ? entries.filter((e) => displayName(e).toLowerCase().includes(q)) : entries;
  });

  const cols = $derived(live.view === 'list' ? 1 : Math.min(6, Math.max(3, Math.ceil(Math.sqrt(shown.length)))));
  const gridWidth = $derived(live.view === 'list' ? 420 : cols * CELL + (cols - 1) * GAP);

  async function load() {
    loading = true;
    try {
      if (inFolder) {
        const list = await bridge.listDir(nav[nav.length - 1], live.showHidden);
        entries = sortEntries(list, live);
      } else {
        entries = await loadStack($state.snapshot(live) as Stack, bridge);
      }
      message = '';
    } catch (e) {
      entries = [];
      message = String(e);
    }
    loading = false;
    onready();
  }

  $effect(() => {
    // reload when the folder, the source list, or the sort changes
    void nav.length;
    void JSON.stringify($state.snapshot(live.sources));
    void [live.sort, live.descending, live.foldersFirst, live.showHidden];
    void load();
  });

  function openEntry(e: Entry) {
    if (e.isDir) {
      nav = [...nav, e.path];
      filter = '';
      return;
    }
    void bridge.openPath(e.path);
    onclose();
  }

  function back() {
    nav = nav.slice(0, -1);
    filter = '';
  }

  function openFolderInExplorer() {
    const target = inFolder ? nav[nav.length - 1] : (live.sources.find((s) => s.kind === 'contents') ?? live.sources[0])?.path;
    if (target) {
      void bridge.openPath(target);
      onclose();
    }
  }

  function setView(view: 'grid' | 'list') {
    const st = store.s.stacks.find((s) => s.id === stack.id);
    if (!st) return;
    st.view = view;
    store.saveNow();
  }

  async function menu(specs: { text?: string; action?: () => void; sep?: boolean }[]) {
    if (!inTauri) return;
    const items = await Promise.all(
      specs.map((s) =>
        s.sep ? PredefinedMenuItem.new({ item: 'Separator' }) : MenuItem.new({ text: s.text ?? '', action: s.action }),
      ),
    );
    await (await Menu.new({ items })).popup();
  }

  function entryMenu(ev: MouseEvent, e: Entry) {
    ev.preventDefault();
    const pinned = !inFolder && live.sources.find((s) => s.kind === 'item' && s.path.toLowerCase() === e.path.toLowerCase());
    void menu([
      { text: e.isDir ? 'Open in File Explorer' : 'Open', action: () => { void bridge.openPath(e.path); onclose(); } },
      { text: 'Show in File Explorer', action: () => { void bridge.revealPath(e.path); onclose(); } },
      { text: 'Copy path', action: () => void navigator.clipboard?.writeText(e.path) },
      ...(pinned
        ? [
            { sep: true },
            {
              text: 'Remove from this stack',
              action: () => {
                const st = store.s.stacks.find((s) => s.id === stack.id);
                if (!st) return;
                st.sources = st.sources.filter((s) => s.id !== pinned.id);
                store.saveNow();
              },
            },
          ]
        : []),
    ]);
  }

  function sortMenu() {
    const st = store.s.stacks.find((s) => s.id === stack.id);
    if (!st) return;
    const mark = (k: SortKey) => (st.sort === k ? (st.descending ? '↓  ' : '↑  ') : '      ');
    const set = (k: SortKey) => () => {
      if (st.sort === k) st.descending = !st.descending;
      else {
        st.sort = k;
        st.descending = k === 'modified';
      }
      store.saveNow();
    };
    void menu([
      { text: `${mark('name')}Name`, action: set('name') },
      { text: `${mark('modified')}Date modified`, action: set('modified') },
      { text: `${mark('kind')}Kind`, action: set('kind') },
      { text: `${mark('size')}Size`, action: set('size') },
    ]);
  }
</script>

<section class="stack" style:width="{gridWidth + 32}px">
  <header>
    {#if inFolder}
      <button class="icon-btn" title="Back" onclick={back}><Glyph name="back" size={18} /></button>
    {:else}
      <span class="mini"><StackIcon stack={live} size={30} preview={entries.slice(0, 3)} /></span>
    {/if}
    <h2 title={title}>{title}</h2>
    <span class="grow"></span>
    <button class="icon-btn" class:on={live.view === 'grid'} title="Grid" onclick={() => setView('grid')}><Glyph name="grid" size={17} /></button>
    <button class="icon-btn" class:on={live.view === 'list'} title="List" onclick={() => setView('list')}><Glyph name="list" size={17} /></button>
    <button class="icon-btn" title="Sort" onclick={sortMenu}><Glyph name="down" size={17} /></button>
    <button class="icon-btn" title="Open in File Explorer" onclick={openFolderInExplorer}><Glyph name="external" size={17} /></button>
    <ThemeToggle compact />
    <button class="icon-btn" title="Edit this stack" onclick={() => bridge.openSettings(stack.id)}><Glyph name="gear" size={17} /></button>
  </header>

  {#if entries.length > 8 || filter}
    <label class="search">
      <Glyph name="search" size={15} />
      <input placeholder="Filter…" bind:value={filter} spellcheck="false" />
    </label>
  {/if}

  <div class="body" class:list={live.view === 'list'} style:--cols={cols} style:--cell="{CELL}px">
    {#if loading && entries.length === 0}
      <p class="note">Loading…</p>
    {:else if message}
      <p class="note">{message}</p>
    {:else if shown.length === 0}
      <p class="note">
        {entries.length === 0 ? (live.sources.length === 0 ? 'This stack is empty. Add folders to it in Settings.' : 'Nothing here yet.') : 'No matches.'}
      </p>
    {:else if live.view === 'list'}
      {#each shown as e (e.path)}
        <button class="row" onclick={() => openEntry(e)} oncontextmenu={(ev) => entryMenu(ev, e)}>
          <FileIcon entry={e} size={28} thumb={false} />
          <span class="name">{displayName(e)}</span>
          <span class="meta">{e.isDir ? '' : formatSize(e.size)}</span>
          <span class="meta date">{formatDate(e.modified)}</span>
        </button>
      {/each}
    {:else}
      {#each shown as e (e.path)}
        <button class="cell" onclick={() => openEntry(e)} oncontextmenu={(ev) => entryMenu(ev, e)} title={e.path}>
          <FileIcon entry={e} size={64} />
          <span class="label">{displayName(e)}</span>
        </button>
      {/each}
    {/if}
  </div>

  <footer>
    {shown.length}
    {shown.length === 1 ? 'item' : 'items'}{inFolder ? ` · ${nav.length} folder${nav.length === 1 ? '' : 's'} deep` : ''}
  </footer>
</section>

<style>
  .stack {
    display: flex;
    flex-direction: column;
    max-height: 560px;
    padding: 0 16px 8px;
    min-width: 360px;
  }
  header {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 12px 0 8px;
  }
  .mini {
    margin-right: 8px;
  }
  h2 {
    margin: 0 0 0 4px;
    font-size: 15px;
    font-weight: 700;
    max-width: 150px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .grow {
    flex: 1;
  }
  .search {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 32px;
    padding: 0 10px;
    margin-bottom: 8px;
    border-radius: 10px;
    background: var(--field);
    color: var(--muted);
  }
  .search input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--text);
    font: inherit;
    user-select: text;
  }
  .body {
    display: grid;
    grid-template-columns: repeat(var(--cols), var(--cell));
    gap: 6px;
    overflow-y: auto;
    padding: 2px 0 6px;
    margin: 0 -6px;
    padding-inline: 6px;
    min-height: 90px;
  }
  .body.list {
    grid-template-columns: 1fr;
    gap: 1px;
  }
  .cell {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    width: var(--cell);
    padding: 10px 4px 8px;
    border: 0;
    border-radius: 12px;
    background: none;
    cursor: pointer;
  }
  .cell:hover {
    background: var(--hover);
  }
  .cell:active {
    background: var(--press);
  }
  .label {
    width: 100%;
    font-size: 12px;
    line-height: 1.25;
    text-align: center;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 5px 8px;
    border: 0;
    border-radius: 9px;
    background: none;
    text-align: left;
    cursor: pointer;
  }
  .row:hover {
    background: var(--hover);
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    flex: none;
    width: 62px;
    text-align: right;
    font-size: 12px;
    color: var(--muted);
  }
  .meta.date {
    width: 92px;
  }
  .note {
    grid-column: 1 / -1;
    margin: 18px 6px;
    color: var(--muted);
    text-align: center;
    line-height: 1.5;
  }
  footer {
    padding-top: 6px;
    border-top: 1px solid var(--line);
    font-size: 11.5px;
    color: var(--faint);
    text-align: center;
  }
</style>
