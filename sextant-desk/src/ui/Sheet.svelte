<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  let { title, onclose, wide = false, children, actions }: { title: string; onclose: () => void; wide?: boolean; children: Snippet; actions?: Snippet } = $props();
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') onclose();
  }
</script>

<svelte:window onkeydown={key} />
<div class="scrim" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class="sheet" class:sheet--wide={wide} role="dialog" aria-modal="true" aria-label={title}>
    <div class="sheet__head">
      <h2>{title}</h2>
      {#if actions}{@render actions()}{/if}
      <button class="icon-btn" aria-label="Close" onclick={onclose}><Icon name="cross" /></button>
    </div>
    <div class="sheet__body">{@render children()}</div>
  </div>
</div>
