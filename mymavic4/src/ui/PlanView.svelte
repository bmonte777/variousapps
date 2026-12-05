<script lang="ts">
  import MapView from './MapView.svelte';
  import { current, touch, settings, saveSettings, type ProjectKind } from '../lib/state.svelte';
  import { session, busy } from '../lib/session.svelte';
  import { searchPlaces } from '../lib/services';
  import { loadAreaSafe, candidatesAt, subjectFromFeature, refreshGrounds, makePlan, outlineSides, lidarFor, applySubjectLidar, polyCentroidLL, suggestStart, sunAtStart, startDate, runCoverage, fillGaps } from '../lib/planner';
  import { lidarReady } from '../lib/lidar';
  import { pickFile } from '../lib/platform';
  import {
    fmtDuration, missionTiming, DEFAULT_AREA, DEFAULT_CORRIDOR, DEFAULT_PANO, CAMERA_MODES, FORMAT_LABEL, SUBJECT_PRESETS, LocalFrame, bearing, dist,
    advise, flightVerdict, rowsBetween, meanBearing, parseKml, kmlText, gsdAt, distanceForGsd, heightForGsd, fmtGsd, panoRows,
    type Place, type OsmFeature, type LatLon, type Warning, type CameraMode, type PhotoFormat, type ShotKind, type SubjectPreset,
  } from '../lib/engine';
  import { missionColor } from '../lib/colors';
  import Icon, { type IconName } from './Icon.svelte';
  import type { MapMode } from '../lib/session.svelte';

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
  const panoKind = $derived(p?.pano?.kind ?? DEFAULT_PANO.kind);
  const minShape = $derived(kind === 'area' ? 3 : kind === 'pano' ? (panoKind === 'spot' ? 1 : 2) : 2);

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
    p.kind = k;
    if (p.presetId && SUBJECT_PRESETS.find((x) => x.id === p.presetId)?.kind !== k) p.presetId = undefined;
    touch(p);
    session.plan = null; session.draft = []; session.info = '';
    session.mode = k === 'subject' ? (p.subject ? 'browse' : 'subject') : ((p.shapeLL?.length ?? 0) >= (k === 'area' ? 3 : k === 'pano' ? 1 : 2) ? 'browse' : 'shape');
  }

  /** Subject type: sets the planning mode and sensible options. */
  function applyType(id: string) {
    if (!p) return;
    const pr: SubjectPreset | undefined = SUBJECT_PRESETS.find((x) => x.id === id);
    p.presetId = id || undefined;
    if (!pr) { touch(p); return; }
    if ((p.kind ?? 'subject') !== pr.kind) setKind(pr.kind);
    const { cinematic, cameraMode, ...rest } = pr.options;
    p.options = { ...p.options, ...rest, ...(cameraMode ? { cameraMode } : {}), ...(cinematic ? { cinematic: { orbit: false, reveal: false, topDown: false, pushIn: false, pullOut: false, truck: false, crane: false, arc: false, ...cinematic } } : {}) };
    if (pr.facades && sides.length) {
      const longest = [...sides].sort((a, b) => b.length - a.length).slice(0, pr.facades).map((x) => x.i);
      p.options.facadeEdges = longest;
    }
    if (pr.area) p.area = { ...(p.area ?? {}), ...pr.area };
    if (pr.corridor) p.corridor = { ...(p.corridor ?? {}), ...pr.corridor };
    session.plan = null;
    touch(p);
  }

  async function importKml() {
    if (!p) return;
    const f = await busy('Opening…', () => pickFile(['kml', 'kmz'], 'Choose a KML or KMZ outline'));
    if (!f) return;
    try {
      const k = parseKml(kmlText(f.data));
      const pts = kind === 'area' ? k.polygons[0]?.pts : (k.lines[0]?.pts ?? k.polygons[0]?.pts);
      if (!pts?.length) { session.info = `No ${kind === 'area' ? 'polygon' : 'line'} found in ${f.name}.`; return; }
      p.shapeLL = pts;
      if (!p.origin) { const c = pts.reduce((a, q) => ({ lat: a.lat + q.lat / pts.length, lon: a.lon + q.lon / pts.length }), { lat: 0, lon: 0 }); p.origin = c; session.flyNonce++; }
      else { p.origin = pts.reduce((a, q) => ({ lat: a.lat + q.lat / pts.length, lon: a.lon + q.lon / pts.length }), { lat: 0, lon: 0 }); session.flyNonce++; }
      session.mode = 'browse'; session.plan = null;
      session.info = `Imported ${pts.length} points from ${f.name}${(kind === 'area' ? k.polygons[0]?.name : k.lines[0]?.name) ? ` (“${kind === 'area' ? k.polygons[0].name : k.lines[0]?.name}”)` : ''}.`;
      touch(p);
      if (!session.features) { const r = await busy('Loading buildings around it…', () => loadAreaSafe(p, true)); if (r) session.features = r.feats; }
    } catch (e) { session.info = `Could not read ${f.name}: ${(e as Error).message}`; }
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
    if (m === 'aim' && p.shapeLL?.length) {
      const fr = new LocalFrame(p.origin!);
      const a = fr.toXY(p.shapeLL[0]), b = fr.toXY(ll);
      setPano('look', Math.round(((bearing(a, b) % 360) + 360) % 360));
      setPano('sceneDistance', Math.max(50, Math.round(dist(a, b))));
      session.mode = 'browse';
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

  // ---------------- Splat coverage
  async function checkCoverage() {
    if (!p || !session.plan || !session.obstacles) return;
    const plan0 = session.plan, obs = session.obstacles;
    const st = await busy('Building the 3D model for the coverage check…', () => runCoverage(p, plan0, obs, session.extra, undefined, (m) => (session.busy = m)));
    if (st) { session.coverage = st; session.showCoverage = true; }
  }
  async function addGapFlight() {
    if (!p || !session.plan || !session.obstacles || !session.coverage) return;
    const r = fillGaps(session.plan, session.obstacles, session.coverage);
    if (!r) { session.info = 'No extra viewpoints with room to fly were found for the weak spots (they may be too enclosed). Consider lowering the clearance settings or adding a ring by hand.'; return; }
    session.plan = { ...session.plan, missions: [...session.plan.missions.filter((m) => !/^G\d*$/.test(m.id)), ...r.missions], warnings: [...session.plan.warnings.filter((w) => !/^G\d*$/.test(w.mission ?? '')), ...r.warnings] };
    for (const m of r.missions) session.visible[m.id] = true;
    await checkCoverage();
  }
  const covPts = $derived.by(() => {
    const st = session.coverage;
    if (!st || !session.showCoverage || !p?.origin || !session.plan || st.planCreated !== session.plan.createdAt) return null;
    const fr = new LocalFrame(session.plan.origin);
    return st.result.samples.map((smp, i) => { const ll = fr.toLL(smp); return [ll.lon, ll.lat, st.result.cls[i]] as [number, number, string]; });
  });
  const covRes = $derived(session.coverage && session.plan && session.coverage.planCreated === session.plan.createdAt ? session.coverage.result : null);
  const pct = (v: number) => `${Math.round(v * 100)} %`;
  const w = (v: number) => `${(v * 100).toFixed(1)}%`;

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
    p.windDir = meanBearing(rows.map((r) => r.dir80).filter((d): d is number => d != null));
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
  function setPano(k: string, v: unknown) { if (!p) return; p.pano = { ...(p.pano ?? {}), [k]: v }; touch(p); }
  function setCapture(k: string, v: unknown) { if (kind === 'area') setArea(k, v); else if (kind === 'corridor') setCorr(k, v); }
  const cap = $derived(kind === 'area' ? { ...DEFAULT_AREA, ...(p?.area ?? {}) } : { ...DEFAULT_CORRIDOR, ...(p?.corridor ?? {}) });
  const camMode = $derived<CameraMode>((p?.options.cameraMode as CameraMode | undefined) ?? 'wide25');
  const fmt = $derived<PhotoFormat>((p?.options.photoFormat as PhotoFormat | undefined) ?? 'jpg');
  const pano = $derived({ ...DEFAULT_PANO, ...(p?.pano ?? {}) });

  // Live readouts.
  const aglNow = $derived(kind === 'area' || kind === 'corridor' ? (cap.targetGsdMm ? Math.round(heightForGsd(camMode, cap.targetGsdMm, kind === 'area' ? (cap as typeof DEFAULT_AREA).pattern === 'crosshatch' ? -60 : (cap as typeof DEFAULT_AREA).pattern === 'oblique4' ? -45 : -90 : (cap as typeof DEFAULT_CORRIDOR).oblique ? -45 : -90)) : cap.agl) : 0);
  const gsdNow = $derived(kind === 'area' || kind === 'corridor' ? gsdAt(camMode, aglNow) : 0);
  const panoRowsNow = $derived(kind === 'pano' ? panoRows(pano.mode, pano.topPitch, pano.bottomPitch, pano.overlap) : []);
  const sunNow = $derived(p ? sunAtStart(p) : null);
  const best = $derived(p?.origin ? suggestStart(p) : null);
  const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const planMinutes = $derived(session.plan && session.planFor === p?.id ? session.plan.missions.reduce((t, m) => t + missionTiming(m, { takeoff: session.plan!.takeoff.pos, rthHeight: session.plan!.options.rthHeight }).duration, 0) / 60 + 4 * Math.max(0, session.plan.missions.length - 1) : 60);
  const verdict = $derived(p && session.hours ? flightVerdict(rowsBetween(session.hours, p.date, p.startTime ?? '11:00', hhmm(new Date(startDate(p).getTime() + planMinutes * 60_000)))) : null);
  const shotKind = $derived<ShotKind>(kind === 'pano' ? 'pano' : kind === 'subject' ? 'splat' : cap.capture === 'flythrough' ? 'map-fly' : 'map-stop');
  const expo = $derived(sunNow ? advise({ sunElevation: sunNow.elevation, sky: p?.sunny ? 'clear' : 'overcast', kind: shotKind, mode: kind === 'pano' ? pano.mode : camMode, speed: 8, gsdMm: gsdNow || 20, nds: settings.nds, cpl: settings.cpl }) : null);
  const expoVideo = $derived(sunNow && kind === 'subject' ? advise({ sunElevation: sunNow.elevation, sky: p?.sunny ? 'clear' : 'overcast', kind: 'video', mode: 'wide25', fps: settings.fps, nds: settings.nds, cpl: settings.cpl }) : null);
  const val = (e: Event) => (e.target as HTMLInputElement).value;
  const chk = (e: Event) => (e.target as HTMLInputElement).checked;
  const hint = $derived<Record<string, string>>({
    subject: 'Click the building on the map to make it the subject.',
    draw: 'Click the corners of the subject, then press Finish.',
    shape: kind === 'area' ? 'Click the corners of the area, then press Finish.' : kind === 'pano' ? (panoKind === 'spot' ? 'Click where the drone should hover, then press Finish.' : 'Click the start and end of the line the drone slides along, then press Finish.') : 'Click points along the centre line (e.g. along the bridge deck), then press Finish.',
    aim: 'Click the middle of the scene to face it.',
    takeoff: 'Click where you will take off.',
    courtyard: 'Click the middle of the open courtyard.',
    browse: session.obstacles ? 'Click a building to correct its height.' : '',
    obstacle: '',
  });
  const CINE: [string, string][] = [['orbit', 'Orbit'], ['reveal', 'Reveal'], ['topDown', 'Top-down rise'], ['pushIn', 'Push-in'], ['pullOut', 'Pull-out'], ['truck', 'Truck (side slide)'], ['crane', 'Crane rise'], ['arc', '90° arc']];
  const cineOn = (k: string) => ((p?.options.cinematic as Record<string, boolean> | undefined)?.[k] ?? ['orbit', 'reveal', 'topDown'].includes(k));
  const KINDS: [ProjectKind, string][] = [['subject', 'Subject'], ['area', 'Area'], ['corridor', 'Corridor'], ['pano', 'Panorama']];

  // Floating layout: tool rail (left), plan card (right), mission strip (bottom).
  let collapsed = $state(false);
  type Tool = { mode: MapMode; icon: IconName; label: string; title: string };
  const tools = $derived.by<Tool[]>(() => {
    if (!p?.origin) return [];
    const t: Tool[] = [{ mode: 'browse', icon: 'pointer', label: 'Move', title: 'Move the map; tap a building to correct its height' }];
    if (kind === 'subject') {
      t.push({ mode: 'subject', icon: 'mapPin', label: 'Pick', title: 'Pick the subject outline on the map' });
      t.push({ mode: 'draw', icon: 'pencil', label: 'Outline', title: 'Draw the subject outline' });
      if (p.subject) t.push({ mode: 'courtyard', icon: 'circleDashed', label: 'Courtyard', title: 'Place the open courtyard' });
    } else {
      const spot = kind === 'pano' && panoKind === 'spot';
      t.push({ mode: 'shape', icon: kind === 'area' ? 'polygon' : spot ? 'crosshair' : 'route', label: kind === 'area' ? 'Area' : spot ? 'Spot' : 'Line', title: hint.shape });
      if (kind === 'pano' && shapeOk) t.push({ mode: 'aim', icon: 'target', label: 'Aim', title: 'Aim the camera at a point' });
    }
    if (kind === 'subject' ? !!p.subject : shapeOk) t.push({ mode: 'takeoff', icon: 'planeDeparture', label: 'Take-off', title: 'Set where you take off' });
    return t;
  });
  function useTool(m: MapMode) {
    if (session.mode !== m && (m === 'draw' || m === 'shape')) session.draft = [];
    session.mode = m;
  }
  const drawing = $derived(session.mode === 'draw' || session.mode === 'shape');
  const hasPlan = $derived(!!session.plan && session.planFor === p?.id);
  // Fade the mission strip's right edge only when it scrolls.
  let chipsOver = $state(false);
  function overflow(node: HTMLElement) {
    const check = () => (chipsOver = node.scrollWidth > node.clientWidth + 1 && node.scrollLeft + node.clientWidth < node.scrollWidth - 1);
    const ro = new ResizeObserver(check); ro.observe(node);
    node.addEventListener('scroll', check, { passive: true });
    return { destroy: () => { ro.disconnect(); node.removeEventListener('scroll', check); } };
  }
</script>

{#if !p}
  <div class="empty float"><p>Open or create a project first.</p><button class="primary" onclick={() => goto('projects')}>Projects</button></div>
{:else}
<div class="plan" class:collapsed class:hasplan={hasPlan}>
  <div class="mapwrap">
    <MapView centre={p.origin} origin={p.origin} features={session.features} obstacles={session.planFor === p.id ? session.obstacles : null}
      subjectLL={kind === 'subject' ? p.subject?.polyLL ?? null : kind === 'area' ? p.shapeLL ?? null : null}
      lineLL={kind === 'corridor' || (kind === 'pano' && panoKind === 'line') ? p.shapeLL ?? null : null}
      draft={session.draft} takeoff={p.takeoff?.pos ?? null} courtyard={kind === 'subject' ? p.subject?.courtyard ?? null : kind === 'pano' && panoKind === 'spot' && p.shapeLL?.[0] ? { centre: p.shapeLL[0], radius: 4 } : null}
      plan={hasPlan ? session.plan : null} visible={session.visible} {onpick} flyNonce={session.flyNonce} coverage={covPts} />
  </div>

  {#if tools.length > 1}
    <div class="rail float" role="toolbar" aria-label="Map tools">
      {#each tools as t}
        <button class:on={session.mode === t.mode} onclick={() => useTool(t.mode)} title={t.title} aria-pressed={session.mode === t.mode}>
          <Icon name={t.icon} size={19} /><span>{t.label}</span>
        </button>
      {/each}
    </div>
  {/if}

  {#if p.origin && hint[session.mode]}
    <div class="hintwrap"><div class="hint float" role="status">
      <span>{hint[session.mode]}</span>
      {#if drawing}
        <button class="pill" disabled={!session.draft.length} onclick={() => (session.draft = session.draft.slice(0, -1))}><Icon name="undo" size={15} /> Undo</button>
        <button class="pill primary" disabled={session.draft.length < minShape} onclick={finishDraw}><Icon name="check" size={15} /> Finish ({session.draft.length})</button>
      {/if}
      {#if session.mode !== 'browse'}<button class="pill icon" title="Stop" aria-label="Stop" onclick={() => { session.mode = 'browse'; session.draft = []; }}><Icon name="x" size={15} /></button>{/if}
    </div></div>
  {/if}

  {#if collapsed}
    <button class="reopen float" onclick={() => (collapsed = false)} title="Show the plan panel"><Icon name="expand" size={18} /> Plan</button>
  {/if}

  <aside class="card float" aria-label="Plan">
    <div class="cardhead">
      <b>{p.title || 'Plan'}</b>
      <button class="icon" onclick={() => (collapsed = true)} title="Hide the plan panel" aria-label="Hide the plan panel"><Icon name="collapse" size={18} /></button>
    </div>
    <div class="cardbody">
    <section>
      <div class="seg">
        {#each KINDS as [k, label]}
          <button class:on={kind === k} onclick={() => setKind(k)}>{label}</button>
        {/each}
      </div>
      <div class="muted small">
        {#if kind === 'subject'}One building or monument — rings, cap, façades and video shots.
        {:else if kind === 'area'}A whole site — village, ruins, quarry. Grid or oblique passes that follow the terrain.
        {:else if kind === 'corridor'}Something long — bridge, wall, aqueduct, river bank. Passes along a line you draw.
        {:else}Super-resolution panorama with the 70 mm or 168 mm lens: a line the drone slides along, or one spot.{/if}
      </div>
      <label>Type
        <select value={p.presetId ?? ''} onchange={(e) => applyType((e.target as HTMLSelectElement).value)}>
          <option value="">— any —</option>
          {#each SUBJECT_PRESETS as pr}<option value={pr.id}>{pr.label}</option>{/each}
        </select></label>
      {#if p.presetId}<div class="muted small">{SUBJECT_PRESETS.find((x) => x.id === p.presetId)?.hint}</div>{/if}
      <h3>1 · {kind === 'subject' ? 'Subject' : kind === 'area' ? 'Area' : kind === 'corridor' ? 'Corridor' : 'Panorama'}</h3>
      <div class="row">
        <input placeholder="Name, coordinates or map link" bind:value={query} onkeydown={(e) => e.key === 'Enter' && search()} />
        <button onclick={search}><Icon name="search" size={16} /> Find</button>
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
          {#if kind === 'pano'}
            <div class="seg small2">
              <button class:on={panoKind === 'line'} onclick={() => { setPano('kind', 'line'); session.mode = 'shape'; session.draft = []; }}>Line (slide sideways)</button>
              <button class:on={panoKind === 'spot'} onclick={() => { setPano('kind', 'spot'); session.mode = 'shape'; session.draft = []; }}>Spot (turn around)</button>
            </div>
          {/if}
          <button class:on={session.mode === 'shape'} onclick={() => { session.mode = 'shape'; session.draft = []; }}>{shapeOk ? 'Redraw' : 'Draw'} {kind === 'area' ? 'area' : kind === 'pano' && panoKind === 'spot' ? 'point' : 'line'}</button>
          {#if kind === 'area' || kind === 'corridor'}<button onclick={importKml}>Import KML/KMZ</button>{/if}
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
            <button class="x" title="Remove" aria-label="Remove {t.name || 'tower'}" onclick={() => { p.subject!.tallParts.splice(i, 1); touch(p); }}><Icon name="x" size={16} /></button></div>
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
            <button class="x" title="Remove the courtyard" aria-label="Remove the courtyard" onclick={() => { p.subject!.courtyard = null; touch(p); }}><Icon name="x" size={16} /></button>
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
      {#if kind !== 'pano'}
        <div class="row wrap">
          <label>Camera
            <select value={camMode} onchange={(e) => setOpt('cameraMode', val(e))}>
              {#each Object.values(CAMERA_MODES).filter((m) => kind === 'subject' ? m.camera === 'wide' : true) as m}<option value={m.id}>{m.label}</option>{/each}
            </select></label>
          <label>Format
            <select value={fmt} onchange={(e) => setOpt('photoFormat', val(e))}>
              {#each Object.entries(FORMAT_LABEL) as [k, l]}<option value={k}>{l}</option>{/each}
            </select></label>
        </div>
        <div class="muted small">Up to one photo every {fmt === 'jpg' ? CAMERA_MODES[camMode].intervalJpg : CAMERA_MODES[camMode].intervalRaw} s · about {fmt === 'jpg' ? CAMERA_MODES[camMode].mbJpg : fmt === 'raw' ? CAMERA_MODES[camMode].mbRaw : CAMERA_MODES[camMode].mbJpg + CAMERA_MODES[camMode].mbRaw} MB each.</div>
      {/if}
      {#if kind === 'subject'}
        <label class="inline">Wanted detail on the walls <input class="num" type="number" min="1" step="0.5" value={p.options.targetGsdMm ? (p.options.targetGsdMm as number) / 10 : ''} placeholder="auto" onchange={(e) => setOpt('targetGsdMm', val(e) === '' ? null : +val(e) * 10)} /> cm/px
          {#if p.options.targetGsdMm}<span class="muted small">→ about {Math.round(distanceForGsd(camMode, p.options.targetGsdMm as number))} m from the walls</span>{/if}</label>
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
            <option value="spiral">Spiral (straight down, round sites)</option>
            <option value="spiral3d">Spiral 3D (straight down + 4 angled spirals)</option>
          </select></label>
        <label class="inline">Height above ground <input class="num" type="number" min="20" max="120" value={p.area?.agl ?? DEFAULT_AREA.agl} disabled={!!cap.targetGsdMm} onchange={(e) => setArea('agl', +val(e))} /> m</label>
      {:else if kind === 'corridor'}
        <label class="inline">Corridor width <input class="num" type="number" min="5" value={p.corridor?.width ?? DEFAULT_CORRIDOR.width} onchange={(e) => setCorr('width', +val(e))} /> m</label>
        <label class="inline">Height above ground <input class="num" type="number" min="20" max="120" value={p.corridor?.agl ?? DEFAULT_CORRIDOR.agl} onchange={(e) => setCorr('agl', +val(e))} /> m</label>
        <label class="inline"><input type="checkbox" checked={p.corridor?.oblique ?? DEFAULT_CORRIDOR.oblique} onchange={(e) => setCorr('oblique', chk(e))} /> Angled from both sides (best for 3D)</label>
      {/if}
      {#if kind === 'area' || kind === 'corridor'}
        <label class="inline">Or wanted detail <input class="num" type="number" min="0.5" step="0.1" value={cap.targetGsdMm ? cap.targetGsdMm / 10 : ''} placeholder="—" onchange={(e) => setCapture('targetGsdMm', val(e) === '' ? null : +val(e) * 10)} /> cm/px <span class="muted small">(sets the height)</span></label>
        <div class="muted small">At {aglNow} m: about {fmtGsd(gsdNow)} · {Math.round(cap.overlapFront * 100)} % front / {Math.round(cap.overlapSide * 100)} % side overlap.</div>
        <div class="row wrap">
          <label class="inline"><input type="radio" name="cap" checked={cap.capture !== 'flythrough'} onchange={() => setCapture('capture', 'stop')} /> Stop at each photo (safest)</label>
          <label class="inline"><input type="radio" name="cap" checked={cap.capture === 'flythrough'} onchange={() => setCapture('capture', 'flythrough')} /> Fly through, timed photos (2–3× faster)</label>
        </div>
        <label class="inline"><input type="checkbox" checked={cap.windAware !== false} onchange={(e) => setCapture('windAware', chk(e))} /> Turn lines to fly with the wind when it is windy{p.windDir != null ? ` (forecast: from ${p.windDir}°)` : ''}</label>
      {/if}
      {#if kind === 'pano'}
        <label>Camera
          <select value={pano.mode} onchange={(e) => setPano('mode', val(e))}>
            {#each Object.values(CAMERA_MODES) as m}<option value={m.id}>{m.label}</option>{/each}
          </select></label>
        <div class="row wrap">
          <label class="inline">Height above ground <input class="num" type="number" min="10" max="120" value={pano.agl} onchange={(e) => setPano('agl', +val(e))} /> m</label>
          <label class="inline">Overlap <input class="num" type="number" min="15" max="60" value={Math.round(pano.overlap * 100)} onchange={(e) => setPano('overlap', +val(e) / 100)} /> %</label>
        </div>
        <div class="row wrap">
          <label class="inline">Facing <input class="num" type="number" min="0" max="359" value={pano.look ?? ''} placeholder={panoKind === 'line' ? 'square' : 'N'} onchange={(e) => setPano('look', val(e) === '' ? null : +val(e))} /> °</label>
          <button disabled={!shapeOk} class:on={session.mode === 'aim'} onclick={() => (session.mode = 'aim')}>Aim at a point</button>
          {#if panoKind === 'line' && pano.look == null}
            <select value={pano.side} onchange={(e) => setPano('side', val(e))}><option value="right">right of the line</option><option value="left">left of the line</option></select>
          {/if}
        </div>
        <label class="inline">Distance to the scene <input class="num" type="number" min="30" value={pano.sceneDistance} onchange={(e) => setPano('sceneDistance', +val(e))} /> m</label>
        <div class="row wrap">
          <label class="inline">Top edge <input class="num" type="number" min="-80" max="30" value={pano.topPitch} onchange={(e) => setPano('topPitch', +val(e))} /> °</label>
          <label class="inline">Bottom edge <input class="num" type="number" min="-90" max="20" value={pano.bottomPitch} onchange={(e) => setPano('bottomPitch', +val(e))} /> °</label>
          {#if panoKind === 'spot'}<label class="inline">Across <input class="num" type="number" min="10" max="360" value={pano.span} onchange={(e) => setPano('span', +val(e))} /> °</label>{/if}
        </div>
        <div class="muted small">{panoRowsNow.length} row(s) at {panoRowsNow.join('°, ')}°.</div>
      {/if}
      <label class="inline"><input type="checkbox" checked={opt('test') ?? true} onchange={(e) => setOpt('test', chk(e))} /> Include 4-point loading test</label>
      <label class="inline"><input type="checkbox" checked={!!p.options.packFlights} onchange={(e) => setOpt('packFlights', chk(e))} /> Chain short flights into fewer batteries</label>

      <div class="sub">Day and conditions</div>
      <div class="row">
        <label>Date <input type="date" bind:value={p.date} onchange={() => touch(p)} /></label>
        <label>Light <select bind:value={p.sunny} onchange={() => touch(p)}><option value={true}>Clear</option><option value={false}>Overcast</option></select></label>
      </div>
      <div class="row end">
        <label>Start <input type="time" value={p.startTime ?? '11:00'} onchange={(e) => { p.startTime = val(e); touch(p); }} /></label>
        {#if best}<button title={best.reason} onclick={() => { p.startTime = hhmm(best.time); touch(p); }}>Best: {hhmm(best.time)}</button>{/if}
      </div>
      {#if best}<div class="muted small">{best.reason}{sunNow ? ` · sun at your start: ${sunNow.elevation.toFixed(0)}° high` : ''}</div>{/if}
      {#if verdict}<div class="warn {verdict.verdict === 'good' ? 'good' : verdict.verdict === 'marginal' ? 'caution' : 'danger'}"><b>{verdict.label}</b> — {verdict.reasons.join('; ')}{verdict.windFrom != null ? ` · wind from ${verdict.windFrom}°` : ''}</div>{/if}
      <div class="row end">
        <label>Coldest (°C) <input type="number" value={p.tempC ?? ''} placeholder="—" onchange={(e) => { p.tempC = val(e) === '' ? null : +val(e); touch(p); }} /></label>
        <label>Wind at 80 m (km/h) <input type="number" value={p.windKmh ?? ''} placeholder="—" onchange={(e) => { p.windKmh = val(e) === '' ? null : +val(e); touch(p); }} /></label>
        <button disabled={!session.hours} title={session.hours ? 'Fill from the loaded forecast for this date' : 'Load the forecast on the Light & weather page first'} onclick={fromForecast}>From forecast</button>
      </div>
      <div class="muted small">Cold and wind shorten the battery time used to split the flights.</div>
      {#if expo}
        <details class="expo">
          <summary>Camera settings for DJI Fly: {expo.shutterLabel}, f/{expo.aperture}, ISO {expo.iso}{expo.nd ? `, ND${expo.nd}` : ''}, {expo.whiteBalance} K</summary>
          <div class="small">{expo.mode} · {expo.format === 'jpg' ? 'JPEG' : 'JPEG + RAW'} · CPL: {expo.cpl === 'no' ? 'no' : expo.cpl}</div>
          <div class="small">{expo.focus}</div>
          {#each expo.notes as n}<div class="small muted">{n}</div>{/each}
          {#if expoVideo}<div class="small"><b>Video:</b> {expoVideo.shutterLabel}, f/{expoVideo.aperture}, ISO {expoVideo.iso}{expoVideo.nd ? `, ND${expoVideo.nd}` : ', no ND'}, {expoVideo.whiteBalance} K</div>{/if}
        </details>
      {/if}
      <div class="row"><input placeholder="Save these settings as a preset…" bind:value={presetName} /><button style:white-space="nowrap" disabled={!presetName.trim()} onclick={savePreset}>Save preset</button></div>
    </section>
    {/if}

    {#if session.plan && session.planFor === p.id}
    <section>
      <h3>Result</h3>
      <div class="muted small">{session.plan.missions.length} missions, about {Math.round(planMinutes)} min with battery swaps. Tap a mission along the bottom of the map to show or hide it.</div>
      {#if session.plan.warnings.length}<div class="notes">
      {#each session.plan.warnings as w}
        <div class="warn {w.level}">{w.message}{#if w.fix}<div class="small">{w.fix}</div>{/if}
          {#if w.action}<div><button class="small" onclick={() => apply(w)}>{w.action.kind === 'raise' ? `Raise ${baseId(w.action.mission)} by ${Math.ceil(w.action.by)} m and replan` : 'Apply fix and replan'}</button></div>{/if}</div>
      {/each}
      </div>{/if}
      {#if p.options.extraHeight && Object.values(p.options.extraHeight).some((v) => v)}
        <div class="muted small">Raised by fixes: {Object.entries(p.options.extraHeight).filter(([, v]) => v).map(([k, v]) => `${k} +${v} m`).join(', ')}
          <button class="link" onclick={() => { p.options.extraHeight = {}; touch(p); plan(); }}>reset</button></div>
      {/if}
      {#if kind === 'subject'}
        <div class="cov">
          <div class="row wrap"><b>Splat coverage</b>
            <button disabled={!!session.busy} onclick={checkCoverage}>{covRes ? 'Check again' : 'Check coverage'}</button>
            {#if covRes}<label class="inline small"><input type="checkbox" bind:checked={session.showCoverage} /> show on map</label>{/if}
          </div>
          {#if covRes}
            <div class="bar"><span class="g" style:width={w(covRes.good)}></span><span class="t" style:width={w(covRes.thin)}></span><span class="n" style:width={w(covRes.none)}></span></div>
            <div class="small"><span class="dotg"></span> {pct(covRes.good)} seen from 5+ angles · <span class="dott"></span> {pct(covRes.thin)} 2–4 · <span class="dotn"></span> {pct(covRes.none)} not seen
              <span class="muted">— {Math.round(covRes.totalArea)} m² of surface, {covRes.views} photos, {covRes.source === 'lidar' ? 'LiDAR model' : 'outline model'}</span></div>
            {#if covRes.zones.length}
              <div class="muted small">Weak spots:</div>
              {#each covRes.zones.slice(0, 6) as z}<div class="small zone {z.worst}">{z.label} — {z.worst === 'none' ? 'not seen' : 'thin'}</div>{/each}
              <div class="row"><button class="primary" disabled={!!session.busy} onclick={addGapFlight}>Fill the gaps</button>
                <span class="muted small">adds a short extra flight (G) with only the missing viewpoints</span></div>
            {:else}<div class="good small">No weak spots — every part is seen from at least five directions.</div>{/if}
          {:else}<div class="muted small">Checks that every wall and roof is seen from at least five directions before you fly.</div>{/if}
        </div>
      {/if}
      {#if tallest.length}
        <div class="muted small">Tallest things around (click one to correct it):</div>
        <div class="listgroup">{#each tallest as o}<button class="list small" onclick={() => (selected = o.id)}><span class="grow">{o.name}</span><span class="muted">{Math.round(o.height)} m{o.estimated ? ' (estimate)' : ''}</span></button>{/each}</div>
      {/if}
      <div class="row wrap"><button class="primary" onclick={() => goto('missions')}>Export</button><button onclick={() => goto('view3d')}>3D view</button><button onclick={() => goto('controller')}>Load onto controller</button></div>
    </section>
    {/if}
    </div>
    {#if p.origin && (kind === 'subject' ? !!p.subject : shapeOk)}
      <div class="cardfoot"><button class="go" class:primary={!hasPlan} disabled={!ready || !!session.busy} onclick={plan}>Plan the missions</button></div>
    {/if}
  </aside>

  {#if hasPlan && session.plan}
    {@const pl = session.plan}
    <div class="strip float" role="group" aria-label="Missions">
      <div class="chips" class:over={chipsOver} use:overflow>
        {#each pl.missions as m}
          {@const on = session.visible[m.id] ?? /^(S|A|K|F|P|G|T0)/.test(m.id)}
          <button class="mchip" class:off={!on} aria-pressed={on} title="{m.id} {m.name} — tap to {on ? 'hide' : 'show'}" aria-label="{m.id} {m.name}, {on ? 'shown' : 'hidden'}" onclick={() => (session.visible[m.id] = !on)}>
            <span class="dot" style:background={missionColor(m.id)}></span>
            <span class="mtxt"><b>{m.id}</b><small>{m.wps.length} pts · {fmtDuration(missionTiming(m, { takeoff: pl.takeoff.pos, rthHeight: pl.options.rthHeight }).duration)}</small></span>
            <Icon name={on ? 'eye' : 'eyeOff'} size={14} />
          </button>
        {/each}
      </div>
      <button class="primary export" onclick={() => goto('missions')}><Icon name="download" size={16} /> Export</button>
    </div>
  {/if}

  {#if sel}
    {@const o = sel}
    <div class="editor float">
      <b>{o.name}</b> <span class="muted small">{o.kind}{o.estimated ? ' · height is an estimate' : ''}</span>
      <div class="row wrap"><label class="inline">Height <input class="num" type="number" value={Math.round(o.height)} id="ovh" /> m</label>
        <button onclick={() => setOverride(o.id, Number((document.getElementById('ovh') as HTMLInputElement).value))}>Save &amp; replan</button>
        <button onclick={() => setOverride(o.id, null, true)}>Ignore it</button><button onclick={() => (selected = null)}>Close</button></div>
    </div>
  {/if}
</div>
{/if}

<style>
  .plan {
    position: absolute; inset: 0;
    --card-w: clamp(340px, 30vw, 400px);
    --rail-w: 56px;
    --right-in: calc(var(--card-w) + 2 * var(--gap));
    --strip-h: 58px;
    --sheet-h: 0px;
    --map-pad-left: calc(2 * var(--gap) + var(--rail-w));
    --map-pad-right: var(--right-in);
    --map-pad-bottom: calc(var(--safe-bottom) + var(--gap) + var(--sheet-h));
  }
  .plan.collapsed { --right-in: var(--gap); }
  .plan.hasplan { --map-pad-bottom: calc(var(--safe-bottom) + 2 * var(--gap) + var(--strip-h) + var(--sheet-h)); }
  .mapwrap { position: absolute; inset: 0; }

  /* Tool rail */
  .rail {
    position: absolute; z-index: 6; top: var(--top-h); left: var(--gap); width: var(--rail-w);
    padding: 4px; border-radius: var(--r-lg); display: grid; gap: 2px;
  }
  .rail button {
    min-height: 50px; border: 1px solid transparent; background: transparent; border-radius: var(--r);
    padding: 6px 0 5px; display: grid; justify-items: center; align-content: center; gap: 3px; color: var(--ink-2);
  }
  .rail button span { font-size: 10.5px; font-weight: 560; line-height: 1.1; }
  .rail button:hover:not(:disabled):not(.on) { background: var(--hover); color: var(--ink); }
  .rail button.on { background: var(--accent); color: var(--on-accent); }

  /* Hint / drawing bar */
  .hintwrap { position: absolute; z-index: 7; top: var(--top-h); left: calc(2 * var(--gap) + var(--rail-w)); right: var(--right-in); display: flex; justify-content: center; pointer-events: none; padding: 0 var(--gap); }
  .hint {
    pointer-events: auto;
    display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: center;
    padding: 5px 5px 5px 14px; border-radius: var(--r-lg); font-size: var(--fs-md);
  }
  .pill { padding: 3px 10px; font-size: var(--fs-sm); min-height: calc(var(--ctl-h) - 2px); }
  .pill.icon { padding: 0; width: calc(var(--ctl-h) - 2px); min-width: 0; }

  /* Plan panel */
  .card {
    position: absolute; z-index: 6; top: var(--top-h); right: var(--gap); bottom: calc(var(--gap) + var(--safe-bottom));
    width: var(--card-w); border-radius: var(--r-lg); display: flex; flex-direction: column; overflow: hidden;
  }
  .plan.collapsed .card { display: none; }
  .cardhead {
    display: flex; align-items: center; gap: 8px; min-height: 46px; padding: 0 6px 0 16px;
    border-bottom: 1px solid var(--line); background: var(--panel-2);
  }
  .cardhead b { flex: 1; font-size: 15px; font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cardbody { overflow-y: auto; padding: 0 16px 16px; flex: 1; overscroll-behavior: contain; }
  .cardfoot { padding: 10px 16px calc(12px); border-top: 1px solid var(--line); background: var(--panel-2); }
  .notes, .listgroup { display: grid; border: 1px solid var(--line); border-radius: var(--r-lg); overflow: hidden; }
  .notes > :global(.warn) { border: 0; border-radius: 0; border-bottom: 1px solid var(--line); }
  .notes > :global(.warn:last-child), .listgroup > button:last-child { border-bottom: 0; }
  .listgroup > button { border: 0; border-radius: 0; border-bottom: 1px solid var(--line); gap: 10px; }
  .reopen { position: absolute; z-index: 6; top: var(--top-h); right: var(--gap); border-radius: var(--r-lg); padding: 5px 14px 5px 10px; background: var(--panel); }

  section { border-bottom: 1px solid var(--line); padding: 14px 0 16px; display: grid; gap: 10px; }
  section:last-child { border-bottom: 0; }
  h3 { margin: 4px 0 0; font-size: 15px; font-weight: 650; }
  .sub { font-size: var(--fs-sm); font-weight: 620; color: var(--ink-2); margin-top: 6px; }
  .seg.small2 button { font-size: var(--fs-sm); padding: 3px 8px; }
  .cov { border: 1px solid var(--line); border-radius: var(--r-lg); padding: 12px; display: grid; gap: 8px; background: var(--panel-2); }
  .bar { display: flex; height: 8px; border-radius: 2px; overflow: hidden; background: var(--line); gap: 1px; }
  .bar span { display: block; height: 100%; }
  .bar .g, .dotg { background: var(--good); }
  .bar .t, .dott { background: var(--cau); }
  .bar .n, .dotn { background: var(--bad); }
  .dotg, .dott, .dotn { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 2px; }
  .zone { display: flex; align-items: baseline; gap: 8px; }
  .zone::before { content: ''; width: 7px; height: 7px; border-radius: 2px; flex: none; transform: translateY(-1px); }
  .zone.none::before { background: var(--bad); }
  .zone.thin::before { background: var(--cau); }
  .expo { border: 1px solid var(--line); border-radius: var(--r-lg); padding: 9px 12px; display: grid; gap: 4px; background: var(--panel-2); }
  .expo summary { cursor: pointer; font-size: var(--fs-sm); font-weight: 560; }
  .expo summary::marker { color: var(--mute); }
  .checks { display: grid; grid-template-columns: 1fr 1fr; gap: 7px 12px; font-size: var(--fs-md); }
  .warn button { margin-top: 8px; }
  .link { padding: 0 4px; }
  .go { width: 100%; min-height: calc(var(--ctl-h) + 6px); font-size: 15px; }

  /* Mission strip */
  .strip {
    position: absolute; z-index: 5; left: calc(2 * var(--gap) + var(--rail-w)); right: var(--right-in);
    bottom: calc(var(--gap) + var(--safe-bottom) + var(--sheet-h)); height: var(--strip-h);
    border-radius: var(--r-lg); padding: 6px; display: flex; gap: 6px; align-items: stretch;
  }
  .chips {
    flex: 1; display: flex; gap: 4px; overflow-x: auto; min-width: 0; scrollbar-width: none;
  }
  .chips.over {
    -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 32px), transparent);
    mask-image: linear-gradient(to right, #000 calc(100% - 32px), transparent);
  }
  .chips::-webkit-scrollbar { display: none; }
  .mchip {
    flex: none; display: flex; align-items: center; gap: 6px; border-radius: var(--r); padding: 3px 6px 3px 8px;
    text-align: left; font-weight: 400; border-color: var(--line); background: var(--panel-2);
  }
  .mchip:hover:not(:disabled) { background: color-mix(in oklab, var(--ink) 5%, var(--panel-2)); }
  .mchip.off { background: transparent; border-style: dashed; color: var(--mute); }
  .mchip.off .dot { opacity: 0.4; }
  .mchip :global(.ico) { color: var(--mute); }
  .mtxt { display: grid; white-space: nowrap; font-size: var(--fs-sm); line-height: 1.25; }
  .mtxt b { font-weight: 680; }
  .mtxt small { color: var(--mute); font-size: 11.5px; }
  .export { flex: none; padding: 0 16px; }

  .editor {
    position: absolute; z-index: 7; left: calc(2 * var(--gap) + var(--rail-w)); right: var(--right-in);
    bottom: var(--map-pad-bottom); margin: 0 auto 0 0;
    border-radius: var(--r-lg); padding: 12px 14px; display: grid; gap: 8px; max-width: 620px;
  }
  .empty { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); padding: 24px 28px; border-radius: var(--r-lg); text-align: center; display: grid; gap: 4px; justify-items: center; }

  /* Portrait tablet and phone: the plan panel becomes a bottom sheet. */
  @media (orientation: portrait) and (max-width: 1200px), (max-width: 760px) {
    .plan { --card-w: auto; --right-in: var(--gap); --sheet-h: 52%; }
    .plan.collapsed { --sheet-h: 0px; }
    .card { top: auto; left: var(--gap); height: calc(52% - var(--gap)); }
    .reopen { top: auto; bottom: calc(var(--gap) + var(--safe-bottom)); }
    .plan.hasplan.collapsed .reopen { bottom: calc(2 * var(--gap) + var(--safe-bottom) + var(--strip-h)); }
    .plan:not(.collapsed) .strip { bottom: calc(var(--sheet-h) + var(--gap) + var(--safe-bottom)); }
    .plan:not(.collapsed) { --map-pad-bottom: calc(var(--safe-bottom) + 2 * var(--gap) + var(--sheet-h)); }
    .plan.hasplan:not(.collapsed) { --map-pad-bottom: calc(var(--safe-bottom) + 3 * var(--gap) + var(--strip-h) + var(--sheet-h)); }
  }
</style>
