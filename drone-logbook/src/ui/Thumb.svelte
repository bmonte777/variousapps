<script lang="ts">
  import { fetchRemoteBlob } from '../lib/sync.svelte';

  let { path, alt = '', cls = '' }: { path?: string; alt?: string; cls?: string } = $props();
  let url = $state('');

  $effect(() => {
    const p = path;
    let u = '';
    let dead = false;
    url = '';
    if (p) {
      fetchRemoteBlob(p).then((b) => {
        if (dead || !b) return;
        u = URL.createObjectURL(b);
        url = u;
      });
    }
    return () => {
      dead = true;
      if (u) URL.revokeObjectURL(u);
    };
  });
</script>

{#if url}
  <img src={url} {alt} class={cls} loading="lazy" draggable="false" />
{:else}
  <span class="ph {cls}" aria-hidden="true"></span>
{/if}

<style>
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .ph {
    display: block;
    width: 100%;
    height: 100%;
    background: var(--surface2);
  }
</style>
