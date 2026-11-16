<script lang="ts">
  import { L, tx } from '../../../../lib/tr.svelte';
  import PageHead from '../../../../ui/PageHead.svelte';
  import { plansFor, store } from '../../lib/data.svelte';
  import { ui } from '../../lib/ui.svelte';
  import { monthDays, MONTHS, today, weekday, WEEKDAYS } from '../../lib/time.ts';
  import Icon from '../Icon.svelte';

  let paint = $state<string | null>(null); // typeId being painted, or null = tap opens the day

  const ym = $derived(ui.month.split('-').map(Number));
  const days = $derived(monthDays(ym[0], ym[1]));
  const lead = $derived(weekday(days[0]));
  const plans = $derived(plansFor(days[0], days[days.length - 1]));
  const planOf = (d: string) => plans.find((p) => p.date === d);

  function shiftMonth(n: number) {
    const d = new Date(ym[0], ym[1] - 1 + n, 1);
    ui.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  function tap(d: string) {
    if (paint) {
      const cur = store.day(d);
      if (cur && cur.typeId === paint && !cur.start && !cur.flag) store.clearDay(d);
      else store.setDay(d, { typeId: paint, start: undefined, end: undefined, src: 'manual' });
    } else ui.editDate = d;
  }
  const counts = $derived.by(() => {
    const m = new Map<string, number>();
    for (const d of days) {
      const r = store.day(d);
      if (r) m.set(r.typeId, (m.get(r.typeId) || 0) + 1);
    }
    return m;
  });
  const SW: Record<string, string> = { 'day-night': 'D→N', 'night-off': 'N→off', 'night-day': 'N→D', 'quick-return': 'Quick' };
</script>

<div class="page">
  <PageHead kicker={L('Roster calendar')} title={`${L(MONTHS[ym[1] - 1])} ${ym[0]}`}>
    {#snippet actions()}
      <button class="iconbtn" type="button" aria-label={L('Previous month')} onclick={() => shiftMonth(-1)}><Icon name="left" /></button>
      {#if ui.month !== today().slice(0, 7)}<button class="btn small" type="button" onclick={() => (ui.month = today().slice(0, 7))}>{L('Now')}</button>{/if}
      <button class="iconbtn" type="button" aria-label={L('Next month')} onclick={() => shiftMonth(1)}><Icon name="right" /></button>
    {/snippet}
  </PageHead>

  <div class="paint">
    <span class="label">{paint ? L('Tap days to set') : L('Tap a day to edit, or pick a shift to paint')}</span>
    <div class="row wrap">
      <button type="button" class="pbtn" class:on={!paint} onclick={() => (paint = null)}><Icon name="note" size={18} />{L('Edit')}</button>
      {#each store.liveTypes as t (t.id)}
        <button type="button" class="pbtn" class:on={paint === t.id} onclick={() => (paint = paint === t.id ? null : t.id)} aria-pressed={paint === t.id}>
          <span class="chip" style="background:{t.color}">{t.code}</span>{t.name}
        </button>
      {/each}
    </div>
  </div>

  <div class="cal" role="grid" aria-label="{L(MONTHS[ym[1] - 1])} {ym[0]}">
    {#each WEEKDAYS as w (w)}<div class="wh label">{L(w)}</div>{/each}
    {#each Array.from({ length: lead }) as _, i (i)}<div></div>{/each}
    {#each days as d (d)}
      {@const r = store.day(d)}
      {@const t = r ? store.typeMap[r.typeId] : null}
      {@const p = planOf(d)}
      <button type="button" class="cell" class:sw={!!p?.switchover} class:today={d === today()} onclick={() => tap(d)} aria-label="{d}: {tx(p?.shiftLabel) || L('no roster')}">
        <span class="dn num">{Number(d.slice(8))}</span>
        {#if t}
          <span class="chip" style="background:{t.color}">{t.code}</span>
          {#if r?.start || r?.end}<span class="tm num">{(r.start || t.start).replace(':00', '')}–{(r.end || t.end).replace(':00', '')}</span>{/if}
        {/if}
        <span class="marks">
          {#if r?.flag === 'swap'}<span title={L('Swap')}>⇄</span>{/if}
          {#if r?.flag === 'overtime' || r?.extra}<span title={L('Overtime')}>{L('+OT')}</span>{/if}
          {#if r?.flag === 'holiday'}<span title={L('Holiday')}>✱</span>{/if}
          {#if r?.note}<span title={r.note}>•</span>{/if}
        </span>
        {#if p?.switchover}<span class="swl">{L(SW[p.switchover])}</span>{/if}
      </button>
    {/each}
  </div>

  <div class="row wrap counts">
    {#each store.liveTypes.filter((t) => counts.get(t.id)) as t (t.id)}
      <span class="badge soft"><i style="background:{t.color}"></i>{t.code} × {counts.get(t.id)}</span>
    {/each}
    <span class="grow"></span>
    <button class="btn small" type="button" onclick={() => ui.go('roster')}><Icon name="upload" size={18} />{L('Import / pattern')}</button>
  </div>
  <p class="muted small">{L('Outlined days are switch-overs. ⇄ swap · +OT overtime · ✱ holiday · • note.')}</p>
</div>

<style>
  .paint {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .pbtn {
    min-height: 44px;
    padding: 0 12px 0 6px;
    border-radius: var(--radius);
    border: 1px solid var(--line);
    background: var(--surface);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
    font-size: 13px;
  }
  .pbtn.on {
    border: 2px solid var(--accent);
    background: var(--surface2);
  }
  .pbtn :global(svg) {
    margin-left: 6px;
  }
  .cal {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 4px;
  }
  .wh {
    text-align: center;
    padding: 4px 0;
  }
  .cell {
    min-height: 78px;
    border: 1px solid var(--line);
    background: var(--surface);
    border-radius: var(--radius);
    padding: 4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    position: relative;
    min-width: 0;
  }
  .cell.sw {
    border: 2px solid var(--accent);
  }
  .cell.today .dn {
    background: var(--accent);
    color: var(--on-accent);
    border-radius: 999px;
    padding: 0 6px;
  }
  .dn {
    font-size: 12px;
    font-weight: 700;
    align-self: flex-start;
  }
  .tm {
    font-size: 9.5px;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    max-width: 100%;
  }
  .marks {
    font-size: 11px;
    display: flex;
    gap: 3px;
    color: var(--muted);
  }
  .swl {
    position: absolute;
    top: 3px;
    right: 4px;
    font-size: 9px;
    font-weight: 700;
    color: var(--accent);
  }
  .counts .badge i {
    width: 10px;
    height: 10px;
    border-radius: 3px;
    display: inline-block;
  }
  .small {
    font-size: 12px;
    margin: 0;
  }
  @media (min-width: 760px) {
    .cell {
      min-height: 92px;
    }
  }
</style>
