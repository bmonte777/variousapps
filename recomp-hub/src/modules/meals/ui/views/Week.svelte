<script lang="ts">
  // The week from the generator: 7 days × Plan v7's five slots at the times Shifts gives them, each
  // day fitted to today's Recomp targets (kcal ±5 %, protein), with the theme, the mystery meal,
  // your streak and unlocked dishes; a day on the Circadian sun-path; reroll, lock and swap; the
  // batch cooking for the week; the shopping list one tap away. Everything stays on this device.
  import { daySummary } from '../../../../lib/clock.svelte';
  import { dayMarks } from '../../../../lib/daymarks';
  import { settings } from '../../../../lib/settings.svelte';
  import { L } from '../../../../lib/tr.svelte';
  import { ui as hub } from '../../../../lib/ui.svelte';
  import Icon from '../../../../ui/Icon.svelte';
  import SunPath from '../../../../ui/SunPath.svelte';
  import { store as shifts } from '../../../shiftclock/lib/data.svelte';
  import { addDays, fmtTime, nowMs, parseYmd, today } from '../../../shiftclock/lib/time';
  import { dayTeas, dishName } from '../../lib/dish';
  import { LIB } from '../../lib/data';
  import { THEMES, themeById, type DayOut } from '../../lib/generator';
  import { ui } from '../../lib/ui.svelte';
  import { week } from '../../lib/week.svelte';
  import type { ThemeChoice } from '../../lib/weekdata';
  import PageHead from '../PageHead.svelte';
  import WeekSlot from '../WeekSlot.svelte';

  const lang = $derived(settings.lang);
  const locale = $derived(lang === 'pt' ? 'pt-PT' : 'en-GB');
  let now = $state(nowMs());
  $effect(() => {
    const id = setInterval(() => (now = nowMs()), 60_000);
    return () => clearInterval(id);
  });
  const tw = $derived.by(() => {
    void now;
    return week.thisWeek();
  });
  const ws = $derived(week.shown < tw ? tw : week.shown);
  $effect(() => {
    week.ensure(ws);
  });
  const plan = $derived(week.plan(ws));
  const stale = $derived.by(() => {
    void shifts.version;
    return plan ? week.stale(ws) : false;
  });
  const sel = $derived(plan?.days.find((d) => d.date === week.day) ?? plan?.days.find((d) => d.date === today()) ?? plan?.days[0]);
  // the times come live from Shifts (the plan keeps the dishes)
  const live = $derived.by(() => {
    void shifts.version;
    return week.days(ws);
  });
  const timesOf = (d: DayOut) => Object.fromEntries((live.find((x) => x.date === d.date)?.slots ?? d.slots).map((s) => [s.slot, s.at]));
  const times = $derived(sel ? timesOf(sel) : {});
  const teas = $derived(sel ? dayTeas(sel, times) : {});
  const theme = $derived(themeById(plan?.theme));
  const choice = $derived(week.state(ws)?.theme ?? 'auto');
  let showThemes = $state(false);
  const streak = $derived.by(() => {
    void week.s.eaten;
    return week.streak();
  });

  const day = (iso: string, o: Intl.DateTimeFormatOptions) => parseYmd(iso).toLocaleDateString(locale, o);
  const title = $derived(ws === tw ? L('This week') : ws === addDays(tw, 7) ? L('Next week') : L('Week of {0}', day(ws, { day: 'numeric', month: 'long' })));
  const range = $derived(`${day(ws, { day: 'numeric', month: 'short' })} – ${day(addDays(ws, 6), { day: 'numeric', month: 'short' })}`);
  const n0 = (x: number) => Math.round(x).toLocaleString(locale);

  function kindText(k: DayOut['kind']): string {
    if (k === 'day') return L('Day shift');
    if (k === 'night') return L('Night shift');
    if (k === 'switch') return L('Switching back after the last night');
    return L('Day off');
  }
  function goalText(g: string): string {
    if (g === 'strength') return L('Strength');
    if (g === 'circuit') return L('Fat-loss circuit');
    if (g === 'intervals') return L('Intervals');
    return L('Mobility / recovery');
  }
  const KIND_ICON: Record<DayOut['kind'], string> = { day: 'sun', night: 'moon', off: 'home', switch: 'auto' };

  // Circadian: the day's meals on the sun-path, with your sleep and shift from Shifts
  const sun = $derived.by(() => {
    if (!sel || hub.theme.clock !== 'sunpath') return null;
    void shifts.version;
    const p = daySummary(sel.date).plan;
    if (!p) return null;
    const marks = dayMarks(sel.date)
      .filter((m) => m.kind !== 'meal')
      .concat(sel.slots.filter((s) => s.main && times[s.slot] != null).map((s) => ({ kind: 'meal' as const, start: times[s.slot]!, title: L(s.slot) })));
    return { marks, plan: p, dayStart: parseYmd(sel.date).getTime() };
  });
  const nextKey = $derived(sel && sel.date === today() ? sel.slots.find((s) => s.main && (times[s.slot] ?? 0) > now)?.key : null);

  function setTheme(t: ThemeChoice) {
    week.setTheme(ws, t);
    showThemes = false;
    hub.say(t === 'none' ? L('No theme this week') : t === 'auto' ? L('Theme: chosen for you each week') : L('Theme: {0}', themeById(t)!.name[lang]), 'ok');
  }
  function rerollDay() {
    if (!sel) return;
    week.rerollDay(ws, sel.date);
    hub.say(L('New meals for {0}', day(sel.date, { weekday: 'long' })), 'ok');
  }
  function rerollWeek() {
    week.rerollWeek(ws);
    hub.say(L('A whole new week: your locked meals stayed'), 'ok');
  }
  const batchLines = $derived(
    (plan?.batches ?? []).map((b) => {
      const [first, ...rest] = b.slots;
      const fmt = (k: string) => {
        const [d, sl] = k.split('|');
        return `${day(d, { weekday: 'short' })} ${L(sl)}`;
      };
      return { id: b.id, name: dishName({ kind: b.id.startsWith('v7-') || b.id.startsWith('mdb-') ? 'recipe' : 'block', id: b.id }, lang), cook: fmt(first), rest: rest.map(fmt).join(' · ') };
    }),
  );
  const soupBowls = $derived(plan ? plan.days.flatMap((d) => d.slots).filter((s) => s.soup || s.main?.id === 'lb-soup-egg').length : 0);
  const mysteryDay = $derived(plan?.mystery ? day(plan.mystery.split('|')[0], { weekday: 'long' }) : '');
</script>

<div class="page meals-week">
  <PageHead {title} sub={range}>
    {#snippet actions()}
      <button class="iconbtn" type="button" aria-label={L('Previous week')} title={L('Previous week')} disabled={ws <= tw} onclick={() => { week.shown = addDays(ws, -7); week.day = week.shown; }}><Icon name="back" /></button>
      <button class="iconbtn" type="button" aria-label={L('Next week')} title={L('Next week')} disabled={ws >= addDays(tw, 14)} onclick={() => { week.shown = addDays(ws, 7); week.day = week.shown; }}><Icon name="next" /></button>
    {/snippet}
  </PageHead>

  <div class="funbar">
    <button class="chip" type="button" aria-expanded={showThemes} onclick={() => (showThemes = !showThemes)}>{theme ? `${theme.emoji} ${theme.name[lang]}` : L('No theme')} <Icon name="down" size={16} /></button>
    <span class="tag" title={L('Days on plan in a row (breakfast, lunch and dinner ticked)')}>🔥 {streak === 1 ? L('1 day on plan') : L('{0} days on plan', streak)}{#if week.s.best > streak}<span class="muted">&nbsp;· {L('best {0}', week.s.best)}</span>{/if}</span>
    <span class="tag" title={L('Dishes you have eaten from the library')}>🍽 {L('{0} of {1} dishes unlocked', week.unlocked(), LIB.recipes.length)}</span>
    {#if plan?.mystery}<span class="tag">🎲 {L('Mystery meal on {0}', mysteryDay)}</span>{/if}
  </div>
  {#if showThemes}
    <section class="card themes">
      <span class="label">{L('Theme of the week')}</span>
      <div class="chips">
        <button class="chip" type="button" aria-pressed={choice === 'auto'} onclick={() => setTheme('auto')}>✨ {L('Surprise me each week')}</button>
        <button class="chip" type="button" aria-pressed={choice === 'none'} onclick={() => setTheme('none')}>{L('No theme')}</button>
        {#each THEMES as t (t.id)}<button class="chip" type="button" aria-pressed={choice === t.id} title={t.desc[lang]} onclick={() => setTheme(t.id)}>{t.emoji} {t.name[lang]}</button>{/each}
      </div>
      {#if theme}<span class="small muted">{theme.desc[lang]}</span>{/if}
      <span class="tiny muted">{L('A new theme draws the week again; locked meals stay.')}</span>
    </section>
  {/if}

  {#if stale}
    <section class="card mod-bar stale" style="--mod:var(--m-meals)">
      <span class="small">{L('Your roster, sessions or targets changed since this week was planned.')}</span>
      <div class="row wrap"><button class="btn primary small" type="button" onclick={() => week.update(ws)}><Icon name="sync" size={18} /> {L('Update the week')}</button><span class="tiny muted">{L('Meals that still fit stay; locked meals always stay.')}</span></div>
    </section>
  {/if}

  {#if plan}
    <div class="daystrip" role="tablist" aria-label={L('Days')}>
      {#each plan.days as d (d.date)}
        <button type="button" role="tab" aria-selected={sel?.date === d.date} class:today={d.date === today()} onclick={() => (week.day = d.date)}>
          <span class="wd">{day(d.date, { weekday: 'short' })}</span>
          <span class="dn num">{day(d.date, { day: 'numeric' })}</span>
          <Icon name={KIND_ICON[d.kind]} size={16} label={kindText(d.kind)} />
          <span class="okdot" class:bad={!d.ok} class:part={d.ok && d.m.p < d.prot} aria-label={d.ok ? L('On target') : L('Not on target')}></span>
        </button>
      {/each}
    </div>

    {#if sel}
      <section class="card dayc" style="--mod:var(--m-meals)">
        <div class="row between wrap">
          <span class="label">{day(sel.date, { weekday: 'long', day: 'numeric', month: 'long' })} · {kindText(sel.kind)}</span>
          {#if sel.train}<span class="tag">🏋 {goalText(sel.train.goal)} · {L('{0} min', sel.train.minutes)}{#if sel.train.at}&nbsp;· {fmtTime(sel.train.at)}{/if}</span>{/if}
        </div>
        <div class="totals">
          <div class="bar"><span class="bl num">{L('{0} kcal · target {1}–{2}', n0(sel.m.kcal), n0(sel.lo), n0(sel.hi))}</span><span class="track"><span class="fill" style={`width:${Math.min(100, (sel.m.kcal / sel.hi) * 100)}%`}></span><i class="band" style={`left:${(sel.lo / sel.hi) * 100}%`}></i></span></div>
          <div class="bar"><span class="bl num">{L('{0} g protein · target {1} g', Math.round(sel.m.p), sel.prot)}</span><span class="track"><span class="fill p" style={`width:${Math.min(100, (sel.m.p / (sel.prot * 1.3)) * 100)}%`}></span><i class="band" style={`left:${100 / 1.3}%`}></i></span></div>
          {#if !sel.ok}<span class="small warn">{L('This day could not reach the targets with this week’s dishes: try Reroll day.')}</span>
          {:else if sel.m.p < sel.prot}<span class="small muted">{L('Protein a little under the full target (within 5 %, as Plan v7’s own menu has some days).')}</span>{/if}
          <span class="tiny muted">{sel.train ? L('Session day: the top of the range, with more carbs after the session.') : L('Rest day: the lower part of the range.')}</span>
        </div>
        {#if sun}<SunPath marks={sun.marks} dayStart={sun.dayStart} sunrise={sun.plan.sunrise} sunset={sun.plan.sunset} {now} showNow={sel.date === today()} />{/if}
        {#each sel.slots as s (s.key)}<WeekSlot slot={s} day={sel} {ws} at={times[s.slot] ?? s.at} tea={teas[s.slot]} next={s.key === nextKey} />{/each}
        <div class="row wrap">
          <button class="btn small" type="button" onclick={rerollDay}><Icon name="reroll" size={18} /> {L('Reroll day')}</button>
          <span class="tiny muted">{L('Times from your roster in Shifts. Locked meals stay on every reroll.')}</span>
        </div>
      </section>
    {/if}

    <section class="card">
      <span class="label">{L('Cook once')}</span>
      <ul class="batch">
        <li><b>{dishName({ kind: 'recipe', id: 'v7-r1' }, lang)}</b> · {L('{0} bowls this week (the recipe makes 8)', soupBowls)}</li>
        {#each batchLines as b (b.id + b.cook)}<li><b>{b.name}</b> · {L('cook {0}, then {1}', b.cook, b.rest)}</li>{/each}
      </ul>
      <div class="row wrap">
        <button class="btn primary" type="button" onclick={() => ui.go('shop')}><Icon name="shop" size={18} /> {L('Shopping list')}</button>
        <button class="btn small ghost" type="button" onclick={rerollWeek}><Icon name="dice" size={18} /> {L('New week')}</button>
      </div>
    </section>
  {:else}
    <p class="empty">{L('Planning your week…')}</p>
  {/if}
</div>
