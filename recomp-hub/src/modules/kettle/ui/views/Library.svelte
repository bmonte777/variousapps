<script lang="ts">
  import { tLoad, tx } from '../../lib/show';
  import { L } from '../../../../lib/tr.svelte';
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
        (!q || (e.name + ' ' + tx(e.name) + ' ' + e.muscles.join(' ') + ' ' + e.muscles.map(tx).join(' ') + ' ' + e.pattern + ' ' + L(e.pattern) + ' ' + e.equipment).toLowerCase().includes(q.toLowerCase())),
    ),
  );
</script>

<div class="page">
  <PageHead title={L('Library')} sub={L('{0} exercises · {1} of your own', data.library.length, data.custom.length)}>
    {#snippet actions()}<button class="btn small" onclick={() => ui.go('exercise-edit', 'new')}><Icon name="plus" /> {L('Add')}</button>{/snippet}
  </PageHead>
  <input type="search" placeholder={L('Search name or muscle')} bind:value={q} aria-label={L('Search exercises')} />
  <div class="chips" role="group" aria-label={L('Equipment')}>
    <button class="chip" aria-pressed={!eqF} onclick={() => (eqF = '')}>{L('All kit')}</button>
    {#each EQUIP_KINDS as k (k)}<button class="chip" aria-pressed={eqF === k} onclick={() => (eqF = eqF === k ? '' : k)}>{L(EQUIP_LABEL[k])}</button>{/each}
  </div>
  <div class="chips" role="group" aria-label={L('Movement pattern')}>
    {#each PATTERNS as p (p)}<button class="chip" aria-pressed={patF === p} onclick={() => (patF = patF === p ? '' : p)}><span class="dot" style={`background:var(--pat-${p})`}></span>{L(p)}</button>{/each}
    <label class="chip"><input type="checkbox" bind:checked={ownedOnly} /> {L('I own the kit')}</label>
  </div>
  <div class="card">
    <div class="list">
      {#each list as e (e.id)}
        <button class="li" onclick={() => ui.go('exercise', e.id)}>
          <span class="thumb" style={`--fig-prop:var(--pat-${e.pattern})`}><Figure ex={e} cls="thumb" /></span>
          <div class="grow">
            <div style="font-weight:700">{tx(e.name)}{e.custom ? ' · ' + L('yours') : ''}</div>
            <div class="row wrap" style="gap:6px;margin-top:4px">
              <span class="tag"><span class="dot" style={`background:var(--pat-${e.pattern})`}></span>{L(e.pattern)}</span>
              <span class="tag">{L(EQUIP_LABEL[e.equipment])}</span>
              <span class="tiny muted">{e.muscles.slice(0, 3).map(tx).join(', ')}</span>
            </div>
          </div>
          <Icon name="next" />
        </button>
      {:else}
        <p class="muted">{L('No exercises match.')}</p>
      {/each}
    </div>
  </div>
</div>
