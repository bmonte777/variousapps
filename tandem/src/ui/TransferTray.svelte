<script lang="ts">
  import { api } from '../lib/api';
  import { bytes } from '../lib/format';
  import { app, deviceName } from '../lib/state.svelte';
  import Icon from './Icon.svelte';

  let collapsed = $state(false);
  const list = $derived(app.transfers.slice(0, 6));
  const running = $derived(app.transfers.filter((t) => t.state === 'running').length);

  function clearFinished() {
    app.transfers = app.transfers.filter((t) => t.state === 'running');
  }
  function pct(t: (typeof app.transfers)[number]) {
    return t.totalBytes ? Math.min(100, (t.doneBytes / t.totalBytes) * 100) : t.state === 'done' ? 100 : 0;
  }
</script>

{#if app.transfers.length}
  <aside class="tray" aria-label="Copies in progress">
    <header>
      <button class="title" onclick={() => (collapsed = !collapsed)}>
        <span class="chev" class:up={collapsed}><Icon name="chevronDown" size={14} /></span>
        {running ? `Copying ${running === 1 ? 'one item' : running + ' jobs'}` : 'Copies finished'}
      </button>
      {#if !running}<button class="btn ghost small" onclick={clearFinished}>Clear</button>{/if}
    </header>
    {#if !collapsed}
      <ul>
        {#each list as t (t.id)}
          <li class={t.state}>
            <span class="dir"><Icon name={t.kind === 'upload' ? 'upload' : 'download'} size={15} /></span>
            <div class="info">
              <div class="line">
                <strong>{t.label}</strong>
                <span class="muted">{t.kind === 'upload' ? `to ${deviceName(t.serial)}` : 'to this PC'}</span>
              </div>
              {#if t.state === 'running'}
                <div class="bar"><span style:width="{pct(t)}%"></span></div>
                <div class="line muted small-text">
                  <span class="mono">{bytes(t.doneBytes)} / {bytes(t.totalBytes)}</span>
                  {#if t.filesTotal > 1}<span>File {Math.min(t.filesDone + 1, t.filesTotal)} of {t.filesTotal}</span>{/if}
                </div>
              {:else if t.state === 'done'}
                <div class="line small-text ok">Done, {t.filesTotal === 1 ? 'one file' : `${t.filesTotal} files`} ({bytes(t.totalBytes)})</div>
              {:else if t.state === 'cancelled'}
                <div class="line small-text muted">Cancelled</div>
              {:else}
                <div class="line small-text err">{t.error}</div>
              {/if}
            </div>
            {#if t.state === 'running'}
              <button class="icon-btn" onclick={() => api.cancelTransfer(t.id)} title="Cancel"><Icon name="x" size={15} /></button>
            {:else if t.state === 'done' && t.kind === 'download' && t.localDir}
              <button class="icon-btn" onclick={() => (t.saved[0] ? api.reveal(t.saved[0]) : api.openFolder(t.localDir!))} title="Show in folder"><Icon name="open" size={15} /></button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </aside>
{/if}

<style>
  .tray {
    position: fixed;
    right: 16px;
    bottom: 16px;
    z-index: 90;
    width: 340px;
    border-radius: var(--radius);
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow);
    overflow: hidden;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 8px 6px 4px;
    border-bottom: 1px solid var(--line);
  }
  .title {
    display: flex;
    align-items: center;
    gap: 6px;
    border: none;
    background: none;
    font-weight: 650;
    font-size: 13px;
    padding: 4px 6px;
  }
  .chev {
    display: block;
    transition: transform 150ms;
  }
  .chev.up {
    transform: rotate(180deg);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 4px;
    max-height: 320px;
    overflow: auto;
  }
  li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px;
  }
  .dir {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: 50%;
    background: var(--surface-2);
    color: var(--text-2);
    flex: none;
  }
  .running .dir {
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 14%, transparent);
  }
  .info {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 3px;
  }
  .line {
    display: flex;
    gap: 8px;
    justify-content: space-between;
    align-items: baseline;
    min-width: 0;
  }
  .line strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
  }
  .small-text {
    font-size: 12px;
    justify-content: flex-start;
  }
  .muted {
    color: var(--text-2);
    font-size: 12px;
    white-space: nowrap;
  }
  .ok {
    color: var(--ok);
  }
  .err {
    color: var(--danger);
  }
  .bar {
    height: 4px;
    border-radius: 2px;
    background: var(--surface-2);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 120ms linear;
  }
  .small {
    min-height: 26px;
    padding: 0 10px;
    font-size: 12.5px;
  }
</style>
