<script lang="ts">
  // The Recomp module: LucidField's Recomp (daily log + Shift Recomp Plan v7) inside Recomp Hub.
  import { ui } from './lib/ui.svelte';
  import Log from './ui/views/Log.svelte';
  import PlanIndex from './ui/views/PlanIndex.svelte';
  import SectionView from './ui/views/SectionView.svelte';
  import { SCREEN_SECTION } from './lib/ui.svelte';
</script>

<div class="rc" style="--mod:var(--m-recomp)">
  {#key ui.view + (ui.section || '')}
    {#if ui.view === 'log'}<Log />
    {:else if ui.view === 'plan' && !ui.section}<PlanIndex />
    {:else}<SectionView id={ui.view === 'plan' ? ui.section! : SCREEN_SECTION[ui.view]!} />
    {/if}
  {/key}
</div>
