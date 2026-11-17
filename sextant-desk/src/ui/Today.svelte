<script lang="ts">
  import { app, upcoming, dayInfo, isActive } from '../lib/store.svelte.ts';
  import { open, go } from '../lib/nav.svelte.ts';
  import { today, addDays, daysInMonth, fmtDay, relative, monthOf } from '../lib/dates.ts';
  import { money } from '../lib/money.ts';
  import Dial from './Dial.svelte';
  import Icon from './Icon.svelte';
  import BookingRow from './BookingRow.svelte';
  import { tourById } from '../lib/store.svelte.ts';

  const t = today();
  const month = monthOf(t);
  const stats = $derived.by(() => {
    let booked = 0, blocked = 0;
    const n = daysInMonth(month);
    for (let i = 1; i <= n; i++) {
      const info = dayInfo(`${month}-${String(i).padStart(2, '0')}`);
      if (info.state === 'booked') booked++;
      else if (info.state === 'blocked') blocked++;
    }
    const inMonth = app.bookings.filter((b) => isActive(b) && monthOf(b.start_date) === month);
    const paid = inMonth.reduce((s, b) => s + b.paid_cents, 0);
    const due = app.bookings.filter((b) => isActive(b) && b.end_date >= t).reduce((s, b) => s + Math.max(0, b.total_cents - b.paid_cents), 0);
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    const fresh = app.bookings.filter((b) => b.source === 'web' && ['paid', 'confirmed', 'pending'].includes(b.status) && b.created_at >= since).length;
    const requests = app.bookings.filter((b) => b.status === 'request' && b.end_date >= t).length;
    return { booked, blocked, n, paid, due, fresh, requests };
  });
  const list = $derived(upcoming(12));
  const next = $derived(list.find((b) => isActive(b)));
  const nextTour = $derived(next ? tourById(next.tour_id) : undefined);
  const week = $derived(Array.from({ length: 7 }, (_, i) => dayInfo(addDays(t, i))));
</script>

<div class="screen">
  <div class="screen__head">
    <h1>{fmtDay(t, { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
    <div class="actions">
      <button class="st-btn st-btn--outline st-btn--sm" onclick={() => open({ kind: 'block' })}><Icon name="block" />Block days</button>
      <button class="st-btn st-btn--primary st-btn--sm" onclick={() => open({ kind: 'new' })}><Icon name="plus" />New booking</button>
    </div>
  </div>

  <div class="grid">
    <div class="st-tile span2 dialtile">
      <Dial value={stats.booked} max={stats.n} size={136} label="Days" />
      <div>
        <div class="st-label">This month</div>
        <div class="st-tile__value">{stats.booked}<small>of {stats.n} days booked</small></div>
        <div class="st-tile__meta">{stats.blocked} blocked · {stats.n - stats.booked - stats.blocked} free</div>
      </div>
    </div>
    <button class="st-tile span2" style="text-align:left;border:0;cursor:pointer;color:inherit" onclick={() => next && open({ kind: 'booking', id: next.id })}>
      <div class="st-label">Next trip</div>
      {#if next}
        <div class="st-tile__value">{nextTour?.pickup_time || '—'}<small>{relative(next.start_date)}</small></div>
        <div class="st-tile__meta">{next.name} · {next.guests} guests · {next.pickup || 'pickup to confirm'}</div>
      {:else}
        <div class="st-tile__value">—</div><div class="st-tile__meta">Nothing booked yet</div>
      {/if}
    </button>
    <div class="st-tile"><div class="st-label">Paid · {fmtDay(t, { month: 'long' })}</div><div class="st-tile__value">{money(stats.paid, app.currency)}</div><div class="st-tile__meta">by trip date</div></div>
    <div class="st-tile"><div class="st-label">Balance due</div><div class="st-tile__value">{money(stats.due, app.currency)}</div><div class="st-tile__meta">upcoming trips</div></div>
    <button class="st-tile" style="text-align:left;border:0;cursor:pointer;color:inherit" onclick={() => go('bookings')}><div class="st-label">Website · 7 days</div><div class="st-tile__value"><span class="st-signal">{stats.fresh}</span><small>new</small></div><div class="st-tile__meta">online bookings</div></button>
    <button class="st-tile" style="text-align:left;border:0;cursor:pointer;color:inherit" onclick={() => go('bookings')}><div class="st-label">Requests</div><div class="st-tile__value">{stats.requests}</div><div class="st-tile__meta">to answer</div></button>
  </div>

  <h2 class="h2">Next 7 days</h2>
  <div class="grid" style="grid-template-columns:repeat(7,minmax(0,1fr));gap:6px">
    {#each week as d}
      <button class="bigcal__day" class:is-booked={d.state === 'booked'} class:is-blocked={d.state === 'blocked'} class:is-today={d.date === t} style="min-height:72px" onclick={() => open({ kind: 'day', date: d.date })}>
        <span class="st-label" style="font-size:10px">{fmtDay(d.date, { weekday: 'short' })}</span>
        <b>{Number(d.date.slice(8))}</b>
        {#if d.bookings[0]}<span class="bigcal__ev"><i></i><span>{d.bookings[0].name}</span></span>{:else if d.block}<span class="bigcal__blk">{d.block.reason}</span>{/if}
      </button>
    {/each}
  </div>

  <h2 class="h2">Coming up</h2>
  {#if list.length}
    <div class="st-rows">{#each list as b (b.id)}<BookingRow {b} />{/each}</div>
  {:else}
    <div class="empty"><b>No trips yet</b>Website bookings appear here automatically. Add in-person bookings with the + button.</div>
  {/if}
</div>
