<script lang="ts">
  import { allPending, type PendingLog } from '../../lib/db';
  import { importLogs, importState, retryPending } from '../../lib/importer.svelte';
  import { matchMediaToAllFlights, MEDIA_EXT } from '../../lib/media';
  import { isAndroid, isTauri, pickFiles, pickFolder } from '../../lib/platform';
  import { settings } from '../../lib/settings.svelte';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';

  let pending = $state<PendingLog[]>([]);
  let mediaMsg = $state('');

  async function refresh() {
    pending = await allPending();
  }
  $effect(() => {
    void importState.pending;
    refresh();
  });

  async function files() {
    const list = await pickFiles(['.txt'], true);
    if (list.length) await importLogs(list);
  }
  async function folder() {
    const list = await pickFolder(['.txt']);
    if (list.length) await importLogs(list);
    else ui.say('No .txt flight records found in that folder', 'info');
  }
  async function media() {
    const list = await pickFiles(MEDIA_EXT, true);
    if (!list.length) return;
    mediaMsg = 'Reading…';
    try {
      const r = await matchMediaToAllFlights(list, (m) => (mediaMsg = m));
      mediaMsg = `${r.added} matched to flights${r.unmatched ? ` · ${r.unmatched} not from any logged flight` : ''}`;
    } catch (e) {
      mediaMsg = (e as Error).message;
    }
  }
</script>

<div class="head"><h1>Import</h1></div>

<div class="card stack">
  <div class="row"><Icon name="drone" size={26} /><h3 class="grow">DJI flight records</h3></div>
  <p class="muted small">Pick as many <b>DJIFlightRecord_….txt</b> files as you like — or the whole FlightRecord folder. Files already in the logbook are skipped, so importing the full folder again is safe.</p>
  <div class="row wrap">
    {#if isTauri}
      <button class="btn primary" onclick={folder} disabled={importState.running}><Icon name="folder" size={18} /> Choose FlightRecord folder</button>
      <button class="btn" onclick={files} disabled={importState.running}><Icon name="file" size={18} /> Choose files</button>
    {:else}
      <button class="btn primary" onclick={files} disabled={importState.running}><Icon name="file" size={18} /> Choose flight records</button>
      {#if !isAndroid}<button class="btn" onclick={folder} disabled={importState.running}><Icon name="folder" size={18} /> Folder</button>{/if}
    {/if}
  </div>
  {#if isTauri}<p class="muted xs">You can also drag the FlightRecord folder (or files) onto this window.</p>{/if}
  {#if !settings.djiApiKey}
    <div class="note"><Icon name="alert" size={16} /> Recent logs are encrypted. Add your DJI developer key in <button class="link" onclick={() => ui.go('settings')}>Settings</button> first — decoding a new flight needs internet once.</div>
  {/if}

  {#if importState.running || importState.total}
    <div class="progress">
      <div class="bar"><span style="width:{importState.total ? (importState.done / importState.total) * 100 : 0}%"></span></div>
      <div class="num small">
        {#if importState.running}Reading {importState.done + 1} of {importState.total} · {importState.current}{:else}Done — {importState.total} files{/if}
      </div>
      <div class="chips row wrap">
        <span class="chip">{importState.added} new</span>
        <span class="chip">{importState.skipped} already in</span>
        {#if importState.noFlight}<span class="chip">{importState.noFlight} without take-off</span>{/if}
        {#if importState.waitingKey}<span class="chip warn">{importState.waitingKey} need DJI key</span>{/if}
        {#if importState.waitingNet}<span class="chip warn">{importState.waitingNet} wait for internet</span>{/if}
        {#if importState.errors.length}<span class="chip err">{importState.errors.length} failed</span>{/if}
      </div>
      {#each importState.errors.slice(0, 6) as e (e.file)}<div class="xs err">{e.file}: {e.message}</div>{/each}
      {#if !importState.running && importState.added}<button class="btn small" onclick={() => ui.go('flights')}>Show flights</button>{/if}
    </div>
  {/if}
</div>

{#if pending.length}
  <div class="section">
    <div class="row"><span class="label grow">Waiting to decode · {pending.length}</span><button class="btn small" onclick={async () => { const n = await retryPending(); ui.say(n ? `${n} decoded` : 'Still waiting', n ? 'ok' : 'info'); refresh(); }}>Retry now</button></div>
    <div class="list">
      {#each pending.slice(0, 20) as p (p.hash)}
        <div class="item"><span class="grow"><span class="t small">{p.fileName}</span><br /><span class="s">{p.message}</span></span></div>
      {/each}
    </div>
  </div>
{/if}

<div class="card stack section">
  <div class="row"><Icon name="image" size={26} /><h3 class="grow">Photos and videos</h3></div>
  <p class="muted small">Pick drone photos and videos (with their <b>.SRT</b> files), and files from the A7R V or X5. Each one goes to the flight it was shot on. To add to one flight only, open it and use “Add photos / videos”.</p>
  <div class="row"><button class="btn" onclick={media} disabled={!!mediaMsg && mediaMsg.endsWith('…')}><Icon name="image" size={18} /> Match media to flights</button></div>
  {#if mediaMsg}<div class="small">{mediaMsg}</div>{/if}
  <p class="muted xs">Only small previews are kept — your original files stay where they are.</p>
</div>

<style>
  .head {
    margin: 6px 0 12px;
  }
  .small {
    font-size: 14px;
  }
  .xs {
    font-size: 12.5px;
  }
  p {
    margin: 0;
  }
  .note {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    font-size: 13.5px;
    padding: 8px 10px;
    border-radius: var(--radius);
    background: color-mix(in srgb, var(--warn) 14%, transparent);
  }
  .link {
    border: 0;
    background: none;
    padding: 0;
    color: var(--accent-text);
    font-weight: 700;
    text-decoration: underline;
  }
  .progress {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .bar {
    height: 8px;
    border-radius: 4px;
    background: var(--line);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 0.2s;
  }
  .chip.warn {
    border-color: var(--warn);
    color: var(--warn);
  }
  .chip.err,
  .err {
    color: var(--danger);
  }
</style>
