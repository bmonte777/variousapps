<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { aircraftReport, batteryReport, dueReminders } from '../../lib/fleet';
  import { fmtDate, fmtHours } from '../../lib/geo';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';

  const packs = $derived(data.batteries.map(batteryReport).sort((a, b) => Number(!!a.battery.retired) - Number(!!b.battery.retired) || b.lastUsed - a.lastUsed));
  const craft = $derived(data.aircraft.map(aircraftReport));
  const due = $derived(dueReminders());
  const statusLabel = { healthy: 'Healthy', watch: 'Watch', retire: 'Retire', new: 'New' } as const;
</script>

<div class="head"><h1>Fleet</h1></div>

{#if due.length}
  <div class="section">
    <span class="label">Reminders due</span>
    <div class="list">
      {#each due as d (d.reminder.id)}
        <button class="item rem" class:due={d.due} onclick={() => ui.go('reminders')}>
          <Icon name="bell" />
          <span class="grow"><span class="t">{d.reminder.title}</span><br /><span class="s">{d.label}</span></span>
        </button>
      {/each}
    </div>
  </div>
{/if}

<div class="section">
  <span class="label">Batteries · {packs.length}</span>
  <div class="list">
    {#each packs as r (r.battery.id)}
      <button class="item" onclick={() => ui.go('battery', r.battery.id)}>
        <span class="cell {r.status}"><Icon name="battery" /></span>
        <span class="grow">
          <span class="t">{r.battery.name}</span>
          <br /><span class="s num">{r.cycles} cycle{r.cycles === 1 ? '' : 's'} · {fmtHours(r.seconds)} · {r.recentDev ? Math.round(r.recentDev * 1000) + ' mV gap' : 'no cell data'}</span>
        </span>
        <span class="pill {r.status}">{statusLabel[r.status]}</span>
      </button>
    {:else}
      <div class="empty">Packs appear here automatically from the serial numbers in your flight logs.</div>
    {/each}
  </div>
</div>

<div class="section">
  <span class="label">Aircraft</span>
  <div class="list">
    {#each craft as a (a.aircraft.id)}
      <button class="item" onclick={() => ui.go('aircraft', a.aircraft.id)}>
        <Icon name="drone" />
        <span class="grow"><span class="t">{a.aircraft.name}</span><br /><span class="s num">{a.flights} flight{a.flights === 1 ? '' : 's'} · props {fmtHours(a.propSeconds)} · motors {fmtHours(a.motorSeconds)}</span></span>
        <span class="num big">{fmtHours(a.seconds)}</span>
      </button>
    {:else}
      <div class="empty">Your Mavic appears here after the first import.</div>
    {/each}
  </div>
</div>

<div class="section">
  <span class="label">Maintenance</span>
  <div class="grid3 tiles">
    <button class="tile" onclick={() => ui.go('reminders')}><Icon name="bell" size={26} /><span>Reminders</span><small>{data.reminders.length}</small></button>
    <button class="tile" onclick={() => ui.go('checklist')}><Icon name="list" size={26} /><span>Checklist</span><small>{data.checkruns[0] ? 'last ' + fmtDate(data.checkruns[0].startedAt, { day: 'numeric', month: 'short' }) : 'not run yet'}</small></button>
    <button class="tile" onclick={() => ui.go('gear')}><Icon name="wrench" size={26} /><span>Gear</span><small>{data.gear.length} items</small></button>
  </div>
</div>

<style>
  .head {
    margin: 6px 0 4px;
  }
  .cell {
    width: 40px;
    height: 40px;
    border-radius: var(--radius);
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }
  .cell.healthy {
    color: var(--ok);
    background: color-mix(in srgb, var(--ok) 14%, transparent);
  }
  .cell.watch {
    color: var(--warn);
    background: color-mix(in srgb, var(--warn) 16%, transparent);
  }
  .cell.retire {
    color: var(--danger);
    background: color-mix(in srgb, var(--danger) 14%, transparent);
  }
  .cell.new {
    color: var(--muted);
  }
  .big {
    font-weight: 700;
    white-space: nowrap;
  }
  .rem.due {
    border-color: var(--danger);
  }
  .rem.due :global(svg) {
    color: var(--danger);
  }
  .tile {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    padding: 14px 12px;
    min-height: 100px;
    border-radius: var(--radius);
    border: var(--border) solid var(--line);
    background: var(--surface2);
    text-align: left;
    font-weight: 700;
  }
  :global([data-theme='golden']) .tile {
    border: 0;
  }
  .tile small {
    font-weight: 500;
    color: var(--muted);
    font-size: 12px;
  }
</style>
