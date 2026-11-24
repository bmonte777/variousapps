<script lang="ts">
  // The Recomp module: LucidField's Recomp (daily log + Shift Recomp Plan v7) inside Recomp Hub.
  import { ui } from './lib/ui.svelte';
  import Log from './ui/views/Log.svelte';
  import PlanIndex from './ui/views/PlanIndex.svelte';
  import SectionView from './ui/views/SectionView.svelte';
  import { SCREEN_SECTION } from './lib/ui.svelte';
  // Track (GPS walks and bike rides) loads its code and the map only when it is opened
  const track = () => import('../track/Track.svelte');
</script>

{#if ui.view === 'track'}
  <div style="--mod:var(--m-recomp);display:contents">
    {#await track() then m}<m.default />{/await}
  </div>
{:else}
<div class="rc" style="--mod:var(--m-recomp)">
  {#key ui.view + (ui.section || '')}
    {#if ui.view === 'log'}<Log />
    {:else if ui.view === 'plan' && !ui.section}<PlanIndex />
    {:else}<SectionView id={ui.view === 'plan' ? ui.section! : SCREEN_SECTION[ui.view]!} />
    {/if}
  {/key}
</div>
{/if}
