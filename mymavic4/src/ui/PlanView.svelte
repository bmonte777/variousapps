<script lang="ts">
  import MapView from './MapView.svelte';
  import { current, touch } from '../lib/state.svelte';
  import { session, busy } from '../lib/session.svelte';
  import { searchPlaces } from '../lib/services';
  import { loadArea, candidatesAt, subjectFromFeature, refreshGrounds, makePlan } from '../lib/planner';
  import { fmtDuration, missionTiming, type Place, type OsmFeature, type LatLon } from '../lib/engine';
  import { missionColor } from '../lib/colors';

  let { goto }: { goto: (tab: string) => void } = $props();
  const p = $derived(current());

  let query = $state('');
  let results = $state<Place[]>([]);
  let candidates = $state<OsmFeature[]>([]);
  let selected = $state<string | null>(null);
  let groundSource = $state('');

  $effect(() => { if (p) query = p.query; });

  async function search() {
    if (!p || !query.trim()) return;
    const r = await busy('Searching…', () => searchPlaces(query.trim(), p.origin ?? undefined));
    results = r ?? [];
    if (results.length === 1) await choosePlace(results[0]);
  }

  async function choosePlace(pl: Place) {
    if (!p) return;
    p.query = query;
    p.origin = { lat: pl.lat, lon: pl.lon };
    p.subject = null;
    session.plan = null; session.obstacles = null;
    results = [];
    touch(p);
    const feats = await busy('Loading buildings around it from OpenStreetMap…', () => loadArea(p, true));
    if (!feats) return;
    session.features = feats;
    candidates = candidatesAt(p, feats, p.origin).slice(0, 6);
    if (candidates[0]) subjectFromFeature(p, candidates[0], feats);
    session.mode = 'subject';
  }

  function onpick(ll: LatLon, featureId: string | null) {
    if (!p) return;
    const m = session.mode;
    if (m === 'draw') { session.draft = [...session.draft, ll]; return; }
    if (m === 'takeoff') { p.takeoff = { pos: ll, ground: null, name: p.takeoff?.name }; touch(p); session.mode = 'browse'; refresh(); return; }
    if (m === 'courtyard' && p.subject) { p.subject.courtyard = { centre: ll, radius: p.subject.courtyard?.radius ?? 12 }; touch(p); session.mode = 'browse'; return; }
    if (m === 'subject' && session.features) {
      const f = featureId ? session.features.find((x) => x.id === featureId) : candidatesAt(p, session.features, ll)[0];
      if (f) { subjectFromFeature(p, f, session.features); session.plan = null; }
      return;
    }
    if (featureId && session.obstacles) selected = featureId;
  }

  function finishDraw() {
    if (!p || session.draft.length < 3) return;
    p.subject = { name: p.title, polyLL: [...session.draft], ground: null, wallHeight: 10, topHeight: 15, courtyard: null, tallParts: [] };
    session.draft = []; session.mode = 'browse'; touch(p);
  }

  async function refresh() {
    if (!p) return;
    const s = await busy('Reading terrain heights…', () => refreshGrounds(p));
    if (s) groundSource = s;
  }

  async function plan() {
    if (!p) return;
    const r = await busy('Planning…', () => makePlan(p));
    if (r) { session.plan = r.plan; session.obstacles = r.obstacles; session.planFor = p.id; session.mode = 'browse'; }
  }

  function setOverride(id: string, h: number | null, removed = false) {
    if (!p) return;
    p.overrides[id] = removed ? { removed: true } : { height: h ?? undefined };
    touch(p);
    selected = null;
    plan();
  }

  const sel = $derived(selected && session.obstacles ? session.obstacles.find((o) => o.id === selected) ?? null : null);
  const offset = $derived(p?.subject?.ground != null && p?.takeoff?.ground != null ? p.subject.ground - p.takeoff.ground : null);
  const tallest = $derived(session.obstacles ? [...session.obstacles].sort((a, b) => (b.ground + b.height) - (a.ground + a.height)).slice(0, 8) : []);
  const opt = (k: 'splat' | 'courtyardRing' | 'teleDetail' | 'test' | 'mergeSplat') => p?.options[k] as boolean | undefined;
  const detail = $derived((p?.options.detail as string | undefined) ?? 'high');
  function setOpt(k: string, v: unknown) { if (!p) return; (p.options as Record<string, unknown>)[k] = v; touch(p); }
  function setCine(k: string, v: boolean) { if (!p) return; p.options.cinematic = { ...(p.options.cinematic ?? {}), [k]: v }; touch(p); }
  const hint: Record<string, string> = {
    subject: 'Click the building on the map to make it the subject.',
    draw: 'Click the corners of the subject, then press Finish.',
    takeoff: 'Click where you will take off.',
    courtyard: 'Click the middle of the open courtyard.',
    browse: 'Click a building to correct its height.',
    obstacle: '',
  };
</script>

{#if !p}
  <div class="empty"><p>Open or create a project first.</p><button onclick={() => goto('projects')}>Projects</button></div>
{:else}
<div class="plan">
  <aside class="panel">
    <section>
      <h3>1 · Subject</h3>
      <div class="row">
        <input placeholder="Name, coordinates or map link" bind:value={query} onkeydown={(e) => e.key === 'Enter' && search()} />
        <button onclick={search}>Find</button>
      </div>
      {#each results as r}
        <button class="list" onclick={() => choosePlace(r)}>{r.name}</button>
      {/each}
      {#if p.origin}
        <div class="row wrap">
          <button class:on={session.mode === 'subject'} onclick={() => (session.mode = 'subject')}>Pick outline on map</button>
          <button class:on={session.mode === 'draw'} onclick={() => { session.mode = 'draw'; session.draft = []; }}>Draw outline</button>
          {#if session.mode === 'draw'}<button disabled={session.draft.length < 3} onclick={finishDraw}>Finish ({session.draft.length})</button>{/if}
        </div>
        {#if candidates.length > 1 && session.features}
          <div class="muted small">Nearby outlines:</div>
          {#each candidates as c}
            <button class="list" class:on={p.subject?.osmId === c.id} onclick={() => { subjectFromFeature(p, c, session.features!); session.plan = null; }}>{c.name || c.tags.historic || c.tags.building || c.id}</button>
          {/each}
        {/if}
      {/if}
      {#if p.subject}
        <label>Name <input bind:value={p.subject.name} onchange={() => touch(p)} /></label>
        <div class="row">
          <label>Wall height (m) <input type="number" min="2" bind:value={p.subject.wallHeight} onchange={() => touch(p)} /></label>
          <label>Tallest part (m) <input type="number" min="2" bind:value={p.subject.topHeight} onchange={() => touch(p)} /></label>
        </div>
        {#each p.subject.tallParts as t, i}
          <div class="row"><span class="grow">{t.name || 'Tower'}</span><input class="num" type="number" bind:value={t.height} onchange={() => touch(p)} /> m
            <button class="x" onclick={() => { p.subject!.tallParts.splice(i, 1); touch(p); }}>✕</button></div>
        {/each}
        <div class="row wrap">
          <button class:on={session.mode === 'courtyard'} onclick={() => (session.mode = 'courtyard')}>{p.subject.courtyard ? 'Move courtyard' : 'Has a courtyard'}</button>
          {#if p.subject.courtyard}
            <label class="inline">radius <input class="num" type="number" min="3" bind:value={p.subject.courtyard.radius} onchange={() => touch(p)} /> m</label>
            <button class="x" onclick={() => { p.subject!.courtyard = null; touch(p); }}>✕</button>
          {/if}
        </div>
      {/if}
    </section>

    {#if p.subject}
    <section>
      <h3>2 · Take-off</h3>
      <div class="row wrap">
        <button class:on={session.mode === 'takeoff'} onclick={() => (session.mode = 'takeoff')}>{p.takeoff ? 'Move take-off' : 'Set take-off on map'}</button>
        {#if p.takeoff}<span class="muted small">{p.takeoff.pos.lat.toFixed(6)}, {p.takeoff.pos.lon.toFixed(6)}</span>{/if}
      </div>
      {#if p.takeoff}
        <label>Place name <input bind:value={p.takeoff.name} placeholder="e.g. garden south of the castle" onchange={() => touch(p)} /></label>
        <div class="row wrap small">
          <span>Subject ground <b>{p.subject.ground ?? '—'}</b> m</span>
          <span>Take-off ground <b>{p.takeoff.ground ?? '—'}</b> m</span>
          <button onclick={refresh}>Read terrain</button>
        </div>
        {#if offset != null}<div class="muted small">Heights shift by {offset >= 0 ? '+' : ''}{offset.toFixed(1)} m{groundSource ? ` · ${groundSource}` : ''}</div>{/if}
      {/if}
    </section>

    <section>
      <h3>3 · What to capture</h3>
      <label>Detail
        <select value={detail} onchange={(e) => setOpt('detail', (e.target as HTMLSelectElement).value)}>
          <option value="quick">Quick (one battery, 2 rings)</option><option value="standard">Standard (3 rings)</option>
          <option value="high">High (4 rings + cap)</option><option value="maximum">Maximum (5 rings + cap)</option>
        </select></label>
      <div class="checks">
        <label><input type="checkbox" checked={opt('splat') ?? true} onchange={(e) => setOpt('splat', (e.target as HTMLInputElement).checked)} /> Splat rings</label>
        <label><input type="checkbox" checked={opt('courtyardRing') ?? true} onchange={(e) => setOpt('courtyardRing', (e.target as HTMLInputElement).checked)} /> Courtyard ring</label>
        <label><input type="checkbox" checked={opt('teleDetail') ?? true} onchange={(e) => setOpt('teleDetail', (e.target as HTMLInputElement).checked)} /> 70 mm detail ring</label>
        <label><input type="checkbox" checked={p.options.cinematic?.orbit ?? true} onchange={(e) => setCine('orbit', (e.target as HTMLInputElement).checked)} /> Orbit video</label>
        <label><input type="checkbox" checked={p.options.cinematic?.reveal ?? true} onchange={(e) => setCine('reveal', (e.target as HTMLInputElement).checked)} /> Reveal video</label>
        <label><input type="checkbox" checked={p.options.cinematic?.topDown ?? true} onchange={(e) => setCine('topDown', (e.target as HTMLInputElement).checked)} /> Top-down video</label>
        <label><input type="checkbox" checked={opt('test') ?? true} onchange={(e) => setOpt('test', (e.target as HTMLInputElement).checked)} /> Loading test</label>
        <label><input type="checkbox" checked={opt('mergeSplat') ?? true} onchange={(e) => setOpt('mergeSplat', (e.target as HTMLInputElement).checked)} /> Splat in one file if it fits</label>
      </div>
      <div class="row">
        <label>Date <input type="date" bind:value={p.date} onchange={() => touch(p)} /></label>
        <label>Light <select bind:value={p.sunny} onchange={() => touch(p)}><option value={true}>Clear</option><option value={false}>Overcast</option></select></label>
      </div>
      <button class="primary" disabled={!p.takeoff || !!session.busy} onclick={plan}>Plan the missions</button>
    </section>
    {/if}

    {#if session.plan && session.planFor === p.id}
    <section>
      <h3>Result</h3>
      {#each session.plan.missions as m}
        <label class="mission"><input type="checkbox" checked={session.visible[m.id] ?? (m.id.startsWith('S') || m.id === 'T0')} onchange={(e) => (session.visible[m.id] = (e.target as HTMLInputElement).checked)} />
          <span class="dot" style:background={missionColor(m.id)}></span><b>{m.id}</b> {m.name}
          <span class="muted small">{m.wps.length} pts · {fmtDuration(missionTiming(m, { takeoff: session.plan.takeoff.pos, rthHeight: session.plan.options.rthHeight }).duration)}</span></label>
      {/each}
      {#each session.plan.warnings as w}
        <div class="warn {w.level}">{w.message}{#if w.fix}<div class="small">{w.fix}</div>{/if}</div>
      {/each}
      {#if tallest.length}
        <div class="muted small">Tallest things around (click one on the map to correct it):</div>
        {#each tallest as o}<button class="list small" onclick={() => (selected = o.id)}>{o.name} · {Math.round(o.height)} m{o.estimated ? ' (estimate)' : ''}</button>{/each}
      {/if}
      <div class="row"><button class="primary" onclick={() => goto('missions')}>Export</button><button onclick={() => goto('controller')}>Load onto controller</button></div>
    </section>
    {/if}
  </aside>

  <div class="mapwrap">
    <MapView centre={p.origin} origin={p.origin} features={session.features} obstacles={session.planFor === p.id ? session.obstacles : null}
      subjectLL={p.subject?.polyLL ?? null} draft={session.draft} takeoff={p.takeoff?.pos ?? null} courtyard={p.subject?.courtyard ?? null}
      plan={session.planFor === p.id ? session.plan : null} visible={session.visible} {onpick} />
    {#if hint[session.mode]}<div class="hint">{hint[session.mode]}</div>{/if}
    {#if sel}
      {@const o = sel}
      <div class="editor">
        <b>{o.name}</b> <span class="muted small">{o.kind}{o.estimated ? ' · height is an estimate' : ''}</span>
        <div class="row"><label class="inline">Height <input class="num" type="number" value={Math.round(o.height)} id="ovh" /> m</label>
          <button onclick={() => setOverride(o.id, Number((document.getElementById('ovh') as HTMLInputElement).value))}>Save &amp; replan</button>
          <button onclick={() => setOverride(o.id, null, true)}>Ignore it</button><button onclick={() => (selected = null)}>Close</button></div>
      </div>
    {/if}
  </div>
</div>
{/if}

<style>
  .plan { display: grid; grid-template-columns: minmax(320px, 400px) 1fr; height: 100%; min-height: 0; }
  .panel { overflow-y: auto; padding: 12px 14px; border-right: 1px solid var(--line); }
  section { border-bottom: 1px solid var(--line); padding: 10px 0 14px; display: grid; gap: 8px; }
  h3 { margin: 0; font-size: 15px; }
  .mapwrap { position: relative; min-height: 0; }
  .hint { position: absolute; top: 10px; left: 50%; transform: translateX(-50%); background: var(--ink); color: var(--bg); padding: 6px 12px; border-radius: 8px; font-size: 13px; }
  .editor { position: absolute; bottom: 14px; left: 14px; right: 60px; background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; display: grid; gap: 6px; }
  .checks { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; font-size: 14px; }
  .mission { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; font-size: 14px; }
  .dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
  .empty { padding: 40px; }
</style>
