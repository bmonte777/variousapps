<script module lang="ts">
  // Thumbnails are cut one at a time (a few in parallel) as rows scroll into view.
  let running = 0;
  const waiting: (() => void)[] = [];
  function slot(): Promise<() => void> {
    return new Promise((resolve) => {
      const go = () => {
        running++;
        resolve(() => {
          running--;
          waiting.shift()?.();
        });
      };
      if (running < 3) go();
      else waiting.push(go);
    });
  }
</script>

<script lang="ts">
  import { engine } from '../lib/engine';
  import * as pc from '../lib/pcloud';
  import { fileKind, hasThumb } from '../lib/format';
  import { kindOf } from '../lib/paths';
  import { settings } from '../lib/settings.svelte';
  import type { Entry } from '../lib/types';
  import Icon from './Icon.svelte';

  let { entry }: { entry: Entry } = $props();
  let box: HTMLElement | undefined = $state();
  let src: string | null = $state(null);

  const kind = $derived(fileKind(entry.name, entry.isDir));
  const icon = $derived(
    ({ folder: 'folder', image: 'image', video: 'video', audio: 'audio', pdf: 'text', doc: 'text', sheet: 'text', slides: 'text', archive: 'archive', text: 'text', code: 'code', apk: 'box', other: 'file' } as Record<string, string>)[kind],
  );

  $effect(() => {
    src = null;
    const e = entry;
    const k = kindOf(e.path);
    // MEGA thumbnails are encrypted separately; those files keep their icon.
    if (!settings.thumbnails || e.isDir || !box || k === 'archive' || k === 'mega' || !hasThumb(e.name)) return;
    let dead = false;
    const io = new IntersectionObserver((hits) => {
      if (!hits[0].isIntersecting) return;
      io.disconnect();
      void (async () => {
        const done = await slot();
        try {
          if (dead) return;
          if (k === 'pcloud') {
            const u = await pc.thumbLink(e.path, 192);
            if (!dead) src = u;
          } else {
            const r = await engine.thumb({ path: e.path, size: 192 });
            if (!dead && r.path) src = engine.fileUrl(r.path);
          }
        } catch {
          /* no thumbnail for this one: the icon stays */
        } finally {
          done();
        }
      })();
    }, { rootMargin: '200px' });
    io.observe(box);
    return () => {
      dead = true;
      io.disconnect();
    };
  });
</script>

<span class="lead {kind}" bind:this={box}>
  {#if src}
    <img {src} alt="" loading="lazy" decoding="async" onerror={() => (src = null)} />
  {:else}
    <Icon name={icon} size={22} fill={kind === 'folder'} />
  {/if}
</span>
