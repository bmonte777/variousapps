<script lang="ts">
  import { L } from '../../../lib/tr.svelte';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  let { title, onclose, children }: { title: string; onclose: () => void; children: Snippet } = $props();
</script>

<div class="scrim" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class="sheet" role="dialog" aria-modal="true" aria-label={title}>
    <div class="row between">
      <h3 class="display">{title}</h3>
      <button class="iconbtn" onclick={onclose} aria-label={L('Close')}><Icon name="close" /></button>
    </div>
    {@render children()}
  </div>
</div>
