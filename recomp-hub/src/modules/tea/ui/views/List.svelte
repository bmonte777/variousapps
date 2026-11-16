<script lang="ts">
  // Steep's list: search, the type chips (All, ★ Favourites, the seven types, with counts), sort,
  // and every tea with its photo, origin, leaf for your cup, steep time and water temperature.
  import { settings } from '../../../../lib/settings.svelte';
  import { L } from '../../../../lib/tr.svelte';
  import Icon from '../../../../ui/Icon.svelte';
  import { brew } from '../../lib/brew.svelte';
  import { tea } from '../../lib/store.svelte';
  import { ALL_CHIP, catName, chips, FAV_CHIP, fmtG, grams, originName, showGroups, SORTS, tempRange, teaName, TEAS, timeRange, visible } from '../../lib/teas';
  import * as T from '../../lib/timer';
  import { ui } from '../../lib/ui.svelte';
  import PageHead from '../PageHead.svelte';
  import Thumb from '../Thumb.svelte';

  const lang = $derived(settings.lang);
  const chipList = $derived(chips(tea.s.favs));
  const filter = $derived(chipList.some((c) => c.id === tea.filter) ? tea.filter : ALL_CHIP);
  const rows = $derived(visible({ filter, query: ui.query, sort: tea.s.sort, favs: tea.s.favs, lang }));
  const groups = $derived(showGroups({ filter, query: ui.query, sort: tea.s.sort }));
  const running = $derived(brew.cur?.running ? brew.tea() : undefined);

  function pick(c: string) {
    tea.patch({ filter: c });
  }
  const chipLabel = (c: string) => (c === ALL_CHIP ? L('All') : c === FAV_CHIP ? L('★ Favourites') : catName(c, lang));
</script>

<div class="page tea-list">
  <PageHead title={L('Teas')} sub={L('{0} teas · {1} ml cup', TEAS.length, tea.s.cup)} />

  {#if running && brew.cur}
    <button class="card mod-bar brewing" onclick={() => ui.open(running.id)}>
      <span class="row" style="gap:12px"><Thumb tea={running} /><span class="col grow" style="gap:2px;text-align:left"><b>{teaName(running, lang)}</b><span class="small muted">{L('Infusion {0} of {1}', brew.cur.inf, brew.cur.max)} · {L('Steeping')}</span></span><span class="num big">{T.clockText(brew.cur)}</span></span>
    </button>
  {/if}

  <div class="tools">
    <label class="search"><Icon name="search" size={18} />
      <input type="search" placeholder={L('Search teas, origins, benefits…')} autocomplete="off" bind:value={ui.query} />
    </label>
    <div class="tchips" role="tablist" aria-label={L('Tea type')}>
      {#each chipList as c (c.id)}
        <button class="chip" role="tab" type="button" aria-selected={c.id === filter} onclick={() => pick(c.id)}>{chipLabel(c.id)}<span class="n">{c.n}</span></button>
      {/each}
    </div>
    <label class="sortrow"><span>{L('Sort')}</span>
      <select value={tea.s.sort} onchange={(e) => tea.patch({ sort: (e.currentTarget as HTMLSelectElement).value })}>
        {#each SORTS as [k, l] (k)}<option value={k}>{L(l)}</option>{/each}
      </select>
    </label>
  </div>

  {#if rows.length}
    <ul class="tlist">
      {#each rows as t, i (t.id)}
        {#if groups && (i === 0 || rows[i - 1].category !== t.category)}<li class="group">{catName(t.category, lang)}</li>{/if}
        <li>
          <button class="item" type="button" onclick={() => ui.open(t.id)} style={`--lq:${t.liquor[0]};--lq2:${t.liquor[1]}`}>
            <Thumb tea={t} />
            <span class="txt">
              <span class="nm">{teaName(t, lang)}{#if tea.isFav(t.id)}<span class="fav-dot" aria-label={L('favourite')}>★</span>{/if}</span>
              <span class="mt">{originName(t.origin, lang)} · {fmtG(grams(t, tea.s.cup), lang)} · {timeRange(t.steepSec)}</span>
            </span>
            <span class="temp">{tempRange(t.tempC)}C</span>
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty">{L('No teas match. Try another word or type.')}</p>
  {/if}
</div>
