<script lang="ts">
  // Steep's timer box: infusion n of max, state, the clock (a ring in Liquor), progress, −15 s /
  // Start / +15 s, Reset and Next infusion. The timer is the hub's shared one (lib/brew.svelte.ts).
  import { settings } from '../../../lib/settings.svelte';
  import { L } from '../../../lib/tr.svelte';
  import { brew } from '../lib/brew.svelte';
  import { teaName, type Tea } from '../lib/teas';
  import * as T from '../lib/timer';
  import { ui } from '../lib/ui.svelte';

  let { tea, compact = false }: { tea: Tea; compact?: boolean } = $props();

  const mine = $derived(brew.isFor(tea.id));
  const s = $derived(mine && brew.cur ? brew.cur : T.newTimer(tea));
  const other = $derived(!mine && brew.cur?.running ? brew.tea() : undefined);
  const txt = $derived(T.clockText(s));
  const p = $derived(T.progress(s).toFixed(2));
  const [startKey, startVal] = $derived(T.startLabel(s));

  function startPause() {
    brew.startPause(tea);
  }
  function adjust(d: number) {
    if (!mine) brew.ensure(tea);
    if (brew.isFor(tea.id)) brew.adjust(d);
  }
  function setInf(n: number) {
    if (!mine) brew.ensure(tea);
    if (brew.isFor(tea.id)) brew.setInfusion(n);
  }
</script>

<div class="timer" class:done={s.done} class:compact style={`--p:${p}`}>
  {#if other && brew.cur}
    <button class="other small" onclick={() => ui.open(other.id)}>{teaName(other, settings.lang)} · {T.clockText(brew.cur)} · {L('Steeping')}</button>
  {/if}
  <div class="head"><span>{L('Infusion {0} of {1}', s.inf, s.max)}</span><span>{L(T.stateLabel(s))}</span></div>
  <div class="ring"><div><span class="clock">{txt}</span></div></div>
  <div class="clock main" role="timer" aria-live="off">{txt}</div>
  <div class="progress"><i></i></div>
  <div class="ctrls">
    <button class="btn" type="button" onclick={() => adjust(-15)} aria-label={L('15 seconds less')}>{L('−15 s')}</button>
    <button class="btn primary" type="button" onclick={startPause}>{L(startKey, startVal)}</button>
    <button class="btn" type="button" onclick={() => adjust(15)} aria-label={L('15 seconds more')}>{L('+15 s')}</button>
  </div>
  {#if !compact}
    <div class="ctrls">
      <button class="btn" type="button" onclick={() => setInf(s.inf)}>{L('Reset')}</button>
      <button class="btn" type="button" onclick={() => setInf(s.inf + 1)} disabled={!T.canNext(s)}>{L('Next infusion')}</button>
    </div>
  {/if}
</div>
