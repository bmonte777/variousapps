<script lang="ts">
  import type { AppSpec } from '../../lib/core/discovery';
  import { fmtBytes, fmtDate, fmtDateTime } from '../../lib/core/dates';
  import { catalog } from '../../lib/catalog.svelte';
  import { isAndroid, launchApp, Native, openExternal, platform } from '../../lib/platform';
  import { shared } from '../../lib/settings.svelte';
  import { store } from '../../lib/store.svelte';
  import { ui } from '../../lib/ui.svelte';
  import { BUILD_WORD, cardState, stateWord } from '../../lib/words';
  import AppIcon from '../AppIcon.svelte';
  import Icon from '../Icon.svelte';

  let { app }: { app: AppSpec } = $props();

  const v = $derived(catalog.verdicts[app.id]);
  const asset = $derived(platform === 'android' ? app.android : app.windows);
  const other = $derived(platform === 'android' ? app.windows : app.android);
  const st = $derived(cardState(v?.state, app.lastRun?.state));
  const job = $derived(catalog.jobs[app.id]);
  const pinned = $derived(store.me.pins.includes(app.id));
  const hidden = $derived(store.me.hidden.includes(app.id));
  const ch = $derived(catalog.changes[app.id]);
  const installed = $derived(v && v.state !== 'missing' && v.state !== 'nobuild');

  $effect(() => {
    void app.id;
    void v?.installedBuild;
    catalog.loadChanges(app);
  });

  const pct = $derived(job && job.total ? Math.min(100, Math.round((job.received / job.total) * 100)) : 0);
</script>

<article class="detail-page">
  <header class="head">
    {#if !ui.wide}
      <button class="icon-btn" aria-label="Back to apps" onclick={() => (ui.selApp = null)}><Icon name="back" /></button>
    {/if}
    <AppIcon {app} size={64} />
    <div class="grow">
      <h1>{app.name}</h1>
      <div class="row wrap small muted">
        <span>{app.repo}{app.folder ? ` › ${app.folder}` : ''}</span>
        <span class="chip">{app.private ? 'Private' : 'Public'}</span>
      </div>
    </div>
    <span class="chip s-{st}">{stateWord(ui.theme, shared.themeWords, st)}</span>
  </header>

  <section class="panel facts">
    <div><span class="label">Installed here</span><b>{v?.installedText ?? '—'}</b></div>
    <div><span class="label">Latest build</span><b>{v?.latestText ?? '—'}</b></div>
    <div><span class="label">Build date</span><b>{asset ? fmtDateTime(asset.updatedAt) : '—'}</b></div>
    <div>
      <span class="label">Last build</span>
      <b class="row" style="gap:7px"><span class="dot {app.lastRun?.state ?? 'none'}"></span>{app.lastRun ? `${BUILD_WORD[app.lastRun.state]} · #${app.lastRun.number}` : 'No runs'}</b>
    </div>
    <div><span class="label">File</span><b>{asset ? `${asset.name} · ${fmtBytes(asset.size)}` : 'none for this device'}</b></div>
    <div><span class="label">Compared by</span><b>{v?.how ?? '—'}</b></div>
  </section>

  {#if job}
    <section class="panel stack job {job.phase}" aria-live="polite">
      {#if job.phase === 'permission'}
        <h2>Allow Hangar to install apps</h2>
        <p class="muted">Android only installs downloaded apps from apps you allow. On HyperOS:</p>
        <ol class="steps">
          <li>Tap <b>Open the setting</b> below.</li>
          <li>Turn on <b>Allow from this source</b> (HyperOS may call it <b>Install unknown apps</b>).</li>
          <li>If HyperOS shows a warning, tap <b>OK</b>; if it counts down, wait and tap <b>Allow</b>.</li>
          <li>Press back to return to Hangar and tap <b>Update</b> again.</li>
        </ol>
        <div class="row wrap">
          <button class="btn primary" onclick={() => Native.openInstallPermission()}><Icon name="settings" />Open the setting</button>
          <button class="btn ghost" onclick={() => catalog.clearJob(app.id)}>Close</button>
        </div>
      {:else if job.phase === 'error'}
        <div class="row"><Icon name="warn" /><b class="grow">Could not update: {job.message}</b></div>
        <div class="row wrap">
          <button class="btn" onclick={() => catalog.install(app)}><Icon name="refresh" />Try again</button>
          <button class="btn ghost" onclick={() => catalog.clearJob(app.id)}>Close</button>
        </div>
      {:else}
        <div class="row"><span class="grow">{job.message}</span><span class="num small">{job.phase === 'download' ? `${pct}% · ${fmtBytes(job.received)}` : ''}</span></div>
        <div class="bar"><i style="width:{job.phase === 'download' ? pct : 100}%"></i></div>
        {#if job.phase === 'done'}
          <p class="small muted">
            {isAndroid ? 'If HyperOS asks, tap Update or Install. Hangar re-checks the version when you come back.' : 'Hangar re-checks the version once the installer has finished.'}
          </p>
          <button class="btn ghost small" onclick={() => { catalog.clearJob(app.id); catalog.refreshInstalled(); }}>Done</button>
        {/if}
      {/if}
    </section>
  {/if}

  <section class="actions row wrap">
    {#if asset}
      {#if v?.state === 'update'}
        <button class="btn update big" disabled={job?.phase === 'download'} onclick={() => catalog.install(app)}><Icon name="download" />Update to {v.latestText}</button>
      {:else if v?.state === 'missing'}
        <button class="btn primary big" disabled={job?.phase === 'download'} onclick={() => catalog.install(app)}><Icon name="download" />Install</button>
      {:else}
        <button class="btn" disabled={job?.phase === 'download'} onclick={() => catalog.install(app)}><Icon name="download" />Reinstall latest</button>
      {/if}
    {/if}
    {#if isAndroid && installed && app.androidId}
      <button class="btn" onclick={() => launchApp(app.androidId!)}><Icon name="open" />Open app</button>
    {/if}
    <button class="btn" onclick={() => openExternal(asset?.releaseUrl || app.releaseUrl)}><Icon name="external" />Open release page</button>
    <button class="btn" aria-pressed={pinned} onclick={() => { store.togglePin(app.id); catalog.pushWatch(); }}><Icon name={pinned ? 'unpin' : 'pin'} />{pinned ? 'Unpin' : 'Pin'}</button>
    <button class="btn" aria-pressed={hidden} onclick={() => { store.toggleHidden(app.id); catalog.pushWatch(); }}><Icon name={hidden ? 'eye' : 'eyeoff'} />{hidden ? 'Show on this device' : 'Hide on this device'}</button>
  </section>

  {#if !asset && other}
    <p class="small muted">This app has no {platform === 'android' ? 'Android' : 'Windows'} build — only a {platform === 'android' ? 'Windows' : 'Android'} one ({other.name}).</p>
  {/if}

  <section class="stack">
    <div class="row">
      <h2 class="grow">What changed</h2>
      <button class="icon-btn" aria-label="Reload what changed" onclick={() => catalog.loadChanges(app, true)}><span class:spin={ch?.loading}><Icon name="refresh" size={19} /></span></button>
    </div>
    <p class="small muted">
      {#if ch?.basis === 'build'}Commits to {app.folder ? `${app.folder}/` : 'this repo'} since the build you have installed.
      {:else if ch?.basis === 'date'}Commits since you installed it here (no build number to go by).
      {:else}Latest commits{app.folder ? ` to ${app.folder}/` : ''}.{/if}
      Lines marked “not built yet” are newer than the latest download.
    </p>
    {#if ch?.error}
      <p class="small err">Could not load commits: {ch.error}</p>
    {:else if ch && !ch.loading && !ch.entries.length}
      <p class="muted">Nothing new since your build.</p>
    {/if}
    <ol class="log">
      {#each ch?.entries ?? [] as e (e.sha)}
        <li class:unbuilt={!e.built}>
          <div class="row top">
            <a class="sha num" href={e.url} onclick={(ev) => { ev.preventDefault(); openExternal(e.url); }}>{e.short}</a>
            <span class="grow msg">{e.title}</span>
          </div>
          <div class="small muted num">{fmtDate(e.date)} {e.built ? '' : '· not built yet'}</div>
          {#if e.body}<details><summary class="small">More</summary><pre>{e.body}</pre></details>{/if}
        </li>
      {/each}
    </ol>
  </section>
</article>

<style>
  .detail-page {
    padding: 16px 16px 40px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    max-width: 900px;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .head h1 {
    font-size: 26px;
  }
  :global([data-theme='bay']) .head h1 {
    font-size: 34px;
  }
  .big {
    min-height: 52px;
    font-size: 16.5px;
  }
  .actions {
    gap: 10px;
  }
  .job.error {
    border-color: var(--fail);
  }
  .log {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
  }
  .log li {
    padding: 10px 0;
    border-top: 1px solid var(--line);
  }
  .log li.unbuilt {
    opacity: 0.7;
  }
  .row.top {
    align-items: baseline;
  }
  .sha {
    font-size: 13px;
    min-width: 62px;
  }
  .msg {
    overflow-wrap: anywhere;
  }
  pre {
    white-space: pre-wrap;
    font-family: var(--font-num);
    font-size: 12.5px;
    margin: 6px 0 0;
    color: var(--muted);
  }
  summary {
    cursor: pointer;
    min-height: 32px;
    display: flex;
    align-items: center;
  }
  .err {
    color: var(--fail);
  }
  .spin {
    display: inline-flex;
    animation: spin 1.1s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
