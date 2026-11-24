<script lang="ts">
  // One saved walk or ride: the route on the map, the numbers, the elevation profile, the splits,
  // and: add to the daily log, rename, export as GPX (Strava, Komoot, Garmin…), delete.
  import { L } from '../../../lib/tr.svelte';
  import { ui as hub } from '../../../lib/ui.svelte';
  import { saveFile } from '../../../lib/platform';
  import Icon from '../../../ui/Icon.svelte';
  import { locale } from '../../recomp/lib/text';
  import type { Fix } from '../lib/geo';
  import { gpx, lines, profile } from '../lib/geo';
  import { kmText, session } from '../lib/session.svelte';
  import { ui } from '../lib/ui.svelte';
  import MapView from './MapView.svelte';
  import SplitsTable from './SplitsTable.svelte';
  import StatsGrid from './StatsGrid.svelte';

  let { id }: { id: string } = $props();
  const act = $derived(session.acts.find((a) => a.id === id) ?? null);
  let track: Fix[] = $state.raw([]);
  let loaded = $state(false);
  let renaming = $state(false);
  let newName = $state('');
  let confirmDel = $state(false);
  let alsoLog = $state(false);

  $effect(() => {
    void id;
    loaded = false;
    session.route(id).then((s) => {
      track = s ? session.trackOf(s) : [];
      loaded = true;
    });
  });

  const routeLines = $derived(lines(track));
  const prof = $derived(profile(track));
  const logged = $derived(act ? session.isLogged(act) : false);
  const fmt = $derived(new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }));

  // the elevation profile as an SVG area
  const W = 320;
  const H = 90;
  const profPath = $derived.by(() => {
    if (prof.length < 2) return { line: '', area: '', lo: 0, hi: 0 };
    const maxD = prof[prof.length - 1][0] || 1;
    let lo = Math.min(...prof.map((p) => p[1]));
    let hi = Math.max(...prof.map((p) => p[1]));
    if (hi - lo < 20) {
      const mid = (hi + lo) / 2;
      lo = mid - 10;
      hi = mid + 10;
    }
    const x = (d: number) => (d / maxD) * W;
    const y = (e: number) => H - 6 - ((e - lo) / (hi - lo)) * (H - 14);
    const line = prof.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${y(p[1]).toFixed(1)}`).join('');
    return { line, area: `${line}L${W} ${H}L0 ${H}Z`, lo: Math.round(lo), hi: Math.round(hi) };
  });

  async function exportGpx() {
    if (!act) return;
    const d = new Date(act.startedAt);
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const safe = act.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/\s+/g, '-') || 'activity';
    try {
      const where = await saveFile(`${stamp}-${safe}.gpx`, gpx(act.name, act.type, track), 'application/gpx+xml');
      hub.say(L('GPX saved: {0}', where), 'ok');
    } catch {
      /* cancelled */
    }
  }
  async function rename() {
    if (act && newName.trim()) await session.rename(act, newName);
    renaming = false;
  }
  async function del() {
    if (!act) return;
    if (!confirmDel) {
      confirmDel = true;
      return;
    }
    await session.remove(act, alsoLog);
    ui.back();
  }
</script>

{#if !act}
  <section class="card"><p class="muted">{L('This activity is no longer here.')}</p><button class="btn" onclick={() => ui.back()}>{L('Back')}</button></section>
{:else}
  <section class="card titlecard">
    <span class="row small muted"><Icon name={act.type === 'ride' ? 'bike' : 'walk'} size={16} /> {act.type === 'ride' ? L('Bike ride') : L('Walk')} · {fmt.format(new Date(act.startedAt))}</span>
    {#if renaming}
      <div class="row"><input class="grow nameinput" type="text" bind:value={newName} maxlength="80" onkeydown={(e) => e.key === 'Enter' && rename()} /><button class="btn small primary" onclick={rename}>{L('Save')}</button><button class="btn small ghost" onclick={() => (renaming = false)}>{L('Cancel')}</button></div>
    {:else}
      <div class="row between"><h2 class="display sm grow">{act.name}</h2><button class="iconbtn" onclick={() => ((newName = act.name), (renaming = true))} aria-label={L('Rename')} title={L('Rename')}><Icon name="edit" size={20} /></button></div>
    {/if}
    {#if logged}
      <span class="tag ok"><Icon name="check" size={14} /> {L('In the daily log')} · {act.type === 'walk' && act.walkType ? L(act.walkType) : L('Other workout')}</span>
    {:else}
      <button class="btn small second" onclick={() => session.addLog(act)} disabled={act.stats.active < 60}><Icon name="log" size={18} /> {L('Add to the daily log')}</button>
    {/if}
  </section>

  {#if loaded && track.length > 1}
    <MapView lines={routeLines} fit={1} height="42vh" />
  {:else if loaded}
    <section class="card"><p class="small muted">{L('No route was recorded for this one.')}</p></section>
  {/if}

  <StatsGrid {act} />

  {#if profPath.line}
    <section class="card">
      <div class="row between"><span class="label">{L('Elevation')}</span><span class="tiny muted">{profPath.lo}–{profPath.hi} m · {kmText(act.stats.distance, 1)} km</span></div>
      <svg class="profile" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-label={L('Elevation profile')} role="img">
        <path class="area" d={profPath.area} />
        <path class="line" d={profPath.line} vector-effect="non-scaling-stroke" />
      </svg>
      <p class="tiny muted">{L('Heights come from the phone’s GPS: good for climbs, less so for the exact altitude.')}</p>
    </section>
  {/if}

  {#if act.splits.length > 1}<SplitsTable {act} />{/if}

  <section class="card">
    <span class="label">{L('More')}</span>
    <button class="btn" onclick={exportGpx} disabled={track.length < 2}><Icon name="download" size={18} /> {L('Export GPX (Strava, Komoot, Garmin…)')}</button>
    {#if !confirmDel}
      <button class="btn danger" onclick={del}><Icon name="trash" size={18} /> {L('Delete activity')}</button>
    {:else}
      <div class="col delbox">
        <b>{L('Delete this activity and its route?')}</b>
        {#if logged}<label class="toggle"><input type="checkbox" bind:checked={alsoLog} /><span class="small">{L('Also remove it from the daily log')}</span></label>{/if}
        <div class="row"><button class="btn danger grow" onclick={del}>{L('Delete')}</button><button class="btn ghost" onclick={() => (confirmDel = false)}>{L('Cancel')}</button></div>
      </div>
    {/if}
  </section>
{/if}
