<script lang="ts">
  // This week at a glance: a dot per day (filled = breakfast, lunch and dinner ticked; the day's
  // shift kind from the plan underneath), workouts done against planned (Kettle) and the hours
  // walked (the Recomp log, against the plan's 6–8 h). Tap a day to open it in Meals › Week.
  import { fmtDate } from '../../lib/i18n.svelte';
  import { settings } from '../../lib/settings.svelte';
  import { thisWeekStrip } from '../../lib/todaydata.svelte';
  import { L } from '../../lib/tr.svelte';
  import { ui as hub } from '../../lib/ui.svelte';
  import { WALK_WEEK_FULL } from '../../modules/recomp/lib/log';
  import { parseYmd, weekStart } from '../../modules/shiftclock/lib/time';
  import { ui as kt } from '../../modules/kettle/lib/ui.svelte';
  import { ui as ml } from '../../modules/meals/lib/ui.svelte';
  import { week } from '../../modules/meals/lib/week.svelte';
  import { ui as rc } from '../../modules/recomp/lib/ui.svelte';

  let { today }: { today: string } = $props();
  const st = $derived(thisWeekStrip(today));
  const dow = (d: string) => {
    void settings.lang;
    return fmtDate(parseYmd(d), { weekday: 'narrow' });
  };
  const kindLabel = (k: string | null) => (k === 'day' ? L('Day shift') : k === 'night' ? L('Night shift') : k === 'off' ? L('Day off') : k === 'switch' ? L('Switch day') : '');
  const hrs = (m: number) => (m >= 60 ? L('{0} h {1} min', Math.floor(m / 60), m % 60) : L('{0} min', m));
  function openDay(d: string) {
    hub.go('meals');
    week.shown = weekStart(d);
    week.day = d;
    ml.go('week');
  }
</script>

<section class="card weekc">
  <div class="row between wrap"><span class="label">{L('This week')}</span><span class="small muted">{L('{0} of {1} days on plan', st.onPlanDays, st.daysSoFar)}</span></div>
  <div class="days" role="list">
    {#each st.days as d (d.date)}
      <button class="day" class:today={d.today} class:future={d.future} role="listitem" onclick={() => openDay(d.date)} aria-label={`${fmtDate(parseYmd(d.date))} · ${d.onPlan ? L('On plan') : d.future ? L('Coming up') : L('Not on plan')}${d.kind ? ' · ' + kindLabel(d.kind) : ''}`}>
        <span class="tiny dw">{dow(d.date)}</span>
        <i class="dot" class:on={d.onPlan}></i>
        <span class={`kind k-${d.kind ?? 'none'}`} title={kindLabel(d.kind)}></span>
        {#if d.sessionsPlanned || d.sessionsDone}<span class="tiny sess">{d.sessionsDone}/{Math.max(d.sessionsPlanned, d.sessionsDone)}</span>{:else}<span class="tiny sess muted">·</span>{/if}
      </button>
    {/each}
  </div>
  <div class="legend tiny muted"><span><i class="kind k-day"></i>{L('Day shift')}</span><span><i class="kind k-night"></i>{L('Night shift')}</span><span><i class="kind k-off"></i>{L('Day off')}</span><span><i class="dot on"></i>{L('On plan')}</span></div>
  <div class="stats">
    <button class="stat" onclick={() => { hub.go('workouts'); kt.go('plan'); }}>
      <b class="num">{st.sessionsDone}<span class="of">/{Math.max(st.sessionsPlanned, st.sessionsDone)}</span></b><span class="small muted">{L('workouts done')}</span>
    </button>
    <button class="stat" onclick={() => { hub.go('recomp'); rc.go('log'); }}>
      <b class="num">{hrs(st.walkMin)}</b><span class="small muted">{L('walked · 6–8 h')}</span>
      <span class="bar"><i style={`width:${Math.min(100, (st.walkMin / WALK_WEEK_FULL) * 100)}%`}></i></span>
    </button>
  </div>
</section>

<style>
  .days {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 4px;
  }
  .day {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    padding: 8px 0 6px;
    border-radius: var(--radius);
    border: 1px solid transparent;
    background: none;
    color: var(--text);
    cursor: pointer;
    min-height: 44px;
    font: inherit;
  }
  .day.today {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 10%, transparent);
  }
  .day.future .dw {
    color: var(--muted);
  }
  .dw {
    font-weight: 700;
    text-transform: uppercase;
  }
  .dot {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    border: 2px solid var(--line-strong);
    display: inline-block;
  }
  .dot.on {
    background: var(--ok);
    border-color: var(--ok);
  }
  .kind {
    width: 18px;
    height: 4px;
    border-radius: 2px;
    display: inline-block;
    background: var(--line);
  }
  .k-day {
    background: var(--m-shifts);
  }
  .k-night {
    background: var(--sleep);
  }
  .k-switch {
    background: var(--nap);
  }
  .k-off {
    background: var(--ok);
  }
  .sess {
    font-variant-numeric: tabular-nums;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .legend .dot {
    width: 10px;
    height: 10px;
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .stat {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    text-align: left;
    padding: 10px 12px;
    border-radius: var(--radius);
    border: 1px solid var(--line);
    background: color-mix(in srgb, var(--surface) 60%, transparent);
    color: var(--text);
    font: inherit;
    cursor: pointer;
    min-width: 0;
  }
  .stat b {
    font-size: 20px;
    color: var(--accent-text);
  }
  .of {
    font-size: 14px;
    color: var(--muted);
  }
  .bar {
    display: block;
    width: 100%;
    height: 6px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--text) 10%, transparent);
    overflow: hidden;
    margin-top: 4px;
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--walk);
  }
</style>
