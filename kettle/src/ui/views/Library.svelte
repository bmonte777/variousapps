<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { canDo } from '../../lib/equipment';
  import { EQUIP_KINDS, EQUIP_LABEL, PATTERNS, type EquipKind, type Pattern } from '../../lib/models';
  import { ui } from '../../lib/ui.svelte';
  import Figure from '../Figure.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';

  let q = $state('');
  let eqF = $state<EquipKind | ''>('');
  let patF = $state<Pattern | ''>('');
  let ownedOnly = $state(false);
  const list = $derived(
    data.library.filter(
      (e) =>
        (!eqF || e.equipment === eqF) &&
        (!patF || e.pattern === patF) &&
        (!ownedOnly || canDo(e, data.equipment, 'home')) &&
        (!q || (e.name + ' ' + e.muscles.join(' ') + ' ' + e.pattern + ' ' + e.equipment).toLowerCase().includes(q.toLowerCase())),
    ),
  );
</script>

<div class="page">
  <PageHead title="Library" sub={`${data.library.length} exercises · ${data.custom.length} of your own`}>
    {#snippet actions()}<button class="btn small" onclick={() => ui.go('exercise-edit', 'new')}><Icon name="plus" /> Add</button>{/snippet}
  </PageHead>
  <input type="search" placeholder="Search name or muscle" bind:value={q} aria-label="Search exercises" />
  <div class="chips" role="group" aria-label="Equipment">
    <button class="chip" aria-pressed={!eqF} onclick={() => (eqF = '')}>All kit</button>
    {#each EQUIP_KINDS as k (k)}<button class="chip" aria-pressed={eqF === k} onclick={() => (eqF = eqF === k ? '' : k)}>{EQUIP_LABEL[k]}</button>{/each}
  </div>
  <div class="chips" role="group" aria-label="Movement pattern">
    {#each PATTERNS as p (p)}<button class="chip" aria-pressed={patF === p} onclick={() => (patF = patF === p ? '' : p)}><span class="dot" style={`background:var(--pat-${p})`}></span>{p}</button>{/each}
    <label class="chip"><input type="checkbox" bind:checked={ownedOnly} /> I own the kit</label>
  </div>
  <div class="card">
    <div class="list">
      {#each list as e (e.id)}
        <button class="li" onclick={() => ui.go('exercise', e.id)}>
          <span class="thumb" style={`--fig-prop:var(--pat-${e.pattern})`}><Figure ex={e} cls="thumb" /></span>
          <div class="grow">
            <div style="font-weight:700">{e.name}{e.custom ? ' ·  yours' : ''}</div>
            <div class="row wrap" style="gap:6px;margin-top:4px">
              <span class="tag"><span class="dot" style={`background:var(--pat-${e.pattern})`}></span>{e.pattern}</span>
              <span class="tag">{EQUIP_LABEL[e.equipment]}</span>
              <span class="tiny muted">{e.muscles.slice(0, 3).join(', ')}</span>
            </div>
          </div>
          <Icon name="next" />
        </button>
      {:else}
        <p class="muted">No exercises match.</p>
      {/each}
    </div>
  </div>
</div>
