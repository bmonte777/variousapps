<script lang="ts">
  // "What now?" — the top of Today: what is happening right now (a sleep or nap window, the shift,
  // a meal that is due), the next thing to do with a countdown and its one-tap action (✓ Ate it,
  // Start the workout, open Shifts), and the few things after it. On a night shift the day that
  // crosses midnight is named, so the meals and the caffeine cut-off read right after 00:00.
  import { fmtDate } from '../../lib/i18n.svelte';
  import { settings } from '../../lib/settings.svelte';
  import type { DashItem, NowNext } from '../../lib/todaydash';
  import { until } from '../../lib/todaydash';
  import { L } from '../../lib/tr.svelte';
  import { ui } from '../../lib/ui.svelte';
  import type { DaySummary } from '../../lib/daysum';
  import { fmtTime, parseYmd } from '../../modules/shiftclock/lib/time';
  import { ui as sc } from '../../modules/shiftclock/lib/ui.svelte';
  import { data as kettle } from '../../modules/kettle/lib/data.svelte';
  import { startPlanned } from '../../modules/kettle/lib/start';
  import { ui as kt } from '../../modules/kettle/lib/ui.svelte';
  import { dishName } from '../../modules/meals/lib/dish';
  import { ui as ml } from '../../modules/meals/lib/ui.svelte';
  import { week } from '../../modules/meals/lib/week.svelte';
  import { weekStart } from '../../modules/shiftclock/lib/time';
  import Icon from '../Icon.svelte';

  let { now, nn, active, today, sum, hasRoster }: { now: number; nn: NowNext; active: string; today: string; sum: DaySummary; hasRoster: boolean } = $props();

  const COLOR: Record<DashItem['kind'], string> = { sleep: 'var(--sleep)', nap: 'var(--nap)', shift: 'var(--m-shifts)', caffeine: 'var(--caf)', workout: 'var(--m-workouts)', walk: 'var(--walk)', meal: 'var(--m-meals)' };
  const night = $derived(active !== today);
  const activeName = $derived.by(() => {
    void settings.lang;
    return fmtDate(parseYmd(active), { weekday: 'long' });
  });

  function inText(t: number): string {
    const u = until(now, t);
    if (!u.h && !u.m) return L('now');
    if (!u.h) return L('in {0} min', u.m);
    if (!u.m) return L('in {0} h', u.h);
    return L('in {0} h {1} min', u.h, u.m);
  }
  function nowLine(it: DashItem): string {
    if (it.kind === 'meal') return L('{0} — due now', it.title);
    if (it.kind === 'shift') return it.end ? L('On shift until {0}', fmtTime(it.end)) : it.title;
    if (it.kind === 'sleep') return it.end ? L('Sleep window until {0}', fmtTime(it.end)) : it.title;
    if (it.kind === 'nap') return it.end ? L('Nap window until {0}', fmtTime(it.end)) : it.title;
    if (it.kind === 'workout' || it.kind === 'walk') return it.end ? L('{0} — until {1}', it.title, fmtTime(it.end)) : it.title;
    return it.title;
  }
  function nextLine(it: DashItem): string {
    if (it.kind === 'caffeine') return L('Last caffeine by {0}', fmtTime(it.start));
    if (it.kind === 'sleep') return L('Sleep window {0}–{1}', fmtTime(it.start), it.end ? fmtTime(it.end) : '');
    if (it.kind === 'nap') return L('Nap {0}–{1}', fmtTime(it.start), it.end ? fmtTime(it.end) : '');
    return it.title;
  }

  // ---------------------------------------------------------------- actions
  function ate(it: DashItem) {
    if (!it.date || !it.slot) return;
    const day = week.plan(weekStart(it.date))?.days.find((d) => d.date === it.date);
    const s = day?.slots.find((x) => x.slot === it.slot);
    const dish = s?.main && s.main.kind === 'recipe' ? s.main.id : null;
    const unlocked = week.eat(it.date, it.slot, dish, true);
    if (unlocked) ui.say(L('New dish unlocked: {0} 🎉', dishName({ kind: 'recipe', id: unlocked }, settings.lang)), 'ok');
    else ui.say(L('Ticked: {0}', it.title), 'ok');
  }
  function start(it: DashItem) {
    const p = kettle.plans.find((x) => x.id === it.key);
    if (!p) return;
    ui.go('workouts');
    startPlanned(p);
  }
  function openShifts() {
    ui.go('shifts');
    sc.go('today');
  }
  function openMeal(it: DashItem) {
    ui.go('meals');
    if (it.date) {
      week.shown = weekStart(it.date);
      week.day = it.date;
    }
    ml.go('week');
  }
  function openWorkouts() {
    ui.go('workouts');
    kt.go('today');
  }
</script>

<section class="card now-card" aria-live="polite">
  <div class="row between">
    <span class="label"><i class="dotc" style="background:var(--accent)"></i>{L('Now')}</span>
    <span class="num nowt">{fmtTime(now)}</span>
  </div>

  {#if night && sum.plan}
    <div class="nightnote small"><Icon name="moon" size={16} /> <span>{L("Still {0}'s night: its meals and caffeine cut-off until the shift's last meal.", activeName)}{sum.shift ? ` · ${fmtTime(sum.shift.start)}–${fmtTime(sum.shift.end ?? sum.shift.start)}` : ''}</span></div>
  {/if}

  {#if nn.current.length}
    <div class="col" style="gap:8px">
      {#each nn.current as it (it.key)}
        <div class="nowline" style={`--k:${COLOR[it.kind]}`}>
          <i class="k"></i>
          <b class="grow">{nowLine(it)}</b>
          {#if it.kind === 'meal'}<button class="btn small primary" onclick={() => ate(it)}><Icon name="check" size={16} /> {L('Ate it')}</button>{/if}
        </div>
      {/each}
    </div>
  {:else}
    <b class="free">{hasRoster ? L('Nothing on right now') : L('Add your roster in Shifts to plan the day')}</b>
  {/if}

  {#if nn.next}
    {@const it = nn.next}
    <div class="next" style={`--k:${COLOR[it.kind]}`}>
      <span class="label">{L('Next')}</span>
      <div class="row between wrap" style="gap:8px">
        <div class="col grow" style="gap:2px;min-width:0">
          <b class="nt">{nextLine(it)}</b>
          <span class="small muted"><span class="num">{fmtTime(it.start)}</span> · {inText(it.start)}</span>
        </div>
        {#if it.kind === 'meal'}
          <div class="row wrap" style="gap:6px">
            <button class="btn small" onclick={() => openMeal(it)}>{L('See it')}</button>
            <button class="btn small primary" onclick={() => ate(it)}><Icon name="check" size={16} /> {L('Ate it')}</button>
          </div>
        {:else if it.kind === 'workout'}
          <button class="btn small primary" onclick={() => start(it)}><Icon name="play" size={16} /> {L('Start')}</button>
        {:else if it.kind === 'walk'}
          <button class="btn small" onclick={openWorkouts}>{L('Open Workouts')}</button>
        {:else}
          <button class="btn small" onclick={openShifts}>{L('Open Shifts')}</button>
        {/if}
      </div>
    </div>
  {/if}

  {#if !hasRoster && (nn.current.length || nn.next)}
    <div class="row between wrap small noroster"><span class="muted">{L('Add your roster in Shifts to plan the day')}</span><button class="btn small" onclick={() => { ui.go('shifts'); sc.go('roster'); }}>{L('Open Shifts')}</button></div>
  {/if}

  {#if nn.upcoming.length}
    <ul class="later">
      {#each nn.upcoming as it (it.key)}
        <li style={`--k:${COLOR[it.kind]}`}><i class="k"></i><span class="num t">{fmtTime(it.start)}</span><span class="grow ell">{nextLine(it)}</span><span class="tiny muted">{inText(it.start)}</span></li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .now-card {
    gap: 12px;
  }
  .nowt {
    font-size: 18px;
  }
  .noroster {
    gap: 6px 10px;
    padding: 8px 10px;
    border-radius: var(--radius);
    background: color-mix(in srgb, var(--m-shifts) 12%, transparent);
  }
  .nightnote {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    padding: 8px 10px;
    border-radius: var(--radius);
    background: color-mix(in srgb, var(--sleep) 14%, transparent);
  }
  .nightnote :global(svg) {
    flex: none;
    margin-top: 2px;
  }
  .nowline {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    font-size: 17px;
    line-height: 1.3;
  }
  .free {
    font-size: 17px;
  }
  .k {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    flex: none;
    background: var(--k);
  }
  .next {
    border-left: 4px solid var(--k);
    padding: 8px 0 8px 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .nt {
    font-size: 19px;
    line-height: 1.25;
    overflow-wrap: anywhere;
  }
  .later {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .later li {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 34px;
    border-top: 1px solid var(--line);
  }
  .later .k {
    width: 9px;
    height: 9px;
  }
  .later .t {
    width: 3.2em;
    flex: none;
  }
  .ell {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }
</style>
