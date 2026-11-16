<script lang="ts">
  // Shift Recomp Plan v7: the plan's side menu as a list of its sections.
  import Icon from '../../../../ui/Icon.svelte';
  import { L } from '../../../../lib/tr.svelte';
  import { GROUPS, SECTIONS } from '../../lib/sections';
  import { ui } from '../../lib/ui.svelte';
  import PageHead from '../PageHead.svelte';
</script>

<div class="page">
  <PageHead title={L('Shift Recomp Plan v7')} sub={L('Rotating shifts · Light-cheese only · Sept 2026')} />
  <div class="grid-wide-2 plan-index">
    {#each GROUPS as g (g)}
      <section class="card">
        <span class="label">{L(g)}</span>
        <div class="list">
          {#each SECTIONS.filter((s) => s.group === g) as s (s.id)}
            <button class="li" onclick={() => ui.go('plan', s.id)}>
              <span class="num secnum">{s.num.split(' · ')[0]}</span>
              <span class="grow">{L(s.nav)}</span>
              <Icon name="next" size={18} />
            </button>
          {/each}
        </div>
      </section>
    {/each}
  </div>
</div>
