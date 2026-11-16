<script lang="ts">
  // Today's Spoonacular points: used of the day's allowance (Spoonacular's own count once a search
  // came back; the free plan's 50 until then). A new day starts at 00:00 UTC.
  import { L } from '../../../lib/tr.svelte';
  import { discover } from '../lib/discover.svelte';
  import { quotaLimit } from '../lib/spoon';
  const q = $derived(discover.today);
  const limit = $derived(quotaLimit(q));
  const pct = $derived(Math.min(100, Math.round((q.used / Math.max(1, limit)) * 100)));
  const n = (x: number) => (Math.round(x * 10) / 10).toLocaleString();
</script>

<div class="bar quota" aria-label={L('Spoonacular points today: {0} of {1}', n(q.used), n(limit))}>
  <span class="bl">{L('Spoonacular points today: {0} of {1}', n(q.used), n(limit))}{#if q.est} · {L('estimated')}{/if}</span>
  <span class="track"><span class="fill" class:p={pct < 80} style={`width:${pct}%`}></span></span>
  <span class="tiny muted">{L('About 2 points a search of 10 recipes; saving a result costs nothing more.')}</span>
</div>
