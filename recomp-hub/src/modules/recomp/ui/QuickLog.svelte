<script lang="ts">
  // Today's weight and walk, logged straight into the Recomp log (recomp-log-v1) with recomp.html's
  // own rules: weight rounded to 0.1 kg with the time noted, walks with type, minutes and time.
  import Icon from '../../../ui/Icon.svelte';
  import { L } from '../../../lib/tr.svelte';
  import { ui as hub } from '../../../lib/ui.svelte';
  import * as lg from '../lib/log';
  import { recomp } from '../lib/store.svelte';
  import { ui } from '../lib/ui.svelte';

  let now = $state(new Date());
  $effect(() => {
    const id = setInterval(() => (now = new Date()), 30_000);
    return () => clearInterval(id);
  });
  const today = $derived(lg.keyOf(now));
  const d = $derived.by(() => {
    void recomp.version;
    return recomp.log.days[today];
  });
  const a7 = $derived.by(() => {
    void recomp.version;
    return lg.avg7(recomp.log, today);
  });
  const st = $derived.by(() => {
    void recomp.version;
    return lg.stats(recomp.log, today);
  });

  let wText = $state('');
  let walkType = $state(lg.WALK_TYPES[0]);
  let walkMin = $state('');

  function saveWeight() {
    const err = lg.setWeight(recomp.log, today, wText, new Date());
    if (err) return hub.say(L('Enter your weight in kg, for example 108.4'), 'error');
    recomp.saveLog();
    wText = '';
    hub.say(L('Weight saved'), 'ok');
  }
  function saveWalk() {
    const err = lg.addWalk(recomp.log, today, { type: walkType, min: walkMin }, new Date(), true);
    if (err) return hub.say(L("Enter the walk's length in minutes"), 'error');
    recomp.saveLog();
    walkMin = '';
    hub.say(L('Walk saved'), 'ok');
  }
  const fmtMin = (m: number) => (Math.floor(m / 60) ? `${Math.floor(m / 60)} h ${lg.pad(Math.round(m % 60))}` : L('{0} min', Math.round(m)));
  function openLog() {
    ui.sel = null;
    hub.go('recomp');
    ui.go('log');
  }
</script>

<section class="card mod-bar rq" style="--mod:var(--m-recomp)">
  <div class="row between">
    <span class="label"><i class="dotc"></i>{L('Weight and walk')}</span>
    {#if a7 != null}<span class="small">{L('7-day avg')} <b class="num">{lg.fmtKg(a7)} kg</b></span>{/if}
  </div>

  {#if d?.w != null}
    <div class="row between"><span>{L('Weighed today: {0} kg', lg.fmtKg(d.w))}{d.wAt ? ` · ${d.wAt}` : ''}</span></div>
  {/if}
  <div class="row">
    <div class="big grow">
      <input type="text" inputmode="decimal" autocomplete="off" placeholder={d?.w != null ? lg.fmtKg(d.w) : '—'} aria-label={L('Weight in kilograms')} bind:value={wText} onkeydown={(e) => e.key === 'Enter' && saveWeight()} />
      <span>kg</span>
    </div>
    <button class="btn primary" onclick={saveWeight} disabled={!wText.trim()}>{L('Save')}</button>
  </div>

  <div class="col" style="gap:8px">
    <select bind:value={walkType} aria-label={L('Type')}>{#each lg.WALK_TYPES as t (t)}<option value={t}>{L(t)}</option>{/each}</select>
    <div class="chips">{#each lg.WALK_QUICK as m (m)}<button class="chip" aria-pressed={walkMin === String(m)} onclick={() => (walkMin = String(m))}>{L('{0} min', m)}</button>{/each}</div>
    <div class="row">
      <input class="grow" type="text" inputmode="numeric" placeholder={L('Minutes')} aria-label={L('Minutes')} bind:value={walkMin} />
      <button class="btn primary" onclick={saveWalk} disabled={!walkMin.trim()}><Icon name="walk" size={18} /> {L('Save walk')}</button>
    </div>
  </div>

  <div class="col" style="gap:2px">
    <span class="small">{L('Walking this week · 6–8 h')}: <b class="num">{st.walkMin ? fmtMin(st.walkMin) : '0 h'}</b> · {L('Strength this week · 3')}: <b class="num">{st.lifts}</b></span>
    <div class="bar"><i style={`width:${Math.min(100, (st.walkMin / lg.WALK_WEEK_FULL) * 100)}%`}></i></div>
  </div>
  <button class="btn small ghost" onclick={openLog}>{L('Open the daily log')} <Icon name="next" size={18} /></button>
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
  .rq {
    --rc-walk: var(--lf-lime, var(--walk));
  }
  .rq .big input {
    font-size: 30px;
    min-height: 56px;
    max-width: none;
  }
</style>
