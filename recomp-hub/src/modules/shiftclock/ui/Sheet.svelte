<script lang="ts">
  import { L } from '../../../lib/tr.svelte';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let { title, onclose, children, wide = false }: { title: string; onclose: () => void; children: Snippet; wide?: boolean } = $props();
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') onclose();
  }
</script>

<svelte:window onkeydown={key} />
<div class="scrim" role="presentation" onclick={onclose}></div>
<div class="sheet" class:wide role="dialog" aria-modal="true" aria-label={title}>
  <header class="row">
    <h2 class="grow">{title}</h2>
    <button class="icon-btn" type="button" aria-label={L('Close')} onclick={onclose}><Icon name="close" /></button>
  </header>
  <div class="body scroll">
    {@render children()}
  </div>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    background: var(--scrim);
    z-index: 40;
  }
  .sheet {
    position: fixed;
    z-index: 41;
    left: 0;
    right: 0;
    bottom: 0;
    max-height: 92vh;
    background: var(--bg);
    border-top-left-radius: var(--radius-lg);
    border-top-right-radius: var(--radius-lg);
    border: 1px solid var(--line);
    display: flex;
    flex-direction: column;
    padding-bottom: env(safe-area-inset-bottom);
  }
  header {
    padding: 12px 12px 8px 16px;
    border-bottom: 1px solid var(--line);
  }
  .body {
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  @media (min-width: 760px) {
    .sheet {
      left: 50%;
      top: 50%;
      bottom: auto;
      transform: translate(-50%, -50%);
      width: min(560px, 94vw);
      max-height: 88vh;
      border-radius: var(--radius-lg);
    }
    .sheet.wide {
      width: min(920px, 96vw);
    }
  }
</style>
