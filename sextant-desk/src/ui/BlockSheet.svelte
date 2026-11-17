<script lang="ts">
  import { blockDays, conflicts, toast } from '../lib/store.svelte.ts';
  import { close } from '../lib/nav.svelte.ts';
  import { addDays, today, fmtRange, daysBetween } from '../lib/dates.ts';
  import { BLOCK_REASONS } from '../lib/labels.ts';
  import Sheet from './Sheet.svelte';
  import MiniCal from './MiniCal.svelte';
  let { date = '' }: { date?: string } = $props();
  let start = $state(date || today());
  let end = $state(date || today());
  let reason = $state('Shift');
  let custom = $state('');
  const n = $derived(Math.max(1, daysBetween(start, end) + 1));
  const booked = $derived(conflicts(start, n).filter((c) => !/shift|holiday|personal|blocked|service/i.test(c.why)));
  function save() {
    blockDays(start, end < start ? start : end, custom.trim() || reason);
    toast(`${fmtRange(start, end)} blocked on the website`);
    close();
  }
</script>

<Sheet title="Block days" onclose={close}>
  <p class="st-muted" style="margin:0">Blocked days close on the website for every tour: shifts, holidays, personal days, the car at the garage.</p>
  <div class="form">
    <label class="st-field"><span>From</span><input type="date" bind:value={start} oninput={() => { if (end < start) end = start; }} /></label>
    <label class="st-field"><span>To</span><input type="date" bind:value={end} min={start} /></label>
  </div>
  <div class="st-card" style="padding:16px"><MiniCal bind:value={start} bind:endValue={end} /></div>
  <div class="st-label">Reason (only you see it)</div>
  <div class="chips">{#each BLOCK_REASONS as r}<button class="st-chip" class:is-active={!custom && reason === r} onclick={() => { reason = r; custom = ''; }}>{r}</button>{/each}</div>
  <label class="st-field"><span>Or type a reason</span><input bind:value={custom} placeholder="Wedding in Porto" /></label>
  {#if booked.length}<div class="warnbox"><b>Already booked inside this range</b>{#each booked as c}<span>{c.date} · {c.why}</span>{/each}<span>Those bookings stay; only the free days close.</span></div>{/if}
  <button class="st-btn st-btn--primary" onclick={save}>Block {n === 1 ? '1 day' : `${n} days`}</button>
</Sheet>
