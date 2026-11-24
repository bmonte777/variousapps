<script lang="ts">
  // The numbers of one walk or ride.
  import { L } from '../../../lib/tr.svelte';
  import type { Activity } from '../lib/activity';
  import { clock, kmh, pace } from '../lib/geo';
  import { kmText, numText } from '../lib/session.svelte';

  let { act }: { act: Activity } = $props();
  const s = $derived(act.stats);
  const ride = $derived(act.type === 'ride');
</script>

<section class="card stats">
  <div class="hero row between">
    <div><span class="label">{L('Distance')}</span><div><b class="num big">{kmText(s.distance)}</b><span class="unit">km</span></div></div>
    <div class="right"><span class="label">{L('Time')}</span><div><b class="num mid">{clock(s.active)}</b></div></div>
  </div>
  <div class="grid3 nums">
    {#if ride}
      <div><span class="label">{L('Avg speed')}</span><b class="num">{numText(kmh(s.avgSpeed))}</b><span class="tiny muted">km/h</span></div>
      <div><span class="label">{L('Top speed')}</span><b class="num">{numText(kmh(s.maxSpeed))}</b><span class="tiny muted">km/h</span></div>
    {:else}
      <div><span class="label">{L('Avg pace')}</span><b class="num">{pace(s.avgSpeed)}</b><span class="tiny muted">/km</span></div>
      <div><span class="label">{L('Avg speed')}</span><b class="num">{numText(kmh(s.avgSpeed))}</b><span class="tiny muted">km/h</span></div>
    {/if}
    <div><span class="label">{L('Moving time')}</span><b class="num">{clock(s.moving)}</b></div>
    <div><span class="label">{L('Climb')}</span><b class="num">{s.gain}</b><span class="tiny muted">m</span></div>
    <div><span class="label">{L('Descent')}</span><b class="num">{s.loss}</b><span class="tiny muted">m</span></div>
    <div><span class="label">{L('Calories')}</span>{#if s.kcal != null}<b class="num">{s.kcal}</b><span class="tiny muted">kcal</span>{:else}<b class="num">–</b>{/if}</div>
  </div>
  {#if s.kcal == null}<p class="tiny muted">{L('Calories need a weight in the daily log.')}</p>{/if}
  {#if act.pausedMs > 60000}<p class="tiny muted">{L('Paused for {0} (not counted).', clock(act.pausedMs / 1000))}</p>{/if}
</section>
