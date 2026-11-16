<script lang="ts">
  // Meals' screens use the hub's header (sky band, Day/Night, settings, the Meals screen chips);
  // Back goes back inside Meals.
  import type { Snippet } from 'svelte';
  import HubPageHead from '../../../ui/PageHead.svelte';
  import { L } from '../../../lib/tr.svelte';
  import { ui } from '../lib/ui.svelte';
  let { title, sub = '', back = false, actions }: { title: string; sub?: string; back?: boolean; actions?: Snippet } = $props();
</script>

<HubPageHead kicker={L('Meals')} {title} {sub} {back} {actions} onback={() => ui.back()} />
