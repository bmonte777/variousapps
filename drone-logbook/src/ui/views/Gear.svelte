<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { fmtDate } from '../../lib/geo';
  import { GEAR_LABEL, uid, type Gear, type GearType } from '../../lib/models';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';

  let editing = $state<Gear | null>(null);
  const types = Object.keys(GEAR_LABEL) as GearType[];
  const groups = $derived(types.map((t) => ({ t, items: data.gear.filter((g) => g.type === t) })).filter((g) => g.items.length));

  function blank(): Gear {
    return { id: uid('ge_'), kind: 'gear', createdAt: 0, updatedAt: 0, type: 'nd-filter', name: '', serial: '', purchaseDate: '', notes: '' };
  }
  // Packs and aircraft known from logs can be added in one tap.
  const suggestions = $derived([
    ...data.aircraft.filter((a) => !data.gear.some((g) => g.serial === a.sn)).map((a) => ({ type: 'aircraft' as GearType, name: a.name, serial: a.sn })),
    ...data.batteries.filter((b) => !data.gear.some((g) => g.serial === b.sn)).map((b) => ({ type: 'battery' as GearType, name: b.name, serial: b.sn })),
    ...[...new Set(data.flights.map((f) => f.rcSn).filter(Boolean))].filter((sn) => !data.gear.some((g) => g.serial === sn)).map((sn) => ({ type: 'controller' as GearType, name: 'DJI controller', serial: sn })),
  ]);
</script>

<div class="head">
  <button class="icon-btn" onclick={() => ui.back()} aria-label="Back"><Icon name="back" /></button>
  <h2 class="grow">Gear</h2>
  {#if !editing}<button class="btn primary small" onclick={() => (editing = blank())}><Icon name="plus" size={18} /> Add</button>{/if}
</div>

{#if editing}
  <div class="card stack">
    <label class="field"><span class="label">Type</span>
      <select class="input" bind:value={editing.type}>{#each types as t (t)}<option value={t}>{GEAR_LABEL[t]}</option>{/each}</select>
    </label>
    <label class="field"><span class="label">Name</span><input class="input" bind:value={editing.name} placeholder="e.g. Freewell ND32" /></label>
    <label class="field"><span class="label">Serial number</span><input class="input num" bind:value={editing.serial} /></label>
    <div class="grid2">
      <label class="field"><span class="label">Purchase date</span><input class="input" type="date" bind:value={editing.purchaseDate} /></label>
      <label class="field"><span class="label">Price</span><input class="input" bind:value={editing.price} placeholder="optional" /></label>
    </div>
    <label class="field"><span class="label">Notes</span><textarea class="input" bind:value={editing.notes}></textarea></label>
    <div class="row">
      <button class="btn primary" onclick={async () => { await data.save(editing!); editing = null; }}>Save</button>
      <button class="btn" onclick={() => (editing = null)}>Cancel</button>
      <div class="grow"></div>
      {#if data.get(editing.id)}<button class="btn danger" onclick={async () => { await data.remove(editing!.id); editing = null; }}><Icon name="trash" size={16} /></button>{/if}
    </div>
  </div>
{/if}

{#if suggestions.length && !editing}
  <div class="section">
    <span class="label">From your logs</span>
    <div class="row wrap">
      {#each suggestions as s (s.serial)}
        <button class="chip" onclick={() => (editing = { ...blank(), ...s })}><Icon name="plus" size={14} /> {GEAR_LABEL[s.type]} · {s.serial}</button>
      {/each}
    </div>
  </div>
{/if}

{#each groups as g (g.t)}
  <div class="section">
    <span class="label">{GEAR_LABEL[g.t]}</span>
    <div class="list">
      {#each g.items as it (it.id)}
        <button class="item" onclick={() => (editing = JSON.parse(JSON.stringify(it)))}>
          <span class="grow"><span class="t">{it.name || GEAR_LABEL[it.type]}</span><br /><span class="s num">{it.serial || 'no serial'}{it.purchaseDate ? ' · bought ' + fmtDate(Date.parse(it.purchaseDate)) : ''}</span></span>
          <Icon name="edit" size={18} />
        </button>
      {/each}
    </div>
  </div>
{:else}
  {#if !editing}<div class="empty">Aircraft, controller, batteries, ND filters, cases — with serials and purchase dates.</div>{/if}
{/each}

<style>
  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 2px 0 12px -8px;
  }
</style>
