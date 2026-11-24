<script lang="ts">
  // Recomp › Track: record a walk or a bike ride with the GPS (Android), see it on the map as it
  // grows, then save it with its route, splits and climbs — and, if you like, straight into the
  // daily log. "Activities" holds every saved walk and ride with your weekly progress.
  import { onMount } from 'svelte';
  import { L } from '../../lib/tr.svelte';
  import Icon from '../../ui/Icon.svelte';
  import PageHead from '../../ui/PageHead.svelte';
  import { session } from './lib/session.svelte';
  import { ui } from './lib/ui.svelte';
  import Activities from './ui/Activities.svelte';
  import ActivityView from './ui/ActivityView.svelte';
  import Record from './ui/Record.svelte';
  import Summary from './ui/Summary.svelte';
  import './track.css';

  onMount(() => {
    void session.boot();
    if (!session.loaded) void session.loadActs();
  });
  const finished = $derived(session.phase === 'finished' && !!session.draft);
</script>

<div class="page tk">
  <PageHead kicker={L('Recomp')} title={L('Track')} sub={L('Walks and bike rides with GPS, saved with their route')} back={!!ui.act} onback={() => ui.back()} />

  {#if !finished}
    <div class="chips" role="group" aria-label={L('Track')}>
      <button class="chip" aria-pressed={ui.tab === 'record'} onclick={() => ui.go('record')}><Icon name="route" size={18} /> {L('Record')}</button>
      <button class="chip" aria-pressed={ui.tab === 'activities'} onclick={() => ui.go('activities')}><Icon name="progress" size={18} /> {L('Activities')}{#if session.acts.length}<span class="count">{session.acts.length}</span>{/if}</button>
    </div>
  {/if}

  {#if finished}<Summary />
  {:else if ui.tab === 'record'}<Record />
  {:else if ui.act}{#key ui.act}<ActivityView id={ui.act} />{/key}
  {:else}<Activities />
  {/if}
</div>
