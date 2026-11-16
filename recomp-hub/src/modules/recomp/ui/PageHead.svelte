<script lang="ts">
  // Recomp's screens use the hub's header (sky band, Day/Night, settings, the Recomp screen chips);
  // Back goes back inside Recomp.
  import type { Snippet } from 'svelte';
  import HubPageHead from '../../../ui/PageHead.svelte';
  import { L } from '../../../lib/tr.svelte';
  import { ui } from '../lib/ui.svelte';
  let { title, sub = '', back = false, actions }: { title: string; sub?: string; back?: boolean; actions?: Snippet } = $props();
</script>

<HubPageHead kicker={L('Recomp')} {title} {sub} {back} {actions} onback={() => ui.back()} />
