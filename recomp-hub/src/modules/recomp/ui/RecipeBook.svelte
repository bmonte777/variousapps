<script lang="ts">
  // The recipe book (section 05): the index, then the 19 recipes with their macros per serving.
  import { L } from '../../../lib/tr.svelte';
  import { isPt, markup, n, recipes } from '../lib/text';
  const list = $derived(recipes());
</script>

<div class="recipe-index">
  {#each list as r (r.id)}<a href={`#${r.id}`}>{r.code} {r.short}</a>{/each}
</div>

{#each list as r (r.id)}
  <div class="recipe-card" id={r.id}>
    <div class="recipe-head">
      <div>
        <h4>{r.name}</h4>
        {#if !isPt()}<div class="recipe-pt">{r.ptName}</div>{/if}
      </div>
      <div class="recipe-meta"><span>{L('Serves {0}', r.serves)}</span><span>{r.time}</span></div>
    </div>
    <div class="recipe-desc">{r.desc}</div>
    <div class="recipe-macros">
      <span><b>{r.macros.kcal}</b> kcal</span><span><b>{r.macros.p} g</b> {L('protein')}</span><span><b>{r.macros.c} g</b> {L('carbs')}</span><span><b>{r.macros.f} g</b> {L('fat')}</span><span><b>{n(r.macros.sat, 1)} g</b> {L('sat fat')}</span><span><b>{r.macros.fib} g</b> {L('fibre')}</span><em>{L('per serving')}</em>
    </div>
    <div class="recipe-cols">
      <div>
        <h5>{L('Ingredients')}</h5>
        <ul>{#each r.ingredients as x, i (i)}<li>{@html markup(x)}</li>{/each}</ul>
      </div>
      <div>
        <h5>{L('Method')}</h5>
        <ol>{#each r.method as x, i (i)}<li>{@html markup(x)}</li>{/each}</ol>
      </div>
    </div>
    <div class="recipe-note">{r.note}</div>
  </div>
{/each}
