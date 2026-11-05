<script lang="ts">
  import type { AppSpec } from '../lib/core/discovery';
  import { catalog } from '../lib/catalog.svelte';

  let { app, size = 44 }: { app: AppSpec; size?: number } = $props();
  const src = $derived(catalog.icon(app));
  const hue = $derived([...app.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7));
</script>

{#if src}
  <img class="ico" {src} alt="" width={size} height={size} style="width:{size}px;height:{size}px" />
{:else}
  <span class="ico mono" style="width:{size}px;height:{size}px;background:hsl({hue} 45% 38%);font-size:{Math.round(size * 0.42)}px">{app.name.slice(0, 1).toUpperCase()}</span>
{/if}

<style>
  .ico {
    display: block;
    flex: none;
    border-radius: calc(var(--radius) + 4px);
    object-fit: cover;
  }
  .mono {
    display: grid;
    place-items: center;
    color: #fff;
    font-family: var(--font-ui);
    font-weight: 700;
  }
  :global([data-theme='shadow']) .ico {
    outline: 2px solid var(--line-strong);
    box-shadow: 3px 3px 0 var(--line-strong);
  }
  :global([data-theme='bay']) .ico,
  :global([data-theme='flap']) .ico {
    border-radius: 2px;
  }
</style>
