<script lang="ts">
  import MapView from './MapView.svelte';
  import { current, touch, settings, saveSettings, type ProjectKind } from '../lib/state.svelte';
  import { session, busy } from '../lib/session.svelte';
  import { searchPlaces } from '../lib/services';
  import { loadAreaSafe, candidatesAt, subjectFromFeature, refreshGrounds, makePlan, outlineSides, lidarFor, applySubjectLidar, polyCentroidLL } from '../lib/planner';
  import { lidarReady } from '../lib/lidar';
  import { fmtDuration, missionTiming, DEFAULT_AREA, DEFAULT_CORRIDOR, type Place, type OsmFeature, type LatLon, type Warning } from '../lib/engine';
  import { missionColor } from '../lib/colors';

  let { goto }: { goto: (tab: string) => void } = $props();
  const p = $derived(current());

  let query = $state('');
  let results = $state<Place[]>([]);
  let candidates = $state<OsmFeature[]>([]);
  let selected = $state<string | null>(null);
  let groundSource = $state('');
  let presetName = $state('');

  $effect(() => { if (p) query = p.query; });
  const kind = $derived<ProjectKind>(p?.kind ?? 'subject');
  const minShape = $derived(kind === 'area' ? 3 : 2);

  async function search() {
    if (!p || !query.trim()) return;
    session.info = '';
    const r = await busy('Searching…', () => searchPlaces(query.trim(), p.origin ?? undefined));
    results = r ?? [];
    if (results.length === 1) await choosePlace(results[0]);
    else if (r && !results.length) session.info = 'Nothing found. Try another name, or paste coordinates or a map link.';
  }

  async function choosePlace(pl: Place) {
    if (!p) return;
    p.query = query;
    p.origin = { lat: pl.lat, lon: pl.lon };
    session.flyNonce++;
    if (kind === 'subject') p.subject = null; else p.shapeLL = [];
    session.plan = null; session.obstacles = null; session.extra = [];
    results = [];
    touch(p);
    const r = await busy('Loading buildings around it from OpenStreetMap…', () => loadAreaSafe(p, true));
    if (!r) return;
    const feats = r.feats;
    session.features = feats;
    if (r.error) {
      session.mode = kind === 'subject' ? 'draw' : 'shape'; session.draft = [];
      session.info = `The free OpenStreetMap building servers did not answer this time, so building outlines are missing. You can carry on: ${kind === 'subject' ? "draw the subject's outline on the map" : 'draw the ' + (kind === 'area' ? 'area' : 'line')}${lidarReady().ok ? ' — LiDAR will find the obstacles when you plan' : ''}. Press Find again to retry. (${r.error.replace(/^Could not load buildings from OpenStreetMap — /, '')})`;
      return;
    }
    if (kind !== 'subject') {
      session.mode = 'shape'; session.draft = [];
      session.info = '';
      return;
    }
    candidates = candidatesAt(p, feats, p.origin).slice(0, 6);
    session.mode = 'subject';
    if (candidates[0]) { subjectFromFeature(p, candidates[0], feats); session.info = ''; }
    else session.info = `No outline found within 60 m (${feats.length} map features loaded). Click the subject on the map, draw its outline, or switch to Area or Corridor for long or open subjects such as bridges.`;
  }

  function setKind(k: ProjectKind) {
    if (!p) return;
    const old = p.kind ?? 'subject';
    if (old !== 'subject') p.shapes = { ...(p.shapes ?? {}), [old]: p.shapeLL ?? [] };
    if (k !== 'subject') p.shapeLL = p.shapes?.[k] ?? [];
    p.kind = k; touch(p);
    session.plan = null; session.draft = []; session.info = '';
    session.mode = k === 'subject' ? (p.subject ? 'browse' : 'subject') : ((p.shapeLL?.length ?? 0) >= (k === 'area' ? 3 : 2) ? 'browse' : 'shape');
  }

  function onpick(ll: LatLon, featureId: string | null) {
    if (!p) return;
    const m = session.mode;
    if (m === 'draw' || m === 'shape') { session.draft = [...session.draft, ll]; return; }
    if (m === 'takeoff') { p.takeoff = { pos: ll, ground: null, name: p.takeoff?.name }; touch(p); session.mode = 'browse'; refresh(); return; }
    if (m === 'courtyard' && p.subject) { p.subject.courtyard = { centre: ll, radius: p.subject.courtyard?.radius ?? 12 }; touch(p); session.mode = 'browse'; return; }
    if (m === 'subject' && session.features) {
      const f = featureId ? session.features.find((x) => x.id === featureId) : candidatesAt(p, session.features, ll)[0];
      if (f) { subjectFromFeature(p, f, session.features); session.plan = null; session.info = ''; }
      return;
    }
    if (featureId && session.obstacles) selected = featureId;
  }

  function finishDraw() {
    if (!p) return;
    if (session.mode === 'shape') {
      if (session.draft.length < minShape) return;
      p.shapeLL = [...session.draft];
    } else {
      if (session.draft.length < 3) return;
      p.subject = { name: p.title, polyLL: [...session.draft], ground: null, wallHeight: 10, topHeight: 15, courtyard: null, tallParts: [] };
    }
    session.draft = []; session.mode = 'browse'; session.info = ''; session.plan = null; touch(p);
  }

  let lidarMsg = $state('');
  async function measureLidar() {
    if (!p?.subject || !p.origin) return;
    lidarMsg = '';
    const c = polyCentroidLL(p, p.subject.polyLL);
    const r = await busy('Reading LiDAR heights from DGT…', async () => {
      const { model, note } = await lidarFor(p, c, 300);
      if (!model) throw new Error(note || 'No LiDAR here.');
      return applySubjectLidar(p, model);
    });
    if (r) { lidarMsg = `Measured from LiDAR: ${r}.`; session.plan = null; }
    else if (r === null) lidarMsg = 'LiDAR has no data inside this outline.';
  }

  async function refresh() {
    if (!p) return;
    const s = await busy('Reading terrain heights…', () => refreshGrounds(p));
    if (s) groundSource = s;
  }

  async function plan() {
    if (!p) return;
    const r = await busy('Planning (reading terrain and buildings)…', () => makePlan(p));
    if (r) { session.plan = r.plan; session.obstacles = r.obstacles; session.planFor = p.id; session.mode = 'browse'; session.extra = []; }
  }

  /** Base mission id for a fix: "R3" stays "R3", split parts "D2" → "D", resumes "S1r40" → "S1". */
  function baseId(id: string) {
    const noResume = id.replace(/r\d+$/, '').replace(/fix$/, '');
    return /^(D|F|A|K)\d+$/.test(noResume) ? noResume.replace(/\d+$/, '') : noResume;
  }

  function apply(w: Warning) {
    if (!p || !w.action) return;
    if (w.action.kind === 'raise') {
      const id = baseId(w.action.mission);
      const eh = { ...(p.options.extraHeight ?? {}) };
      eh[id] = (eh[id] ?? 0) + Math.ceil(w.action.by);
      p.options.extraHeight = eh;
    } else (p.options as Record<string, unknown>)[w.action.key] = w.action.value;
    touch(p);
    plan();
  }

  function setOverride(id: string, h: number | null, removed = false) {
    if (!p) return;
    p.overrides[id] = removed ? { removed: true } : { height: h ?? undefined };
    touch(p); selected = null; plan();
  }

  function fromForecast() {
    if (!p || !session.hours) return;
    const rows = session.hours.filter((h) => h.time.startsWith(p.date) && +h.time.slice(11, 13) >= 10 && +h.time.slice(11, 13) <= 18);
    if (!rows.length) { session.info = `The loaded forecast does not cover ${p.date}.`; return; }
    p.tempC = Math.round(Math.min(...rows.map((r) => r.temp)));
    p.windKmh = Math.round(Math.max(...rows.map((r) => r.wind80)));
    touch(p);
  }

  function savePreset() {
    if (!p || !presetName.trim()) return;
    const name = presetName.trim();
    settings.presets = [...settings.presets.filter((x) => x.name !== name), { name, options: JSON.parse(JSON.stringify({ ...p.options, extraHeight: {}, facadeEdges: [] })) }];
    saveSettings(); presetName = '';
  }
  function usePreset(name: string) {
    const pr = settings.presets.find((x) => x.name === name);
    if (!p || !pr) return;
    p.options = { ...JSON.parse(JSON.stringify(pr.options)), facadeEdges: p.options.facadeEdges ?? [], extraHeight: p.options.extraHeight ?? {} };
    touch(p);
  }

  const sel = $derived(selected && session.obstacles ? session.obstacles.find((o) => o.id === selected) ?? null : null);
  const offset = $derived(p?.subject?.ground != null && p?.takeoff?.ground != null ? p.subject.ground - p.takeoff.ground : null);
  const tallest = $derived(session.obstacles ? [...session.obstacles].sort((a, b) => (b.ground + b.height) - (a.ground + a.height)).slice(0, 8) : []);
  const sides = $derived(p && kind === 'subject' ? outlineSides(p) : []);
  const shapeOk = $derived((p?.shapeLL?.length ?? 0) >= minShape);
  const ready = $derived(!!p?.takeoff && (kind === 'subject' ? !!p?.subject : shapeOk));
  const opt = (k: 'splat' | 'courtyardRing' | 'teleDetail' | 'test' | 'mergeSplat') => p?.options[k] as boolean | undefined;
  const detail = $derived((p?.options.detail as string | undefined) ?? 'high');
  function setOpt(k: string, v: unknown) { if (!p) return; (p.options as Record<string, unknown>)[k] = v; touch(p); }
  function setCine(k: string, v: boolean) { if (!p) return; p.options.cinematic = { ...(p.options.cinematic ?? {}), [k]: v }; touch(p); }
  function toggleSide(i: number, on: boolean) {
    if (!p) return;
    const s = new Set(p.options.facadeEdges ?? []);
    if (on) s.add(i); else s.delete(i);
    setOpt('facadeEdges', [...s].sort((a, b) => a - b));
  }
  function setArea(k: string, v: unknown) { if (!p) return; p.area = { ...(p.area ?? {}), [k]: v }; touch(p); }
  function setCorr(k: string, v: unknown) { if (!p) return; p.corridor = { ...(p.corridor ?? {}), [k]: v }; touch(p); }
  const val = (e: Event) => (e.target as HTMLInputElement).value;
  const chk = (e: Event) => (e.target as HTMLInputElement).checked;
  const hint = $derived<Record<string, string>>({
    subject: 'Click the building on the map to make it the subject.',
    draw: 'Click the corners of the subject, then press Finish.',
    shape: kind === 'area' ? 'Click the corners of the area, then press Finish.' : 'Click points along the centre line (e.g. along the bridge deck), then press Finish.',
    takeoff: 'Click where you will take off.',
    courtyard: 'Click the middle of the open courtyard.',
    browse: session.obstacles ? 'Click a building to correct its height.' : '',
    obstacle: '',
  });
  const CINE: [string, string][] = [['orbit', 'Orbit'], ['reveal', 'Reveal'], ['topDown', 'Top-down rise'], ['pushIn', 'Push-in'], ['pullOut', 'Pull-out'], ['truck', 'Truck (side slide)'], ['crane', 'Crane rise'], ['arc', '90° arc']];
  const cineOn = (k: string) => ((p?.options.cinematic as Record<string, boolean> | undefined)?.[k] ?? ['orbit', 'reveal', 'topDown'].includes(k));
  const KINDS: [ProjectKind, string][] = [['subject', 'Subject'], ['area', 'Area'], ['corridor', 'Corridor']];
</script>

{#if !p}
  <div class="empty"><p>Open or create a project first.</p><button onclick={() => goto('projects')}>Projects</button></div>
{:else}
<div class="plan">
  <aside class="panel">
    <section>
      <div class="seg">
        {#each KINDS as [k, label]}
          <button class:on={kind === k} onclick={() => setKind(k)}>{label}</button>
        {/each}
      </div>
      <div class="muted small">
        {#if kind === 'subject'}One building or monument — rings, cap, façades and video shots.
        {:else if kind === 'area'}A whole site — village, ruins, quarry. Grid or oblique passes that follow the terrain.
        {:else}Something long — bridge, wall, aqueduct, river bank. Passes along a line you draw.{/if}
      </div>
      <h3>1 · {kind === 'subject' ? 'Subject' : kind === 'area' ? 'Area' : 'Corridor'}</h3>
      <div class="row">
        <input placeholder="Name, coordinates or map link" bind:value={query} onkeydown={(e) => e.key === 'Enter' && search()} />
        <button onclick={search}>Find</button>
      </div>
      {#each results as r}<button class="list" onclick={() => choosePlace(r)}>{r.name}</button>{/each}
      {#if session.info}<div class="warn info">{session.info}</div>{/if}

      {#if p.origin && kind === 'subject'}
        <div class="row wrap">
          <button class:on={session.mode === 'subject'} onclick={() => (session.mode = 'subject')}>Pick outline on map</button>
          <button class:on={session.mode === 'draw'} onclick={() => { session.mode = 'draw'; session.draft = []; }}>Draw outline</button>
          {#if session.mode === 'draw'}
            <button disabled={session.draft.length < 3} onclick={finishDraw}>Finish ({session.draft.length})</button>
            <button disabled={!session.draft.length} onclick={() => (session.draft = session.draft.slice(0, -1))}>Undo point</button>
          {/if}
        </div>
        {#if candidates.length > 1 && session.features}
          <div class="muted small">Nearby outlines:</div>
          {#each candidates as c}
            <button class="list" class:on={p.subject?.osmId === c.id} onclick={() => { subjectFromFeature(p, c, session.features!); session.plan = null; }}>{c.name || c.tags.historic || c.tags.man_made || c.tags.building || c.id}</button>
          {/each}
        {/if}
      {/if}
      {#if p.origin && kind !== 'subject'}
        <div class="row wrap">
          <button class:on={session.mode === 'shape'} onclick={() => { session.mode = 'shape'; session.draft = []; }}>{shapeOk ? 'Redraw' : 'Draw'} {kind === 'area' ? 'area' : 'line'}</button>
          {#if session.mode === 'shape'}
            <button disabled={session.draft.length < minShape} onclick={finishDraw}>Finish ({session.draft.length})</button>
            <button disabled={!session.draft.length} onclick={() => (session.draft = session.draft.slice(0, -1))}>Undo point</button>
          {:else if shapeOk}<span class="muted small">{p.shapeLL!.length} points drawn</span>{/if}
        </div>
      {/if}

      {#if kind === 'subject' && p.subject}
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
          <button disabled={!lidarReady().ok || !!session.busy} title={lidarReady().why} onclick={measureLidar}>Measure with LiDAR</button>
          {#if p.subject.lidar}<span class="muted small">heights from LiDAR</span>{/if}
          {#if !lidarReady().ok}<button class="link small" onclick={() => goto('settings')}>{lidarReady().why}</button>{/if}
        </div>
        {#if lidarMsg}<div class="muted small">{lidarMsg}</div>{/if}
        <div class="row wrap">
          <button class:on={session.mode === 'courtyard'} onclick={() => (session.mode = 'courtyard')}>{p.subject.courtyard ? 'Move courtyard' : 'Has a courtyard'}</button>
          {#if p.subject.courtyard}
            <label class="inline">radius <input class="num" type="number" min="3" bind:value={p.subject.courtyard.radius} onchange={() => touch(p)} /> m</label>
            <button class="x" onclick={() => { p.subject!.courtyard = null; touch(p); }}>✕</button>
          {/if}
        </div>
      {/if}
    </section>

    {#if p.origin && (kind === 'subject' ? !!p.subject : shapeOk)}
    <section>
      <h3>2 · Take-off</h3>
      <div class="row wrap">
        <button class:on={session.mode === 'takeoff'} onclick={() => (session.mode = 'takeoff')}>{p.takeoff ? 'Move take-off' : 'Set take-off on map'}</button>
        {#if p.takeoff}<span class="muted small">{p.takeoff.pos.lat.toFixed(6)}, {p.takeoff.pos.lon.toFixed(6)}</span>{/if}
      </div>
      {#if p.takeoff}
        <label>Place name <input bind:value={p.takeoff.name} placeholder="e.g. garden south of the castle" onchange={() => touch(p)} /></label>
        <div class="row wrap small">
          {#if kind === 'subject'}<span>Subject ground <b>{p.subject?.ground ?? '—'}</b> m</span>{/if}
          <span>Take-off ground <b>{p.takeoff.ground ?? '—'}</b> m</span>
          <button onclick={refresh}>Read terrain</button>
        </div>
        {#if offset != null && kind === 'subject'}<div class="muted small">Heights shift by {offset >= 0 ? '+' : ''}{offset.toFixed(1)} m{groundSource ? ` · ${groundSource}` : ''}</div>{/if}
      {/if}
    </section>

    <section>
      <h3>3 · What to capture</h3>
      {#if settings.presets.length}
        <label>Preset
          <select onchange={(e) => usePreset((e.target as HTMLSelectElement).value)}>
            <option value="">— choose —</option>
            {#each settings.presets as pr}<option value={pr.name}>{pr.name}</option>{/each}
          </select></label>
      {/if}
      {#if kind === 'subject'}
        <label>Detail
          <select value={detail} onchange={(e) => setOpt('detail', val(e))}>
            <option value="quick">Quick (one battery, 2 rings)</option><option value="standard">Standard (3 rings)</option>
            <option value="high">High (4 rings + cap)</option><option value="maximum">Maximum (5 rings + cap)</option>
          </select></label>
        <div class="checks">
          <label><input type="checkbox" checked={opt('splat') ?? true} onchange={(e) => setOpt('splat', chk(e))} /> Splat rings</label>
          <label><input type="checkbox" checked={opt('courtyardRing') ?? true} onchange={(e) => setOpt('courtyardRing', chk(e))} /> Courtyard ring</label>
          <label><input type="checkbox" checked={opt('teleDetail') ?? true} onchange={(e) => setOpt('teleDetail', chk(e))} /> 70 mm detail ring</label>
          <label><input type="checkbox" checked={opt('mergeSplat') ?? true} onchange={(e) => setOpt('mergeSplat', chk(e))} /> Splat in one file if it fits</label>
        </div>
        {#if sides.length}
          <div class="sub">Façade scan — sides to fly square-on</div>
          <div class="checks">
            {#each sides.slice(0, 10) as s}
              <label><input type="checkbox" checked={(p.options.facadeEdges ?? []).includes(s.i)} onchange={(e) => toggleSide(s.i, chk(e))} /> Side {s.i + 1} · {Math.round(s.length)} m · faces {s.faces}</label>
            {/each}
          </div>
          {#if (p.options.facadeEdges ?? []).length}
            <label class="inline">Distance from wall <input class="num" type="number" min="0" value={p.options.facadeStandoff ?? 0} onchange={(e) => setOpt('facadeStandoff', +val(e))} /> m (0 = automatic)</label>
          {/if}
        {/if}
        <div class="sub">Video shots</div>
        <div class="checks">
          {#each CINE as [k, label]}<label><input type="checkbox" checked={cineOn(k)} onchange={(e) => setCine(k, chk(e))} /> {label}</label>{/each}
        </div>
      {:else if kind === 'area'}
        <label>Pattern
          <select value={p.area?.pattern ?? DEFAULT_AREA.pattern} onchange={(e) => setArea('pattern', val(e))}>
            <option value="grid">Grid (straight down — maps, orthophoto)</option>
            <option value="crosshatch">Crosshatch (two passes, angled — 3D)</option>
            <option value="oblique4">Oblique, 4 directions (45° — best 3D)</option>
            <option value="oblique5">Oblique 4 + straight down (most complete)</option>
          </select></label>
        <label class="inline">Height above ground <input class="num" type="number" min="20" max="120" value={p.area?.agl ?? DEFAULT_AREA.agl} onchange={(e) => setArea('agl', +val(e))} /> m</label>
      {:else}
        <label class="inline">Corridor width <input class="num" type="number" min="5" value={p.corridor?.width ?? DEFAULT_CORRIDOR.width} onchange={(e) => setCorr('width', +val(e))} /> m</label>
        <label class="inline">Height above ground <input class="num" type="number" min="20" max="120" value={p.corridor?.agl ?? DEFAULT_CORRIDOR.agl} onchange={(e) => setCorr('agl', +val(e))} /> m</label>
        <label class="inline"><input type="checkbox" checked={p.corridor?.oblique ?? DEFAULT_CORRIDOR.oblique} onchange={(e) => setCorr('oblique', chk(e))} /> Angled from both sides (best for 3D)</label>
      {/if}
      <label class="inline"><input type="checkbox" checked={opt('test') ?? true} onchange={(e) => setOpt('test', chk(e))} /> Include 4-point loading test</label>

      <div class="sub">Day and conditions</div>
      <div class="row">
        <label>Date <input type="date" bind:value={p.date} onchange={() => touch(p)} /></label>
        <label>Light <select bind:value={p.sunny} onchange={() => touch(p)}><option value={true}>Clear</option><option value={false}>Overcast</option></select></label>
      </div>
      <div class="row end">
        <label>Coldest (°C) <input type="number" value={p.tempC ?? ''} placeholder="—" onchange={(e) => { p.tempC = val(e) === '' ? null : +val(e); touch(p); }} /></label>
        <label>Wind at 80 m (km/h) <input type="number" value={p.windKmh ?? ''} placeholder="—" onchange={(e) => { p.windKmh = val(e) === '' ? null : +val(e); touch(p); }} /></label>
        <button disabled={!session.hours} title={session.hours ? 'Fill from the loaded forecast for this date' : 'Load the forecast on the Light & weather page first'} onclick={fromForecast}>From forecast</button>
      </div>
      <div class="muted small">Cold and wind shorten the battery time used to split the flights.</div>
      <button class="primary" disabled={!ready || !!session.busy} onclick={plan}>Plan the missions</button>
      <div class="row"><input placeholder="Save these settings as a preset…" bind:value={presetName} /><button disabled={!presetName.trim()} onclick={savePreset}>Save preset</button></div>
    </section>
    {/if}

    {#if session.plan && session.planFor === p.id}
    <section>
      <h3>Result</h3>
      {#each session.plan.missions as m}
        <label class="mission"><input type="checkbox" checked={session.visible[m.id] ?? /^(S|A|K|F|T0)/.test(m.id)} onchange={(e) => (session.visible[m.id] = chk(e))} />
          <span class="dot" style:background={missionColor(m.id)}></span><b>{m.id}</b> {m.name}
          <span class="muted small">{m.wps.length} pts · {fmtDuration(missionTiming(m, { takeoff: session.plan.takeoff.pos, rthHeight: session.plan.options.rthHeight }).duration)}</span></label>
      {/each}
      {#each session.plan.warnings as w}
        <div class="warn {w.level}">{w.message}{#if w.fix}<div class="small">{w.fix}</div>{/if}
          {#if w.action}<div><button class="small" onclick={() => apply(w)}>{w.action.kind === 'raise' ? `Raise ${baseId(w.action.mission)} by ${Math.ceil(w.action.by)} m and replan` : 'Apply fix and replan'}</button></div>{/if}</div>
      {/each}
      {#if p.options.extraHeight && Object.values(p.options.extraHeight).some((v) => v)}
        <div class="muted small">Raised by fixes: {Object.entries(p.options.extraHeight).filter(([, v]) => v).map(([k, v]) => `${k} +${v} m`).join(', ')}
          <button class="link" onclick={() => { p.options.extraHeight = {}; touch(p); plan(); }}>reset</button></div>
      {/if}
      {#if tallest.length}
        <div class="muted small">Tallest things around (click one to correct it):</div>
        {#each tallest as o}<button class="list small" onclick={() => (selected = o.id)}>{o.name} · {Math.round(o.height)} m{o.estimated ? ' (estimate)' : ''}</button>{/each}
      {/if}
      <div class="row wrap"><button class="primary" onclick={() => goto('missions')}>Export</button><button onclick={() => goto('view3d')}>3D view</button><button onclick={() => goto('controller')}>Load onto controller</button></div>
    </section>
    {/if}
  </aside>

  <div class="mapwrap">
    <MapView centre={p.origin} origin={p.origin} features={session.features} obstacles={session.planFor === p.id ? session.obstacles : null}
      subjectLL={kind === 'subject' ? p.subject?.polyLL ?? null : kind === 'area' ? p.shapeLL ?? null : null}
      lineLL={kind === 'corridor' ? p.shapeLL ?? null : null}
      draft={session.draft} takeoff={p.takeoff?.pos ?? null} courtyard={kind === 'subject' ? p.subject?.courtyard ?? null : null}
      plan={session.planFor === p.id ? session.plan : null} visible={session.visible} {onpick} flyNonce={session.flyNonce} />
    {#if p.origin && hint[session.mode]}<div class="hint">{hint[session.mode]}</div>{/if}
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
  .plan { position: absolute; inset: 0; display: grid; grid-template-columns: minmax(330px, 420px) 1fr; }
  .panel { overflow-y: auto; padding: 12px 14px; border-right: 1px solid var(--line); }
  section { border-bottom: 1px solid var(--line); padding: 10px 0 14px; display: grid; gap: 8px; }
  h3 { margin: 0; font-size: 15px; }
  .sub { font-size: 13px; font-weight: 600; margin-top: 4px; }
  .seg { display: flex; }
  .seg button { flex: 1; border-radius: 0; }
  .seg button:first-child { border-radius: 8px 0 0 8px; }
  .seg button:last-child { border-radius: 0 8px 8px 0; }
  .row.end { align-items: flex-end; }
  .mapwrap { position: relative; min-height: 0; }
  .hint { position: absolute; top: 10px; left: 50%; transform: translateX(-50%); background: var(--ink); color: var(--bg); padding: 6px 12px; border-radius: 8px; font-size: 13px; z-index: 2; }
  .editor { position: absolute; bottom: 14px; left: 14px; right: 60px; background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; display: grid; gap: 6px; z-index: 2; }
  .checks { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; font-size: 14px; }
  .mission { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; font-size: 14px; }
  .dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
  .warn button { margin-top: 6px; }
  .link { background: none; border: none; color: var(--accent, #4dabf7); padding: 0 4px; text-decoration: underline; cursor: pointer; }
  .empty { padding: 40px; }
</style>
