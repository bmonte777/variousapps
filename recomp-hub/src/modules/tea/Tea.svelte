<script lang="ts">
  // The Tea module: Steep (94 teas, photos, the brewing timer) inside Recomp Hub.
  import { ui } from './lib/ui.svelte';
  import Credits from './ui/views/Credits.svelte';
  import Detail from './ui/views/Detail.svelte';
  import List from './ui/views/List.svelte';
  import TeaSettings from './ui/views/TeaSettings.svelte';
  import TimerView from './ui/views/TimerView.svelte';
</script>

<div class="tea" style="--mod:var(--m-tea)">
  {#key ui.view + (ui.id || '')}
    {#if ui.view === 'detail' && ui.id}<Detail id={ui.id} />
    {:else if ui.view === 'timer'}<TimerView />
    {:else if ui.view === 'settings'}<TeaSettings />
    {:else if ui.view === 'credits'}<Credits />
    {:else}<List />
    {/if}
  {/key}
</div>
