<script lang="ts">
  // Per-kilometre splits: pace (walks) or speed (rides) of each km, with a bar against the fastest.
  import { L } from '../../../lib/tr.svelte';
  import type { Activity } from '../lib/activity';
  import { clock, pace } from '../lib/geo';
  import { numText } from '../lib/session.svelte';

  let { act }: { act: Activity } = $props();
  const ride = $derived(act.type === 'ride');
  const rows = $derived(act.splits.map((s) => ({ ...s, mps: s.secs > 0 ? (s.km < 1 ? s.km * 1000 : 1000) / s.secs : 0 })));
  const best = $derived(Math.max(0.01, ...rows.map((r) => r.mps)));
</script>

<section class="card">
  <span class="label">{L('Splits')}</span>
  <div class="splits">
    <div class="srow head tiny muted"><span>km</span><span>{ride ? 'km/h' : L('Pace')}</span><span></span><span>{L('Climb')}</span></div>
    {#each rows as r (r.km)}
      <div class="srow">
        <span class="num">{r.km < 1 ? numText(r.km, 2) : r.km}</span>
        <span class="num">{ride ? numText(r.mps * 3.6) : r.mps ? pace(r.mps) : clock(r.secs)}</span>
        <span class="bar"><i style={`width:${Math.round((r.mps / best) * 100)}%`}></i></span>
        <span class="num small">{r.gain ? '+' + r.gain : '0'} m</span>
      </div>
    {/each}
  </div>
</section>
