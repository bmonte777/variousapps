<script lang="ts">
  import { engine } from '../lib/engine';
  import {
    app, closeDialog, selected, selectedEntries, clearSelection, selectAll, visibleEntries, copySelected, deleteSelected, renameEntry, shareSelected,
    compressSelected, paste, newFolder, reload, openEntry, openWith, extractHere, toggleBookmark, isBookmarked, showProperties, msg,
  } from '../lib/app.svelte';
  import { settings, set } from '../lib/settings.svelte';
  import { formatDate, formatSize, fileKind, isArchiveName, plural, type SortKey } from '../lib/format';
  import { kindOf } from '../lib/paths';
  import type { ArchiveFormat } from '../lib/types';
  import Icon from './Icon.svelte';
  import PCloudSheet from './PCloudSheet.svelte';
  import MegaSheet from './MegaSheet.svelte';

  const d = $derived(app.dialog);
  const narrow = $derived(typeof window !== 'undefined' && window.innerWidth < 700);

  // ---- input
  let text = $state('');
  let showText = $state(false);
  let problem = $state<string | null>(null);
  $effect(() => {
    if (d?.type === 'input') {
      text = d.value;
      showText = false;
      problem = null;
    }
  });
  function submitInput() {
    if (d?.type !== 'input') return;
    const bad = d.validate?.(text) ?? null;
    if (bad) return void (problem = bad);
    d.resolve(text);
  }
  function focusSelect(node: HTMLInputElement) {
    node.focus();
    const dot = node.value.lastIndexOf('.');
    node.setSelectionRange(0, dot > 0 ? dot : node.value.length);
  }

  // ---- compress
  let zname = $state('');
  let zfmt = $state<ArchiveFormat>('zip');
  let zpass = $state('');
  $effect(() => {
    if (d?.type === 'compress') {
      zname = d.suggested;
      zfmt = 'zip';
      zpass = '';
    }
  });

  // ---- properties
  let stats = $state<{ bytes: number; files: number; dirs: number } | null>(null);
  $effect(() => {
    stats = null;
    if (d?.type !== 'properties') return;
    const list = d.entries.length ? d.entries : [];
    const local = list.filter((e) => kindOf(e.path) === 'local');
    if (!local.length || list.every((e) => !e.isDir) && list.length === 1) return;
    let dead = false;
    void engine.size({ paths: local.map((e) => e.path) }).then((r) => !dead && (stats = r)).catch(() => {});
    return () => (dead = true);
  });

  // ---- menu
  const sel = $derived(selectedEntries());
  const one = $derived(sel.length === 1 ? sel[0] : null);
  function run(fn: () => unknown) {
    app.dialog = null;
    void fn();
  }
  let pos = $derived.by(() => {
    if (d?.type !== 'menu') return { left: 0, top: 0 };
    const w = 240;
    const h = 420;
    const left = Math.max(8, Math.min(d.x - (d.entry ? 0 : w), window.innerWidth - w - 8));
    const top = Math.max(8, Math.min(d.y, window.innerHeight - h - 8));
    return { left, top };
  });
  const sortKeys: [SortKey, string][] = [['name', 'Name'], ['date', 'Modified'], ['size', 'Size'], ['type', 'Type']];
</script>

{#if d}
  {#key d}
    {#if d.type === 'menu'}
      {#if narrow}
        <div class="scrim" role="presentation" onclick={(e) => e.target === e.currentTarget && closeDialog()}>
          <div class="sheet" role="menu" aria-label="Actions">
            {@render menuItems()}
          </div>
        </div>
      {:else}
        <button class="scrim" style="background:transparent;align-items:stretch" aria-label="Close menu" onclick={closeDialog} oncontextmenu={(e) => (e.preventDefault(), closeDialog())}></button>
        <div class="pop" role="menu" style="left:{pos.left}px;top:{pos.top}px">
          {@render menuItems()}
        </div>
      {/if}
    {:else}
      <div class="scrim" role="presentation" onclick={(e) => e.target === e.currentTarget && closeDialog()}>
        {#if d.type === 'input'}
          <form class="sheet" aria-label={d.title} onsubmit={(e) => (e.preventDefault(), submitInput())}>
            <h2>{d.title}</h2>
            <div class="field">
              <label for="dlg-in">{d.label}</label>
              <input id="dlg-in" class="input" type={d.secret && !showText ? 'password' : 'text'} bind:value={text} oninput={() => (problem = null)} use:focusSelect autocomplete="off" autocapitalize="off" spellcheck="false" />
              {#if problem}<span class="err" role="alert">{problem}</span>{/if}
              {#if d.secret}<button type="button" class="btn quiet" style="align-self:flex-start;min-height:36px;padding:0 8px" onclick={() => (showText = !showText)}><Icon name={showText ? 'eye-off' : 'eye'} size={18} /> {showText ? 'Hide' : 'Show'}</button>{/if}
            </div>
            <div class="row-btns"><button type="button" class="btn" onclick={closeDialog}>Cancel</button><button class="btn primary" type="submit">{d.confirm}</button></div>
          </form>
        {:else if d.type === 'confirm'}
          <div class="sheet" role="alertdialog" aria-modal="true" aria-label={d.title}>
            <h2>{d.title}</h2>
            <p>{d.body}</p>
            <div class="row-btns"><button class="btn" onclick={closeDialog}>Cancel</button><button class="btn {d.danger ? 'danger' : 'primary'}" onclick={() => d.resolve(true)}>{d.confirm}</button></div>
          </div>
        {:else if d.type === 'conflict'}
          <div class="sheet" role="alertdialog" aria-modal="true" aria-label="Names already used">
            <h2>{d.names.length === 1 ? 'That name is already used' : `${d.names.length} names are already used`}</h2>
            <p>{d.names.slice(0, 3).map((n) => `“${n}”`).join(', ')}{d.names.length > 3 ? ` and ${d.names.length - 3} more` : ''} already {d.names.length === 1 ? 'exists' : 'exist'} in this folder.</p>
            <div class="menu-list">
              <button class="nav" onclick={() => d.resolve('keep')}><Icon name="copy" /><span class="grow"><span class="label" style="display:block">Keep both</span><span class="sub">The new one gets a number: name (2)</span></span></button>
              <button class="nav" onclick={() => d.resolve('replace')}><Icon name="restore" /><span class="grow"><span class="label" style="display:block">Replace</span><span class="sub">The ones already here are overwritten</span></span></button>
              <button class="nav" onclick={() => d.resolve('skip')}><Icon name="close" /><span class="grow"><span class="label" style="display:block">Skip</span><span class="sub">Leave those out and do the rest</span></span></button>
            </div>
            <div class="row-btns"><button class="btn" onclick={closeDialog}>Cancel</button></div>
          </div>
        {:else if d.type === 'compress'}
          <form class="sheet" aria-label="Compress" onsubmit={(e) => (e.preventDefault(), zname.trim() && d.resolve({ name: zname, format: zfmt, password: zpass }))}>
            <h2>Compress {plural(d.count, 'item')}</h2>
            <div class="field"><label for="zn">Archive name</label><input id="zn" class="input" bind:value={zname} autocomplete="off" spellcheck="false" /></div>
            <div class="field">
              <span style="font-size:13px;color:var(--muted);font-weight:600">Format</span>
              <div class="seg" role="radiogroup" aria-label="Format">
                {#each [['zip', 'ZIP'], ['7z', '7z'], ['tar.gz', 'TAR.GZ']] as [v, l]}
                  <button type="button" role="radio" aria-checked={zfmt === v} class:on={zfmt === v} onclick={() => (zfmt = v as ArchiveFormat)}>{l}</button>
                {/each}
              </div>
            </div>
            {#if zfmt === 'zip'}
              <div class="field"><label for="zp">Password (optional)</label><input id="zp" class="input" type="password" bind:value={zpass} autocomplete="new-password" /></div>
            {/if}
            <div class="row-btns"><button type="button" class="btn" onclick={closeDialog}>Cancel</button><button class="btn primary" type="submit" disabled={!zname.trim()}>Compress</button></div>
          </form>
        {:else if d.type === 'properties'}
          <div class="sheet" role="dialog" aria-modal="true" aria-label="Details">
            {#if d.entries.length === 1}
              {@const e = d.entries[0]}
              <h2 style="word-break:break-word">{e.name}</h2>
              <dl class="kv">
                <dt>Type</dt><dd>{e.isDir ? 'Folder' : fileKind(e.name, false)}</dd>
                <dt>Size</dt><dd class="num">{e.isDir ? (stats ? `${formatSize(stats.bytes)} · ${plural(stats.files, 'file')}, ${plural(stats.dirs, 'folder')}` : kindOf(e.path) === 'local' ? 'Counting…' : '—') : `${formatSize(e.size)} (${e.size.toLocaleString('en-GB')} bytes)`}</dd>
                <dt>Modified</dt><dd class="num">{formatDate(e.mtime) || '—'}</dd>
                <dt>Location</dt><dd>{e.path}</dd>
              </dl>
            {:else if d.entries.length > 1}
              <h2>{plural(d.entries.length, 'item')}</h2>
              <dl class="kv">
                <dt>Size</dt><dd class="num">{stats ? `${formatSize(stats.bytes)} · ${plural(stats.files, 'file')}, ${plural(stats.dirs, 'folder')}` : 'Counting…'}</dd>
                <dt>In</dt><dd>{app.path}</dd>
              </dl>
            {:else}
              <h2>This folder</h2>
              <dl class="kv"><dt>Location</dt><dd>{app.path}</dd><dt>Items</dt><dd class="num">{app.entries.length}</dd></dl>
            {/if}
            <div class="row-btns"><button class="btn primary" onclick={closeDialog}>Done</button></div>
          </div>
        {:else if d.type === 'sort'}
          <div class="sheet" role="dialog" aria-modal="true" aria-label="Sort">
            <h2>Sort by</h2>
            <div class="seg" role="radiogroup" aria-label="Sort by">
              {#each sortKeys as [k, l]}<button role="radio" aria-checked={settings.sortKey === k} class:on={settings.sortKey === k} onclick={() => set('sortKey', k)}>{l}</button>{/each}
            </div>
            <div class="seg" role="radiogroup" aria-label="Order">
              <button role="radio" aria-checked={!settings.sortDesc} class:on={!settings.sortDesc} onclick={() => set('sortDesc', false)}><Icon name="up" size={16} /> Ascending</button>
              <button role="radio" aria-checked={settings.sortDesc} class:on={settings.sortDesc} onclick={() => set('sortDesc', true)}><Icon name="down" size={16} /> Descending</button>
            </div>
            <button class="setrow panel" style="width:100%" onclick={() => set('foldersFirst', !settings.foldersFirst)} role="switch" aria-checked={settings.foldersFirst}>
              <span class="grow">Folders first</span><span class="sw" class:on={settings.foldersFirst}></span>
            </button>
            <div class="row-btns"><button class="btn primary" onclick={closeDialog}>Done</button></div>
          </div>
        {:else if d.type === 'pcloud'}
          <PCloudSheet />
        {:else if d.type === 'mega'}
          <MegaSheet />
        {/if}
      </div>
    {/if}
  {/key}
{/if}

{#snippet menuItems()}
  {#if d?.type === 'menu' && d.entry}
    {@const e = d.entry}
    {@const k = kindOf(e.path)}
    <div class="menu-list">
      <button class="nav" role="menuitem" onclick={() => run(() => openEntry(e))}><Icon name={e.isDir ? 'folder' : 'external'} /><span class="grow label">{e.isDir ? 'Open' : isArchiveName(e.name) && k === 'local' ? 'Browse inside' : 'Open'}</span></button>
      {#if !e.isDir}<button class="nav" role="menuitem" onclick={() => run(() => openWith(e))}><Icon name="external" /><span class="grow label">Open with…</span></button>{/if}
      <hr />
      <button class="nav" role="menuitem" onclick={() => run(() => copySelected(false))}><Icon name="copy" /><span class="grow label">Copy</span></button>
      {#if k !== 'archive'}<button class="nav" role="menuitem" onclick={() => run(() => copySelected(true))}><Icon name="cut" /><span class="grow label">Cut</span></button>{/if}
      {#if k !== 'archive' && sel.length === 1}<button class="nav" role="menuitem" onclick={() => run(() => renameEntry(e))}><Icon name="edit" /><span class="grow label">Rename</span></button>{/if}
      {#if k === 'local' && !e.isDir && isArchiveName(e.name)}<button class="nav" role="menuitem" onclick={() => run(() => extractHere(e))}><Icon name="download" /><span class="grow label">Extract here</span></button>{/if}
      {#if k === 'local'}<button class="nav" role="menuitem" onclick={() => run(compressSelected)}><Icon name="archive-add" /><span class="grow label">Compress…</span></button>{/if}
      {#if k === 'local'}<button class="nav" role="menuitem" onclick={() => run(shareSelected)}><Icon name="share" /><span class="grow label">Share</span></button>{/if}
      {#if e.isDir && k !== 'archive'}<button class="nav" role="menuitem" onclick={() => run(() => toggleBookmark(e.path))}><Icon name="bookmark" /><span class="grow label">{isBookmarked(e.path) ? 'Remove bookmark' : 'Bookmark this folder'}</span></button>{/if}
      <button class="nav" role="menuitem" onclick={() => run(showProperties)}><Icon name="info" /><span class="grow label">Details</span></button>
      {#if k !== 'archive'}<hr /><button class="nav" role="menuitem" style="color:var(--danger)" onclick={() => run(deleteSelected)}><Icon name="trash" /><span class="grow label">Delete</span></button>{/if}
    </div>
  {:else if d?.type === 'menu'}
    {@const k = kindOf(app.path)}
    <div class="menu-list">
      {#if app.clipboard && k !== 'archive'}<button class="nav" role="menuitem" onclick={() => run(paste)}><Icon name="paste" /><span class="grow label">Paste here</span></button><hr />{/if}
      {#if k !== 'archive'}<button class="nav" role="menuitem" onclick={() => run(newFolder)}><Icon name="folder-plus" /><span class="grow label">New folder</span></button>{/if}
      <button class="nav" role="menuitem" onclick={() => run(() => selectAll(visibleEntries()))}><Icon name="select-all" /><span class="grow label">Select all</span></button>
      <button class="nav only-narrow" role="menuitem" onclick={() => run(() => set('view', settings.view === 'list' ? 'grid' : 'list'))}><Icon name={settings.view === 'list' ? 'grid' : 'list'} /><span class="grow label">{settings.view === 'list' ? 'Show as grid' : 'Show as list'}</span></button>
      <button class="nav" role="menuitem" onclick={() => (app.dialog = { type: 'sort' })}><Icon name="sort" /><span class="grow label">Sort…</span></button>
      <button class="nav" role="menuitem" onclick={() => run(() => set('showHidden', !settings.showHidden))}><Icon name={settings.showHidden ? 'eye-off' : 'eye'} /><span class="grow label">{settings.showHidden ? 'Hide hidden files' : 'Show hidden files'}</span></button>
      <button class="nav" role="menuitem" onclick={() => run(reload)}><Icon name="refresh" /><span class="grow label">Refresh</span></button>
      {#if k !== 'archive'}<button class="nav" role="menuitem" onclick={() => run(() => toggleBookmark())}><Icon name="bookmark" /><span class="grow label">{isBookmarked(app.path) ? 'Remove bookmark' : 'Bookmark this folder'}</span></button>{/if}
      <hr />
      <button class="nav" role="menuitem" onclick={() => run(() => ((app.settingsOpen = true), undefined))}><Icon name="sliders" /><span class="grow label">Settings</span></button>
    </div>
  {/if}
{/snippet}
