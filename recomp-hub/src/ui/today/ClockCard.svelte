<script lang="ts">
  // The body clock (Shifts): Circadian's sun path for the calendar day — sleep, naps, the shift,
  // the workout and walk, meals and the caffeine cut-off — with now marked; other themes get
  // ShiftClock's own clock face. The day's windows listed underneath.
  import { t } from '../../lib/i18n.svelte';
  import { dayMarks } from '../../lib/daymarks';
  import type { DaySummary } from '../../lib/daysum';
  import { L, tx } from '../../lib/tr.svelte';
  import { ui } from '../../lib/ui.svelte';
  import { store } from '../../modules/shiftclock/lib/data.svelte';
  import { currentItems, itemsTouching } from '../../modules/shiftclock/lib/engine';
  import type { ClockStyle } from '../../modules/shiftclock/lib/themes';
  import { fmtTime, parseYmd } from '../../modules/shiftclock/lib/time';
  import { ui as sc } from '../../modules/shiftclock/lib/ui.svelte';
  import BodyClock from '../../modules/shiftclock/ui/BodyClock.svelte';
  import { data } from '../../modules/kettle/lib/data.svelte';
  import Icon from '../Icon.svelte';
  import SunPath from '../SunPath.svelte';

  let { date, now, sum }: { date: string; now: number; sum: DaySummary } = $props();
  const marks = $derived.by(() => {
    void store.version;
    void data.plans;
    return dayMarks(date);
  });
  const ring = $derived(itemsTouching(sum.around, date));
  const cur = $derived(currentItems(sum.around, now));
  const plan = $derived(sum.plan);
  const dayStart = $derived(parseYmd(date).getTime());
  const sunpath = $derived(ui.theme.clock === 'sunpath');
  const scClock = $derived(ui.theme.clock as ClockStyle);
  const nowLine = $derived.by(() => {
    const asleep = cur.find((i) => i.kind === 'sleep' || i.kind === 'nap');
    const shift = cur.find((i) => i.kind === 'shift');
    if (asleep) return `${tx(asleep.title)} · ${fmtTime(asleep.start)}–${fmtTime(asleep.end!)}`;
    if (shift) return `${tx(shift.title)} · ${fmtTime(shift.start)}–${fmtTime(shift.end!)}`;
    return '';
  });
  const legend = [
    ['sleep', 'Sleep'],
    ['nap', 'Nap'],
    ['m-workouts', 'Workout'],
    ['walk', 'Walk'],
    ['m-meals', 'Meals'],
    ['caf', 'Caffeine cut-off'],
  ] as const;
  const range = (a: number, b?: number) => (b ? `${fmtTime(a)}–${fmtTime(b)}` : fmtTime(a));
  function openShifts() {
    ui.go('shifts');
    sc.go('today');
  }
</script>

<section class="card" style="--mod:var(--m-shifts)">
  <div class="row between"><span class="label"><i class="dotc"></i>{t('today.clock')} · {t('nav.shifts')}</span><span class="num nowt">{fmtTime(now)}</span></div>
  {#if plan}
    {#if sunpath}
      <SunPath {marks} {dayStart} sunrise={plan.sunrise} sunset={plan.sunset} {now} />
      <div class="legend">{#each legend as [k, l] (k)}<span><i style={`background:var(--${k})`}></i>{L(l)}</span>{/each}</div>
    {:else}
      <BodyClock {date} items={ring} {now} isToday={true} sunrise={plan.sunrise} sunset={plan.sunset} palette={sc.palette} clock={scClock} centerTop={fmtTime(now)} centerSub={nowLine} />
    {/if}
  {:else}
    <span class="small muted">{t('today.noRoster')}</span>
  {/if}
  <div class="list">
    {#each sum.sleeps as s (s.id)}<div class="li slim"><span class="k" style="background:var(--sleep)"></span><span class="grow">{tx(s.title)}{s.start < dayStart ? ' · ' + L('from last night') : ''}</span><span class="num">{range(s.start, s.end)}</span></div>{/each}
    {#each sum.naps as s (s.id)}<div class="li slim"><span class="k" style="background:var(--nap)"></span><span class="grow">{tx(s.title)}</span><span class="num">{range(s.start, s.end)}</span></div>{/each}
    {#if sum.caffeine}<div class="li slim"><span class="k" style="background:var(--caf)"></span><span class="grow">{t('today.caffeine')}</span><span class="num">{fmtTime(sum.caffeine.start)}</span></div>{/if}
    {#if sum.shift}<div class="li slim"><span class="k" style="background:var(--shift)"></span><span class="grow">{tx(sum.shift.title)}</span><span class="num">{range(sum.shift.start, sum.shift.end)}</span></div>{/if}
  </div>
  <button class="btn small" onclick={openShifts}>{t('today.openShifts')} <Icon name="next" size={18} /></button>
</section>

<style>
  .nowt {
    font-size: 16px;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 4px 12px;
    font-size: 12.5px;
    color: var(--muted);
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .legend i {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    display: inline-block;
  }
  .slim {
    min-height: 40px !important;
    gap: 10px;
    cursor: default;
  }
  .k {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    flex: none;
  }
</style>
