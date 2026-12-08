<script lang="ts">
  import { app, viewUrl, viewText, openWith, msg } from '../lib/app.svelte';
  import { viewable } from '../lib/format';
  import Icon from './Icon.svelte';

  const v = $derived(app.viewer);
  const cur = $derived(v ? v.entries[v.index] : null);
  const kind = $derived(cur ? viewable(cur.name) : null);
  let url = $state('');
  let text = $state('');
  let note = $state('');
  let busy = $state(false);

  $effect(() => {
    url = '';
    text = '';
    note = '';
    const e = cur;
    if (!e) return;
    let dead = false;
    busy = true;
    void (async () => {
      try {
        if (kind === 'text') {
          const r = await viewText(e);
          if (!dead) {
            text = r.text;
            note = r.truncated ? 'Showing the first part of this file.' : '';
          }
        } else {
          const u = await viewUrl(e);
          if (!dead) url = u;
        }
      } catch (err) {
        if (!dead) note = msg(err);
      } finally {
        if (!dead) busy = false;
      }
    })();
    return () => (dead = true);
  });

  function step(n: number) {
    if (!app.viewer) return;
    const i = app.viewer.index + n;
    if (i >= 0 && i < app.viewer.entries.length) app.viewer.index = i;
  }
  let sx = 0;
  function down(e: PointerEvent) {
    sx = e.clientX;
  }
  function up(e: PointerEvent) {
    const dx = e.clientX - sx;
    if (Math.abs(dx) > 70) step(dx < 0 ? 1 : -1);
  }
  function key(e: KeyboardEvent) {
    if (!app.viewer) return;
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
  }
</script>

<svelte:window onkeydown={key} />

{#if v && cur}
  <div class="viewer" role="dialog" aria-modal="true" aria-label={cur.name}>
    <div class="vbar">
      <button class="btn-i" aria-label="Close" onclick={() => (app.viewer = null)}><Icon name="back" /></button>
      <span class="vname">{cur.name}{#if v.entries.length > 1}<span class="num" style="opacity:.7"> · {v.index + 1}/{v.entries.length}</span>{/if}</span>
      <button class="btn-i" aria-label="Open with another app" onclick={() => void openWith(cur)}><Icon name="external" /></button>
    </div>
    <div class="stage" onpointerdown={down} onpointerup={up} role="presentation">
      {#if kind === 'text'}
        <pre>{text}{#if note}{'\n\n'}— {note}{/if}</pre>
      {:else if url && kind === 'image'}
        <img src={url} alt={cur.name} />
      {:else if url && kind === 'video'}
        <!-- svelte-ignore a11y_media_has_caption -->
        <video src={url} controls autoplay playsinline></video>
      {:else if url && kind === 'audio'}
        <div style="display:grid;gap:18px;place-items:center;width:100%"><Icon name="audio" size={64} /><audio src={url} controls autoplay></audio></div>
      {:else if busy}
        <span style="opacity:.7">Opening…</span>
      {:else}
        <span style="opacity:.8;padding:24px;text-align:center">{note || 'Could not show this file.'}</span>
      {/if}
    </div>
    {#if v.index > 0}<button class="vnav l" aria-label="Previous" onclick={() => step(-1)}><Icon name="back" size={30} /></button>{/if}
    {#if v.index < v.entries.length - 1}<button class="vnav r" aria-label="Next" onclick={() => step(1)}><Icon name="right" size={30} /></button>{/if}
  </div>
{/if}
