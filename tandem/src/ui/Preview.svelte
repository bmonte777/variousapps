<script lang="ts">
  import { onMount } from 'svelte';
  import { api, fileUrl, type Entry } from '../lib/api';
  import { bytes, kindOf, when } from '../lib/format';
  import Icon from './Icon.svelte';

  let {
    serial,
    entry,
    list,
    onclose,
    onopen,
    onsave,
    onchange,
  }: {
    serial: string;
    entry: Entry;
    list: Entry[];
    onclose: () => void;
    onopen: (e: Entry) => void;
    onsave: (e: Entry) => void;
    onchange: (e: Entry) => void;
  } = $props();

  let src = $state<string | null>(null);
  let error = $state('');
  let loading = $state(true);
  const isVideo = $derived(kindOf(entry.name, false) === 'video');

  $effect(() => {
    const e = entry;
    src = null;
    error = '';
    loading = true;
    let cancelled = false;
    api
      .preview(serial, e)
      .then((p) => {
        if (!cancelled) src = fileUrl(p);
      })
      .catch((err) => {
        if (!cancelled) error = String(err);
      })
      .finally(() => {
        if (!cancelled) loading = false;
      });
    return () => (cancelled = true);
  });

  const index = $derived(list.findIndex((x) => x.path === entry.path));
  function step(d: number) {
    const n = list[index + d];
    if (n) onchange(n);
  }

  onMount(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        onclose();
      } else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="viewer" onclick={onclose}>
  <header onclick={(e) => e.stopPropagation()}>
    <div class="title">
      <strong>{entry.name}</strong>
      <span class="muted mono">{bytes(entry.size)}</span>
      <span class="muted">{when(entry.mtime)}</span>
    </div>
    <span class="muted mono">{index + 1} / {list.length}</span>
    <button class="btn" onclick={() => onsave(entry)}><Icon name="download" size={15} />Copy to PC</button>
    <button class="btn" onclick={() => onopen(entry)}><Icon name="open" size={15} />Open on this PC</button>
    <button class="icon-btn" onclick={onclose} aria-label="Close"><Icon name="x" /></button>
  </header>
  <div class="frame">
    {#if index > 0}
      <button class="nav prev" onclick={(e) => { e.stopPropagation(); step(-1); }} aria-label="Previous"><Icon name="back" size={22} /></button>
    {/if}
    {#if loading}
      <span class="spinner"></span>
    {:else if error}
      <p class="err">{error}</p>
    {:else if src && isVideo}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video {src} controls autoplay onclick={(e) => e.stopPropagation()}></video>
    {:else if src}
      <img {src} alt={entry.name} onclick={(e) => e.stopPropagation()} />
    {/if}
    {#if index < list.length - 1}
      <button class="nav next" onclick={(e) => { e.stopPropagation(); step(1); }} aria-label="Next"><Icon name="chevronRight" size={22} /></button>
    {/if}
  </div>
</div>

<style>
  .viewer {
    position: fixed;
    inset: 0;
    z-index: 250;
    display: grid;
    grid-template-rows: auto 1fr;
    background: color-mix(in srgb, #05070a 92%, transparent);
    color: #e9edf3;
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    background: rgba(255, 255, 255, 0.04);
  }
  .title {
    flex: 1;
    display: flex;
    align-items: baseline;
    gap: 12px;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
  }
  .title strong {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .muted {
    color: #97a1b1;
    font-size: 12.5px;
  }
  header .btn {
    background: rgba(255, 255, 255, 0.06);
    border-color: rgba(255, 255, 255, 0.12);
    color: #e9edf3;
  }
  header .icon-btn {
    color: #e9edf3;
  }
  .frame {
    position: relative;
    display: grid;
    place-items: center;
    min-height: 0;
    padding: 20px 70px;
  }
  img,
  video {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
    border-radius: 4px;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
  }
  .nav {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    display: grid;
    place-items: center;
    width: 46px;
    height: 46px;
    border-radius: 50%;
    border: none;
    color: #fff;
    background: rgba(255, 255, 255, 0.08);
  }
  .nav:hover {
    background: rgba(255, 255, 255, 0.16);
  }
  .prev {
    left: 14px;
  }
  .next {
    right: 14px;
  }
  .spinner {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    border: 3px solid rgba(255, 255, 255, 0.15);
    border-top-color: var(--accent);
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .err {
    color: #ffb4a8;
  }
</style>
