<script lang="ts">
  import { syncState } from '../../lib/sync.svelte';
  import { ui, type View } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';
  const items: { v: View; label: string; icon: string; sub: string }[] = [
    { v: 'plan', label: 'Week plan', icon: 'plan', sub: 'Sessions and walks around your shifts, with reminders' },
    { v: 'body', label: 'Body log', icon: 'body', sub: 'Weekly weight and waist, trend line' },
    { v: 'equipment', label: 'Equipment', icon: 'equipment', sub: 'Bands, dumbbells, kettlebells, TRX, ropes' },
    { v: 'settings', label: 'Settings', icon: 'settings', sub: 'Themes, voice, reminders, ShiftClock, sync' },
  ];
</script>

<div class="page">
  <PageHead title="More" sub={syncState.message} />
  <section class="card">
    <div class="list">
      {#each items as it (it.v)}
        <button class="li" onclick={() => ui.go(it.v)}><Icon name={it.icon} size={26} /><div class="grow"><b>{it.label}</b><div class="small muted">{it.sub}</div></div><Icon name="next" /></button>
      {/each}
    </div>
  </section>
</div>
