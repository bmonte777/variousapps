<script lang="ts">
  // Saved walks and rides: this week / month / year, the last 12 weeks, your bests, and the list.
  import { L } from '../../../lib/tr.svelte';
  import Icon from '../../../ui/Icon.svelte';
  import { locale } from '../../recomp/lib/text';
  import { bests, monthStartMs, totals, weeks, weekStartMs, yearStartMs, type Activity } from '../lib/activity';
  import { clock, kmh, pace, type ActType } from '../lib/geo';
  import { kmText, numText, session } from '../lib/session.svelte';
  import { ui } from '../lib/ui.svelte';

  let period: 'week' | 'month' | 'year' = $state('week');
  let filter: 'all' | ActType = $state('all');
  const now = Date.now();
  const from = $derived(period === 'week' ? weekStartMs(now) : period === 'month' ? monthStartMs(now) : yearStartMs(now));
  const tw = $derived(totals(session.acts, 'walk', from));
  const tr = $derived(totals(session.acts, 'ride', from));
  const wk = $derived(weeks(session.acts, now, 12));
  const top = $derived(Math.max(1, ...wk.map((w) => w.walk + w.ride)));
  const bw = $derived(bests(session.acts, 'walk'));
  const br = $derived(bests(session.acts, 'ride'));
  const list = $derived(session.acts.filter((a) => filter === 'all' || a.type === filter));
  const fmtDay = $derived(new Intl.DateTimeFormat(locale(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }));
  const fmtTime = $derived(new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' }));
  const fmtWeek = $derived(new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short' }));
  const hm = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.round((s % 3600) / 60);
    return h ? `${h} h ${m} min` : `${m} min`;
  };
  const speedOf = (a: Activity) => (a.type === 'ride' ? `${numText(kmh(a.stats.avgSpeed))} km/h` : `${pace(a.stats.avgSpeed)} /km`);
</script>

{#if !session.loaded}
  <div class="card loading" aria-busy="true"><span class="spinner" aria-hidden="true"></span></div>
{:else if !session.acts.length}
  <section class="card empty">
    <Icon name="route" size={36} />
    <b>{L('No walks or rides yet')}</b>
    <p class="small muted">{L('Record one in Record: it appears here with its map, splits and climb, and your weekly progress builds up.')}</p>
    <button class="btn primary" onclick={() => ui.go('record')}>{L('Record')}</button>
  </section>
{:else}
  <section class="card">
    <div class="row between wrap">
      <span class="label">{L('Progress')}</span>
      <div class="seg" role="group" aria-label={L('Progress')}>
        <button aria-pressed={period === 'week'} onclick={() => (period = 'week')}>{L('This week')}</button>
        <button aria-pressed={period === 'month'} onclick={() => (period = 'month')}>{L('This month')}</button>
        <button aria-pressed={period === 'year'} onclick={() => (period = 'year')}>{L('This year')}</button>
      </div>
    </div>
    <div class="grid2">
      <div class="tot walk">
        <span class="row small"><Icon name="walk" size={18} /> <b>{L('Walks')}</b> <span class="muted">· {tw.count}</span></span>
        <b class="num big2">{kmText(tw.distance, 1)} <span class="unit">km</span></b>
        <span class="small muted">{hm(tw.time)} · +{Math.round(tw.gain)} m</span>
      </div>
      <div class="tot ride">
        <span class="row small"><Icon name="bike" size={18} /> <b>{L('Rides')}</b> <span class="muted">· {tr.count}</span></span>
        <b class="num big2">{kmText(tr.distance, 1)} <span class="unit">km</span></b>
        <span class="small muted">{hm(tr.time)} · +{Math.round(tr.gain)} m</span>
      </div>
    </div>
    <div class="weeks" role="img" aria-label={L('Distance per week, last 12 weeks')}>
      {#each wk as w, i (w.start)}
        <div class="wcol" title={`${fmtWeek.format(new Date(w.start))}: ${kmText(w.walk + w.ride, 1)} km`}>
          <div class="wbar">
            <i class="r" style={`height:${(w.ride / top) * 100}%`}></i>
            <i class="w" style={`height:${(w.walk / top) * 100}%`}></i>
          </div>
          <span class="tiny muted">{i === wk.length - 1 ? L('now') : i % 3 === 0 ? fmtWeek.format(new Date(w.start)) : ''}</span>
        </div>
      {/each}
    </div>
    <div class="row small legend"><i class="dot w"></i>{L('Walks')} <i class="dot r"></i>{L('Rides')} <span class="muted">· {L('km per week')}</span></div>
  </section>

  {#if bw.longest || br.longest}
    <section class="card">
      <span class="label">{L('Your bests')}</span>
      <div class="bests">
        {#if bw.longest}<button class="best" onclick={() => ui.open(bw.longest!.id)}><Icon name="walk" size={18} /><span class="grow">{L('Longest walk')}</span><b class="num">{kmText(bw.longest.stats.distance)} km</b></button>{/if}
        {#if bw.fastest}<button class="best" onclick={() => ui.open(bw.fastest!.id)}><Icon name="walk" size={18} /><span class="grow">{L('Fastest walk')}</span><b class="num">{pace(bw.fastest.stats.avgSpeed)} /km</b></button>{/if}
        {#if br.longest}<button class="best" onclick={() => ui.open(br.longest!.id)}><Icon name="bike" size={18} /><span class="grow">{L('Longest ride')}</span><b class="num">{kmText(br.longest.stats.distance)} km</b></button>{/if}
        {#if br.fastest}<button class="best" onclick={() => ui.open(br.fastest!.id)}><Icon name="bike" size={18} /><span class="grow">{L('Fastest ride')}</span><b class="num">{numText(kmh(br.fastest.stats.avgSpeed))} km/h</b></button>{/if}
        {#each [bw.climb, br.climb].filter((x): x is Activity => !!x).sort((a, b) => b.stats.gain - a.stats.gain).slice(0, 1) as c (c.id)}
          <button class="best" onclick={() => ui.open(c.id)}><Icon name="mountain" size={18} /><span class="grow">{L('Biggest climb')}</span><b class="num">+{c.stats.gain} m</b></button>
        {/each}
      </div>
    </section>
  {/if}

  <div class="row between wrap">
    <h2 class="display sm">{L('All activities')}</h2>
    <div class="seg" role="group" aria-label={L('All activities')}>
      <button aria-pressed={filter === 'all'} onclick={() => (filter = 'all')}>{L('All')}</button>
      <button aria-pressed={filter === 'walk'} onclick={() => (filter = 'walk')}>{L('Walks')}</button>
      <button aria-pressed={filter === 'ride'} onclick={() => (filter = 'ride')}>{L('Rides')}</button>
    </div>
  </div>
  <div class="acts">
    {#each list as a (a.id)}
      <button class="card act" onclick={() => ui.open(a.id)}>
        <svg class="thumb" viewBox="0 0 120 84" aria-hidden="true"><path d={a.thumb} /></svg>
        <div class="grow col info">
          <span class="row small muted"><Icon name={a.type === 'ride' ? 'bike' : 'walk'} size={16} /> {fmtDay.format(new Date(a.startedAt))} · {fmtTime.format(new Date(a.startedAt))}</span>
          <b class="aname">{a.name}</b>
          <span class="row wrap small facts"><b class="num">{kmText(a.stats.distance)} km</b><span>{clock(a.stats.active)}</span><span>{speedOf(a)}</span>{#if a.stats.gain}<span>+{a.stats.gain} m</span>{/if}</span>
          {#if session.isLogged(a)}<span class="tag ok"><Icon name="check" size={14} /> {L('In the daily log')}</span>{/if}
        </div>
      </button>
    {/each}
  </div>
{/if}
