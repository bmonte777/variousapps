<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { exportSitesGeoJson } from '../../lib/export';
  import { fmtDate, fmtDur, fmtHours, fmtTime } from '../../lib/geo';
  import { mapCtl } from '../../lib/map';
  import type { Site } from '../../lib/models';
  import { siteStats } from '../../lib/sites';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';

  let { id }: { id?: string } = $props();
  const stats = $derived(siteStats());
  const sel = $derived(id ? stats.find((s) => s.site.id === id) : undefined);

  async function save(s: Site, p: Partial<Site>) {
    await data.save({ ...s, ...p });
  }
  async function exp() {
    try {
      ui.say(`Saved to ${await exportSitesGeoJson()}`, 'ok');
    } catch (e) {
      if ((e as Error).message !== 'Save cancelled') ui.say((e as Error).message, 'error');
    }
  }
</script>

{#if sel}
  <div class="head">
    <button class="icon-btn" onclick={() => ui.back()} aria-label="Back"><Icon name="back" /></button>
    <h2 class="grow">{sel.site.name}</h2>
  </div>
  <div class="grid3">
    <div class="stat"><div class="k">Flights</div><div class="v">{sel.flights.length}</div></div>
    <div class="stat"><div class="k">Hours</div><div class="v">{fmtHours(sel.seconds)}</div></div>
    <div class="stat"><div class="k">Last</div><div class="v sm">{fmtDate(sel.last, { day: 'numeric', month: 'short', year: '2-digit' })}</div></div>
  </div>
  <div class="section stack">
    <label class="field"><span class="label">Site name</span><input class="input" value={sel.site.name} onchange={(e) => save(sel.site, { name: (e.currentTarget as HTMLInputElement).value })} /></label>
    <label class="field"><span class="label">Notes (parking, access, best light…)</span><textarea class="input" value={sel.site.notes} onchange={(e) => save(sel.site, { notes: (e.currentTarget as HTMLTextAreaElement).value })}></textarea></label>
  </div>
  <div class="section list">
    {#each sel.flights as f (f.id)}
      <button class="item" onclick={() => ui.go('flight', f.id)}>
        <span class="grow"><span class="t">{fmtDate(f.startTime)} · {fmtTime(f.startTime)}</span><br /><span class="s">{f.tags.join(', ') || f.place}</span></span>
        <span class="num">{fmtDur(f.durationS)}</span>
      </button>
    {/each}
  </div>
{:else}
  <div class="head">
    <h1 class="grow">Sites</h1>
    <button class="btn small" onclick={exp} disabled={!stats.length}><Icon name="share" size={16} /> To Mytravels</button>
  </div>
  <p class="muted small">The map shows everywhere you have flown. Take-offs within {Math.round(data.sites[0]?.radiusM || 600)} m of each other are one site.</p>
  <div class="list">
    {#each stats as s, i (s.site.id)}
      <div class="item">
        <span class="rank num">{i + 1}</span>
        <button class="grow txt" onclick={() => ui.go('site', s.site.id)}>
          <span class="t">{s.site.name}</span><br /><span class="s num">{s.flights.length} flight{s.flights.length === 1 ? '' : 's'} · {fmtHours(s.seconds)} · last {fmtDate(s.last, { day: 'numeric', month: 'short', year: '2-digit' })}</span>
        </button>
        <button class="icon-btn" aria-label="Show on map" onclick={() => mapCtl.flyTo(s.site.lat, s.site.lng, 14)}><Icon name="pin" /></button>
      </div>
    {:else}
      <div class="empty">Your sites appear after the first import.</div>
    {/each}
  </div>
  {#if stats.length}<p class="muted xs">“To Mytravels” saves the sites as GeoJSON points of interest — in Mytravels use Import and pick the file.</p>{/if}
{/if}

<style>
  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 2px 0 10px;
  }
  .head .icon-btn {
    margin-left: -8px;
  }
  .small {
    font-size: 13.5px;
  }
  .xs {
    font-size: 12px;
  }
  .sm {
    font-size: 16px !important;
  }
  .rank {
    width: 28px;
    text-align: center;
    color: var(--muted);
    font-weight: 700;
  }
  .txt {
    border: 0;
    background: transparent;
    text-align: left;
    padding: 0;
  }
</style>
