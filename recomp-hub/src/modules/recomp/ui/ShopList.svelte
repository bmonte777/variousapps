<script lang="ts">
  // The weekly shopping list (section 06) with its ticks, in recomp7-shop exactly as LucidField
  // keeps them ({ "<item number>": 1 }). The ticks sync with LucidField through the LucidField Gist.
  import { L } from '../../../lib/tr.svelte';
  import { ui as hub } from '../../../lib/ui.svelte';
  import { SHOP_COUNT } from '../lib/plandata';
  import { recomp } from '../lib/store.svelte';
  import { markup, shop } from '../lib/text';

  const groups = $derived(shop());
  const starts = $derived(groups.reduce<number[]>((a, g, i) => (a.push(i ? a[i - 1] + groups[i - 1].items.length : 0), a), []));
  const ticked = $derived.by(() => {
    void recomp.version;
    let c = 0;
    for (let i = 0; i < SHOP_COUNT; i++) if (recomp.shop[String(i)]) c++;
    return c;
  });
  function clear() {
    recomp.clearShop();
    hub.say(L('All ticks cleared'), 'ok');
  }
</script>

<div class="shop-tools">
  <button class="btn small" type="button" onclick={clear} disabled={!ticked}>{L('Clear all ticks')}</button>
  <span class="note">{L('{0} of {1} ticked', ticked, SHOP_COUNT)}</span>
</div>

<div class="pantry-grid">
  {#each groups as g, gi (gi)}
    <div class="pantry-card">
      <h4>{g.title}</h4>
      <ul>
        {#each g.items as it, ii (ii)}
          {@const k = starts[gi] + ii}
          <li class="chk">
            <label>
              <input type="checkbox" checked={!!recomp.shop[String(k)]} onchange={(e) => recomp.toggleShop(k, (e.currentTarget as HTMLInputElement).checked)} />
              <span>{@html markup(it)}</span>
            </label>
          </li>
        {/each}
      </ul>
    </div>
  {/each}
</div>
