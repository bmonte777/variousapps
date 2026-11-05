<script lang="ts" module>
  // Photo thumbnails are copied from the device only when they scroll into view, two at a time.
  const MAX = 15 * 1024 * 1024;
  let running = 0;
  const waiting: (() => void)[] = [];
  const cache = new Map<string, string>();
  function slot(): Promise<() => void> {
    return new Promise((resolve) => {
      const go = () => {
        running++;
        resolve(() => {
          running--;
          waiting.shift()?.();
        });
      };
      if (running < 2) go();
      else waiting.push(go);
    });
  }
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { api, fileUrl, type Entry } from '../lib/api';
  import { settings } from '../lib/state.svelte';
  import Icon from './Icon.svelte';

  let { serial, entry }: { serial: string; entry: Entry } = $props();
  let el: HTMLDivElement;
  const key = $derived(`${serial}|${entry.path}|${entry.size}|${entry.mtime}`);
  let src = $state<string | null>(null);
  let failed = $state(false);

  onMount(() => {
    if (cache.has(key)) {
      src = cache.get(key)!;
      return;
    }
    if (entry.size > MAX || !settings.files.thumbnails) {
      failed = true;
      return;
    }
    let cancelled = false;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const done = await slot();
      try {
        if (cancelled) return;
        const local = await api.preview(serial, entry);
        const url = fileUrl(local);
        cache.set(key, url);
        if (!cancelled) src = url;
      } catch {
        failed = true;
      } finally {
        done();
      }
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  });
</script>

<div class="thumb" bind:this={el}>
  {#if src}
    <img {src} alt="" loading="lazy" decoding="async" draggable="false" onerror={() => (failed = true)} />
  {:else}
    <Icon name="image" size={Math.round(settings.files.iconSize * 0.42)} stroke={1.4} />
  {/if}
</div>

<style>
  .thumb {
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    overflow: hidden;
    border-radius: inherit;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: inherit;
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--text) 12%, transparent);
  }
</style>
