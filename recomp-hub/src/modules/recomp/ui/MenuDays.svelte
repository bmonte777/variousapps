<script lang="ts">
  // The 7 menu days (section 04), exactly as the plan lists them; today's day is marked.
  import { L } from '../../../lib/tr.svelte';
  import { keyOf } from '../lib/log';
  import { menuDayOf } from '../lib/plan';
  import { dayMacro, markup, mealMacro, menu } from '../lib/text';
  const today = menuDayOf(keyOf(new Date()));
</script>

{#each menu() as d (d.id)}
  <div class="meal-day" class:today={d.id === today} id={`menu-${d.id}`}>
    <div class="meal-day-header">
      <span class="day-name">{d.day}</span>
      <span class="day-theme">{d.theme}{#if d.id === today} · {L('Today')}{/if}</span>
      <span class="day-macros">{dayMacro(d)}</span>
    </div>
    {#each d.meals as m (m.slot)}
      <div class="meal-row">
        <div class="meal-type">{L(m.slot)}</div>
        <div class="meal-content">
          <div class="meal-name">{@html markup(m.name)}</div>
          <div class="meal-desc">{@html markup(m.desc)}</div>
          <div class="meal-macro">{mealMacro(m)}</div>
        </div>
      </div>
    {/each}
  </div>
{/each}
