<script lang="ts">
  // Today's targets against what you have eaten so far (the meals ticked ✓ Ate it on the active
  // day) and what's left: kcal and protein as bars, carbs and fat as numbers, with Recomp's own
  // 150 kcal adjustment noted. Links to Recomp › Targets.
  import { settings } from '../../lib/settings.svelte';
  import { left, type Fuel } from '../../lib/todaydash';
  import { L } from '../../lib/tr.svelte';
  import { ui as hub } from '../../lib/ui.svelte';
  import { targets } from '../../modules/recomp/lib/targets.svelte';
  import { ui as rc } from '../../modules/recomp/lib/ui.svelte';
  import Icon from '../Icon.svelte';

  let { fuel }: { fuel: Fuel } = $props();
  const o = $derived(targets.out);
  const kc = $derived(left(targets.kcal, fuel.eaten.kcal));
  const pr = $derived(left(o.prot, fuel.eaten.p));
  const n0 = (x: number) => Math.round(x).toLocaleString(settings.lang === 'pt' ? 'pt-PT' : 'en-GB');
  const adj = $derived(targets.advice.kcal);
</script>

<section class="card mod-bar fuel" style="--mod:var(--m-recomp)">
  <div class="row between wrap">
    <span class="label"><i class="dotc"></i>{L("Today's targets")}</span>
    <span class="small muted">{L('{0} of {1} meals ticked', fuel.ticked, fuel.meals)}</span>
  </div>

  <div class="meter">
    <div class="row between wrap" style="gap:4px 12px">
      <span><b class="num big">{n0(fuel.eaten.kcal)}</b> <span class="muted">/ {n0(targets.kcal)} kcal</span>{#if adj}<span class="tiny muted"> ({adj > 0 ? '+' : '−'}150)</span>{/if}</span>
      <span class="small">{kc.over ? L('{0} kcal over', n0(kc.over)) : L('{0} kcal left', n0(kc.left))}</span>
    </div>
    <div class="track" role="img" aria-label={L('{0} of {1} kcal', n0(fuel.eaten.kcal), n0(targets.kcal))}>
      <i class="plan" style={`width:${Math.min(100, (fuel.planned.kcal / Math.max(1, targets.kcal)) * 100)}%`}></i>
      <i class="fill" style={`width:${Math.min(100, kc.share * 100)}%`}></i>
    </div>
  </div>

  <div class="meter">
    <div class="row between wrap" style="gap:4px 12px">
      <span><b class="num big">{n0(fuel.eaten.p)}</b> <span class="muted">/ {o.prot} g {L('protein')}</span></span>
      <span class="small">{pr.left ? L('{0} g left', n0(pr.left)) : L('Protein target reached ✓')}</span>
    </div>
    <div class="track p" role="img" aria-label={L('{0} of {1} g protein', n0(fuel.eaten.p), o.prot)}>
      <i class="plan" style={`width:${Math.min(100, (fuel.planned.p / Math.max(1, o.prot)) * 100)}%`}></i>
      <i class="fill" style={`width:${Math.min(100, pr.share * 100)}%`}></i>
    </div>
  </div>

  <div class="row wrap small" style="gap:4px 18px">
    <span>{L('carbs')} <b class="num">{n0(fuel.eaten.c)}</b> / {o.carb} g</span>
    <span>{L('fat')} <b class="num">{n0(fuel.eaten.f)}</b> / {o.fat} g</span>
    <span class="muted">{L('Planned today: {0} kcal', n0(fuel.planned.kcal))}</span>
  </div>
  <span class="tiny muted">{L('Eaten so far counts the meals you ticked ✓ Ate it; the faint bar is the whole day as planned.')}</span>
  <button class="btn small ghost" onclick={() => { hub.go('recomp'); rc.go('targets'); }}>{L('Open Targets')} <Icon name="next" size={18} /></button>
</section>

<style>
  .meter {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .big {
    font-size: 24px;
    color: var(--accent-text);
  }
  .track {
    position: relative;
    height: 10px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--text) 10%, transparent);
    overflow: hidden;
  }
  .track i {
    position: absolute;
    inset: 0 auto 0 0;
    border-radius: 999px;
  }
  .track .plan {
    background: color-mix(in srgb, var(--m-recomp) 28%, transparent);
  }
  .track .fill {
    background: var(--m-recomp);
  }
  .track.p .plan {
    background: color-mix(in srgb, var(--m-meals) 28%, transparent);
  }
  .track.p .fill {
    background: var(--m-meals);
  }
</style>
