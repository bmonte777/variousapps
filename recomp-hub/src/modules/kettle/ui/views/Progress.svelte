<script lang="ts">
  import { tLoad, tx } from '../../lib/show';
  import { L } from '../../../../lib/tr.svelte';
  import { data } from '../../lib/data.svelte';
  import { addDays, dayKey, DOW, fmtDate, fmtShort, fmtTime, MONTHS, parseDay, weekStart } from '../../lib/dates';
  import { GOAL_LABEL } from '../../lib/models';
  import { saveFile } from '../../lib/platform';
  import { settings } from '../../lib/settings.svelte';
  import { dayStreak, personalBests, sessionsCsv, sessionVolume, weekStreak, weeklyCounts } from '../../lib/stats';
  import { ui } from '../../lib/ui.svelte';
  import BarChart from '../BarChart.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';

  const today = dayKey();
  const weeks = $derived(weeklyCounts(data.sessions, 12, today));
  const streak = $derived(dayStreak(data.sessions, data.walks, today));
  const wstreak = $derived(weekStreak(data.sessions, settings.sessionsPerWeek, today));
  const pbs = $derived(personalBests(data.sessions, data.equipment, data.libById));
  const totalVol = $derived(data.sessions.reduce((t, s) => t + sessionVolume(s), 0));

  let month = $state(today.slice(0, 7));
  const cal = $derived.by(() => {
    const first = month + '-01';
    const start = weekStart(first);
    const days: { d: string; out: boolean; n: number; walk: boolean }[] = [];
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i);
      if (i >= 35 && d.slice(0, 7) !== month) break;
      days.push({ d, out: d.slice(0, 7) !== month, n: data.sessions.filter((s) => dayKey(s.startedAt) === d).length, walk: data.walks.some((w) => w.date === d) });
    }
    return days;
  });
  function shiftMonth(n: number) {
    const d = parseDay(month + '-01');
    d.setMonth(d.getMonth() + n);
    month = dayKey(d).slice(0, 7);
  }
  let picked = $state<string | null>(null);
  const pickedSessions = $derived(picked ? data.sessions.filter((s) => dayKey(s.startedAt) === picked) : []);

  async function exportCsv() {
    try {
      const where = await saveFile(`kettle-sessions-${today}.csv`, sessionsCsv(data.sessions, data.equipment, data.libById), 'text/csv');
      ui.say(L('Saved to {0}', where), 'ok');
    } catch (e) {
      ui.say((e as Error).message, 'error');
    }
  }
</script>

<div class="page">
  <PageHead title={L('Progress')} sub={L('{0} sessions logged', data.sessions.length)}>
    {#snippet actions()}<button class="btn small" onclick={exportCsv}><Icon name="download" /> {L('CSV')}</button>{/snippet}
  </PageHead>

  <div class="grid3">
    <div class="card"><span class="num" style="font-size:40px">{streak}</span><span class="tiny muted">{L('day streak (sessions + walks)')}</span></div>
    <div class="card"><span class="num" style="font-size:40px">{wstreak}</span><span class="tiny muted">{L('weeks at {0}+ sessions', settings.sessionsPerWeek)}</span></div>
    <div class="card"><span class="num" style="font-size:40px">{L('{0}t', (totalVol / 1000).toFixed(1))}</span><span class="tiny muted">{L('total volume')}</span></div>
  </div>

  <div class="grid-wide-2">
    <section class="card">
      <span class="label">{L('Sessions per week')}</span>
      <BarChart values={weeks.map((w) => w.sessions)} labels={weeks.map((w) => fmtShort(w.week))} label={L('Sessions per week, last 12 weeks')} />
      <span class="label">{L('Volume per week (kg × reps)')}</span>
      <BarChart values={weeks.map((w) => w.volume)} labels={weeks.map((w) => fmtShort(w.week))} label={L('Volume per week, last 12 weeks')} height={120} />
    </section>

    <section class="card">
      <div class="row between">
        <button class="iconbtn" onclick={() => shiftMonth(-1)} aria-label={L('Previous month')}><Icon name="back" /></button>
        <h3 class="display">{MONTHS[Number(month.slice(5, 7)) - 1]} {month.slice(0, 4)}</h3>
        <button class="iconbtn" onclick={() => shiftMonth(1)} aria-label={L('Next month')}><Icon name="next" /></button>
      </div>
      <div class="cal">
        {#each DOW as d (d)}<span class="h">{L(d)}</span>{/each}
        {#each cal as c (c.d)}
          <button class="d" class:out={c.out} class:has={c.n > 0} class:today={c.d === today} onclick={() => (picked = c.d)} aria-label={`${fmtDate(c.d)}: ${L('{0} sessions', c.n)}${c.walk ? ', ' + L('walk') : ''}`}>
            <span>{Number(c.d.slice(8))}</span>
            {#if c.walk}<span class="dot" style="border:2px solid currentColor;width:8px;height:8px"></span>{/if}
          </button>
        {/each}
      </div>
      {#if picked}
        <div class="small"><b>{fmtDate(picked)}</b>{pickedSessions.length ? '' : ' — ' + L('no session')}</div>
        {#each pickedSessions as s (s.id)}<button class="btn small" onclick={() => ui.go('session', s.id)}>{fmtTime(s.startedAt)} · {tx(s.title)}</button>{/each}
      {/if}
    </section>
  </div>

  <div class="grid-wide-2">
    <section class="card">
      <span class="label">{L('Personal bests')}</span>
      {#if !pbs.length}<p class="muted small" style="margin:0">{L('Your bests appear here as you log sets.')}</p>{/if}
      <div class="list">
        {#each pbs.slice(0, 24) as p (p.exId)}
          <button class="li" onclick={() => ui.go('exercise', p.exId)} style="min-height:48px">
            <span class="grow">{tx(p.name)}</span><b>{p.label}</b><span class="tiny muted" style="width:44px;text-align:right">{fmtShort(dayKey(p.at))}</span>
          </button>
        {/each}
      </div>
    </section>
    <section class="card">
      <span class="label">{L('Recent sessions')}</span>
      {#if !data.sessions.length}<p class="muted small" style="margin:0">{L('Nothing logged yet.')}</p>{/if}
      <div class="list">
        {#each data.sessions.slice(0, 20) as s (s.id)}
          <button class="li" onclick={() => ui.go('session', s.id)}>
            <div class="grow"><b>{tx(s.title)}</b><div class="muted small">{L('{0} {1} · {2} min · {3}', fmtDate(s.startedAt), fmtTime(s.startedAt), Math.round((s.endedAt - s.startedAt) / 60000), L(GOAL_LABEL[s.goal]))}</div></div>
            <span class="num" style="font-size:22px">{sessionVolume(s) || ''}</span>
            <Icon name="next" />
          </button>
        {/each}
      </div>
    </section>
  </div>
</div>
