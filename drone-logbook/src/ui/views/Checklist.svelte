<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { fmtDate, fmtTime } from '../../lib/geo';
  import { uid, type CheckRun, type Checklist } from '../../lib/models';
  import { patchSettings, settings } from '../../lib/settings.svelte';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';

  const DEFAULT_ITEMS = [
    ['Site', 'Obstacles, trees and wires around the area checked'],
    ['Site', 'Weather, wind and gusts checked'],
    ['Site', 'Take-off area clear, people briefed'],
    ['Aircraft', 'Props: no chips or cracks, locked'],
    ['Aircraft', 'Arms unfolded, gimbal cover off'],
    ['Aircraft', 'Lens and sensors clean, ND filter on'],
    ['Aircraft', 'SD card in, enough space'],
    ['Power', 'Battery charged and seated (warm if cold)'],
    ['Power', 'Controller charged'],
    ['DJI Fly', 'RTH height set for the site'],
    ['DJI Fly', 'GPS lock, home point recorded'],
    ['DJI Fly', 'Compass/IMU OK, no warnings'],
  ];

  let editing = $state<Checklist | null>(null);
  let runId = $state<string | null>(null);
  let newItem = $state('');

  const lists = $derived(data.checklists);
  const active = $derived(lists.find((l) => l.id === settings.defaultChecklistId) || lists[0]);
  const run = $derived(runId ? data.get<CheckRun>(runId) : undefined);

  async function ensureDefault() {
    if (lists.length) return;
    const l: Checklist = {
      id: uid('cl_'),
      kind: 'checklist',
      createdAt: 0,
      updatedAt: 0,
      name: 'Mavic pre-flight',
      isDefault: true,
      items: DEFAULT_ITEMS.map(([section, text]) => ({ id: uid('ci_'), section, text })),
    };
    await data.save(l);
    patchSettings({ defaultChecklistId: l.id });
  }
  $effect(() => {
    if (data.loaded && !lists.length) ensureDefault();
  });

  async function start(l: Checklist) {
    const r: CheckRun = {
      id: uid('cr_'),
      kind: 'checkrun',
      createdAt: 0,
      updatedAt: 0,
      checklistId: l.id,
      name: l.name,
      startedAt: Date.now(),
      ticks: l.items.map((i) => ({ id: i.id, text: i.text, done: false })),
    };
    await data.save(r);
    runId = r.id;
  }
  async function tick(i: number) {
    if (!run) return;
    const ticks = run.ticks.map((t, k) => (k === i ? { ...t, done: !t.done, at: Date.now() } : t));
    await data.save({ ...run, ticks });
  }
  async function saveList() {
    if (!editing) return;
    await data.save(editing);
    editing = null;
  }
</script>

<div class="head">
  <button class="icon-btn" onclick={() => ui.back()} aria-label="Back"><Icon name="back" /></button>
  <h2 class="grow">Pre-flight checklist</h2>
</div>

{#if run}
  <div class="card">
    <div class="row"><b class="grow">{run.name}</b><span class="num muted">{run.ticks.filter((t) => t.done).length}/{run.ticks.length}</span></div>
    <div class="ticks">
      {#each run.ticks as t, i (t.id)}
        <button class="tick" class:done={t.done} onclick={() => tick(i)}>
          <span class="box">{#if t.done}<Icon name="check" size={20} stroke={3} />{/if}</span>
          <span class="grow">{t.text}</span>
        </button>
      {/each}
    </div>
    <div class="muted small">Saved as you tick. It attaches itself to the next flight you import (take-off within 3 hours).</div>
    <div class="row" style="margin-top:10px"><button class="btn primary" onclick={() => (runId = null)}>Finish</button></div>
  </div>
{:else if editing}
  <div class="card stack">
    <label class="field"><span class="label">Checklist name</span><input class="input" bind:value={editing.name} /></label>
    <div class="list">
      {#each editing.items as it, i (it.id)}
        <div class="row">
          <input class="input sec" placeholder="Section" bind:value={it.section} />
          <input class="input grow" bind:value={it.text} />
          <button class="icon-btn" aria-label="Move up" disabled={i === 0} onclick={() => { const a = editing!.items; [a[i - 1], a[i]] = [a[i], a[i - 1]]; }}>↑</button>
          <button class="icon-btn" aria-label="Remove" onclick={() => editing!.items.splice(i, 1)}><Icon name="trash" size={18} /></button>
        </div>
      {/each}
    </div>
    <form class="row" onsubmit={(e) => { e.preventDefault(); if (newItem.trim()) { editing!.items.push({ id: uid('ci_'), text: newItem.trim(), section: editing!.items.at(-1)?.section }); newItem = ''; } }}>
      <input class="input grow" placeholder="New item" bind:value={newItem} />
      <button class="btn" type="submit"><Icon name="plus" size={18} /></button>
    </form>
    <div class="row">
      <button class="btn primary" onclick={saveList}>Save</button>
      <button class="btn" onclick={() => (editing = null)}>Cancel</button>
      <div class="grow"></div>
      {#if lists.length > 1}<button class="btn danger" onclick={async () => { await data.remove(editing!.id); editing = null; }}><Icon name="trash" size={16} /></button>{/if}
    </div>
  </div>
{:else}
  <div class="list">
    {#each lists as l (l.id)}
      <div class="item">
        <Icon name="list" />
        <span class="grow"><span class="t">{l.name}</span><br /><span class="s">{l.items.length} items{l.id === active?.id ? ' · default' : ''}</span></span>
        <button class="btn small" onclick={() => (editing = JSON.parse(JSON.stringify(l)))}><Icon name="edit" size={16} /></button>
        <button class="btn small primary" onclick={() => start(l)}>Start</button>
      </div>
    {/each}
  </div>
  <div class="row section">
    <button class="btn" onclick={() => (editing = { id: uid('cl_'), kind: 'checklist', createdAt: 0, updatedAt: 0, name: 'New checklist', items: [] })}><Icon name="plus" size={18} /> New checklist</button>
  </div>
  <div class="section">
    <span class="label">Recent runs</span>
    <div class="list">
      {#each data.checkruns.slice(0, 15) as r (r.id)}
        <button class="item" onclick={() => (r.flightId ? ui.go('flight', r.flightId) : (runId = r.id))}>
          <span class="grow"><span class="t">{r.name}</span><br /><span class="s">{fmtDate(r.startedAt)} · {fmtTime(r.startedAt)} · {r.ticks.filter((t) => t.done).length}/{r.ticks.length}</span></span>
          <span class="s">{r.flightId ? 'with flight' : 'not attached'}</span>
        </button>
      {:else}
        <div class="muted">No runs yet.</div>
      {/each}
    </div>
  </div>
{/if}

<style>
  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 2px 0 12px -8px;
  }
  .small {
    font-size: 13px;
  }
  .ticks {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 10px 0;
  }
  .tick {
    display: flex;
    gap: 12px;
    align-items: center;
    min-height: 52px;
    padding: 8px 10px;
    text-align: left;
    border-radius: var(--radius);
    border: var(--border) solid var(--line);
    background: var(--surface2);
    font-size: 16px;
  }
  .tick.done {
    opacity: 0.7;
  }
  .tick.done .grow {
    text-decoration: line-through;
  }
  .box {
    width: 30px;
    height: 30px;
    border-radius: var(--radius);
    border: 2px solid var(--line-strong);
    display: grid;
    place-items: center;
    flex-shrink: 0;
    color: var(--on-accent);
  }
  .tick.done .box {
    background: var(--ok);
    border-color: var(--ok);
  }
  .sec {
    width: 110px;
    flex-shrink: 0;
  }
</style>
