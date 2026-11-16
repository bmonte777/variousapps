<script lang="ts">
  // Why a recipe can't fit your food rules (or what the form still needs), one line each.
  import { L } from '../../../lib/tr.svelte';
  import Icon from '../../../ui/Icon.svelte';
  import type { Reason } from '../lib/draft';
  let { reasons }: { reasons: Reason[] } = $props();
</script>

{#if reasons.length}
  <ul class="reasons">
    {#each reasons as r, i (i)}<li class="warn small"><Icon name="close" size={14} /> {L(r.key, ...r.vars)}</li>{/each}
  </ul>
{/if}
