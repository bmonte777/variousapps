<script lang="ts">
  import { dayInfo } from '../lib/store.svelte.ts';
  import { nav, open } from '../lib/nav.svelte.ts';
  import { today, addMonths, daysInMonth, fmtMonth } from '../lib/dates.ts';
  import Icon from './Icon.svelte';
  const t = today();
  if (!nav.month) nav.month = t.slice(0, 7);
  const cells = $derived.by(() => {
    const m = nav.month;
    const first = new Date(m + '-01T12:00:00');
    const lead = (first.getDay() + 6) % 7;
    const out: (ReturnType<typeof dayInfo> | null)[] = Array(lead).fill(null);
    for (let i = 1; i <= daysInMonth(m); i++) out.push(dayInfo(`${m}-${String(i).padStart(2, '0')}`));
    return out;
  });
  const counts = $derived.by(() => {
    const days = cells.filter(Boolean) as ReturnType<typeof dayInfo>[];
    return { booked: days.filter((d) => d.state === 'booked').length, blocked: days.filter((d) => d.state === 'blocked').length, total: days.length };
  });
</script>

<div class="screen">
  <div class="screen__head">
    <div style="display:flex;align-items:center;gap:10px">
      <button class="st-cal__nav" aria-label="Previous month" onclick={() => (nav.month = addMonths(nav.month, -1))}>‹</button>
      <h1 style="min-width:200px;text-align:center">{fmtMonth(nav.month)}</h1>
      <button class="st-cal__nav" aria-label="Next month" onclick={() => (nav.month = addMonths(nav.month, 1))}>›</button>
    </div>
    <div class="actions">
      <button class="st-btn st-btn--ghost st-btn--sm" onclick={() => (nav.month = t.slice(0, 7))}>Today</button>
      <button class="st-btn st-btn--outline st-btn--sm" onclick={() => open({ kind: 'block' })}><Icon name="block" />Block days</button>
    </div>
  </div>
  <div class="st-muted" style="font-size:13.5px">{counts.booked} booked · {counts.blocked} blocked · {counts.total - counts.booked - counts.blocked} free. Tap a day to see it, block it or add a booking. Booked and blocked days close on the website.</div>
  <div class="bigcal">
    {#each ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as w}<div class="bigcal__dow">{w}</div>{/each}
    {#each cells as d}
      {#if d}
        <button class="bigcal__day" class:is-today={d.date === t} class:is-past={d.date < t} class:is-booked={d.state === 'booked'} class:is-blocked={d.state === 'blocked'} onclick={() => open({ kind: 'day', date: d.date })}>
          <b>{Number(d.date.slice(8))}</b>
          {#each d.bookings.slice(0, 2) as b}<span class="bigcal__ev is-{b.status}" class:is-web={b.source === 'web'}><i></i><span>{b.name || b.ref}</span></span>{/each}
          {#each d.requests.slice(0, 1) as b}<span class="bigcal__ev is-req"><i></i><span>Request · {b.name}</span></span>{/each}
          {#if d.block && !d.bookings.length}<span class="bigcal__blk">{d.block.reason || 'Blocked'}</span>{/if}
        </button>
      {:else}
        <div></div>
      {/if}
    {/each}
  </div>
</div>
