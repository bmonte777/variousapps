<script lang="ts">
  // The week's shopping list: every ingredient of the planned meals added up, in Plan v7's groups.
  // A food that is one of the plan's 58 items ticks that item — the same tick as Recomp › Shopping
  // and LucidField (recomp7-shop, synced through the LucidField Gist, every write through the
  // guard). The rest keep their ticks on this device for the week. Clear all ticks clears both
  // (and, as decided in D9, the plan's ticks are cleared on every device).
  import { settings } from '../../../../lib/settings.svelte';
  import { L } from '../../../../lib/tr.svelte';
  import { ui as hub } from '../../../../lib/ui.svelte';
  import Icon from '../../../../ui/Icon.svelte';
  import { recomp } from '../../../recomp/lib/store.svelte';
  import { markup, shop as planShop } from '../../../recomp/lib/text';
  import { addDays, parseYmd } from '../../../shiftclock/lib/time';
  import { LIB } from '../../lib/data';
  import { dishName } from '../../lib/dish';
  import { foodLine, productNames, tickedCount, weekShopping, type ShopRow } from '../../lib/shopping';
  import { ui } from '../../lib/ui.svelte';
  import { week } from '../../lib/week.svelte';
  import PageHead from '../PageHead.svelte';

  const lang = $derived(settings.lang);
  const locale = $derived(lang === 'pt' ? 'pt-PT' : 'en-GB');
  const ws = $derived(week.shown < week.thisWeek() ? week.thisWeek() : week.shown);
  $effect(() => {
    week.ensure(ws);
  });
  const plan = $derived(week.plan(ws));
  const rows = $derived(plan ? weekShopping(plan, LIB) : []);
  const groups = $derived(planShop());
  const flat = $derived(groups.flatMap((g) => g.items));
  const byGroup = $derived([...Array(10).keys()].map((g) => ({ g, rows: rows.filter((r) => r.group === g) })).filter((x) => x.rows.length));
  const ticked = $derived.by(() => {
    void recomp.version;
    void week.s.ticks;
    return tickedCount(rows, recomp.shop, week.s.ticks[ws] ?? {});
  });
  const day = (iso: string, o: Intl.DateTimeFormatOptions) => parseYmd(iso).toLocaleDateString(locale, o);
  const range = $derived(`${day(ws, { day: 'numeric', month: 'short' })} – ${day(addDays(ws, 6), { day: 'numeric', month: 'short' })}`);

  function isTicked(r: ShopRow): boolean {
    void recomp.version;
    return r.item != null ? !!recomp.shop[String(r.item)] : week.tick(ws, r.key);
  }
  function toggle(r: ShopRow, on: boolean) {
    if (r.item != null) recomp.toggleShop(r.item, on); // recomp7-shop, exactly as LucidField keeps it
    else week.setTick(ws, r.key, on);
  }
  function clearAll() {
    recomp.clearShop();
    week.clearTicks(ws);
    hub.say(L('All ticks cleared'), 'ok');
  }
  const groupTitle = (g: number) => (g < 9 ? groups[g]?.title ?? '' : L('Also this week'));
  const batches = $derived((plan?.batches ?? []).map((b) => ({ name: dishName({ kind: 'recipe', id: b.id }, lang), n: b.slots.length })));
</script>

<div class="page meals-shop">
  <PageHead title={L('Shopping list')} sub={range}>
    {#snippet actions()}
      <button class="iconbtn" type="button" aria-label={L('Back to the week')} title={L('Back to the week')} onclick={() => ui.go('week')}><Icon name="plan" /></button>
    {/snippet}
  </PageHead>

  {#if plan}
    <section class="card">
      <div class="row between wrap">
        <span class="num">{L('{0} of {1} ticked', ticked, rows.length)}</span>
        <button class="btn small" type="button" onclick={clearAll} disabled={!ticked}>{L('Clear all ticks')}</button>
      </div>
      <span class="small muted">{L('Everything this week’s meals need, added up for the portions in your plan. Ticks on Plan v7’s own items are shared with Recomp › Shopping and LucidField; the rest stay on this device.')}</span>
      {#if batches.length}<span class="small">{L('Batch cooking this week: {0}.', batches.map((b) => `${b.name} (${b.n}×)`).join(' · '))}</span>{/if}
    </section>

    <div class="mshop-grid">
      {#each byGroup as grp (grp.g)}
        <div class="mshop-card">
          <h4>{groupTitle(grp.g)}</h4>
          <ul>
            {#each grp.rows as r (r.key)}
              <li class="mchk">
                <label>
                  <input type="checkbox" checked={isTicked(r)} onchange={(e) => toggle(r, (e.currentTarget as HTMLInputElement).checked)} />
                  <span class="shoprow">
                    {#if r.item != null}<span class="prod">{@html markup(`{${productNames(flat[r.item] ?? '')}}`)}{#if r.foods.length}<span class="sync-mark" title={L('Shared with LucidField')}><Icon name="sync" size={14} /></span>{/if}</span>{/if}
                    <span class="amt">{r.foods.map((f) => foodLine(LIB, f, lang)).join(' · ')}</span>
                  </span>
                </label>
              </li>
            {/each}
          </ul>
        </div>
      {/each}
    </div>
  {:else}
    <p class="empty">{L('Planning your week…')}</p>
  {/if}
</div>
