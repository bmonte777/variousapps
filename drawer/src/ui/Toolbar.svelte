<script lang="ts">
  import { app, back, go, newFolder, reload, runSearch, selectAll, visibleEntries, up, toggleBookmark, isBookmarked, extractAllFromBrowsedArchive } from '../lib/app.svelte';
  import { settings, set } from '../lib/settings.svelte';
  import { crumbs, kindOf, parent } from '../lib/paths';
  import Icon from './Icon.svelte';

  let searching = $state(false);
  let q = $state('');
  let crumbBox: HTMLElement | undefined = $state();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const trail = $derived(crumbs(app.path, app.roots));
  const canUp = $derived(!!parent(app.path) && !(kindOf(app.path) === 'local' && app.roots.some((r) => r.path.replace(/[\\/]+$/, '') === app.path.replace(/[\\/]+$/, ''))));
  const inArchive = $derived(kindOf(app.path) === 'archive');

  $effect(() => {
    void trail;
    queueMicrotask(() => crumbBox && (crumbBox.scrollLeft = crumbBox.scrollWidth));
  });
  $effect(() => {
    if (!app.search && searching && !q) searching = false;
  });

  function typed() {
    clearTimeout(timer);
    timer = setTimeout(() => void runSearch(q), 260);
  }
  function closeSearch() {
    searching = false;
    q = '';
    app.search = null;
  }
  function more(ev: MouseEvent) {
    const r = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    app.dialog = { type: 'menu', entry: null, x: r.right, y: r.bottom + 4 };
  }
</script>

<header class="bar">
  <button class="btn-i only-narrow" aria-label="Places" onclick={() => (app.sidebarOpen = true)}><Icon name="menu" /></button>
  <button class="btn-i only-wide" aria-label="Back" disabled={!app.history.length} onclick={() => back()}><Icon name="back" /></button>
  <button class="btn-i only-wide" aria-label="Up one folder" disabled={!canUp} onclick={() => void up()}><Icon name="up" /></button>

  {#if searching}
    <div class="search">
      <Icon name="search" size={18} />
      <!-- svelte-ignore a11y_autofocus -->
      <input type="search" placeholder="Search in {trail[trail.length - 1]?.label ?? 'this folder'}" bind:value={q} oninput={typed} autofocus aria-label="Search" />
    </div>
    <button class="btn-i" aria-label="Close search" onclick={closeSearch}><Icon name="close" /></button>
  {:else}
    <nav class="crumbs" bind:this={crumbBox} aria-label="Folder path">
      {#each trail as c, i (c.path)}
        {#if i > 0}<span class="sep"><Icon name="right" size={14} /></span>{/if}
        <button class="crumb" onclick={() => go(c.path)}>{c.label}</button>
      {/each}
    </nav>
    {#if inArchive}
      <button class="btn only-wide" onclick={() => void extractAllFromBrowsedArchive()}><Icon name="download" size={18} /> Extract all</button>
    {/if}
    <button class="btn-i" aria-label="Search" onclick={() => (searching = true)}><Icon name="search" /></button>
    <button class="btn-i only-wide" aria-label={settings.view === 'list' ? 'Show as grid' : 'Show as list'} onclick={() => set('view', settings.view === 'list' ? 'grid' : 'list')}><Icon name={settings.view === 'list' ? 'grid' : 'list'} /></button>
    <button class="btn-i" aria-label="More" onclick={more}><Icon name="more" /></button>
  {/if}
</header>
