<script lang="ts">
  import { app } from '../lib/store.svelte.ts';
  import { today } from '../lib/dates.ts';
  import BookingRow from './BookingRow.svelte';
  import type { Status } from '../lib/types.ts';
  let source = $state<'all' | 'web' | 'app'>('all');
  let when = $state<'upcoming' | 'past'>('upcoming');
  let status = $state<'' | Status>('');
  let q = $state('');
  const t = today();
  const rows = $derived.by(() => {
    const s = q.trim().toLowerCase();
    return app.bookings
      .filter((b) => b.status !== 'hold' && b.status !== 'expired')
      .filter((b) => source === 'all' || b.source === source)
      .filter((b) => (when === 'upcoming' ? b.end_date >= t : b.end_date < t))
      .filter((b) => !status || b.status === status)
      .filter((b) => !s || [b.name, b.email, b.ref, b.tour_title, b.phone].join(' ').toLowerCase().includes(s))
      .sort((a, b) => (when === 'upcoming' ? a.start_date.localeCompare(b.start_date) : b.start_date.localeCompare(a.start_date)));
  });
</script>

<div class="screen">
  <div class="screen__head">
    <h1>Bookings</h1>
    <div class="st-seg" role="group" aria-label="When">
      <button aria-pressed={when === 'upcoming'} onclick={() => (when = 'upcoming')}>Upcoming</button>
      <button aria-pressed={when === 'past'} onclick={() => (when = 'past')}>Past</button>
    </div>
  </div>
  <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
    <div class="st-seg" role="group" aria-label="Source">
      <button aria-pressed={source === 'all'} onclick={() => (source = 'all')}>All</button>
      <button aria-pressed={source === 'web'} onclick={() => (source = 'web')}>Website</button>
      <button aria-pressed={source === 'app'} onclick={() => (source = 'app')}>In person</button>
    </div>
    <input class="st-input" style="flex:1;min-width:180px;min-height:44px" type="search" placeholder="Name, email or reference" bind:value={q} />
  </div>
  <div class="chips">
    {#each [['', 'Any status'], ['paid', 'Paid'], ['confirmed', 'Confirmed'], ['pending', 'Pending'], ['request', 'Requests'], ['cancelled', 'Cancelled']] as [k, l]}
      <button class="st-chip" class:is-active={status === k} onclick={() => (status = k as '' | Status)}>{l}</button>
    {/each}
  </div>
  {#if rows.length}
    <div class="st-rows">{#each rows as b (b.id)}<BookingRow {b} />{/each}</div>
  {:else}
    <div class="empty"><b>Nothing here</b>Try another filter, or pull the latest from the website with the sync button.</div>
  {/if}
</div>
