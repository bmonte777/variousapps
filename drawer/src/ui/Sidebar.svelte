<script lang="ts">
  import { app, go, openMega, openPCloud, showTrash } from '../lib/app.svelte';
  import { settings, set } from '../lib/settings.svelte';
  import { formatSize } from '../lib/format';
  import { isInside, kindOf, PCLOUD } from '../lib/paths';
  import Icon from './Icon.svelte';

  const storage = $derived(app.roots.filter((r) => r.kind !== 'place'));
  const places = $derived(app.roots.filter((r) => r.kind === 'place'));
  const icon = (k: string) => (k === 'sd' ? 'sd' : k === 'usb' ? 'usb' : k === 'drive' ? 'drive' : 'phone');
  const here = (p: string) => app.view === 'files' && !app.search && (app.path === p || (kindOf(app.path) === 'local' && app.path.replace(/[\\/]+$/, '') === p.replace(/[\\/]+$/, '')));
  const inRoot = (p: string) => app.view === 'files' && kindOf(app.path) === 'local' && isInside(app.path, p);
  const pct = (used: number, total: number) => (total ? Math.round((used / total) * 100) : 0);
</script>

<aside class="side" class:open={app.sidebarOpen} aria-label="Places">
  <div class="side-head">
    <Icon name="folder" size={26} fill />
    <span class="brand">Drawer</span>
  </div>

  {#if storage.length}
    <div class="side-group">
      <div class="side-title">Storage</div>
      {#each storage as r (r.id)}
        <button class="nav" class:on={inRoot(r.path) && !places.some((p) => here(p.path))} onclick={() => go(r.path)}>
          <Icon name={icon(r.kind)} size={22} />
          <span class="grow">
            <span class="label" style="display:block">{r.label}</span>
            {#if r.total}
              <span class="sub num" style="display:block">{formatSize(r.free)} free of {formatSize(r.total)}</span>
              <span class="meter" aria-hidden="true"><i style="width:{pct(r.total - r.free, r.total)}%"></i></span>
            {/if}
          </span>
        </button>
      {/each}
    </div>
  {/if}

  {#if places.length}
    <div class="side-group">
      <div class="side-title">Places</div>
      {#each places as r (r.id)}
        <button class="nav" class:on={here(r.path)} onclick={() => go(r.path)}>
          <Icon name={r.label === 'Downloads' ? 'download' : r.label === 'Documents' ? 'text' : r.label === 'Camera' || r.label === 'Pictures' ? 'image' : r.label === 'Music' ? 'audio' : r.label === 'Movies' || r.label === 'Videos' ? 'video' : 'folder'} size={22} />
          <span class="grow label">{r.label}</span>
        </button>
      {/each}
    </div>
  {/if}

  <div class="side-group">
    <div class="side-title">Cloud</div>
    <button class="nav" class:on={kindOf(app.path) === 'pcloud' && app.view === 'files'} onclick={openPCloud}>
      <Icon name="cloud" size={22} />
      <span class="grow">
        <span class="label" style="display:block">pCloud</span>
        <span class="sub" style="display:block">{settings.pcloud ? app.pcloudUser?.email || settings.pcloud.email : 'Not signed in'}</span>
      </span>
    </button>
    <button class="nav" class:on={kindOf(app.path) === 'mega' && app.view === 'files'} onclick={openMega}>
      <Icon name="cloud" size={22} />
      <span class="grow">
        <span class="label" style="display:block">MEGA</span>
        <span class="sub" style="display:block">{settings.mega ? app.megaUser?.email || settings.mega.email : 'Not signed in'}</span>
      </span>
    </button>
  </div>

  {#if settings.bookmarks.length}
    <div class="side-group">
      <div class="side-title">Bookmarks</div>
      {#each settings.bookmarks as b (b.path)}
        <div style="display:flex;align-items:center">
          <button class="nav grow" class:on={here(b.path)} onclick={() => go(b.path)} style="flex:1;min-width:0">
            <Icon name="bookmark" size={20} fill />
            <span class="grow label">{b.label}</span>
          </button>
          <button class="btn-i" aria-label="Remove bookmark {b.label}" onclick={() => set('bookmarks', settings.bookmarks.filter((x) => x.path !== b.path))}><Icon name="close" size={16} /></button>
        </div>
      {/each}
    </div>
  {/if}

  <div class="side-foot">
    <button class="nav" class:on={app.view === 'trash'} onclick={() => void showTrash()}>
      <Icon name="bin" size={22} />
      <span class="grow label">{app.status?.platform === 'windows' ? 'Recycle Bin' : 'Bin'}</span>
    </button>
    <button class="nav" onclick={() => ((app.settingsOpen = true), (app.sidebarOpen = false))}>
      <Icon name="sliders" size={22} />
      <span class="grow label">Settings</span>
    </button>
  </div>
</aside>
{#if app.sidebarOpen}<button class="side-scrim only-narrow" aria-label="Close menu" onclick={() => (app.sidebarOpen = false)}></button>{/if}
