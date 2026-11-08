<script lang="ts">
  import { onMount } from 'svelte';
  import { open as pickPath } from '@tauri-apps/plugin-dialog';
  import { disable, enable, isEnabled } from '@tauri-apps/plugin-autostart';
  import { bridge, EVENTS, inTauri, on } from '../lib/bridge.ts';
  import { STACK_GLYPHS } from '../lib/glyphs.ts';
  import { pinStack, unpinStack } from '../lib/pins.ts';
  import { store, useTheme } from '../lib/settings.svelte.ts';
  import { baseName, loadStack, makeStack, newId } from '../lib/stackdata.ts';
  import type { ControlsConfig, Edge, Entry, Source } from '../lib/types.ts';
  import { defaultPosition, STACK_COLORS } from '../lib/types.ts';
  import Glyph from '../ui/Glyph.svelte';
  import StackIcon from '../ui/StackIcon.svelte';
  import ThemeToggle from '../ui/ThemeToggle.svelte';

  useTheme();

  type Tab = 'stacks' | 'dock' | 'controls' | 'about';
  let tab = $state<Tab>('stacks');
  let selectedId = $state<string | null>(null);
  let preview = $state<Entry[]>([]);
  let autostartError = $state('');

  const stacks = $derived(store.s.stacks);
  const selected = $derived(stacks.find((s) => s.id === selectedId) ?? null);
  const selectedIdx = $derived(stacks.findIndex((s) => s.id === selectedId));

  $effect(() => {
    // keep a valid selection
    if (store.ready && !selected && stacks.length) selectedId = stacks[0].id;
  });

  // A taskbar shortcut is refreshed a moment after its stack's name or look changes.
  let pinError = $state('');
  let pinBusy = $state(false);
  let lastPinKey = '';
  let repinTimer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    const st = selected;
    if (!st?.pinnedPath) return;
    const key = `${st.id}|${st.name}|${st.color}|${st.glyph}|${st.style}`;
    if (!lastPinKey.startsWith(`${st.id}|`)) {
      lastPinKey = key; // a different stack was selected: take this as the baseline
      return;
    }
    if (key === lastPinKey) return;
    lastPinKey = key;
    const id = st.id;
    repinTimer = setTimeout(() => void repin(id), 700);
    return () => clearTimeout(repinTimer);
  });

  // If the shortcut was deleted or unpinned in Windows, forget it here too.
  $effect(() => {
    const st = selected;
    if (!st?.pinnedPath || !inTauri) return;
    const path = st.pinnedPath;
    void bridge.pathExists(path).then((ok) => {
      if (!ok && st.pinnedPath === path) {
        st.pinnedPath = undefined;
        store.saveNow();
      }
    });
  });

  async function repin(id: string) {
    pinError = '';
    try {
      await pinStack(id);
    } catch (e) {
      pinError = String(e);
    }
  }

  async function togglePin() {
    if (!selected) return;
    pinBusy = true;
    pinError = '';
    try {
      if (selected.pinnedPath) await unpinStack(selected.id);
      else await pinStack(selected.id);
    } catch (e) {
      pinError = String(e);
    }
    pinBusy = false;
  }

  $effect(() => {
    const st = selected ? ($state.snapshot(selected) as typeof selected) : null;
    if (!st) {
      preview = [];
      return;
    }
    let live = true;
    void loadStack(st, bridge).then((list) => {
      if (live) preview = list.slice(0, 3);
    });
    return () => {
      live = false;
    };
  });

  onMount(() => {
    void store.init();
    const offs: (() => void)[] = [];
    void on<string>(EVENTS.selectStack, (id) => {
      tab = 'stacks';
      selectedId = id;
    }).then((o) => offs.push(o));
    if (inTauri) {
      void isEnabled()
        .then((v) => {
          if (v !== store.s.startWithWindows) {
            store.s.startWithWindows = v;
          }
        })
        .catch(() => {});
    }
    return () => offs.forEach((f) => f());
  });

  // ------------------------------------------------------------------ stacks
  function addStack() {
    const st = makeStack('New stack', stacks.length);
    store.s.stacks.push(st);
    selectedId = st.id;
    store.save();
  }

  function removeSelected() {
    if (selectedIdx < 0) return;
    if (selected?.pinnedPath) void unpinStack(selected.id).catch(() => {});
    store.s.stacks.splice(selectedIdx, 1);
    selectedId = store.s.stacks[Math.min(selectedIdx, store.s.stacks.length - 1)]?.id ?? null;
    store.save();
  }

  function move(delta: number) {
    const i = selectedIdx;
    const j = i + delta;
    if (i < 0 || j < 0 || j >= stacks.length) return;
    const list = store.s.stacks;
    [list[i], list[j]] = [list[j], list[i]];
    store.save();
  }

  async function addFolders() {
    if (!selected) return;
    const res = await pickPath({ directory: true, multiple: true, title: 'Choose folders for this stack' });
    addPaths(res, 'contents');
  }

  async function addFiles() {
    if (!selected) return;
    const res = await pickPath({ multiple: true, title: 'Choose files or apps for this stack' });
    addPaths(res, 'item');
  }

  function addPaths(res: string | string[] | null, kind: Source['kind']) {
    if (!res || !selected) return;
    const paths = Array.isArray(res) ? res : [res];
    for (const p of paths) {
      if (selected.sources.some((s) => s.path.toLowerCase() === p.toLowerCase())) continue;
      selected.sources.push({ id: newId(), path: p, kind });
    }
    if (selected.name === 'New stack' && paths.length === 1) selected.name = baseName(paths[0]);
    store.save();
  }

  function removeSource(id: string) {
    if (!selected) return;
    selected.sources = selected.sources.filter((s) => s.id !== id);
    store.save();
  }

  // -------------------------------------------------------------------- dock
  const edges: { id: Edge; label: string }[] = [
    { id: 'bottom', label: 'Bottom' },
    { id: 'left', label: 'Left' },
    { id: 'right', label: 'Right' },
    { id: 'top', label: 'Top' },
  ];

  async function setAutostart(on: boolean) {
    store.s.startWithWindows = on;
    autostartError = '';
    try {
      if (on) await enable();
      else await disable();
    } catch (e) {
      autostartError = String(e);
      store.s.startWithWindows = !on;
    }
    store.save();
  }

  const controlRows: { key: keyof ControlsConfig; title: string; note: string }[] = [
    { key: 'clock', title: 'Clock and date', note: 'Large clock at the top of the panel' },
    { key: 'brightness', title: 'Monitor brightness', note: 'One slider per monitor (external monitors need DDC/CI)' },
    { key: 'volume', title: 'Volume and mute', note: 'Master volume of your sound output' },
    { key: 'display', title: 'Display mode', note: 'PC screen only, duplicate, extend, second screen only' },
    { key: 'battery', title: 'Battery', note: 'Shown on laptops and tablets only' },
    { key: 'wifi', title: 'Wi-Fi switch', note: 'Turn Wi-Fi on or off without opening Windows Settings' },
    { key: 'bluetooth', title: 'Bluetooth switch', note: 'Turn Bluetooth on or off without opening Windows Settings' },
    { key: 'taskbar', title: 'Hide taskbar', note: 'Turn the Windows taskbar auto-hide on or off' },
    { key: 'power', title: 'Power mode', note: 'Saver, Balanced or Performance' },
    { key: 'shortcuts', title: 'More Windows settings', note: 'Display resolution and scale, Sound output, Night light, Notifications' },
  ];

  const tabs: { id: Tab; label: string; glyph: string }[] = [
    { id: 'stacks', label: 'Stacks', glyph: 'folder' },
    { id: 'dock', label: 'Dock', glyph: 'monitor' },
    { id: 'controls', label: 'Controls', glyph: 'sliders' },
    { id: 'about', label: 'About', glyph: 'star' },
  ];
</script>

<div class="app">
  <aside>
    <div class="brand"><span class="logo"><Glyph name="folder" size={18} /></span>StackDock</div>
    <nav>
      {#each tabs as t}
        <button class:on={tab === t.id} onclick={() => (tab = t.id)}>
          <Glyph name={t.glyph} size={18} />{t.label}
        </button>
      {/each}
    </nav>
    <div class="side-foot">
      <span>Display mode</span>
      <ThemeToggle />
    </div>
  </aside>

  <main>
    {#if tab === 'stacks'}
      <div class="stacks">
        <div class="list">
          <div class="list-head">
            <h2>Your stacks</h2>
            <button class="btn small primary" onclick={addStack}><Glyph name="plus" size={14} />New</button>
          </div>
          {#if stacks.length === 0}
            <p class="empty">No stacks yet. Press <b>New</b>, give it a name, then add the folders you want inside it.</p>
          {/if}
          {#each stacks as st (st.id)}
            <button class="row" class:on={st.id === selectedId} onclick={() => (selectedId = st.id)}>
              <StackIcon stack={st} size={34} preview={st.id === selectedId ? preview : []} />
              <span class="rname">{st.name}</span>
              <span class="rcount">{st.sources.length}</span>
            </button>
          {/each}
        </div>

        <div class="editor">
          {#if selected}
            <div class="ed-top">
              <StackIcon stack={selected} size={64} preview={preview} />
              <div class="ed-name">
                <label for="stack-name">Name</label>
                <input id="stack-name" class="field" bind:value={selected.name} oninput={() => store.save()} maxlength="40" />
              </div>
              <div class="ed-actions">
                <button class="icon-btn" title="Move up" disabled={selectedIdx <= 0} onclick={() => move(-1)}><Glyph name="up" size={17} /></button>
                <button class="icon-btn" title="Move down" disabled={selectedIdx >= stacks.length - 1} onclick={() => move(1)}><Glyph name="down" size={17} /></button>
                <button class="icon-btn" title="Remove this stack" onclick={removeSelected}><Glyph name="trash" size={17} /></button>
              </div>
            </div>

            <section>
              <h3>What is in this stack</h3>
              <div class="sources">
                {#each selected.sources as src (src.id)}
                  <div class="src">
                    <Glyph name={src.kind === 'contents' ? 'folder' : 'doc'} size={18} />
                    <div class="spath" title={src.path}>
                      <b>{baseName(src.path)}</b>
                      <span>{src.path}</span>
                    </div>
                    <div class="seg">
                      <button class:on={src.kind === 'contents'} onclick={() => { src.kind = 'contents'; store.save(); }}>Contents</button>
                      <button class:on={src.kind === 'item'} onclick={() => { src.kind = 'item'; store.save(); }}>Itself</button>
                    </div>
                    <button class="icon-btn" title="Remove" onclick={() => removeSource(src.id)}><Glyph name="close" size={16} /></button>
                  </div>
                {/each}
                {#if selected.sources.length === 0}
                  <p class="empty">Nothing added. Add folders to show what is inside them, or pick single files and apps.</p>
                {/if}
              </div>
              <div class="add-row">
                <button class="btn" onclick={addFolders}><Glyph name="folder" size={16} />Add folders…</button>
                <button class="btn" onclick={addFiles}><Glyph name="doc" size={16} />Add files or apps…</button>
              </div>
              <p class="hint">
                <b>Contents</b> lists what is inside a folder, live. <b>Itself</b> puts the folder or file in the stack as one item.
                You can also drag folders and files from File Explorer onto the dock.
              </p>
            </section>

            <section>
              <h3>Look</h3>
              <div class="grid2">
                <div>
                  <label>Icon style</label>
                  <div class="seg">
                    <button class:on={selected.style === 'pile'} onclick={() => { selected!.style = 'pile'; store.save(); }}>Pile of files</button>
                    <button class:on={selected.style === 'glyph'} onclick={() => { selected!.style = 'glyph'; store.save(); }}>Symbol</button>
                  </div>
                </div>
                <div>
                  <label>Opens as</label>
                  <div class="seg">
                    <button class:on={selected.view === 'grid'} onclick={() => { selected!.view = 'grid'; store.save(); }}><Glyph name="grid" size={14} />Grid</button>
                    <button class:on={selected.view === 'list'} onclick={() => { selected!.view = 'list'; store.save(); }}><Glyph name="list" size={14} />List</button>
                  </div>
                </div>
              </div>
              <label>Colour</label>
              <div class="swatches">
                {#each STACK_COLORS as c}
                  <button class="sw" class:on={selected.color === c} style:background={c} aria-label={c} onclick={() => { selected!.color = c; store.save(); }}></button>
                {/each}
                <input type="color" class="picker" value={selected.color} oninput={(e) => { selected!.color = e.currentTarget.value; store.save(); }} aria-label="Custom colour" />
              </div>
              {#if selected.style === 'glyph' || preview.length === 0}
                <label>Symbol</label>
                <div class="glyphs">
                  {#each STACK_GLYPHS as g}
                    <button class="gl" class:on={selected.glyph === g} onclick={() => { selected!.glyph = g; store.save(); }} aria-label={g}>
                      <Glyph name={g} size={20} />
                    </button>
                  {/each}
                </div>
              {/if}
            </section>

            <section>
              <h3>Taskbar</h3>
              <div class="checks">
                <label class="check"><button class="switch" class:on={!!selected.pinnedPath} aria-label="Create taskbar shortcut" disabled={pinBusy} onclick={togglePin}></button>Create a taskbar shortcut for this stack</label>
              </div>
              <p class="hint">Windows 11 does not let StackDock put icons on the taskbar by itself. Click <b>Show shortcut</b>, then drag the file onto the taskbar once. It then opens this stack. Older pins are not changed: remove any you no longer want yourself.</p>
              {#if selected.pinnedPath}
                <button class="btn" onclick={() => selected?.pinnedPath && void bridge.revealPath(selected.pinnedPath)}>Show shortcut</button>
              {/if}
              {#if pinError}<p class="hint" style="color:#ff7b7b">{pinError}</p>{/if}

              <h3>Order</h3>
              <div class="grid2">
                <div>
                  <label for="sort">Sort by</label>
                  <select id="sort" class="field" bind:value={selected.sort} onchange={() => store.save()}>
                    <option value="name">Name</option>
                    <option value="modified">Date modified</option>
                    <option value="kind">Kind</option>
                    <option value="size">Size</option>
                  </select>
                </div>
                <div class="checks">
                  <label class="check"><button class="switch" class:on={selected.descending} aria-label="Reverse order" onclick={() => { selected!.descending = !selected!.descending; store.save(); }}></button>Reverse order</label>
                  <label class="check"><button class="switch" class:on={selected.foldersFirst} aria-label="Folders first" onclick={() => { selected!.foldersFirst = !selected!.foldersFirst; store.save(); }}></button>Folders first</label>
                  <label class="check"><button class="switch" class:on={selected.showHidden} aria-label="Show hidden files" onclick={() => { selected!.showHidden = !selected!.showHidden; store.save(); }}></button>Show hidden files</label>
                </div>
              </div>
            </section>
          {:else}
            <div class="blank">
              <Glyph name="folder" size={44} />
              <p>Pick a stack on the left, or press <b>New</b> to make one.</p>
            </div>
          {/if}
        </div>
      </div>
    {:else if tab === 'dock'}
      <div class="page">
        <h2>Dock</h2>
        <div class="card">
          <div class="item-row">
            <div><b>Position</b><span>Which screen edge the dock sits on</span></div>
            <div class="seg">
              {#each edges as e}
                <button class:on={store.s.edge === e.id} onclick={() => { const p = defaultPosition(e.id); store.s.edge = e.id; store.s.dockX = p.posX; store.s.dockY = p.posY; store.save(); }}>{e.label}</button>
              {/each}
            </div>
          </div>
          <div class="item-row">
            <div><b>Icon size</b><span>{store.s.iconSize} px</span></div>
            <input type="range" min="36" max="96" step="2" bind:value={store.s.iconSize} style:--pct="{((store.s.iconSize - 36) / 60) * 100}%" oninput={() => store.save()} />
          </div>
          <div class="item-row">
            <div><b>Magnify on hover</b><span>Icons grow as the pointer passes over them</span></div>
            <button class="switch" class:on={store.s.magnify} aria-label="Magnify on hover" onclick={() => { store.s.magnify = !store.s.magnify; store.save(); }}></button>
          </div>
          {#if store.s.magnify}
            <div class="item-row">
              <div><b>Magnification</b><span>{store.s.magnification.toFixed(1)}×</span></div>
              <input type="range" min="1.1" max="2.2" step="0.1" bind:value={store.s.magnification} style:--pct="{((store.s.magnification - 1.1) / 1.1) * 100}%" oninput={() => store.save()} />
            </div>
          {/if}
          <div class="item-row">
            <div><b>Hide automatically</b><span>Slide away until the pointer touches the screen edge</span></div>
            <button class="switch" class:on={store.s.autoHide} aria-label="Hide automatically" onclick={() => { store.s.autoHide = !store.s.autoHide; store.save(); }}></button>
          </div>
          <div class="item-row">
            <div><b>Hide behind other apps</b><span>Disappear while another app is in front. It comes back on the desktop, or when the pointer reaches it.</span></div>
            <button class="switch" class:on={store.s.smartHide} aria-label="Hide behind other apps" onclick={() => { store.s.smartHide = !store.s.smartHide; store.save(); }}></button>
          </div>
          <div class="item-row">
            <div><b>Show the Controls button</b><span>Brightness, volume, display mode and more</span></div>
            <button class="switch" class:on={store.s.showControls} aria-label="Show the Controls button" onclick={() => { store.s.showControls = !store.s.showControls; store.save(); }}></button>
          </div>
          <div class="item-row">
            <div><b>Start with Windows</b><span>{autostartError || 'StackDock opens by itself when you sign in'}</span></div>
            <button class="switch" class:on={store.s.startWithWindows} aria-label="Start with Windows" onclick={() => setAutostart(!store.s.startWithWindows)}></button>
          </div>
          <div class="item-row">
            <div><b>Display mode</b><span>Day, Night, or follow Windows</span></div>
            <ThemeToggle />
          </div>
        </div>
      </div>
    {:else if tab === 'controls'}
      <div class="page">
        <h2>Controls panel</h2>
        <p class="hint top">Choose what shows when you press the Controls button on the dock.</p>
        <div class="card">
          {#each controlRows as r}
            <div class="item-row">
              <div><b>{r.title}</b><span>{r.note}</span></div>
              <button class="switch" class:on={store.s.controls[r.key]} aria-label={r.title} onclick={() => { store.s.controls[r.key] = !store.s.controls[r.key]; store.save(); }}></button>
            </div>
          {/each}
        </div>
        <button class="btn" onclick={() => bridge.openUrl('ms-settings:display')}><Glyph name="external" size={15} />Open Windows display settings</button>
      </div>
    {:else}
      <div class="page about">
        <h2>StackDock</h2>
        <p class="hint top">Version {__APP_VERSION__}</p>
        <div class="card pad">
          <p>A floating dock of folder stacks for Windows 11. Click a stack to open its files as a grid.</p>
          <ul>
            <li>The dock lives in the tray: left-click the tray icon to show or hide it, right-click for the menu.</li>
            <li>Right-click a stack or the dock itself for quick actions.</li>
            <li>Drag folders or files from File Explorer onto a stack to add them, or onto an empty part of the dock to make a new stack.</li>
            <li>Closing this window keeps StackDock running. Quit from the tray menu.</li>
          </ul>
        </div>
      </div>
    {/if}
  </main>
</div>

<style>
  .app {
    display: grid;
    grid-template-columns: 236px 1fr;
    height: 100%;
    background: var(--bg);
  }
  aside {
    display: flex;
    flex-direction: column;
    padding: 18px 12px 14px;
    border-right: 1px solid var(--line);
    background: var(--bg-2);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 2px 8px 18px;
    font-size: 17px;
    font-weight: 700;
    letter-spacing: -0.01em;
  }
  .logo {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: 9px;
    color: #fff;
    background: linear-gradient(160deg, #6ea8ff, #8b6bff);
  }
  nav {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  nav button {
    display: flex;
    align-items: center;
    gap: 11px;
    height: 38px;
    padding: 0 12px;
    border: 0;
    border-radius: 10px;
    background: none;
    color: var(--muted);
    text-align: left;
    cursor: pointer;
  }
  nav button:hover {
    background: var(--hover);
    color: var(--text);
  }
  nav button.on {
    background: var(--press);
    color: var(--text);
    font-weight: 600;
  }
  .side-foot {
    margin-top: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px 0;
    font-size: 12px;
    color: var(--muted);
  }
  main {
    overflow-y: auto;
    min-width: 0;
  }
  h2 {
    margin: 0;
    font-size: 20px;
    letter-spacing: -0.01em;
  }
  h3 {
    margin: 0 0 10px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--muted);
  }
  label {
    display: block;
    margin: 12px 0 6px;
    font-size: 12.5px;
    color: var(--muted);
  }
  .hint {
    font-size: 12.5px;
    line-height: 1.5;
    color: var(--muted);
    margin: 10px 0 0;
  }
  .hint.top {
    margin: 4px 0 16px;
  }
  .empty {
    padding: 8px 4px;
    font-size: 13px;
    line-height: 1.5;
    color: var(--muted);
  }

  /* stacks tab */
  .stacks {
    display: grid;
    grid-template-columns: 260px 1fr;
    min-height: 100%;
  }
  .list {
    padding: 22px 12px;
    border-right: 1px solid var(--line);
  }
  .list-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 6px 12px;
  }
  .list-head h2 {
    font-size: 15px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 7px 8px;
    border: 0;
    border-radius: 12px;
    background: none;
    text-align: left;
    cursor: pointer;
  }
  .row:hover {
    background: var(--hover);
  }
  .row.on {
    background: var(--press);
  }
  .rname {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }
  .rcount {
    font-size: 12px;
    color: var(--muted);
  }
  .editor {
    padding: 22px 28px 40px;
    max-width: 720px;
  }
  .ed-top {
    display: flex;
    align-items: center;
    gap: 18px;
    margin-bottom: 8px;
  }
  .ed-name {
    flex: 1;
  }
  .ed-name label {
    margin-top: 0;
  }
  .ed-actions {
    display: flex;
    gap: 2px;
  }
  section {
    margin-top: 24px;
  }
  .sources {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .src {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 8px 8px 12px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--field);
  }
  .spath {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .spath b {
    font-weight: 600;
  }
  .spath span {
    font-size: 11.5px;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .add-row {
    display: flex;
    gap: 8px;
    margin-top: 10px;
  }
  .grid2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 18px;
  }
  .grid2 label {
    margin-top: 0;
  }
  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  .sw {
    width: 28px;
    height: 28px;
    border: 2px solid transparent;
    border-radius: 50%;
    cursor: pointer;
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.2);
  }
  .sw.on {
    border-color: var(--text);
  }
  .picker {
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    cursor: pointer;
  }
  .glyphs {
    display: grid;
    grid-template-columns: repeat(8, 1fr);
    gap: 6px;
  }
  .gl {
    display: grid;
    place-items: center;
    height: 40px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--field);
    color: var(--muted);
    cursor: pointer;
  }
  .gl:hover {
    color: var(--text);
  }
  .gl.on {
    color: var(--accent-ink);
    background: var(--accent);
    border-color: transparent;
  }
  .checks {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 0;
    padding: 6px 0;
    font-size: 13.5px;
    color: var(--text);
  }
  .blank {
    display: grid;
    place-items: center;
    gap: 6px;
    padding-top: 120px;
    text-align: center;
    color: var(--muted);
  }

  /* simple pages */
  .page {
    max-width: 700px;
    padding: 26px 32px 40px;
  }
  .card {
    border: 1px solid var(--line);
    border-radius: 16px;
    background: var(--field);
    margin-bottom: 16px;
  }
  .card.pad {
    padding: 8px 20px 14px;
    font-size: 13.5px;
    line-height: 1.55;
  }
  .card.pad li {
    margin: 6px 0;
    color: var(--muted);
  }
  .item-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    padding: 14px 18px;
    border-bottom: 1px solid var(--line);
  }
  .item-row:last-child {
    border-bottom: 0;
  }
  .item-row > div:first-child {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .item-row b {
    font-weight: 600;
  }
  .item-row span {
    font-size: 12.5px;
    color: var(--muted);
  }
  .item-row input[type='range'] {
    width: 220px;
    flex: none;
  }
</style>
