<script lang="ts">
  import {
    app, selected, selectedEntries, clearSelection, selectAll, visibleEntries, copySelected, deleteSelected, renameEntry, shareSelected,
    compressSelected, paste, clearClipboard, cancelJob, dropJob, showProperties, extractHere, openWith,
  } from '../lib/app.svelte';
  import { isArchiveName, plural } from '../lib/format';
  import { kindOf, basename } from '../lib/paths';
  import Icon from './Icon.svelte';

  const sel = $derived(selectedEntries());
  const one = $derived(sel.length === 1 ? sel[0] : null);
  const k = $derived(kindOf(app.path));
  const readOnly = $derived(k === 'archive');
  const clipHere = $derived(app.clipboard && k !== 'archive');
  const pct = (j: (typeof app.jobs)[number]) => (j.total > 0 ? Math.min(100, Math.round((j.done / j.total) * 100)) : j.filesTotal > 0 ? Math.round((j.files / j.filesTotal) * 100) : 0);
</script>

<div class="dock">
  {#if app.jobs.length}
    <div class="jobs" aria-live="polite">
      {#each app.jobs as j (j.id)}
        <div class="job" class:error={j.state === 'error'}>
          <span class="jt">{j.state === 'done' ? 'Done · ' : j.state === 'cancelled' ? 'Cancelled · ' : ''}{j.title}</span>
          {#if j.state === 'running'}
            <button class="btn-i" style="width:36px;height:36px" aria-label="Cancel" onclick={() => void cancelJob(j.id)}><Icon name="close" size={18} /></button>
          {:else}
            <button class="btn-i" style="width:36px;height:36px" aria-label="Dismiss" onclick={() => dropJob(j.id)}><Icon name="close" size={18} /></button>
          {/if}
          <span class="js">{j.state === 'error' ? j.error : j.name}</span>
          {#if j.state === 'running'}<span class="bar2"><i style="width:{pct(j)}%"></i></span>{/if}
        </div>
      {/each}
    </div>
  {/if}

  {#if sel.length}
    <div class="countbar">
      <span class="num">{plural(sel.length, 'item')} selected</span>
      <button aria-label="Select all" onclick={() => selectAll(visibleEntries())}><Icon name="select-all" size={20} /></button>
      <button aria-label="Clear selection" onclick={clearSelection}><Icon name="close" size={20} /></button>
    </div>
    <div class="actions" role="toolbar" aria-label="Actions for the selection">
      <button class="act" onclick={() => copySelected(false)}><Icon name="copy" size={22} />Copy</button>
      <button class="act" disabled={readOnly} onclick={() => copySelected(true)}><Icon name="cut" size={22} />Cut</button>
      <button class="act danger" disabled={readOnly} onclick={() => void deleteSelected()}><Icon name="trash" size={22} />Delete</button>
      {#if one && !readOnly}<button class="act" onclick={() => void renameEntry(one)}><Icon name="edit" size={22} />Rename</button>{/if}
      {#if one && !one.isDir && isArchiveName(one.name) && k === 'local'}<button class="act primary" onclick={() => void extractHere(one)}><Icon name="download" size={22} />Extract</button>{/if}
      {#if k === 'local'}<button class="act" onclick={() => void compressSelected()}><Icon name="archive-add" size={22} />Compress</button>{/if}
      {#if k === 'local'}<button class="act" onclick={() => void shareSelected()}><Icon name="share" size={22} />Share</button>{/if}
      {#if one && !one.isDir}<button class="act" onclick={() => void openWith(one)}><Icon name="external" size={22} />Open with</button>{/if}
      <button class="act" onclick={showProperties}><Icon name="info" size={22} />Details</button>
    </div>
  {:else if app.clipboard && app.view === 'files'}
    <div class="actions" role="toolbar" aria-label="Paste">
      <span style="display:flex;align-items:center;gap:8px;padding:0 10px 0 12px;max-width:46vw">
        <Icon name={app.clipboard.mode === 'cut' ? 'cut' : 'copy'} size={20} />
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{app.clipboard.items.length === 1 ? basename(app.clipboard.items[0].path) : plural(app.clipboard.items.length, 'item')}</span>
      </span>
      <button class="act primary" disabled={!clipHere} onclick={() => void paste()}><Icon name="paste" size={22} />Paste here</button>
      <button class="act" aria-label="Forget the clipboard" onclick={clearClipboard}><Icon name="close" size={22} />Cancel</button>
    </div>
  {/if}
</div>
