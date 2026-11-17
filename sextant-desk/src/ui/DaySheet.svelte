<script lang="ts">
  import { dayInfo, unblock, blockDays, toast } from '../lib/store.svelte.ts';
  import { close, open } from '../lib/nav.svelte.ts';
  import { fmtDay, today } from '../lib/dates.ts';
  import { BLOCK_REASONS } from '../lib/labels.ts';
  import Sheet from './Sheet.svelte';
  import BookingRow from './BookingRow.svelte';
  import Icon from './Icon.svelte';
  let { date }: { date: string } = $props();
  const info = $derived(dayInfo(date));
  let reason = $state('Shift');
</script>

<Sheet title={fmtDay(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} onclose={close}>
  {#if info.bookings.length || info.requests.length}
    <div class="st-rows">{#each [...info.bookings, ...info.requests] as b (b.id)}<BookingRow {b} />{/each}</div>
  {/if}
  {#if info.block}
    <div class="st-card" style="padding:18px;display:flex;flex-direction:column;gap:12px">
      <div class="st-label">Blocked</div>
      <div style="font:400 20px/1.2 var(--font-display)">{info.block.reason || 'Blocked'}</div>
      <div class="st-muted" style="font-size:13.5px">{info.block.start_date === info.block.end_date ? 'This day is closed on the website.' : `Closed from ${fmtDay(info.block.start_date)} to ${fmtDay(info.block.end_date)}.`}</div>
      <button class="st-btn st-btn--outline" onclick={() => { if (info.block) { unblock(info.block); toast('Opened again for bookings'); } }}>Open {info.block.start_date === info.block.end_date ? 'this day' : 'these days'} again</button>
    </div>
  {:else if !info.bookings.length}
    <div class="st-card" style="padding:18px;display:flex;flex-direction:column;gap:12px">
      <div class="st-label">Free{date < today() ? ' (past)' : ''}</div>
      <div class="chips">{#each BLOCK_REASONS as r}<button class="st-chip" class:is-active={reason === r} onclick={() => (reason = r)}>{r}</button>{/each}</div>
      <div class="actions">
        <button class="st-btn st-btn--outline" onclick={() => { blockDays(date, date, reason); toast(`${fmtDay(date)} blocked on the website`); }}><Icon name="block" />Block this day</button>
        <button class="st-btn st-btn--ghost" onclick={() => open({ kind: 'block', date })}>Block several days…</button>
      </div>
    </div>
  {/if}
  <button class="st-btn st-btn--primary" onclick={() => open({ kind: 'new', date })}><Icon name="plus" />New booking on this day</button>
</Sheet>
