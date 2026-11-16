<script lang="ts">
  // One tea, as Steep shows it: the photo (with its credit, and the seal in Chashitsu), leaf for
  // your cup in grams and teaspoons, water, temperature and steep time, the temperature bar,
  // benefits, how to brew, and the timer.
  import { settings } from '../../../../lib/settings.svelte';
  import { L } from '../../../../lib/tr.svelte';
  import { ui as hub } from '../../../../lib/ui.svelte';
  import { openExternal } from '../../../../lib/platform';
  import Icon from '../../../../ui/Icon.svelte';
  import { brew } from '../../lib/brew.svelte';
  import { tea } from '../../lib/store.svelte';
  import { akaLine, cupFor, fmtG, grams, sealText, teaBenefits, teaById, teaName, teaNotes, tempRange, thermo, timeRange, tsp } from '../../lib/teas';
  import PageHead from '../PageHead.svelte';
  import Thumb from '../Thumb.svelte';
  import TimerPanel from '../TimerPanel.svelte';

  let { id }: { id: string } = $props();
  const t = $derived(teaById(id)!);
  const lang = $derived(settings.lang);
  const cup = $derived(tea.s.cup);
  const fav = $derived(tea.isFav(id));
  const th = $derived(thermo(t));

  $effect(() => {
    if (t) brew.ensure(t);
  });

  function toggleFav() {
    const on = tea.toggleFav(t.id);
    const name = teaName(t, lang);
    hub.say(on ? L('{0} added to favourites', name) : L('{0} removed from favourites', name));
  }
  const more = (n: number) => (n === 1 ? L('1 more infusion') : L('{0} more infusions', n));
</script>

{#if t}
  <div class="page tea-detail" style={`--lq:${t.liquor[0]};--lq2:${t.liquor[1]}`}>
    <PageHead title={teaName(t, lang)} sub={akaLine(t, lang)} back>
      {#snippet actions()}
        <button class="iconbtn fav" class:on={fav} aria-pressed={fav} aria-label={L('Favourite')} title={L('Favourite')} onclick={toggleFav}><Icon name="star" /></button>
      {/snippet}
    </PageHead>

    <div class="hero">
      <Thumb tea={t} cls="heroimg" />
      {#if t.photo}
        <div class="credit">{L('Photo: {0} · {1}', t.photo.author, t.photo.license)} · <a href={t.photo.source} onclick={(e) => { e.preventDefault(); void openExternal(t.photo!.source); }}>Wikimedia Commons</a></div>
      {/if}
      <div class="seal" aria-hidden="true">{sealText(t)}</div>
    </div>

    <div class="dbody">
      <div class="dhead plate">
        <h2 class="dname">{teaName(t, lang)}</h2>
        <div class="aka">{akaLine(t, lang)}</div>
      </div>
      <div class="stats">
        <div class="stat"><b>{fmtG(grams(t, cup), lang)}</b><span>{L('Leaf')}</span><small>{tsp(t, cup, lang) || ' '}</small></div>
        <div class="stat"><b>{cupFor(t, cup)} ml</b><span>{L('Water')}</span><small>{t.cupMl !== 250 ? L('bowl') : L('1 cup')}</small></div>
        <div class="stat"><b>{tempRange(t.tempC)}C</b><span>{L('Temperature')}</span><small>{t.tempC[1] >= 100 ? L('full boil') : L('below boiling')}</small></div>
        <div class="stat"><b>{timeRange(t.steepSec)}</b><span>{L('Steep')}</span><small>{t.resteeps ? more(t.resteeps) : L('single infusion')}</small></div>
      </div>
      <div class="thermo" aria-label={L('Water temperature {0} Celsius', tempRange(t.tempC))}>
        <div class="track"><div class="win" style={`left:${th.left}%;width:${th.width}%`}></div></div>
        <div class="scale"><span>40°</span><span>60°</span><span>80°</span><span>100°C</span></div>
      </div>
      <div class="benefits"><h3 class="label">{L('Benefits')}</h3><p>{teaBenefits(t, lang)}</p></div>
      <div><h3 class="label">{L('How to brew')}</h3><p class="notes">{teaNotes(t, lang)}</p></div>
      <TimerPanel tea={t} />
    </div>
  </div>
{/if}
