<script lang="ts">
  // v7's "Your numbers" calculator, same inputs, same formulas, same outputs.
  import { L } from '../../../lib/tr.svelte';
  import { goalDate, JOBS, PACES, r50, type CalcIn } from '../lib/plan';
  import { targets } from '../lib/targets.svelte';
  import { locale, n } from '../lib/text';

  const i = $derived(targets.inputs);
  const o = $derived(targets.out);
  const follows = $derived(!targets.saved.ownWeight && targets.scaleWeight != null);
  const fields: [keyof CalcIn, string, number, number, number][] = [
    ['weight', 'Weight (kg)', 60, 200, 0.1],
    ['height', 'Height (cm)', 150, 210, 1],
    ['age', 'Age', 18, 90, 1],
    ['goal', 'Goal weight (kg)', 60, 200, 0.5],
    ['walk', 'Walking (min/week)', 0, 1500, 15],
    ['lift', 'Strength sessions/week', 0, 6, 1],
  ];
  function onNum(k: keyof CalcIn, e: Event) {
    const v = parseFloat((e.currentTarget as HTMLInputElement).value);
    if (isFinite(v)) targets.set(k, v);
  }
  const date = $derived(goalDate(o).toLocaleDateString(locale(), { month: 'long', year: 'numeric' }));
  const note = $derived(
    o.swaps === 0
      ? L('Close to the 2,500 kcal menu: follow it as written. Protein is 2.0 g per kg of goal weight; fat is 32% of energy. Recalculate after every 5 kg lost.')
      : (o.diff > 0 ? L('About {0} kcal above the menu: add {1} of the "add ~150 kcal" swaps below each day.', n(r50(o.diff)), o.swaps) : L('About {0} kcal below the menu: use {1} of the "remove ~150 kcal" swaps below each day.', n(r50(-o.diff)), -o.swaps)) + ' ' + L('Recalculate after every 5 kg lost.'),
  );
</script>

<div class="calc" id="calc">
  <div class="calc-head">{L('Your numbers')}</div>
  <div class="calc-body">
    <div class="calc-in">
      {#each fields as [k, label, min, max, step] (k)}
        <label class="field"><span>{L(label)}</span><input type="number" inputmode="decimal" {min} {max} {step} value={i[k]} onchange={(e) => onNum(k, e)} /></label>
      {/each}
      <label class="field full"><span>{L('Work activity')}</span>
        <select value={i.job} onchange={(e) => targets.set('job', parseFloat((e.currentTarget as HTMLSelectElement).value))}>{#each JOBS as [v, l] (v)}<option value={v}>{L(l)}</option>{/each}</select>
      </label>
      <label class="field full"><span>{L('Pace')}</span>
        <select value={i.pace} onchange={(e) => targets.set('pace', parseFloat((e.currentTarget as HTMLSelectElement).value))}>{#each PACES as [v, l] (v)}<option value={v}>{L(l)}</option>{/each}</select>
      </label>
      <span class="tiny muted full">
        {#if follows}{L('Weight follows the 7-day average in your daily log.')}{:else if targets.saved.ownWeight || targets.saved.ownGoal}<button class="linkbtn" onclick={() => targets.follow()}>{L('Follow my daily log again')}</button>{/if}
      </span>
    </div>
    <div class="calc-out" aria-live="polite">
      <div class="o"><span class="label">{L('Daily target')}</span><b class="v hl">{n(o.target)} kcal</b><span class="s">{L('Maintenance ~{0} kcal · resting ~{1} kcal', n(r50(o.maint)), n(r50(o.bmr)))}</span></div>
      <div class="o"><span class="label">{L('Protein')}</span><b class="v">{o.prot} g</b><span class="s">{L('~{0} g per main meal', o.protMeal)}</span></div>
      <div class="o"><span class="label">{L('Fat')}</span><b class="v">{o.fat} g</b><span class="s">{L('Saturated under {0} g', o.sat)}</span></div>
      <div class="o"><span class="label">{L('Carbohydrate')}</span><b class="v">{o.carb} g</b><span class="s">{L('From vegetables, legumes, fruit, oats, potato, brown rice')}</span></div>
      <div class="o"><span class="label">{L('Fibre')}</span><b class="v">45 g+</b><span class="s">{L('The menu averages 56 g')}</span></div>
      <div class="o"><span class="label">{L('Time to goal')}</span><b class="v">{o.toLose > 0 ? L('{0} weeks', o.weeks) : L('At goal')}</b><span class="s">{o.toLose > 0 ? L('Around {0}, breaks included', date) : L('Switch to the Hold phase')}</span></div>
      <div class="calc-foot">{note}</div>
    </div>
  </div>
</div>
