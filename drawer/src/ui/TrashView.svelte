<script lang="ts">
  import { app, emptyTrash, restoreTrash, back } from '../lib/app.svelte';
  import { fileKind, formatDate, formatSize, plural } from '../lib/format';
  import Icon from './Icon.svelte';

  const win = $derived(app.status?.platform === 'windows');
</script>

<div class="main" style="flex:1">
  <header class="bar">
    <button class="btn-i" aria-label="Back to files" onclick={() => back()}><Icon name="back" /></button>
    <span class="bar-title">{win ? 'Recycle Bin' : 'Bin'}</span>
    {#if app.trash.length}<button class="btn" onclick={() => void emptyTrash([])}><Icon name="trash" size={18} /> Empty</button>{/if}
  </header>
  <div class="list">
    {#if !app.trash.length}
      <div class="state"><Icon name="bin" size={36} /><h2>The bin is empty</h2><p>Things you delete wait here until you empty the bin or bring them back.</p></div>
    {:else}
      <div class="state" style="padding:14px 18px 6px;place-items:start;text-align:left"><p>{plural(app.trash.length, 'item')} in the bin.</p></div>
      {#each app.trash as t (t.id)}
        <div class="trashrow">
          <span class="lead {fileKind(t.name, t.isDir)}"><Icon name={t.isDir ? 'folder' : 'file'} size={22} fill={t.isDir} /></span>
          <span style="min-width:0">
            <span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--font-data)">{t.name}</span>
            <span class="num" style="display:block;font-size:12.5px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{formatSize(t.size)} · deleted {formatDate(t.deleted)} · from {t.origin}</span>
          </span>
          <span style="display:flex">
            <button class="btn-i" aria-label="Restore {t.name}" onclick={() => void restoreTrash([t.id])}><Icon name="restore" /></button>
            <button class="btn-i" aria-label="Delete {t.name} for good" style="color:var(--danger)" onclick={() => void emptyTrash([t.id])}><Icon name="trash" /></button>
          </span>
        </div>
      {/each}
    {/if}
  </div>
</div>
