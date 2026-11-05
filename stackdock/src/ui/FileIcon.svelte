<script lang="ts">
  import { bridge } from '../lib/bridge.ts';
  import { extHue, wantsThumbnail } from '../lib/stackdata.ts';
  import type { Entry } from '../lib/types.ts';
  import Glyph from './Glyph.svelte';

  let { entry, size = 56, thumb = true }: { entry: Entry; size?: number; thumb?: boolean } = $props();

  let url = $state('');
  let failed = $state(false);

  $effect(() => {
    const path = entry.path;
    const px = size * Math.ceil(window.devicePixelRatio || 1);
    const wantThumb = thumb && wantsThumbnail(entry);
    let live = true;
    url = '';
    failed = false;
    bridge
      .getIcon(path, px, wantThumb)
      .then((u) => {
        if (live) url = u;
      })
      .catch(() => {
        if (live) failed = true;
      });
    return () => {
      live = false;
    };
  });

  const hue = $derived(extHue(entry.ext));
</script>

<span class="fi" style:width="{size}px" style:height="{size}px">
  {#if url}
    <img src={url} alt="" draggable="false" />
  {:else if entry.isDir}
    <span class="tile folder" style:color="#e8b44c"><Glyph name="folder" size={size * 0.78} /></span>
  {:else}
    <span class="tile doc" style:--h={hue} class:pending={!failed}>
      <i>{entry.ext.slice(0, 4) || '·'}</i>
    </span>
  {/if}
</span>

<style>
  .fi {
    display: inline-grid;
    place-items: center;
    flex: none;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.28));
    pointer-events: none;
  }
  .tile {
    display: grid;
    place-items: center;
  }
  .doc {
    width: 72%;
    height: 90%;
    border-radius: 7px;
    background: linear-gradient(160deg, hsl(var(--h) 70% 62%), hsl(var(--h) 65% 46%));
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
  }
  .doc.pending {
    opacity: 0.55;
  }
  .doc i {
    font-style: normal;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.02em;
    color: #fff;
    text-transform: uppercase;
  }
</style>
