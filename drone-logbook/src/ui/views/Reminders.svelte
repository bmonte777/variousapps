<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { completeReminder, reminderState, totalHours } from '../../lib/fleet';
  import { uid, type Reminder } from '../../lib/models';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';

  let editing = $state<Reminder | null>(null);
  const states = $derived(data.reminders.map(reminderState).sort((a, b) => Number(b.due) - Number(a.due) || Number(b.soon) - Number(a.soon)));

  function blank(mode: 'hours' | 'date'): Reminder {
    return {
      id: uid('re_'),
      kind: 'reminder',
      createdAt: 0,
      updatedAt: 0,
      title: mode === 'hours' ? 'Check props' : 'Firmware check',
      mode,
      everyHours: 10,
      lastDoneHours: totalHours(),
      dueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      repeat: 'monthly',
    };
  }
  async function saveEdit() {
    if (!editing) return;
    await data.save(editing);
    editing = null;
  }
</script>

<div class="head">
  <button class="icon-btn" onclick={() => ui.back()} aria-label="Back"><Icon name="back" /></button>
  <h2 class="grow">Reminders</h2>
</div>

{#if editing}
  <div class="card stack">
    <label class="field"><span class="label">What</span><input class="input" bind:value={editing.title} /></label>
    <div class="seg">
      <button class:on={editing.mode === 'hours'} onclick={() => (editing!.mode = 'hours')}>By flight hours</button>
      <button class:on={editing.mode === 'date'} onclick={() => (editing!.mode = 'date')}>By date</button>
    </div>
    {#if editing.mode === 'hours'}
      <label class="field"><span class="label">Every (hours of flying)</span><input class="input" type="number" min="0.5" step="0.5" bind:value={editing.everyHours} /></label>
      <label class="field">
        <span class="label">Aircraft</span>
        <select class="input" bind:value={editing.aircraftSn}>
          <option value={undefined}>All aircraft</option>
          {#each data.aircraft as a (a.id)}<option value={a.sn}>{a.name}</option>{/each}
        </select>
      </label>
      <div class="muted small">Counting starts from now ({totalHours(editing.aircraftSn).toFixed(1)} h flown).</div>
    {:else}
      <label class="field"><span class="label">Next due</span><input class="input" type="date" bind:value={editing.dueDate} /></label>
      <label class="field">
        <span class="label">Repeat</span>
        <select class="input" bind:value={editing.repeat}>
          <option value="none">Once</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="quarterly">Every 3 months</option><option value="yearly">Yearly</option>
        </select>
      </label>
    {/if}
    <label class="field"><span class="label">Notes</span><input class="input" bind:value={editing.notes} /></label>
    <div class="row">
      <button class="btn primary" onclick={saveEdit}>Save</button>
      <button class="btn" onclick={() => (editing = null)}>Cancel</button>
      <div class="grow"></div>
      {#if data.get(editing.id)}<button class="btn danger" onclick={async () => { await data.remove(editing!.id); editing = null; }}><Icon name="trash" size={16} /></button>{/if}
    </div>
  </div>
{:else}
  <div class="row wrap">
    <button class="btn primary" onclick={() => (editing = blank('hours'))}><Icon name="plus" size={18} /> By hours</button>
    <button class="btn" onclick={() => (editing = blank('date'))}><Icon name="plus" size={18} /> By date</button>
  </div>
{/if}

<div class="list section">
  {#each states as s (s.reminder.id)}
    <div class="item" class:due={s.due} class:soon={s.soon}>
      <Icon name={s.reminder.mode === 'hours' ? 'clock' : 'bell'} />
      <button class="grow txt" onclick={() => (editing = JSON.parse(JSON.stringify(s.reminder)))}>
        <span class="t">{s.reminder.title}</span><br />
        <span class="s">{s.label}{s.reminder.mode === 'hours' ? ` · every ${s.reminder.everyHours} h` : s.reminder.repeat && s.reminder.repeat !== 'none' ? ` · ${s.reminder.repeat}` : ''}</span>
        {#if s.reminder.mode === 'hours'}<span class="bar"><span style="width:{s.progress * 100}%"></span></span>{/if}
      </button>
      <button class="btn small" onclick={async () => { await data.save(completeReminder(s.reminder)); ui.say('Marked done', 'ok'); }}><Icon name="check" size={16} /> Done</button>
    </div>
  {:else}
    <div class="empty">No reminders yet — e.g. “check props every 10 h” or “firmware check monthly”.</div>
  {/each}
</div>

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
  .txt {
    border: 0;
    background: transparent;
    text-align: left;
    padding: 0;
  }
  .item.due {
    border-color: var(--danger);
  }
  .item.due > :global(svg) {
    color: var(--danger);
  }
  .item.soon > :global(svg) {
    color: var(--warn);
  }
  .bar {
    display: block;
    height: 6px;
    border-radius: 3px;
    background: var(--line);
    margin-top: 6px;
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent);
  }
</style>
