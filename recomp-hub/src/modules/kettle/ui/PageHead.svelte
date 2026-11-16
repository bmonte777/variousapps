<script lang="ts">
  // Recomp Hub: Kettle's screens use the hub's header (Day/Night, settings, sky band, the Workouts
  // screen chips); Back goes back inside Workouts.
  import type { Snippet } from 'svelte';
  import HubPageHead from '../../../ui/PageHead.svelte';
  import { L } from '../../../lib/tr.svelte';
  import { ui } from '../lib/ui.svelte';
  let { title, sub = '', back = false, actions }: { title: string; sub?: string; back?: boolean; actions?: Snippet } = $props();
</script>

<HubPageHead kicker={L('Workouts')} {title} {sub} {back} {actions} onback={() => ui.back()} />
