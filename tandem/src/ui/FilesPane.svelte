<script lang="ts" module>
  // Cut / copy between folders of the same device.
  let clip = $state<{ serial: string; paths: string[]; mode: 'copy' | 'cut' } | null>(null);
</script>

<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { api, fileUrl, pickFiles, pickFolder, type Entry, type Place } from '../lib/api';
  import { KIND_ICON, bytes, kindOf, previewable, when } from '../lib/format';
  import { app, folderFor, loadOrder, saveOrder, settings, toast, type SortKey, type Tab } from '../lib/state.svelte';
  import Icon from './Icon.svelte';
  import Thumb from './Thumb.svelte';
  import ContextMenu, { type MenuItem } from './ContextMenu.svelte';
  import Dialog from './Dialog.svelte';
  import Preview from './Preview.svelte';

  let { tab, online, wide }: { tab: Tab; online: boolean; wide: boolean } = $props();

  let entries = $state<Entry[]>([]);
  let loading = $state(false);
  let error = $state('');
  let places = $state<Place[]>([]);
  let selected = $state<Set<string>>(new Set());
  let anchor = $state<string | null>(null);
  let filter = $state('');
  let renaming = $state<string | null>(null);
  let renameDraft = $state('');
  let menu = $state<{ x: number; y: number; items: MenuItem[] } | null>(null);
  let dialog = $state<null | { kind: 'newFolder' | 'delete'; value?: string; paths?: string[] }>(null);
  let previewEntry = $state<Entry | null>(null);
  let placesOpen = $state(false);
  let order = $state<string[]>([]);
  let history = $state<string[]>([]);
  let listEl = $state<HTMLDivElement | null>(null);

  const f = settings.files;
  const dir = $derived(tab.dir);

  // ---------------------------------------------------------------- loading
  let loadSeq = 0;
  async function load(path = tab.dir, keepSelection = false) {
    if (!online) return;
    const seq = ++loadSeq;
    loading = true;
    error = '';
    try {
      const list = await api.listDir(tab.serial, path);
      if (seq !== loadSeq) return;
      entries = list;
      order = loadOrder(tab.serial, path);
      if (!keepSelection) {
        selected = new Set();
        anchor = null;
      }
    } catch (e) {
      if (seq !== loadSeq) return;
      error = String(e);
      entries = [];
    } finally {
      if (seq === loadSeq) loading = false;
    }
  }

  function go(path: string, remember = true) {
    if (remember && path !== tab.dir) history.push(tab.dir);
    tab.dir = path;
    filter = '';
    placesOpen = false;
    load(path);
  }

  function back() {
    const prev = history.pop();
    if (prev) go(prev, false);
  }

  function up() {
    if (tab.dir === '/') return;
    const parent = tab.dir.replace(/\/[^/]+\/?$/, '') || '/';
    go(parent);
  }

  onMount(() => {
    load();
    api.places(tab.serial).then((p) => (places = p)).catch(() => {});
  });

  // Reload when the device comes back.
  let wasOnline = online;
  $effect(() => {
    if (online && !wasOnline) {
      load();
      api.places(tab.serial).then((p) => (places = p)).catch(() => {});
    }
    wasOnline = online;
  });

  // Refresh after a copy to this folder finishes.
  const seenDone = new Set<number>();
  $effect(() => {
    for (const t of app.transfers) {
      if (t.serial === tab.serial && t.kind === 'upload' && t.state === 'done' && t.remoteDir === tab.dir && !seenDone.has(t.id)) {
        seenDone.add(t.id);
        load(tab.dir, true);
      }
    }
  });

  // ---------------------------------------------------------------- sorting and arranging
  const sortLabels: Record<SortKey, string> = { name: 'Name', date: 'Date', size: 'Size', type: 'Type', custom: 'My arrangement' };

  const visible = $derived.by(() => {
    let list = entries.filter((e) => f.showHidden || !e.name.startsWith('.'));
    if (filter.trim()) {
      const q = filter.trim().toLowerCase();
      list = list.filter((e) => e.name.toLowerCase().includes(q));
    }
    const coll = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    const ext = (n: string) => (n.includes('.') ? n.split('.').pop()!.toLowerCase() : '');
    let cmp: (a: Entry, b: Entry) => number;
    if (f.sort === 'custom') {
      const pos = new Map(order.map((n, i) => [n, i]));
      cmp = (a, b) => {
        const pa = pos.get(a.name);
        const pb = pos.get(b.name);
        if (pa !== undefined && pb !== undefined) return pa - pb;
        if (pa !== undefined) return -1;
        if (pb !== undefined) return 1;
        return coll.compare(a.name, b.name);
      };
    } else {
      const base: Record<string, (a: Entry, b: Entry) => number> = {
        name: (a, b) => coll.compare(a.name, b.name),
        date: (a, b) => a.mtime - b.mtime || coll.compare(a.name, b.name),
        size: (a, b) => a.size - b.size || coll.compare(a.name, b.name),
        type: (a, b) => coll.compare(ext(a.name), ext(b.name)) || coll.compare(a.name, b.name),
      };
      const c = base[f.sort];
      cmp = f.desc ? (a, b) => -c(a, b) : c;
    }
    const sorted = [...list].sort(cmp);
    if (f.foldersFirst && f.sort !== 'custom') {
      return [...sorted.filter((e) => e.isDir), ...sorted.filter((e) => !e.isDir)];
    }
    return sorted;
  });

  function setSort(k: SortKey) {
    if (f.sort === k && k !== 'custom') f.desc = !f.desc;
    else {
      f.sort = k;
      f.desc = k === 'date' || k === 'size';
    }
    if (k === 'custom' && !order.length) {
      order = visible.map((e) => e.name);
    }
  }

  /** Save the current visible order as "My arrangement" after a reorder. */
  function commitOrder(names: string[]) {
    order = names;
    saveOrder(tab.serial, tab.dir, names);
  }

  // ---------------------------------------------------------------- selection
  const selectedEntries = $derived(visible.filter((e) => selected.has(e.path)));

  function click(e: MouseEvent, item: Entry) {
    const s = new Set(e.ctrlKey ? selected : []);
    if (e.shiftKey && anchor) {
      const a = visible.findIndex((x) => x.path === anchor);
      const b = visible.findIndex((x) => x.path === item.path);
      if (a >= 0 && b >= 0) for (let i = Math.min(a, b); i <= Math.max(a, b); i++) s.add(visible[i].path);
    } else if (e.ctrlKey && selected.has(item.path)) {
      s.delete(item.path);
    } else {
      s.add(item.path);
      anchor = item.path;
    }
    selected = s;
  }

  function open(item: Entry) {
    if (item.isDir) go(item.path);
    else if (previewable(item.name) || (kindOf(item.name, false) === 'video' && item.size < 300_000_000)) previewEntry = item;
    else openOnPc(item);
  }

  async function openOnPc(item: Entry) {
    toast(`Opening ${item.name}…`);
    try {
      await api.openRemote(tab.serial, item);
    } catch (e) {
      toast(String(e), 'error');
    }
  }

  // ---------------------------------------------------------------- actions
  async function copyToPc(items: Entry[], choose = false) {
    if (!items.length) return;
    let target = folderFor('downloads');
    if (choose) {
      const picked = await pickFolder(target);
      if (!picked) return;
      target = picked;
    }
    await api.download(tab.serial, items.map((i) => i.path), target);
  }

  async function copyToDevice() {
    const files = await pickFiles();
    if (files.length) await api.upload(tab.serial, files, tab.dir);
  }

  async function newFolder(name: string) {
    name = name.trim();
    if (!name) return;
    if (/[\\/]/.test(name)) return toast('Folder names can\'t contain / or \\.', 'error');
    try {
      await api.makeDir(tab.serial, join(tab.dir, name));
      await load(tab.dir, true);
      selected = new Set([join(tab.dir, name)]);
    } catch (e) {
      toast(String(e), 'error');
    }
  }

  async function startRename(item: Entry) {
    renaming = item.path;
    renameDraft = item.name;
    await tick();
    const input = listEl?.querySelector<HTMLInputElement>('input.rename');
    if (input) {
      input.focus();
      const dot = item.isDir ? -1 : item.name.lastIndexOf('.');
      input.setSelectionRange(0, dot > 0 ? dot : item.name.length);
    }
  }

  async function commitRename(item: Entry) {
    const name = renameDraft.trim();
    renaming = null;
    if (!name || name === item.name) return;
    if (/[\\/]/.test(name)) return toast('Names can\'t contain / or \\.', 'error');
    try {
      await api.rename(tab.serial, item.path, join(tab.dir, name));
      if (f.sort === 'custom') commitOrder(order.map((n) => (n === item.name ? name : n)));
      await load(tab.dir, true);
      selected = new Set([join(tab.dir, name)]);
    } catch (e) {
      toast(String(e), 'error');
    }
  }

  async function remove(paths: string[]) {
    try {
      await api.remove(tab.serial, paths);
      toast(paths.length === 1 ? 'Deleted from the device' : `Deleted ${paths.length} items from the device`, 'ok');
    } catch (e) {
      toast(String(e), 'error');
    }
    await load(tab.dir);
  }

  async function moveInto(paths: string[], dest: string, copy: boolean) {
    const filtered = paths.filter((p) => p !== dest && !dest.startsWith(p + '/'));
    if (!filtered.length) return;
    try {
      const n = copy ? await api.copy(tab.serial, filtered, dest) : await api.move(tab.serial, filtered, dest);
      if (n) toast(`${copy ? 'Copied' : 'Moved'} ${n === 1 ? 'one item' : n + ' items'} to ${dest.split('/').pop() || dest}`, 'ok');
    } catch (e) {
      toast(String(e), 'error');
    }
    await load(tab.dir);
  }

  async function pasteHere() {
    if (!clip || clip.serial !== tab.serial) return;
    const { paths, mode } = clip;
    if (mode === 'cut') clip = null;
    await moveInto(paths, tab.dir, mode === 'copy');
  }

  function join(d: string, n: string) {
    return d === '/' ? '/' + n : `${d}/${n}`;
  }

  // ---------------------------------------------------------------- menus
  function itemMenu(e: MouseEvent, item: Entry) {
    e.preventDefault();
    if (!selected.has(item.path)) {
      selected = new Set([item.path]);
      anchor = item.path;
    }
    const items = selectedEntries.length ? selectedEntries : [item];
    const one = items.length === 1 ? items[0] : null;
    menu = {
      x: e.clientX,
      y: e.clientY,
      items: [
        ...(one ? [{ label: one.isDir ? 'Open' : previewable(one.name) ? 'Preview' : 'Open on this PC', icon: one.isDir ? 'folder' : 'open', run: () => open(one) }] : []),
        ...(one && !one.isDir && previewable(one.name) ? [{ label: 'Open on this PC', icon: 'open', run: () => openOnPc(one) }] : []),
        { label: `Copy to PC (${shortFolder(folderFor('downloads'))})`, icon: 'download', run: () => copyToPc(items) },
        { label: 'Copy to PC…', icon: 'download', run: () => copyToPc(items, true) },
        { sep: true },
        { label: 'Cut', icon: 'cut', hint: 'Ctrl+X', run: () => (clip = { serial: tab.serial, paths: items.map((i) => i.path), mode: 'cut' }) },
        { label: 'Copy', icon: 'copy', hint: 'Ctrl+C', run: () => (clip = { serial: tab.serial, paths: items.map((i) => i.path), mode: 'copy' }) },
        ...(one ? [{ label: 'Rename', icon: 'pencil', hint: 'F2', run: () => startRename(one) }] : []),
        { sep: true },
        { label: items.length === 1 ? 'Delete' : `Delete ${items.length} items`, icon: 'trash', hint: 'Del', danger: true, run: () => (dialog = { kind: 'delete', paths: items.map((i) => i.path) }) },
      ],
    };
  }

  function backgroundMenu(e: MouseEvent) {
    if ((e.target as HTMLElement).closest('[data-item]')) return;
    e.preventDefault();
    selected = new Set();
    menu = {
      x: e.clientX,
      y: e.clientY,
      items: [
        { label: 'New folder', icon: 'newFolder', run: () => (dialog = { kind: 'newFolder', value: '' }) },
        { label: 'Copy files from PC…', icon: 'upload', run: copyToDevice },
        ...(clip && clip.serial === tab.serial ? [{ label: `Paste ${clip.paths.length === 1 ? 'one item' : clip.paths.length + ' items'}`, icon: 'paste', hint: 'Ctrl+V', run: pasteHere }] : []),
        { sep: true },
        { label: 'Refresh', icon: 'refresh', hint: 'F5', run: () => load(tab.dir, true) },
      ],
    };
  }

  function shortFolder(p: string) {
    const parts = p.split(/[\\/]/).filter(Boolean);
    return parts.slice(-2).join('\\');
  }

  // ---------------------------------------------------------------- keyboard
  function onKey(e: KeyboardEvent) {
    if (renaming || dialog || (e.target as HTMLElement).tagName === 'INPUT') return;
    const one = selectedEntries.length === 1 ? selectedEntries[0] : null;
    if (e.key === 'Delete' && selectedEntries.length) dialog = { kind: 'delete', paths: selectedEntries.map((x) => x.path) };
    else if (e.key === 'F2' && one) startRename(one);
    else if (e.key === 'Enter' && one) open(one);
    else if (e.key === 'Backspace') up();
    else if (e.key === 'F5') load(tab.dir, true);
    else if (e.key === ' ' && one && !one.isDir) previewEntry = one;
    else if (e.ctrlKey && e.key.toLowerCase() === 'a') selected = new Set(visible.map((x) => x.path));
    else if (e.ctrlKey && e.key.toLowerCase() === 'c' && selectedEntries.length) clip = { serial: tab.serial, paths: selectedEntries.map((x) => x.path), mode: 'copy' };
    else if (e.ctrlKey && e.key.toLowerCase() === 'x' && selectedEntries.length) clip = { serial: tab.serial, paths: selectedEntries.map((x) => x.path), mode: 'cut' };
    else if (e.ctrlKey && e.key.toLowerCase() === 'v') pasteHere();
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp') moveFocus(e);
    else return;
    e.preventDefault();
  }

  function moveFocus(e: KeyboardEvent) {
    if (!visible.length) return;
    const cur = anchor ? visible.findIndex((x) => x.path === anchor) : -1;
    let cols = 1;
    if (f.view === 'grid' && listEl) {
      const first = listEl.querySelector<HTMLElement>('[data-item]');
      if (first) cols = Math.max(1, Math.floor(listEl.clientWidth / (first.offsetWidth + 6)));
    }
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? cols : -cols;
    const next = Math.min(visible.length - 1, Math.max(0, cur + step));
    anchor = visible[next].path;
    selected = new Set([anchor]);
    listEl?.querySelector(`[data-path="${CSS.escape(anchor)}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  // ---------------------------------------------------------------- dragging items (move into folders, rearrange)
  let drag = $state<null | { names: string[]; paths: string[]; x: number; y: number; over: string | null; mode: 'into' | 'before' | 'after' | null; copy: boolean }>(null);
  let pressed: { x: number; y: number; item: Entry } | null = null;

  function itemPointerDown(e: PointerEvent, item: Entry) {
    if (e.button !== 0 || renaming === item.path) return;
    pressed = { x: e.clientX, y: e.clientY, item };
    window.addEventListener('pointermove', dragMove);
    window.addEventListener('pointerup', dragEnd, { once: true });
  }

  function dragMove(e: PointerEvent) {
    if (!pressed) return;
    if (!drag) {
      if (Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 6) return;
      const items = selected.has(pressed.item.path) ? selectedEntries : [pressed.item];
      if (!selected.has(pressed.item.path)) selected = new Set([pressed.item.path]);
      drag = { names: items.map((i) => i.name), paths: items.map((i) => i.path), x: e.clientX, y: e.clientY, over: null, mode: null, copy: e.ctrlKey };
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.copy = e.ctrlKey;
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const crumb = el?.closest<HTMLElement>('[data-crumb]');
    if (crumb) {
      drag.over = crumb.dataset.crumb!;
      drag.mode = 'into';
      return;
    }
    const target = el?.closest<HTMLElement>('[data-item]');
    if (!target || !listEl?.contains(target)) {
      drag.over = null;
      drag.mode = null;
      return;
    }
    const path = target.dataset.path!;
    const entry = visible.find((x) => x.path === path);
    if (!entry || drag.paths.includes(path)) {
      drag.over = null;
      drag.mode = null;
      return;
    }
    const r = target.getBoundingClientRect();
    const rel = f.view === 'grid' ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height;
    const custom = f.sort === 'custom';
    if (entry.isDir && (!custom || (rel > 0.28 && rel < 0.72))) drag.mode = 'into';
    else if (custom) drag.mode = rel < 0.5 ? 'before' : 'after';
    else drag.mode = null;
    drag.over = drag.mode ? path : null;
  }

  async function dragEnd() {
    window.removeEventListener('pointermove', dragMove);
    const d = drag;
    drag = null;
    pressed = null;
    if (!d || !d.over || !d.mode) return;
    suppressClick = true;
    setTimeout(() => (suppressClick = false), 0);
    if (d.mode === 'into') {
      await moveInto(d.paths, d.over, d.copy);
    } else {
      const names = visible.map((x) => x.name).filter((n) => !d.names.includes(n));
      const overName = visible.find((x) => x.path === d.over)?.name;
      let i = overName ? names.indexOf(overName) : names.length;
      if (d.mode === 'after') i++;
      names.splice(i, 0, ...d.names);
      commitOrder(names);
    }
  }
  let suppressClick = false;

  // ---------------------------------------------------------------- breadcrumbs
  const crumbs = $derived.by(() => {
    const d = tab.dir;
    const roots: [string, string][] = [
      ['/sdcard', 'Internal storage'],
      ['/storage/emulated/0', 'Internal storage'],
    ];
    for (const p of places) if (p.kind === 'card') roots.push([p.path, p.label]);
    for (const [root, label] of roots) {
      if (d === root || d.startsWith(root + '/')) {
        const rest = d.slice(root.length).split('/').filter(Boolean);
        const out = [{ path: root, label }];
        let acc = root;
        for (const r of rest) {
          acc += '/' + r;
          out.push({ path: acc, label: r });
        }
        return out;
      }
    }
    const parts = d.split('/').filter(Boolean);
    const out = [{ path: '/', label: 'Device' }];
    let acc = '';
    for (const p of parts) {
      acc += '/' + p;
      out.push({ path: acc, label: p });
    }
    return out;
  });

  const totalSize = $derived(selectedEntries.reduce((n, e) => n + (e.isDir ? 0 : e.size), 0));
  const placeIcon = (k: string) => (k === 'card' ? 'sd' : k === 'storage' ? 'phone' : 'folder');
</script>

<div class="files" class:wide data-drop="files|{tab.serial}|{tab.dir}">
  {#if wide}
    <aside class="places">
      <h3>Places</h3>
      {#each places as p (p.path)}
        <button class="place" class:on={tab.dir === p.path} onclick={() => go(p.path)}>
          <Icon name={placeIcon(p.kind)} size={16} /><span>{p.label}</span>
        </button>
      {/each}
      {#if app.infos[tab.serial]?.storageTotal}
        {@const info = app.infos[tab.serial]}
        <div class="space">
          <span class="bar"><span style:width="{Math.round((1 - info.storageFree / info.storageTotal) * 100)}%"></span></span>
          <span class="muted"><span class="mono">{bytes(info.storageFree)}</span> free</span>
        </div>
      {/if}
    </aside>
  {/if}

  <div class="main">
    <div class="bar1">
      <button class="icon-btn" onclick={back} disabled={!history.length} title="Back"><Icon name="back" /></button>
      <button class="icon-btn" onclick={up} disabled={tab.dir === '/'} title="Up one folder (Backspace)"><Icon name="up" /></button>
      {#if !wide}
        <div class="places-pop">
          <button class="icon-btn" class:on={placesOpen} onclick={() => (placesOpen = !placesOpen)} title="Places"><Icon name="folder" /></button>
          {#if placesOpen}
            <div class="pop" role="menu">
              {#each places as p (p.path)}
                <button role="menuitem" onclick={() => go(p.path)}><Icon name={placeIcon(p.kind)} size={16} />{p.label}</button>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
      <nav class="crumbs" aria-label="Folder path">
        {#each crumbs as c, i (c.path)}
          {#if i > 0}<Icon name="chevronRight" size={13} />{/if}
          <button
            data-crumb={c.path}
            class:drop={drag?.over === c.path}
            class:current={i === crumbs.length - 1}
            onclick={() => go(c.path)}>{c.label}</button
          >
        {/each}
      </nav>
      <button class="icon-btn" onclick={() => load(tab.dir, true)} title="Refresh (F5)"><Icon name="refresh" /></button>
    </div>

    <div class="bar2">
      <div class="search">
        <Icon name="search" size={15} />
        <input type="search" placeholder="Filter this folder" bind:value={filter} />
      </div>
      <button class="icon-btn" onclick={() => (dialog = { kind: 'newFolder', value: '' })} title="New folder"><Icon name="newFolder" /></button>
      <button class="icon-btn" onclick={copyToDevice} title="Copy files from this PC into this folder"><Icon name="upload" /></button>
      <button class="icon-btn" onclick={() => copyToPc(selectedEntries)} disabled={!selectedEntries.length} title="Copy selected to {folderFor('downloads')}"><Icon name="download" /></button>
      <span class="sep"></span>
      <label class="sort" title="Arrange by">
        <Icon name="sort" size={15} />
        <select value={f.sort} onchange={(e) => setSort((e.currentTarget as HTMLSelectElement).value as SortKey)}>
          {#each Object.entries(sortLabels) as [k, label]}<option value={k}>{label}</option>{/each}
        </select>
      </label>
      {#if f.sort !== 'custom'}
        <button class="icon-btn" onclick={() => (f.desc = !f.desc)} title={f.desc ? 'Descending' : 'Ascending'}>
          <span class="dir" class:desc={f.desc}><Icon name="up" size={16} /></span>
        </button>
      {/if}
      <button class="icon-btn" class:on={f.view === 'grid'} onclick={() => (f.view = 'grid')} title="Icons"><Icon name="grid" /></button>
      <button class="icon-btn" class:on={f.view === 'list'} onclick={() => (f.view = 'list')} title="List"><Icon name="list" /></button>
      {#if f.view === 'grid'}
        <input class="size" type="range" min="56" max="200" step="8" bind:value={f.iconSize} title="Icon size" aria-label="Icon size" />
      {/if}
      <button class="icon-btn" class:on={f.showHidden} onclick={() => (f.showHidden = !f.showHidden)} title="Show hidden files"><Icon name="eye" /></button>
    </div>

    {#if f.sort === 'custom'}
      <p class="arrange-hint">Drag icons to arrange them; the order is kept for this folder. Drop onto the middle of a folder to move into it.</p>
    {/if}

    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="list view-{f.view}"
      bind:this={listEl}
      style:--icon="{f.iconSize}px"
      tabindex="0"
      role="listbox"
      aria-multiselectable="true"
      aria-label="Files"
      onkeydown={onKey}
      oncontextmenu={backgroundMenu}
      onclick={(e) => { if (!(e.target as HTMLElement).closest('[data-item]')) selected = new Set(); }}
    >
      {#if !online}
        <div class="empty"><Icon name="plug" size={28} /><p>The device is disconnected.</p></div>
      {:else if error}
        <div class="empty"><Icon name="alert" size={28} /><p>{error}</p><button class="btn" onclick={() => go('/sdcard')}>Go to Internal storage</button></div>
      {:else if loading && !entries.length}
        <div class="empty"><span class="spinner"></span></div>
      {:else if !visible.length}
        <div class="empty">
          <Icon name="folder" size={28} />
          <p>{filter ? 'Nothing here matches the filter.' : 'This folder is empty. Drag files here from Windows Explorer, or use the upload button.'}</p>
        </div>
      {:else}
        {#if f.view === 'list'}
          <div class="head" role="presentation">
            <button onclick={() => setSort('name')}>Name</button>
            <button onclick={() => setSort('date')}>Modified</button>
            <button onclick={() => setSort('size')} class="num">Size</button>
          </div>
        {/if}
        {#each visible as item (item.path)}
          {@const kind = kindOf(item.name, item.isDir)}
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <div
            class="item"
            class:sel={selected.has(item.path)}
            class:hidden-file={item.name.startsWith('.')}
            class:cut={clip?.mode === 'cut' && clip.paths.includes(item.path)}
            class:drop-into={drag?.over === item.path && drag.mode === 'into'}
            class:drop-before={drag?.over === item.path && drag.mode === 'before'}
            class:drop-after={drag?.over === item.path && drag.mode === 'after'}
            class:dragging={drag?.paths.includes(item.path)}
            data-item
            data-path={item.path}
            data-drop={item.isDir ? `folder|${tab.serial}|${item.path}` : undefined}
            role="option"
            aria-selected={selected.has(item.path)}
            tabindex="-1"
            onclick={(e) => { if (!suppressClick) click(e, item); }}
            ondblclick={() => open(item)}
            oncontextmenu={(e) => itemMenu(e, item)}
            onpointerdown={(e) => itemPointerDown(e, item)}
            title={item.isDir ? item.name : `${item.name}\n${bytes(item.size)} · ${when(item.mtime)}`}
          >
            <div class="ico {kind}">
              {#if f.view === 'grid' && kind === 'image' && settings.files.iconSize >= 72 && previewable(item.name)}
                <Thumb serial={tab.serial} entry={item} />
              {:else}
                <Icon name={KIND_ICON[kind]} size={f.view === 'grid' ? Math.round(f.iconSize * 0.46) : 18} stroke={f.view === 'grid' ? 1.4 : 1.7} />
              {/if}
            </div>
            {#if renaming === item.path}
              <!-- svelte-ignore a11y_autofocus -->
              <input
                class="rename"
                type="text"
                bind:value={renameDraft}
                onkeydown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter') commitRename(item);
                  if (e.key === 'Escape') renaming = null;
                }}
                onblur={() => commitRename(item)}
                onclick={(e) => e.stopPropagation()}
                onpointerdown={(e) => e.stopPropagation()}
              />
            {:else}
              <span class="name">{item.name}</span>
            {/if}
            {#if f.view === 'list'}
              <span class="date muted">{when(item.mtime)}</span>
              <span class="num mono muted">{item.isDir ? '' : bytes(item.size)}</span>
            {/if}
          </div>
        {/each}
      {/if}
    </div>

    <footer>
      <span class="muted">
        {#if selectedEntries.length}
          {selectedEntries.length} selected{totalSize ? `, ${bytes(totalSize)}` : ''}
        {:else}
          {visible.length} {visible.length === 1 ? 'item' : 'items'}
        {/if}
      </span>
      {#if clip && clip.serial === tab.serial}
        <button class="btn ghost small" onclick={pasteHere}><Icon name="paste" size={14} />Paste {clip.paths.length} here</button>
      {/if}
    </footer>
  </div>
</div>

{#if drag && drag.x}
  <div class="ghost" style:left="{drag.x + 14}px" style:top="{drag.y + 10}px">
    <Icon name={drag.copy ? 'copy' : 'folder'} size={14} />
    {drag.names.length === 1 ? drag.names[0] : `${drag.names.length} items`}
    {#if drag.mode === 'into'}<span class="muted">{drag.copy ? 'copy' : 'move'} into folder</span>{/if}
  </div>
{/if}

{#if menu}
  <ContextMenu x={menu.x} y={menu.y} items={menu.items} onclose={() => (menu = null)} />
{/if}

{#if dialog?.kind === 'newFolder'}
  <Dialog
    title="New folder"
    confirm="Create folder"
    input={dialog.value ?? ''}
    placeholder="Folder name"
    onconfirm={(v) => { dialog = null; newFolder(v ?? ''); }}
    oncancel={() => (dialog = null)}
  />
{:else if dialog?.kind === 'delete'}
  {@const n = dialog.paths?.length ?? 0}
  <Dialog
    title={n === 1 ? `Delete "${dialog.paths?.[0].split('/').pop()}"?` : `Delete ${n} items?`}
    message="They're removed from the device right away — Android has no recycle bin for this."
    confirm="Delete"
    danger
    onconfirm={() => { const p = dialog?.paths ?? []; dialog = null; remove(p); }}
    oncancel={() => (dialog = null)}
  />
{/if}

{#if previewEntry}
  <Preview
    serial={tab.serial}
    entry={previewEntry}
    list={visible.filter((e) => previewable(e.name) || (kindOf(e.name, false) === 'video' && e.size < 300_000_000))}
    onclose={() => (previewEntry = null)}
    onopen={(e) => openOnPc(e)}
    onsave={(e) => copyToPc([e])}
    onchange={(e) => (previewEntry = e)}
  />
{/if}

<style>
  .files {
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-columns: 1fr;
    background: var(--surface);
  }
  .files.wide {
    grid-template-columns: 220px 1fr;
  }
  .places {
    border-right: 1px solid var(--line);
    padding: 14px 10px;
    overflow: auto;
    background: color-mix(in srgb, var(--surface) 55%, var(--bg));
  }
  .places h3 {
    margin: 0 10px 8px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-2);
  }
  .place {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 7px 10px;
    border: none;
    border-radius: calc(var(--radius) * 0.7);
    background: none;
    text-align: left;
    color: var(--text);
  }
  .place:hover {
    background: var(--surface-2);
  }
  .place.on {
    background: color-mix(in srgb, var(--accent) 14%, transparent);
    color: var(--accent);
    font-weight: 600;
  }
  .space {
    margin: 18px 10px 0;
    display: grid;
    gap: 6px;
    font-size: 12px;
  }
  .bar {
    height: 5px;
    border-radius: 3px;
    background: var(--surface-2);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--text-2);
  }
  .main {
    display: flex;
    flex-direction: column;
    min-height: 0;
    min-width: 0;
    container-type: inline-size;
  }
  .bar1,
  .bar2 {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 6px 8px;
    min-width: 0;
  }
  .bar1 {
    border-bottom: 1px solid var(--line);
  }
  .bar2 {
    border-bottom: 1px solid var(--line);
    flex-wrap: wrap;
    row-gap: 4px;
  }
  .crumbs {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 2px;
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
    color: var(--text-2);
    padding: 0 4px;
  }
  .crumbs button {
    border: none;
    background: none;
    padding: 4px 6px;
    border-radius: 6px;
    white-space: nowrap;
    color: var(--text-2);
    font-weight: 500;
  }
  .crumbs button:hover,
  .crumbs button.drop {
    background: var(--surface-2);
    color: var(--text);
  }
  .crumbs button.drop {
    outline: 2px solid var(--accent);
  }
  .crumbs button.current {
    color: var(--text);
    font-weight: 650;
  }
  .search {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1;
    min-width: 140px;
    padding-left: 8px;
    color: var(--text-2);
  }
  .search input {
    flex: 1;
    min-width: 0;
    border-color: transparent;
    background: var(--bg);
  }
  .sep {
    width: 1px;
    height: 20px;
    margin: 0 4px;
    background: var(--line);
  }
  .sort {
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--text-2);
  }
  .sort select {
    min-height: 30px;
    padding: 4px 6px;
    border-color: transparent;
    background: transparent;
    color: var(--text);
    font-weight: 550;
  }
  .dir {
    display: block;
    transition: transform 150ms;
  }
  .dir.desc {
    transform: rotate(180deg);
  }
  .size {
    width: 84px;
    accent-color: var(--accent);
  }
  @container (max-width: 560px) {
    .size,
    .sep {
      display: none;
    }
    .search {
      min-width: 100px;
    }
  }
  .places-pop {
    position: relative;
  }
  .pop {
    position: absolute;
    top: 38px;
    left: 0;
    z-index: 20;
    min-width: 220px;
    padding: 6px;
    border-radius: var(--radius);
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow);
  }
  .pop button {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 8px 10px;
    border: none;
    border-radius: 6px;
    background: none;
    text-align: left;
  }
  .pop button:hover {
    background: var(--surface-2);
  }
  .arrange-hint {
    margin: 0;
    padding: 6px 14px;
    font-size: 12.5px;
    color: var(--text-2);
    background: color-mix(in srgb, var(--accent) 7%, transparent);
    border-bottom: 1px solid var(--line);
  }
  .list {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 10px;
    outline: none;
    align-content: start;
  }
  .list.view-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(calc(var(--icon) + 28px), 1fr));
    gap: 6px;
  }
  .list.view-list {
    display: grid;
    gap: 1px;
  }
  .item {
    position: relative;
    border-radius: calc(var(--radius) * 0.8);
    color: var(--text);
    cursor: default;
    outline: none;
  }
  .view-grid .item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 10px 6px 8px;
    text-align: center;
  }
  .view-list .item {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) 130px 84px;
    align-items: center;
    gap: 8px;
    padding: 5px 10px;
  }
  .item:hover {
    background: color-mix(in srgb, var(--text) 5%, transparent);
  }
  .item.sel {
    background: color-mix(in srgb, var(--accent) 16%, transparent);
  }
  .item.cut,
  .item.dragging {
    opacity: 0.45;
  }
  .item.hidden-file {
    opacity: 0.6;
  }
  .item.drop-into {
    outline: 2px solid var(--accent);
    background: color-mix(in srgb, var(--accent) 12%, transparent);
  }
  .view-grid .item.drop-before::before,
  .view-grid .item.drop-after::after {
    content: '';
    position: absolute;
    top: 6px;
    bottom: 6px;
    width: 3px;
    border-radius: 2px;
    background: var(--accent);
  }
  .view-grid .item.drop-before::before {
    left: -4px;
  }
  .view-grid .item.drop-after::after {
    right: -4px;
  }
  .view-list .item.drop-before {
    box-shadow: inset 0 2px 0 var(--accent);
  }
  .view-list .item.drop-after {
    box-shadow: inset 0 -2px 0 var(--accent);
  }
  .ico {
    display: grid;
    place-items: center;
    color: var(--text-2);
  }
  .view-grid .ico {
    width: var(--icon);
    height: var(--icon);
    border-radius: calc(var(--radius) * 0.7);
  }
  .view-grid .ico.folder {
    color: var(--accent);
  }
  .view-list .ico.folder {
    color: var(--accent);
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    word-break: break-word;
  }
  .view-grid .name {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    font-size: 12.5px;
    line-height: 1.3;
    max-width: calc(var(--icon) + 20px);
  }
  .view-list .name {
    white-space: nowrap;
  }
  .rename {
    width: 100%;
    min-height: 26px;
    padding: 2px 6px;
    font-size: 12.5px;
  }
  .head {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) 130px 84px;
    gap: 8px;
    padding: 0 10px 6px;
    border-bottom: 1px solid var(--line);
    margin-bottom: 4px;
  }
  .head button {
    border: none;
    background: none;
    padding: 0;
    text-align: left;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-2);
  }
  .head button:first-child {
    grid-column: 2;
  }
  .num {
    text-align: right;
  }
  .head .num {
    text-align: right;
  }
  .date {
    font-size: 12.5px;
    white-space: nowrap;
  }
  .empty {
    grid-column: 1 / -1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 60px 20px;
    text-align: center;
    color: var(--text-2);
  }
  .empty p {
    margin: 0;
    max-width: 40ch;
  }
  .spinner {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 3px solid var(--surface-2);
    border-top-color: var(--accent);
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 34px;
    padding: 0 12px;
    border-top: 1px solid var(--line);
    font-size: 12.5px;
  }
  .small {
    min-height: 26px;
    padding: 0 8px;
    font-size: 12.5px;
  }
  .ghost {
    position: fixed;
    z-index: 100;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border-radius: 8px;
    font-size: 12.5px;
    font-weight: 600;
    pointer-events: none;
    background: var(--surface);
    border: 1px solid var(--accent);
    box-shadow: var(--shadow);
  }
  .ghost .muted {
    font-weight: 400;
  }
  :global(.drop-hover).files .list {
    outline: 2px dashed var(--accent);
    outline-offset: -6px;
  }
  .item:global(.drop-hover) {
    outline: 2px solid var(--accent);
  }
</style>
