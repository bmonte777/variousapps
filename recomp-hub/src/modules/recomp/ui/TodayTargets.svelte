<script lang="ts">
  // Today's targets: the v7 calculator at your current 7-day average, plus the one 150 kcal change
  // the plan's adjustment table asks for when the scale says so.
  import { L } from '../../../lib/tr.svelte';
  import { targets } from '../lib/targets.svelte';
  import { n } from '../lib/text';

  let { compact = false }: { compact?: boolean } = $props();
  const o = $derived(targets.out);
  const a = $derived(targets.advice);
  const rate = $derived(a.rate == null ? '' : n(-a.rate, 2));
  const advice = $derived.by(() => {
    switch (a.row) {
      case 'none':
        return L('Weigh in each morning and the scale starts steering this number.');
      case 'early':
        return L('Week {0}: the first drop is mostly water and stored carbohydrate. Change nothing.', a.week);
      case 'onPace':
        return L('On pace: the 7-day average drops {0} kg a week. Change nothing.', rate);
      case 'slow':
        return L('Dropping less than 0.3 kg a week for 3 weeks, waist flat: remove 150 kcal — drop the potato or rice at dinner, or the nuts at the snack. One change only.');
      case 'fast':
        return L('Dropping more than 0.8 kg a week for 3 weeks: add 150 kcal — 20 g nuts, or 150 g more potato, or 1 slice rye bread at breakfast.');
      case 'waist':
        return L('Scale flat but waist down {0} cm: fat is going and muscle is holding. Change nothing.', n(-(a.waist ?? 0), 1));
      default:
        return L('Not enough weigh-ins in the last 3 weeks to judge the pace yet.');
    }
  });
</script>

<section class="card mod-bar tt" class:compact>
  <span class="label"><i class="dotc"></i>{L("Today's targets")}</span>
  <div class="tnums">
    <div><b class="num big">{n(targets.kcal)}</b><span class="small muted">kcal{#if a.kcal}{' '}({a.kcal > 0 ? '+' : '−'}150){/if}</span></div>
    <div><b class="num">{o.prot} g</b><span class="small muted">{L('protein')}</span></div>
    {#if !compact}<div><b class="num">{o.carb} g</b><span class="small muted">{L('carbs')}</span></div>{/if}
    <div><b class="num">{o.fat} g</b><span class="small muted">{L('fat')}</span></div>
  </div>
  <span class="small">{advice}</span>
  {#if !compact}<span class="tiny muted">{targets.scaleWeight != null ? L('At your 7-day average of {0} kg, from the calculator below.', n(targets.scaleWeight, 1)) : L('From the calculator below.')}</span>{/if}
</section>

<style>
  .tnums {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 22px;
    align-items: baseline;
  }
  .tnums > div {
    display: flex;
    flex-direction: column;
  }
  .tnums b {
    font-size: 22px;
    line-height: 1.1;
  }
  .tnums b.big {
    font-size: 30px;
    color: var(--accent-text);
  }
  .compact .tnums b.big {
    font-size: 26px;
  }
  .dotc {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--mod, var(--accent));
    margin-right: 6px;
    vertical-align: 1px;
  }
</style>
