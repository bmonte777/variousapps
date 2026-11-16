<script lang="ts">
  // Today's Tea card: a tea that fits now with a one-tap timer. Caffeine-free after ShiftClock's
  // caffeine cut-off (the one Today shows), Plan v7's craving teas after dinner and on night breaks,
  // the plan's green tea before the cut-off (lib/suggest.ts). While a tea brews, its countdown.
  import { daySummary } from '../../../lib/clock.svelte';
  import { settings } from '../../../lib/settings.svelte';
  import { L } from '../../../lib/tr.svelte';
  import { ui as hub } from '../../../lib/ui.svelte';
  import Icon from '../../../ui/Icon.svelte';
  import { store } from '../../shiftclock/lib/data.svelte';
  import { currentItems } from '../../shiftclock/lib/engine';
  import { fmtTime, nowMs, today } from '../../shiftclock/lib/time';
  import { mealDay } from '../../recomp/lib/mealday';
  import { brew } from '../lib/brew.svelte';
  import { tea } from '../lib/store.svelte';
  import { suggest, type Why } from '../lib/suggest';
  import { caffeineFree, defaultSteep, fmtG, grams, mmss, teaById, teaName, tempRange } from '../lib/teas';
  import * as T from '../lib/timer';
  import { ui } from '../lib/ui.svelte';
  import Thumb from './Thumb.svelte';

  // `date`: the day whose caffeine cut-off counts (Today passes the night that began yesterday
  // until its last meal, so the cut-off reads right after midnight)
  let { date: forDate }: { date?: string } = $props();
  let now = $state(nowMs());
  $effect(() => {
    const id = setInterval(() => (now = nowMs()), 30_000);
    return () => clearInterval(id);
  });
  let pickIdx = $state(0);

  const moment = $derived.by(() => {
    void store.version;
    const date = forDate ?? today();
    const sum = daySummary(date);
    const shift = currentItems(sum.around, now).find((i) => i.kind === 'shift');
    // a night break: on shift in the small hours (Plan v7's 01:00–06:00 window, from 22:00)
    const h = new Date(now).getHours();
    const night = !!shift && (h >= 22 || h < 6);
    let dinner: number | null = null;
    try {
      dinner = mealDay(date).slots.find((s) => s.slot === 'Dinner')?.at ?? null;
    } catch {
      dinner = null;
    }
    const beds = sum.around.flatMap((p) => p.items).filter((i) => i.kind === 'sleep' && i.start > now).map((i) => i.start);
    return { now, cutoff: sum.caffeine?.start ?? null, dinner, bed: beds.length ? Math.min(...beds) : null, nightShift: night, favs: [...tea.s.favs] };
  });
  const sug = $derived(suggest(moment));
  const pick = $derived(teaById(sug.ids[pickIdx % Math.max(1, sug.ids.length)] ?? 'nettle')!);
  const lang = $derived(settings.lang);
  const running = $derived(brew.cur?.running ? brew.tea() : undefined);

  function why(w: Why): string {
    const cut = moment.cutoff != null ? fmtTime(moment.cutoff) : '';
    if (w === 'night') return L('Night break: a caffeine-free craving tea from Plan v7');
    if (w === 'evening') return L('After dinner: a craving tea from Plan v7, caffeine-free');
    if (w === 'late') return cut ? L('Caffeine-free: past your caffeine cut-off ({0})', cut) : L('Caffeine-free for the evening');
    return cut ? L('Before your caffeine cut-off ({0}): green tea, as in Plan v7', cut) : L('Green tea for the morning, as in Plan v7');
  }
  function openTea(id?: string) {
    hub.go('tea');
    if (id) ui.open(id);
    else ui.go('list');
  }
</script>

<section class="card mod-bar today-tea" style="--mod:var(--m-tea)">
  <span class="label"><i class="dotc"></i>{L('Tea for now')}</span>
  {#if running && brew.cur}
    <div class="row between wrap">
      <button class="row grow tt-tea" onclick={() => openTea(running.id)}>
        <Thumb tea={running} />
        <span class="col" style="gap:2px;text-align:left"><b class="bt">{teaName(running, lang)}</b><span class="small muted">{L('Infusion {0} of {1}', brew.cur.inf, brew.cur.max)} · {L(T.stateLabel(brew.cur))}</span></span>
      </button>
      <span class="num tt-clock">{T.clockText(brew.cur)}</span>
    </div>
    <div class="row wrap">
      <button class="btn primary" onclick={() => brew.startPause()}><Icon name="pause" size={18} /> {L('Pause')}</button>
      <button class="btn small ghost" onclick={() => openTea(running.id)}>{L('Open the tea')} <Icon name="next" size={18} /></button>
    </div>
  {:else if pick}
    <span class="small muted">{why(sug.why)}</span>
    <div class="row between wrap">
      <button class="row grow tt-tea" onclick={() => openTea(pick.id)}>
        <Thumb tea={pick} />
        <span class="col" style="gap:2px;text-align:left">
          <b class="bt">{teaName(pick, lang)}</b>
          <span class="small muted">{fmtG(grams(pick, tea.s.cup), lang)} · {tempRange(pick.tempC)}C · {caffeineFree(pick) ? L('Caffeine-free') : L('Contains caffeine')}</span>
        </span>
      </button>
      <button class="btn primary" onclick={() => brew.startFor(pick)}><Icon name="play" size={18} /> {L('Start timer · {0}', mmss(defaultSteep(pick)))}</button>
    </div>
    <div class="row wrap">
      {#if sug.ids.length > 1}<button class="btn small" onclick={() => (pickIdx += 1)}><Icon name="swap" size={18} /> {L('Another tea')}</button>{/if}
      <button class="btn small ghost" onclick={() => openTea()}>{L('Open Tea')} <Icon name="next" size={18} /></button>
    </div>
  {/if}
</section>

<style>
  .dotc {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--mod, var(--accent));
    margin-right: 6px;
    vertical-align: 1px;
  }
  .bt {
    font-size: 17px;
  }
  .tt-tea {
    background: none;
    border: 0;
    padding: 0;
    color: inherit;
    cursor: pointer;
    gap: 12px;
    min-width: 0;
  }
  .tt-clock {
    font-size: 34px;
  }
</style>
