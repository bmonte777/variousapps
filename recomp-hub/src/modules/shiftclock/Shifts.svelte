<script lang="ts">
  // The Shifts module: ShiftClock's screens inside Recomp Hub (roster, plan, alarms).
  import { ui } from './lib/ui.svelte';
  import DayEditor from './ui/DayEditor.svelte';
  import Month from './ui/views/Month.svelte';
  import Roster from './ui/views/Roster.svelte';
  import Settings from './ui/views/Settings.svelte';
  import Today from './ui/views/Today.svelte';
  import Week from './ui/views/Week.svelte';
</script>

<div class="sc" style="--mod:var(--m-shifts)">
  {#key ui.view}
    {#if ui.view === 'today'}<Today />
    {:else if ui.view === 'week'}<Week />
    {:else if ui.view === 'month'}<Month />
    {:else if ui.view === 'roster'}<Roster />
    {:else}<Settings />{/if}
  {/key}
</div>

{#if ui.editDate}<div class="sc"><DayEditor date={ui.editDate} /></div>{/if}
