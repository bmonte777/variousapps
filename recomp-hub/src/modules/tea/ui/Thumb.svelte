<script lang="ts">
  // A tea's photo, or its liquor colours when the photo is missing (as Steep does).
  import { photoUrl } from '../lib/ui.svelte';
  import type { Tea } from '../lib/teas';
  let { tea, cls = 'thumb' }: { tea: Tea; cls?: string } = $props();
  let failed = $state(false);
</script>

<span class={cls} style={`--lq:${tea.liquor[0]};--lq2:${tea.liquor[1]}`}>
  {#if tea.photo && !failed}<img src={photoUrl(tea.photo.asset)} alt="" loading="lazy" decoding="async" onerror={() => (failed = true)} />{/if}
</span>
