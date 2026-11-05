<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { aircraftReport } from '../../lib/fleet';
  import { fmtDate, fmtHours } from '../../lib/geo';
  import type { Aircraft } from '../../lib/models';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';

  let { id }: { id: string } = $props();
  const a = $derived(data.get<Aircraft>(id));
  const r = $derived(a ? aircraftReport(a) : null);
  const COLORS = ['#E5484D', '#F5A524', '#30A46C', '#0091FF', '#8E4EC6', '#D6409F', '#12A594', '#6E6E6E'];

  async function save(p: Partial<Aircraft>) {
    if (a) await data.save({ ...a, ...p });
  }
</script>

{#if a && r}
  <div class="head">
    <button class="icon-btn" onclick={() => ui.back()} aria-label="Back"><Icon name="back" /></button>
    <div class="grow"><h2>{a.name}</h2><div class="muted small num">{a.model} · SN {a.sn}</div></div>
  </div>

  <div class="grid3">
    <div class="stat"><div class="k">Aircraft</div><div class="v">{fmtHours(r.seconds)}</div><div class="muted xs">{r.flights} flights</div></div>
    <div class="stat"><div class="k">Props</div><div class="v">{fmtHours(r.propSeconds)}</div><div class="muted xs">{a.propsResetAt ? 'since ' + fmtDate(a.propsResetAt, { day: 'numeric', month: 'short' }) : 'since first log'}</div></div>
    <div class="stat"><div class="k">Motors</div><div class="v">{fmtHours(r.motorSeconds)}</div><div class="muted xs">{a.motorsResetAt ? 'since ' + fmtDate(a.motorsResetAt, { day: 'numeric', month: 'short' }) : 'spinning time'}</div></div>
  </div>

  <div class="section row wrap">
    <button class="btn" onclick={() => confirm('Props changed today? Prop hours start again from zero.') && save({ propsResetAt: Date.now(), propsHoursBefore: 0 })}><Icon name="sync" size={18} /> New props — reset</button>
    <button class="btn" onclick={() => confirm('Motor(s) replaced today? Motor hours start again from zero.') && save({ motorsResetAt: Date.now() })}><Icon name="wrench" size={18} /> Motors replaced — reset</button>
  </div>

  <div class="section stack">
    <label class="field"><span class="label">Name</span><input class="input" value={a.name} onchange={(e) => save({ name: (e.currentTarget as HTMLInputElement).value })} /></label>
    <label class="field"><span class="label">Hours flown before this logbook</span><input class="input" type="number" min="0" step="0.1" value={a.baseHours || 0} onchange={(e) => save({ baseHours: +(e.currentTarget as HTMLInputElement).value || 0 })} /></label>
    <div class="field">
      <span class="label">Strip colour (Flight Strip theme)</span>
      <div class="row wrap">
        {#each COLORS as c (c)}<button class="sw" class:on={a.color === c} style="background:{c}" aria-label="Colour {c}" onclick={() => save({ color: c })}></button>{/each}
      </div>
    </div>
    <label class="field"><span class="label">Notes</span><textarea class="input" value={a.notes} onchange={(e) => save({ notes: (e.currentTarget as HTMLTextAreaElement).value })}></textarea></label>
  </div>
{:else}
  <div class="empty">Aircraft not found.</div>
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
  .xs {
    font-size: 12px;
  }
  .sw {
    width: 44px;
    height: 44px;
    border-radius: var(--radius);
    border: 2px solid transparent;
  }
  .sw.on {
    border-color: var(--text);
  }
</style>
