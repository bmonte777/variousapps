<script lang="ts">
  import type { Booking } from '../lib/types.ts';
  import { money } from '../lib/money.ts';
  import { open } from '../lib/nav.svelte.ts';
  import { STATUS_LABEL } from '../lib/labels.ts';
  let { b }: { b: Booking } = $props();
  const d = $derived(new Date(b.start_date + 'T12:00:00'));
</script>

<button class="st-row" onclick={() => open({ kind: 'booking', id: b.id })}>
  <div class="st-date"><b>{d.getDate()}</b><span>{d.toLocaleDateString('en-GB', { month: 'short' })}</span></div>
  <div class="st-row__main">
    <div class="st-row__title">{b.name || 'Guest'} · {b.tour_title}</div>
    <div class="st-row__meta">{b.guests} {b.guests === 1 ? 'guest' : 'guests'} · {b.days > 1 ? `${b.days} days · ` : ''}{b.ref === 'NEW' ? 'not synced yet' : b.ref}</div>
  </div>
  <div class="row-badges">
    {#if b.local}<span class="local" title="Waiting to sync"></span>{/if}
    <span class="st-badge st-badge--{b.source === 'web' ? 'web' : 'app'}">{b.source === 'web' ? 'Web' : 'In person'}</span>
    <span class="st-badge st-badge--{b.status}">{STATUS_LABEL[b.status]}</span>
  </div>
  <div class="st-row__end">{money(b.total_cents, b.currency)}</div>
</button>
