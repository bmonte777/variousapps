<script lang="ts">
  // The fun layer at a glance: days on plan in a row (breakfast, lunch and dinner ticked), the best
  // run, and how many of the library's dishes you have unlocked (eaten in Recomp Hub at least once).
  import { L } from '../../lib/tr.svelte';
  import { ui as hub } from '../../lib/ui.svelte';
  import { LIB } from '../../modules/meals/lib/data';
  import { ui } from '../../modules/meals/lib/ui.svelte';
  import { week } from '../../modules/meals/lib/week.svelte';
  import Icon from '../Icon.svelte';

  const streak = $derived(week.streak());
  const best = $derived(Math.max(week.s.best, streak));
  const unlocked = $derived(week.unlocked());
  const total = $derived(LIB.recipes.length);
</script>

<section class="card mod-bar streak" style="--mod:var(--m-meals)">
  <span class="label"><i class="dotc"></i>{L('Streak and dishes')}</span>
  <div class="nums">
    <div><b class="num">{streak}</b><span class="small muted">{streak === 1 ? L('day on plan') : L('days on plan')} 🔥</span></div>
    <div><b class="num">{best}</b><span class="small muted">{L('best run')}</span></div>
    <div><b class="num">{unlocked}<span class="of">/{total}</span></b><span class="small muted">{L('dishes unlocked')}</span></div>
  </div>
  <div class="track" role="img" aria-label={L('{0} of {1} dishes unlocked', unlocked, total)}><i style={`width:${total ? Math.min(100, (unlocked / total) * 100) : 0}%`}></i></div>
  <span class="tiny muted">{streak ? L('Tick breakfast, lunch and dinner today to keep it going.') : L('Tick breakfast, lunch and dinner as you eat them to start a streak.')}</span>
  <button class="btn small ghost" onclick={() => { hub.go('meals'); ui.go('library'); }}>{L('Browse the library')} <Icon name="next" size={18} /></button>
</section>

<style>
  .nums {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 26px;
  }
  .nums > div {
    display: flex;
    flex-direction: column;
  }
  .nums b {
    font-size: 28px;
    line-height: 1.1;
    color: var(--accent-text);
  }
  .of {
    font-size: 16px;
    color: var(--muted);
  }
  .track {
    height: 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--text) 10%, transparent);
    overflow: hidden;
  }
  .track i {
    display: block;
    height: 100%;
    background: var(--m-meals);
    border-radius: 999px;
  }
</style>
