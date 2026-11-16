<script lang="ts">
  // The tea that is brewing (or was brewed last), with its timer; it keeps running when you leave.
  import { settings } from '../../../../lib/settings.svelte';
  import { isAndroid, isTauri } from '../../../../lib/platform';
  import { L } from '../../../../lib/tr.svelte';
  import Icon from '../../../../ui/Icon.svelte';
  import { brew } from '../../lib/brew.svelte';
  import { akaLine, fmtG, grams, teaName, tempRange, timeRange } from '../../lib/teas';
  import { tea } from '../../lib/store.svelte';
  import { ui } from '../../lib/ui.svelte';
  import PageHead from '../PageHead.svelte';
  import Thumb from '../Thumb.svelte';
  import TimerPanel from '../TimerPanel.svelte';

  const t = $derived(brew.tea());
  const lang = $derived(settings.lang);
</script>

<div class="page">
  <PageHead title={L('Timer')} sub={t ? teaName(t, lang) : ''} />
  {#if t}
    <section class="card tea-now" style={`--lq:${t.liquor[0]};--lq2:${t.liquor[1]}`}>
      <button class="row now-head" onclick={() => ui.open(t.id)}>
        <Thumb tea={t} />
        <span class="col grow" style="gap:2px;text-align:left">
          <b style="font-size:18px">{teaName(t, lang)}</b>
          <span class="small muted">{akaLine(t, lang)}</span>
          <span class="small muted">{fmtG(grams(t, tea.s.cup), lang)} · {tempRange(t.tempC)}C · {timeRange(t.steepSec)}</span>
        </span>
        <Icon name="next" size={18} />
      </button>
      <TimerPanel tea={t} />
    </section>
  {:else}
    <section class="card">
      <span class="muted">{L('No tea brewing. Pick a tea and press Start.')}</span>
      <button class="btn primary" onclick={() => ui.go('list')}><Icon name="tea" size={18} /> {L('Choose a tea')}</button>
    </section>
  {/if}
  <section class="card flat">
    <span class="tiny muted">{L('The timer keeps running when you leave this screen.')}</span>
    {#if isTauri}<span class="tiny muted">{L('Closing the window keeps Recomp Hub in the tray, so the timer still rings.')}</span>{/if}
    {#if isAndroid}<span class="tiny muted">{L('The notification rings even with the app closed.')}</span>{/if}
  </section>
</div>
