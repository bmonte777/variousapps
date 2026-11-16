<script lang="ts">
  // The daily log (LucidField recomp.html): today first (the day bar, then weight, walking and
  // workouts), then the week, the weight trend and the month calendar, then targets and backup.
  // Every change is saved on this device at once, in recomp-log-v1, and synced to the LucidField Gist.
  import Icon from '../../../../ui/Icon.svelte';
  import { L } from '../../../../lib/tr.svelte';
  import { ui as hub } from '../../../../lib/ui.svelte';
  import { pickFiles, saveFile } from '../../../../lib/platform';
  import * as lg from '../../lib/log';
  import { recomp } from '../../lib/store.svelte';
  import { syncState } from '../../lib/sync.svelte';
  import { locale } from '../../lib/text';
  import { ui } from '../../lib/ui.svelte';
  import Alongside from '../Alongside.svelte';
  import PageHead from '../PageHead.svelte';
  import TrendChart from '../TrendChart.svelte';

  // ---------- the selected day, a live clock and the midnight rollover
  let now = $state(new Date());
  let lastToday = lg.keyOf(new Date());
  let sel = $state(ui.sel ?? lg.keyOf(new Date()));
  const today = $derived(lg.keyOf(now));
  let calMonth = $state(lg.monthOf(ui.sel ?? lg.keyOf(new Date())));
  $effect(() => {
    const tick = () => {
      now = new Date();
      const t = lg.keyOf(now);
      if (t !== lastToday) {
        // a new day started while the app was open
        const wasToday = sel === lastToday;
        lastToday = t;
        if (wasToday) select(t);
      }
    };
    const id = setInterval(tick, 15000);
    const vis = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', vis);
    };
  });
  function select(k: string) {
    sel = k;
    ui.sel = k;
    calMonth = lg.monthOf(k);
    walkOpen = workOpen = false;
  }

  const fmtLong = $derived(new Intl.DateTimeFormat(locale(), { weekday: 'short', day: 'numeric', month: 'short' }));
  const fmtShort = $derived(new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short' }));
  const fmtMonth = $derived(new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric' }));
  const fmtClock = $derived(new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));

  const d = $derived.by(() => {
    void recomp.version;
    return recomp.log.days[sel] ?? { walks: [], workouts: [] };
  });
  const dd = $derived(lg.diffDays(today, sel));
  const rel = $derived(dd === 0 ? L('Today') : dd === 1 ? L('Yesterday') : L('{0} days ago', dd));
  const prev = $derived.by(() => {
    void recomp.version;
    return lg.changeVsPrev(recomp.log, sel);
  });
  const a7 = $derived.by(() => {
    void recomp.version;
    return lg.avg7(recomp.log, sel);
  });
  const st = $derived.by(() => {
    void recomp.version;
    return lg.stats(recomp.log, sel);
  });
  const fmtMin = (m: number) => {
    const h = Math.floor(m / 60);
    const mm = Math.round(m % 60);
    return h ? `${h} h ${lg.pad(mm)}` : L('{0} min', mm);
  };
  const walkSum = $derived(d.walks.reduce((s, w) => s + (w.min || 0), 0));
  const workSum = $derived(d.workouts.reduce((s, w) => s + (w.min || 0), 0));

  // ---------- inputs
  let wText = $state('');
  let waistText = $state('');
  let wFocus = false;
  let waistFocus = false;
  $effect(() => {
    void sel;
    void recomp.version;
    if (!wFocus) wText = d.w != null ? lg.fmtKg(d.w) : '';
    if (!waistFocus) waistText = d.waist != null ? String(d.waist) : '';
  });
  const ERR: Record<lg.LogError, string> = {
    weight: 'Enter your weight in kg, for example 108.4',
    waist: 'Enter your waist in cm, for example 112',
    walkMin: "Enter the walk's length in minutes",
    walkNums: 'Km and bpm must be numbers, or leave them empty',
    workMin: 'Minutes must be a number, or leave it empty',
    settingKg: 'Enter a weight in kg',
  };
  function done(err: lg.LogError | null, ok?: string) {
    if (err) {
      hub.say(L(ERR[err]), 'error');
      return false;
    }
    recomp.saveLog();
    if (ok) hub.say(L(ok), 'ok');
    return true;
  }
  function saveWeight() {
    wFocus = false;
    done(lg.setWeight(recomp.log, sel, wText, new Date()));
  }
  function saveWaist() {
    waistFocus = false;
    done(lg.setWaist(recomp.log, sel, waistText));
  }

  let walkOpen = $state(false);
  let walk = $state({ type: lg.WALK_TYPES[0], min: '', km: '', hr: '' });
  function saveWalk() {
    if (done(lg.addWalk(recomp.log, sel, walk, new Date(), sel === lg.keyOf(new Date())), 'Walk saved')) {
      walk = { ...walk, min: '', km: '', hr: '' };
      walkOpen = false;
    }
  }
  let workOpen = $state(false);
  let work = $state({ type: lg.WORKOUT_TYPES[0], min: '', note: '' });
  function saveWork() {
    if (done(lg.addWorkout(recomp.log, sel, work, new Date(), sel === lg.keyOf(new Date())), 'Workout saved')) {
      work = { ...work, min: '', note: '' };
      workOpen = false;
    }
  }
  function delWalk(id: string) {
    lg.removeWalk(recomp.log, sel, id);
    done(null, 'Walk removed');
  }
  function delWork(id: string) {
    lg.removeWorkout(recomp.log, sel, id);
    done(null, 'Workout removed');
  }

  // ---------- swipe the day bar to change day
  let x0: number | null = null;
  function tStart(e: TouchEvent) {
    x0 = e.touches[0].clientX;
  }
  function tEnd(e: TouchEvent) {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (dx > 50) select(lg.addDays(sel, -1));
    else if (dx < -50 && sel < today) select(lg.addDays(sel, 1));
  }

  // ---------- trend
  let rangeDays = $state(84);

  // ---------- calendar
  const cal = $derived.by(() => {
    void recomp.version;
    const [y, m] = calMonth.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const startK = lg.weekStart(lg.keyOf(first));
    const cells: { k: string; inM: boolean; d?: lg.Day }[] = [];
    let logged = 0;
    for (let i = 0; i < 42; i++) {
      const k = lg.addDays(startK, i);
      const inM = lg.monthOf(k) === calMonth;
      if (i >= 35 && !inM) break;
      const dd2 = recomp.log.days[k];
      if (dd2 && inM) logged++;
      cells.push({ k, inM, d: dd2 });
    }
    return { first, cells, logged };
  });
  const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  function moveMonth(n: number) {
    const dt = lg.dateOf(calMonth + '-01');
    dt.setMonth(dt.getMonth() + n);
    const m = lg.monthOf(lg.keyOf(dt));
    if (m <= lg.monthOf(today)) calMonth = m;
  }
  function pickDay(k: string) {
    if (k > today) return;
    select(k);
    document.querySelector('.content')?.scrollTo?.({ top: 0, behavior: 'smooth' });
  }
  const calLabel = (k: string, x?: lg.Day) =>
    fmtLong.format(lg.dateOf(k)) +
    (x
      ? ': ' +
        [x.w != null ? lg.fmtKg(x.w) + ' kg' : '', x.walks.length > 1 ? L('{0} walks', x.walks.length) : x.walks.length ? L('{0} walk', 1) : '', x.workouts.length > 1 ? L('{0} workouts', x.workouts.length) : x.workouts.length ? L('{0} workout', 1) : '']
          .filter(Boolean)
          .join(', ')
      : '');

  // ---------- targets and backup
  let startText = $state(String(recomp.log.settings.start ?? ''));
  let targetText = $state(String(recomp.log.settings.target ?? ''));
  $effect(() => {
    void recomp.version;
    startText = recomp.log.settings.start != null ? String(recomp.log.settings.start) : '';
    targetText = recomp.log.settings.target != null ? String(recomp.log.settings.target) : '';
  });
  function saveSetting(which: 'start' | 'target', text: string) {
    done(lg.setSetting(recomp.log, which, text));
  }
  async function backup() {
    try {
      const where = await saveFile(`recomp-log-${lg.keyOf(new Date())}.json`, lg.backupText($state.snapshot(recomp.log) as lg.Log), 'application/json');
      hub.say(L('Backup saved to {0}', where), 'ok');
    } catch (e) {
      hub.say((e as Error).message, 'error');
    }
  }
  async function exportCsv() {
    try {
      const where = await saveFile(`recomp-log-${lg.keyOf(new Date())}.csv`, lg.csv($state.snapshot(recomp.log) as lg.Log), 'text/csv');
      hub.say(L('CSV saved to {0}', where), 'ok');
    } catch (e) {
      hub.say((e as Error).message, 'error');
    }
  }
  async function restore() {
    const [f] = await pickFiles(['.json'], false);
    if (!f) return;
    try {
      const n = lg.restore(recomp.log, new TextDecoder().decode(await f.bytes()));
      recomp.saveLog();
      hub.say(L('{0} days restored', n), 'ok');
    } catch {
      hub.say(L("That file isn't a Recomp backup"), 'error');
    }
  }
</script>

<div class="page">
  <PageHead title={L('Daily log')} sub={`${fmtClock.format(now)} · ${lg.hhmm(now)}`} />

  <!-- day bar -->
  <section class="card daybar" role="group" aria-label={L('Day')} ontouchstart={tStart} ontouchend={tEnd}>
    <button class="iconbtn arrow" onclick={() => select(lg.addDays(sel, -1))} aria-label={L('Previous day')}><Icon name="back" /></button>
    <div class="daylabel">
      <span class="rel" class:past={dd !== 0}>{rel}</span>
      <b class="display dname">{fmtLong.format(lg.dateOf(sel))}</b>
      {#if dd !== 0}<button class="linkbtn" onclick={() => select(today)}>{L('Back to today')}</button>{/if}
    </div>
    <button class="iconbtn arrow" onclick={() => sel < today && select(lg.addDays(sel, 1))} disabled={sel >= today} aria-label={L('Next day')}><Icon name="next" /></button>
  </section>

  <div class="grid3 rc-today">
    <!-- weight -->
    <section class="card">
      <div class="row between"><span class="label"><i class="dot w"></i>{L('Weight')}</span>{#if d.w != null && d.wAt}<span class="small">{L('logged {0}', d.wAt)}</span>{/if}</div>
      <div class="big">
        <input type="text" inputmode="decimal" autocomplete="off" placeholder="—" aria-label={L('Weight in kilograms')} bind:value={wText} onfocus={() => (wFocus = true)} onchange={saveWeight} onblur={() => (wFocus = false)} onkeydown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()} />
        <span>kg</span>
      </div>
      <div class="meta">
        {#if d.w == null}<span>{dd === 0 ? L('Not weighed yet today') : L('No weight for this day')}</span>{/if}
        {#if prev}<span>{L('vs {0}', fmtShort.format(lg.dateOf(prev.from)))} <b class={prev.change > 0 ? 'up' : prev.change < 0 ? 'down' : ''}>{prev.change > 0 ? '+' : ''}{prev.change.toFixed(1)} kg</b></span>{/if}
        {#if a7 != null}<span>{L('7-day avg')} <b>{lg.fmtKg(a7)} kg</b></span>{/if}
      </div>
      <label class="field"><span>{L('Waist, cm · weekly, optional')}</span>
        <input type="text" inputmode="decimal" autocomplete="off" placeholder="—" bind:value={waistText} onfocus={() => (waistFocus = true)} onchange={saveWaist} onblur={() => (waistFocus = false)} />
      </label>
    </section>

    <!-- walking -->
    <section class="card">
      <div class="row between"><span class="label"><i class="dot walk"></i>{L('Walking')}</span>{#if walkSum}<b class="num">{fmtMin(walkSum)}</b>{/if}</div>
      {#if !d.walks.length}<span class="muted small">{L('No walks logged')}</span>{/if}
      {#each d.walks as w (w.id)}
        <div class="entry">
          <div class="grow"><b>{L(w.type)}</b><span class="small muted">{[L('{0} min', w.min), w.km != null ? w.km + ' km' : '', w.hr != null ? w.hr + ' bpm' : '', w.at || ''].filter(Boolean).join(' · ')}</span></div>
          <button class="iconbtn" onclick={() => delWalk(w.id)} aria-label={L('Remove {0}', L(w.type))}><Icon name="close" size={20} /></button>
        </div>
      {/each}
      {#if !walkOpen}
        <button class="btn add" onclick={() => (walkOpen = true)}><Icon name="plus" size={18} /> {L('Add walk')}</button>
      {:else}
        <div class="form">
          <label class="field"><span>{L('Type')}</span>
            <select bind:value={walk.type}>{#each lg.WALK_TYPES as t (t)}<option value={t}>{L(t)}</option>{/each}</select>
          </label>
          <div class="chips">{#each lg.WALK_QUICK as m (m)}<button class="chip" aria-pressed={walk.min === String(m)} onclick={() => (walk.min = String(m))}>{L('{0} min', m)}</button>{/each}</div>
          <div class="grid3 tight">
            <label class="field"><span>{L('Minutes')}</span><input type="text" inputmode="numeric" placeholder="90" bind:value={walk.min} /></label>
            <label class="field"><span>{L('Km')}</span><input type="text" inputmode="decimal" placeholder="—" bind:value={walk.km} /></label>
            <label class="field"><span>{L('Avg bpm')}</span><input type="text" inputmode="numeric" placeholder="—" bind:value={walk.hr} /></label>
          </div>
          <div class="row"><button class="btn primary grow" onclick={saveWalk}>{L('Save walk')}</button><button class="btn ghost" onclick={() => (walkOpen = false)}>{L('Cancel')}</button></div>
        </div>
      {/if}
      <Alongside date={sel} what="walks" />
    </section>

    <!-- workouts -->
    <section class="card">
      <div class="row between"><span class="label"><i class="dot work"></i>{L('Workouts')}</span>{#if workSum}<b class="num">{fmtMin(workSum)}</b>{/if}</div>
      {#if !d.workouts.length}<span class="muted small">{L('No workouts logged')}</span>{/if}
      {#each d.workouts as w (w.id)}
        <div class="entry">
          <div class="grow"><b>{L(w.type)}</b><span class="small muted">{[w.min != null ? L('{0} min', w.min) : '', w.note, w.at || ''].filter(Boolean).join(' · ')}</span></div>
          <button class="iconbtn" onclick={() => delWork(w.id)} aria-label={L('Remove {0}', L(w.type))}><Icon name="close" size={20} /></button>
        </div>
      {/each}
      {#if !workOpen}
        <button class="btn add" onclick={() => (workOpen = true)}><Icon name="plus" size={18} /> {L('Add workout')}</button>
      {:else}
        <div class="form">
          <label class="field"><span>{L('Session')}</span>
            <select bind:value={work.type}>{#each lg.WORKOUT_TYPES as t (t)}<option value={t}>{L(t)}</option>{/each}</select>
          </label>
          <div class="grid2 tight">
            <label class="field"><span>{L('Minutes')}</span><input type="text" inputmode="numeric" placeholder="50" bind:value={work.min} /></label>
            <label class="field"><span>{L('Note')}</span><input type="text" placeholder={L('Loads, reps, how it felt')} bind:value={work.note} /></label>
          </div>
          <div class="row"><button class="btn primary grow" onclick={saveWork}>{L('Save workout')}</button><button class="btn ghost" onclick={() => (workOpen = false)}>{L('Cancel')}</button></div>
        </div>
      {/if}
      <Alongside date={sel} what="workouts" />
    </section>
  </div>

  <!-- week and progress -->
  <section class="card stats" aria-label={L('This week and progress')}>
    <div class="stat"><b class="num">{st.avg != null ? lg.fmtKg(st.avg) : '—'}{#if st.avg != null}<small> kg</small>{/if}</b><span class="label">{L('7-day average')}</span></div>
    <div class="stat"><b class="num">{st.lost != null ? (st.lost >= 0 ? '−' : '+') + Math.abs(st.lost).toFixed(1) : '—'}{#if st.lost != null}<small> kg</small>{/if}</b><span class="label">{L('Since start')}</span></div>
    <div class="stat"><b class="num">{st.toGo != null ? st.toGo.toFixed(1) : '—'}{#if st.toGo != null}<small> kg</small>{/if}</b><span class="label">{L('To target')}</span></div>
    <div class="stat"><b class="num">{st.walkMin ? fmtMin(st.walkMin) : '0 h'}</b><span class="label">{L('Walking this week · 6–8 h')}</span><div class="bar"><i style={`width:${Math.min(100, (st.walkMin / lg.WALK_WEEK_FULL) * 100)}%`}></i></div></div>
    <div class="stat"><b class="num">{L('{0} of 3', st.lifts)}</b><span class="label">{L('Strength this week · 3')}</span><div class="bar"><i style={`width:${Math.min(100, (st.lifts / lg.LIFTS_WEEK) * 100)}%`}></i></div></div>
  </section>

  <div class="grid-wide-2 two">
    <!-- trend -->
    <section class="card">
      <div class="row between wrap">
        <h2 class="display h2">{L('Weight trend')}</h2>
        <div class="seg small" role="group" aria-label={L('Range')}>
          {#each [[28, '4 wk'], [84, '12 wk'], [365, '1 yr']] as [n, l] (n)}<button aria-pressed={rangeDays === n} onclick={() => (rangeDays = n as number)}>{L(l as string)}</button>{/each}
        </div>
      </div>
      <TrendChart log={recomp.log} end={today} {rangeDays} {sel} version={recomp.version} />
    </section>

    <!-- calendar -->
    <section class="card">
      <div class="row between"><h2 class="display h2">{L('Calendar')}</h2>{#if cal.logged}<span class="small">{cal.logged > 1 ? L('{0} days logged', cal.logged) : L('{0} day logged', 1)}</span>{/if}</div>
      <div class="row between">
        <button class="iconbtn" onclick={() => moveMonth(-1)} aria-label={L('Previous month')}><Icon name="back" /></button>
        <b class="display mname">{fmtMonth.format(cal.first)}</b>
        <button class="iconbtn" onclick={() => moveMonth(1)} disabled={calMonth >= lg.monthOf(today)} aria-label={L('Next month')}><Icon name="next" /></button>
      </div>
      <div class="rcal">
        {#each WD as w (w)}<span class="wd" aria-hidden="true">{L(w).slice(0, 2)}</span>{/each}
        {#each cal.cells as c (c.k)}
          <button class:out={!c.inM} class:future={c.k > today} class:today={c.k === today} class:sel={c.k === sel} disabled={c.k > today} aria-label={calLabel(c.k, c.d)} aria-current={c.k === sel ? 'date' : undefined} onclick={() => pickDay(c.k)}>
            <span class="n">{+c.k.slice(8)}</span>
            <span class="mk">{#if c.d}{#if c.d.w != null}<i class="w"></i>{/if}{#if c.d.walks.length}<i class="walk"></i>{/if}{#if c.d.workouts.length}<i class="work"></i>{/if}{/if}</span>
          </button>
        {/each}
      </div>
      <div class="legend"><span><i class="dot w"></i>{L('Weight')}</span><span><i class="dot walk"></i>{L('Walk')}</span><span><i class="dot work"></i>{L('Workout')}</span></div>
    </section>
  </div>

  <!-- targets and backup -->
  <section class="card">
    <h2 class="display h2">{L('Targets & backup')}</h2>
    <div class="grid2 tight">
      <label class="field"><span>{L('Start weight, kg')}</span><input type="text" inputmode="decimal" bind:value={startText} onchange={() => saveSetting('start', startText)} /></label>
      <label class="field"><span>{L('Target weight, kg')}</span><input type="text" inputmode="decimal" bind:value={targetText} onchange={() => saveSetting('target', targetText)} /></label>
    </div>
    <div class="grid3 tight">
      <button class="btn" onclick={backup}><Icon name="download" size={18} /> {L('Back up')}</button>
      <button class="btn" onclick={restore}>{L('Restore')}</button>
      <button class="btn" onclick={exportCsv}>{L('Export CSV')}</button>
    </div>
    <p class="small muted" style="margin:0">{L('Everything is saved on this device as you type, and synced with LucidField through your LucidField Gist (Settings › Sync). Back up to a file before uninstalling or moving to a new phone.')}</p>
    <span class="tiny muted">{syncState.message || ''}</span>
  </section>
</div>
