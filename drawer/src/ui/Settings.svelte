<script lang="ts">
  import { app, msg, pcloudSignOut, toast, openPCloud, megaSignOut, openMega } from '../lib/app.svelte';
  import { settings, set, save } from '../lib/settings.svelte';
  import { THEMES } from '../lib/themes';
  import { createGist, pull, push, syncConfigured } from '../lib/sync';
  import { formatSize } from '../lib/format';
  import { engine } from '../lib/engine';
  import Icon from './Icon.svelte';

  let syncing = $state(false);
  let note = $state('');

  async function makeGist() {
    syncing = true;
    try {
      settings.gistId = await createGist();
      save();
      note = 'Sync is set up. Paste this token and Gist ID on your other devices.';
    } catch (e) {
      note = msg(e);
    }
    syncing = false;
  }
  async function syncNow() {
    syncing = true;
    try {
      const changed = await pull();
      if (!changed) await push();
      note = changed ? 'Brought in newer settings from another device.' : 'Settings sent. Everything is in step.';
    } catch (e) {
      note = msg(e);
    }
    syncing = false;
  }
  const swatch = (t: (typeof THEMES)[number]) => [t.day.bg, t.day.accent, t.night.bg, t.night.accent, t.night.text];
</script>

<div class="page" role="dialog" aria-modal="true" aria-label="Settings">
  <header class="bar" style="position:sticky;top:0;z-index:2">
    <button class="btn-i" aria-label="Close settings" onclick={() => (app.settingsOpen = false)}><Icon name="back" /></button>
    <span class="bar-title">Settings</span>
  </header>
  <div class="page-in">
    <section class="group">
      <h3>Look</h3>
      <div class="seg" role="radiogroup" aria-label="Day or Night">
        {#each [['auto', 'Auto', 'auto'], ['day', 'Day', 'sun'], ['night', 'Night', 'moon']] as [v, l, ic]}
          <button role="radio" aria-checked={settings.mode === v} class:on={settings.mode === v} onclick={() => set('mode', v as 'auto' | 'day' | 'night')}><Icon name={ic} size={18} /> {l}</button>
        {/each}
      </div>
      <div class="themes" role="radiogroup" aria-label="Theme">
        {#each THEMES as t (t.id)}
          <button class="tcard" role="radio" aria-checked={settings.theme === t.id} class:on={settings.theme === t.id} onclick={() => set('theme', t.id)}>
            <span class="swatches">{#each swatch(t) as c}<i style="background:{c}"></i>{/each}</span>
            <span class="tn" style="font-family:{t.display};font-weight:{t.displayWeight};text-transform:{t.displayCase};letter-spacing:{t.displayTracking}">{t.name}</span>
            <span class="ta">{t.about}</span>
          </button>
        {/each}
      </div>
    </section>

    <section class="group">
      <h3>Browsing</h3>
      <div class="panel">
        {#each [['thumbnails', 'Thumbnails', 'Pictures, videos, PDFs and apps show a preview'], ['showHidden', 'Show hidden files', 'Names that start with a dot'], ['foldersFirst', 'Folders first', 'Keep folders above files when sorting']] as [k, l, s]}
          <button class="setrow" style="width:100%" role="switch" aria-checked={settings[k as 'thumbnails']} onclick={() => set(k as 'thumbnails', !settings[k as 'thumbnails'])}>
            <span class="grow"><span style="display:block">{l}</span><span class="sub">{s}</span></span><span class="sw" class:on={settings[k as 'thumbnails']}></span>
          </button>
        {/each}
        <div class="setrow">
          <span class="grow"><span style="display:block">View</span></span>
          <div class="seg" style="min-width:170px">
            <button class:on={settings.view === 'list'} onclick={() => set('view', 'list')}><Icon name="list" size={18} /> List</button>
            <button class:on={settings.view === 'grid'} onclick={() => set('view', 'grid')}><Icon name="grid" size={18} /> Grid</button>
          </div>
        </div>
        <div class="setrow">
          <span class="grow"><span style="display:block">Start in</span><span class="sub">{settings.startPath || 'The folder you were last in'}</span></span>
          {#if settings.startPath}
            <button class="btn" onclick={() => set('startPath', '')}>Last folder</button>
          {:else}
            <button class="btn" onclick={() => set('startPath', app.path)}>Use current folder</button>
          {/if}
        </div>
      </div>
    </section>

    <section class="group">
      <h3>Deleting</h3>
      <div class="panel">
        {#each [['useTrash', 'Use the bin', 'Deleted files wait in a bin you can restore from'], ['confirmDelete', 'Ask before deleting', 'Show a confirmation first']] as [k, l, s]}
          <button class="setrow" style="width:100%" role="switch" aria-checked={settings[k as 'useTrash']} onclick={() => set(k as 'useTrash', !settings[k as 'useTrash'])}>
            <span class="grow"><span style="display:block">{l}</span><span class="sub">{s}</span></span><span class="sw" class:on={settings[k as 'useTrash']}></span>
          </button>
        {/each}
      </div>
    </section>

    <section class="group">
      <h3>pCloud</h3>
      <div class="panel">
        {#if settings.pcloud}
          <div class="setrow">
            <span class="grow"><span style="display:block">{app.pcloudUser?.email || settings.pcloud.email}</span>
              {#if app.pcloudUser?.quota}<span class="sub num">{formatSize(app.pcloudUser.used)} used of {formatSize(app.pcloudUser.quota)}</span>{/if}</span>
            <button class="btn" onclick={pcloudSignOut}>Sign out</button>
          </div>
        {:else}
          <div class="setrow"><span class="grow"><span style="display:block">Not signed in</span><span class="sub">Browse, upload and download your pCloud files</span></span><button class="btn primary" onclick={() => ((app.settingsOpen = false), openPCloud())}>Sign in</button></div>
        {/if}
      </div>
    </section>

    <section class="group">
      <h3>MEGA</h3>
      <div class="panel">
        {#if settings.mega}
          <div class="setrow">
            <span class="grow"><span style="display:block">{app.megaUser?.email || settings.mega.email}</span>
              {#if app.megaUser?.quota}<span class="sub num">{formatSize(app.megaUser.used)} used of {formatSize(app.megaUser.quota)}</span>{/if}</span>
            <button class="btn" onclick={megaSignOut}>Sign out</button>
          </div>
        {:else}
          <div class="setrow"><span class="grow"><span style="display:block">Not signed in</span><span class="sub">Browse, upload and download your MEGA files</span></span><button class="btn primary" onclick={() => ((app.settingsOpen = false), openMega())}>Sign in</button></div>
        {/if}
      </div>
    </section>

    <section class="group">
      <h3>Sync between devices</h3>
      <p style="margin:0;color:var(--muted)">Look, view, sort and bookmarks follow you through a secret GitHub Gist. Paste a token with only the <b>gist</b> scope. Your pCloud and MEGA sign-ins and the token never leave this device.</p>
      <div class="panel" style="padding:12px 14px;display:flex;flex-direction:column;gap:12px">
        <div class="field"><label for="gt">GitHub token</label><input id="gt" class="input" type="password" bind:value={settings.gistToken} onchange={() => save()} autocomplete="off" spellcheck="false" /></div>
        <div class="field"><label for="gi">Gist ID</label><input id="gi" class="input num" bind:value={settings.gistId} onchange={() => save()} autocomplete="off" spellcheck="false" placeholder="Leave empty to create one" /></div>
        <div class="row-btns" style="justify-content:flex-start">
          {#if !settings.gistId}<button class="btn primary" disabled={!settings.gistToken || syncing} onclick={makeGist}>Create sync Gist</button>{/if}
          <button class="btn" disabled={!syncConfigured() || syncing} onclick={syncNow}><Icon name="sync" size={18} /> Sync now</button>
        </div>
        {#if note}<p style="margin:0" role="status">{note}</p>{/if}
      </div>
    </section>

    <section class="group">
      <h3>About</h3>
      <div class="panel">
        <div class="setrow"><span class="grow">Drawer</span><span class="num sub">{__APP_VERSION__}</span></div>
        {#if app.status?.platform === 'android'}
          <div class="setrow"><span class="grow"><span style="display:block">All files access</span><span class="sub">{app.status.allFiles ? 'Allowed' : 'Not allowed'}</span></span><button class="btn" onclick={() => void engine.openAllFilesSettings()}>Open setting</button></div>
        {/if}
      </div>
    </section>
  </div>
</div>
