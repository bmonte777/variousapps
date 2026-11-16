<script lang="ts">
  // Kettle's sessions and walks for the same day, shown next to the Recomp log (read-only: they are
  // not written into recomp-log-v1, so nothing is counted twice with LucidField).
  import { L, tx } from '../../../lib/tr.svelte';
  import { ui as hub } from '../../../lib/ui.svelte';
  import { data } from '../../kettle/lib/data.svelte';
  import { GOAL_LABEL } from '../../kettle/lib/models';
  import { ui as kt } from '../../kettle/lib/ui.svelte';
  import { hhmm, keyOf } from '../lib/log';

  let { date, what }: { date: string; what: 'walks' | 'workouts' } = $props();

  const sessions = $derived(data.loaded && what === 'workouts' ? data.sessions.filter((s) => keyOf(new Date(s.startedAt)) === date) : []);
  const walks = $derived(data.loaded && what === 'walks' ? data.walks.filter((w) => w.date === date) : []);
  function open(id?: string) {
    hub.go('workouts');
    if (id) kt.go('session', id);
    else kt.go('progress');
  }
</script>

{#if sessions.length || walks.length}
  <div class="along">
    <span class="label">{L('In Workouts (Kettle)')}</span>
    {#each sessions as s (s.id)}
      <button class="ali" onclick={() => open(s.id)}>
        <span class="grow"><b>{tx(s.title) || L(GOAL_LABEL[s.goal])}</b><span class="small muted">{L('{0} min', Math.max(1, Math.round((s.endedAt - s.startedAt) / 60000)))} · {hhmm(new Date(s.startedAt))}</span></span>
      </button>
    {/each}
    {#each walks as w (w.id)}
      <button class="ali" onclick={() => open()}>
        <span class="grow"><b>{L('Walk')}</b><span class="small muted">{L('{0} min', w.minutes)}</span></span>
      </button>
    {/each}
    <span class="tiny muted">{L('Shown here only, not added to the Recomp log.')}</span>
  </div>
{/if}

<style>
  .along {
    display: flex;
    flex-direction: column;
    gap: 6px;
    border-top: 1px dashed var(--line-strong);
    padding-top: 10px;
  }
  .ali {
    display: flex;
    align-items: center;
    gap: 8px;
    text-align: left;
    background: transparent;
    border: var(--border) dashed var(--line-strong);
    border-radius: var(--radius);
    padding: 8px 12px;
    min-height: 44px;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .ali b {
    display: block;
    font-size: 14.5px;
  }
</style>
