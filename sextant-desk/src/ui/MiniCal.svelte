<script lang="ts">
  import { dayInfo } from '../lib/store.svelte.ts';
  import { addDays, addMonths, daysInMonth, fmtMonth, today } from '../lib/dates.ts';
  let { value = $bindable(''), days = 1, exceptId = 0, endValue = $bindable('') }: { value?: string; days?: number; exceptId?: number; endValue?: string } = $props();
  let month = $state((value || today()).slice(0, 7));
  const t = today();
  const cells = $derived.by(() => {
    const first = new Date(month + '-01T12:00:00');
    const lead = (first.getDay() + 6) % 7;
    const out: ({ d: string; n: number; cls: string } | null)[] = Array(lead).fill(null);
    const sel = new Set<string>();
    if (value) for (let i = 0; i < Math.max(1, days); i++) sel.add(addDays(value, i));
    if (value && endValue && endValue > value) for (let d = value; d <= endValue; d = addDays(d, 1)) sel.add(d);
    for (let i = 1; i <= daysInMonth(month); i++) {
      const d = `${month}-${String(i).padStart(2, '0')}`;
      const info = dayInfo(d);
      const taken = info.bookings.some((b) => b.id !== exceptId) ? 'is-booked' : info.block ? 'is-blocked' : '';
      let cls = 'st-cal__day';
      if (sel.has(d)) cls += d === value ? ' is-selected' : ' is-range';
      else if (d < t) cls += ' is-past';
      else if (taken) cls += ' ' + taken;
      else cls += ' is-free';
      if (d === t) cls += ' is-today';
      out.push({ d, n: i, cls });
    }
    return out;
  });
  function pick(d: string) {
    value = d;
    if (endValue && endValue < d) endValue = d;
  }
</script>

<div class="st-cal">
  <div class="st-cal__head">
    <button type="button" class="st-cal__nav" aria-label="Previous month" onclick={() => (month = addMonths(month, -1))}>‹</button>
    <strong>{fmtMonth(month)}</strong>
    <button type="button" class="st-cal__nav" aria-label="Next month" onclick={() => (month = addMonths(month, 1))}>›</button>
  </div>
  <div class="st-cal__grid">
    {#each ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as w}<div class="st-cal__dow">{w}</div>{/each}
    {#each cells as c}
      {#if c}
        <button type="button" class={c.cls} onclick={() => pick(c.d)} aria-pressed={c.d === value}>{c.n}</button>
      {:else}
        <div class="st-cal__empty"></div>
      {/if}
    {/each}
  </div>
  <div class="st-cal__legend">
    <span><i style="background:var(--success)"></i>Free</span>
    <span><i style="background:var(--signal)"></i>Selected</span>
    <span><i style="background:var(--surface-raised);outline:1px solid var(--control-border)"></i>Booked</span>
    <span><i style="background-image:repeating-linear-gradient(135deg,transparent 0 3px,var(--control-border) 3px 4px)"></i>Blocked</span>
  </div>
</div>
