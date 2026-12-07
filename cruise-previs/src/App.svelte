<script lang="ts">
  import { onMount } from 'svelte';
  import shipIndex from './data/ships/index.json';
  import { Sim, type Snapshot, type View } from './lib/sim';
  import { clock, compass, mmss, PAD_Z, type ShotsData } from './lib/flight';
  import type { LookMode } from './lib/look';
  import { buildKml } from './lib/kml';
  import { saveFile } from './lib/platform';
  import Stick from './ui/Stick.svelte';
  import Timeline from './ui/Timeline.svelte';

  // one plan file per ship, loaded on demand (each is ~140 kB)
  const shipFiles = import.meta.glob<{ default: unknown }>(['./data/ships/*.json', '!./data/ships/index.json']);
  const ships = shipIndex.ships;
  async function loadShip(id: string): Promise<ShotsData> {
    const f = shipFiles[`./data/ships/${id}.json`];
    if (!f) throw new Error(`No plan file for ship "${id}"`);
    return (await f()).default as ShotsData;
  }
  let data = $state.raw<ShotsData | null>(null);
  let canvas: HTMLCanvasElement;
  let stageEl: HTMLDivElement | undefined = $state();
  let pipEl: HTMLDivElement | undefined = $state();
  let sim = $state<Sim | null>(null);
  let snap = $state.raw<Snapshot | null>(null);
  let error = $state('');

  // ---- persisted UI prefs (browser storage can be unavailable: always guarded)
  const load = (k: string, d: string) => { try { return localStorage.getItem('cruise-previs:' + k) ?? d; } catch { return d; } };
  const save = (k: string, v: string) => { try { localStorage.setItem('cruise-previs:' + k, v); } catch { /* ignore */ } };
  // Default display: the host's light/dark choice if it set one, else the system setting, else Night.
  const hostTheme = document.documentElement.dataset.theme;
  const prefersLight = typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: light)').matches;
  const initialTheme = hostTheme === 'light' || hostTheme === 'day' ? 'day' : hostTheme === 'dark' || hostTheme === 'night' ? 'night' : prefersLight ? 'day' : 'night';
  let theme = $state(load('theme', initialTheme));
  let frame = $state(load('frame', '16:9')); // '16:9' | '2.39'
  let grid = $state(load('grid', '1') === '1');
  const knownShip = (id: string | null) => (id && ships.some((s) => s.id === id) ? id : null);
  let shipId = $state(knownShip(load('ship', '')) ?? shipIndex.default);
  let shipBusy = $state(false);
  // camera look of the drone picture
  let look = $state<LookMode>(load('look', 'graded') === 'dlog' ? 'dlog' : 'graded');
  let blur = $state(load('blur', '1') === '1');
  let dof = $state(load('dof', '1') === '1');
  let pol = $state(load('pol', '1') === '1');
  let showExport = $state(false);
  let toast = $state('');
  let toastTimer = 0;
  function say(m: string) { toast = m; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => (toast = ''), 6000); }
  let leftOpen = $state(true);
  let rightOpen = $state(true);
  let showInfo = $state(false);
  let narrow = $state(false);
  let topH = $state(52);
  let dockH = $state(150);
  $effect(() => { document.documentElement.dataset.theme = theme; save('theme', theme); });
  $effect(() => save('frame', frame));
  $effect(() => save('grid', grid ? '1' : '0'));
  $effect(() => { if (sim) sim.setLook(look); save('look', look); });
  $effect(() => { if (sim) sim.look.motionBlur = blur; save('blur', blur ? '1' : '0'); });
  $effect(() => { if (sim) sim.look.dof = dof; save('dof', dof ? '1' : '0'); });
  $effect(() => { if (sim) sim.polariser = pol; save('pol', pol ? '1' : '0'); });

  const speeds = [0.25, 0.5, 1, 2, 4];
  const views: { id: View; label: string; short: string; key: string }[] = [
    { id: 'drone', label: 'Drone cam', short: 'Cam', key: '1' },
    { id: 'chase', label: 'Chase', short: 'Chase', key: '2' },
    { id: 'map', label: 'Map', short: 'Map', key: '3' },
    { id: 'orbit', label: 'Free orbit', short: 'Orbit', key: '4' },
  ];

  onMount(() => {
    const mq = matchMedia('(max-width: 900px), (max-height: 520px)');
    const setN = () => { narrow = mq.matches; if (narrow) { leftOpen = false; rightOpen = false; } };
    setN(); mq.addEventListener('change', setN);
    let dead = false;
    // deep links: ?ship=lng_moss_290&view=drone&phase=A5&t=600&frame=2.39&theme=day&look=dlog&blur=0&dof=0&pol=0
    const q = new URLSearchParams(location.search);
    const qs = knownShip(q.get('ship')); if (qs) shipId = qs;
    const ql = q.get('look'); if (ql === 'dlog' || ql === 'graded') look = ql;
    const flag = (k: string) => (q.get(k) === '0' ? false : q.get(k) === '1' ? true : null);
    blur = flag('blur') ?? blur; dof = flag('dof') ?? dof; pol = flag('pol') ?? pol;
    loadShip(shipId).then((d) => {
      if (dead) return;
      const s = new Sim(canvas, d);
      data = d;
      s.setView((load('view', 'chase') as View));
      s.onFrame = (v) => { snap = v; };
      const qv = q.get('view'); if (qv && views.some((v) => v.id === qv)) s.setView(qv as View);
      const qp = q.get('phase'); if (qp) s.jumpToPhase(qp);
      const qt = q.get('t'); if (qt !== null && !Number.isNaN(+qt)) s.seek(+qt);
      const qf = q.get('frame'); if (qf === '2.39' || qf === '16:9') frame = qf;
      const qth = q.get('theme'); if (qth === 'day' || qth === 'night') theme = qth;
      if (q.get('play') === '1') s.play();
      if (q.get('orbit') === 'ship') s.setOrbitTarget('ship');
      s.start();
      sim = s;
    }).catch((e) => {
      error = 'The simulator could not start on this device: ' + (e as Error).message;
    });
    return () => { dead = true; sim?.stop(); mq.removeEventListener('change', setN); };
  });

  async function chooseShip(id: string) {
    if (!sim || id === shipId || shipBusy || snap?.recording || pdfJob) return;
    shipBusy = true;
    try {
      const d = await loadShip(id);
      sim.setShip(d); data = d; shipId = id; save('ship', id);
      await sim.world.shipReady;   // keep exports and further switches blocked until a modelled ship has loaded
    } catch (e) { say((e as Error).message); }
    shipBusy = false;
  }

  // ---- exports
  const canRecord = Sim.canRecord();
  let shotPhases = $derived((sim && data ? sim.model.phases : []).filter((p) => p.camera?.recording));
  let shotTotalS = $derived(shotPhases.reduce((a, p) => a + p.duration_s, 0));
  async function exportAnimatic(ids: string[], label: string) {
    if (!sim || !data || !ids.length) return;
    showExport = false;
    try {
      const { blob, ext } = await sim.recordAnimatic(ids);
      say('Saved: ' + await saveFile(`CruisePrevis_${data.ship.id}_${label}.${ext}`, blob));
    } catch (e) { say((e as Error).message); }
  }
  async function exportKml() {
    if (!sim || !data) return;
    showExport = false;
    try {
      const blob = new Blob([buildKml(sim.model)], { type: 'application/vnd.google-earth.kml+xml' });
      say('Saved: ' + await saveFile(`CruisePrevis_${data.ship.id}.kml`, blob));
    } catch (e) { say((e as Error).message); }
  }
  let pdfJob = $state<{ done: number; total: number; label: string } | null>(null);
  let pdfCancel = false;
  async function exportPdf() {
    if (!sim || !data || pdfJob) return;
    showExport = false; pdfCancel = false; sim.pause();
    pdfJob = { done: 0, total: sim.model.phases.length + 1, label: 'Starting' };
    try {
      const { buildStoryboardPdf } = await import('./lib/pdf');
      // ?pdfonly=A5,B3 limits the phase pages (used by scripts/test-export.mjs to keep the test short)
      const only = new URLSearchParams(location.search).get('pdfonly')?.split(',').filter(Boolean);
      const blob = await buildStoryboardPdf(sim, (p) => (pdfJob = p), () => pdfCancel, only);
      pdfJob = null;
      say('Saved: ' + await saveFile(`CruisePrevis_${data.ship.id}_storyboard.pdf`, blob));
    } catch (e) { say((e as Error).message); }
    pdfJob = null;
  }
  $effect(() => { if (sim) { sim.pipEl = pipEl ?? null; sim.stageEl = stageEl ?? null; } });

  function setView(v: View) { sim?.setView(v); save('view', v); }

  function onKey(e: KeyboardEvent) {
    if (!sim || (e.target as HTMLElement)?.tagName === 'SELECT') return;
    const k = e.key;
    if (k === 'Escape') { showExport = false; showInfo = false; return; }
    if (snap?.recording || pdfJob) return; // the recording or the storyboard drives the clock and the view
    if (k === ' ') { sim.toggle(); e.preventDefault(); }
    else if (k === 'ArrowRight') sim.seek(sim.t + (e.shiftKey ? 30 : 5));
    else if (k === 'ArrowLeft') sim.seek(sim.t - (e.shiftKey ? 30 : 5));
    else if (k === ']' || k === 'PageDown') sim.nextPhase(1);
    else if (k === '[' || k === 'PageUp') sim.nextPhase(-1);
    else if (k >= '1' && k <= '4') setView(views[+k - 1].id);
    else if (k === '+' || k === '=') sim.setSpeed(speeds[Math.min(speeds.indexOf(sim.speed) + 1, speeds.length - 1)]);
    else if (k === '-' || k === '_') sim.setSpeed(speeds[Math.max(speeds.indexOf(sim.speed) - 1, 0)]);
    else if (k === 'f' || k === 'F') frame = frame === '16:9' ? '2.39' : '16:9';
    else if (k === 'g' || k === 'G') grid = !grid;
    else if (k === 'n' || k === 'N') theme = theme === 'night' ? 'day' : 'night';
    else if (k === 'l' || k === 'L') look = look === 'graded' ? 'dlog' : 'graded';
    else if (k === 'b' || k === 'B') blur = !blur;
    else if (k === 'd' || k === 'D') dof = !dof;
    else if (k === 'p' || k === 'P') pol = !pol;
    else return;
  }

  // ---- derived display values
  let st = $derived(snap?.st);
  let ph = $derived(snap?.phase ?? null);
  let cam = $derived(ph?.camera ?? null);
  let seg = $derived.by(() => {
    if (!ph || !snap) return null;
    return ph.sticks.find((s) => snap!.t >= s.t_from - 0.01 && snap!.t <= s.t_to + 0.01) ?? ph.sticks[ph.sticks.length - 1] ?? null;
  });
  let phaseElapsed = $derived(ph && snap ? snap.t - ph.t_start : 0);
  let flight = $derived(data ? data.flights.find((f) => f.id === ph?.flightId) ?? data.flights[0] : null);
  let airborneFor = $derived(snap && st?.airborne && flight ? snap.t - flight.t_takeoff : 0);
  const metres = (m: number) => (!Number.isFinite(m) ? '∞' : m >= 1000 ? (m / 1000).toFixed(m >= 10000 ? 0 : 1) + ' km' : m >= 100 ? Math.round(m) + ' m' : m.toFixed(1) + ' m');
  let rec = $derived(snap?.recording ?? null);
  const f1 = (v: number) => (Math.abs(v) < 0.05 ? '0.0' : v.toFixed(1)).replace('-', '−');
  const f0 = (v: number) => Math.round(v).toString().replace('-', '−');
  const dist = (m: number) => (m >= 1000 ? (m / 1000).toFixed(2) + ' km' : Math.round(m) + ' m');
  let events = $derived(data ? [
    { t: data.ship.t_bridge, label: 'Ship under the 25 de Abril Bridge' },
    { t: data.ship.t_stopped, label: 'Ship stopped 100 m off the berth' },
    { t: data.ship.t_berthed, label: 'Ship alongside' },
  ] : []);
  let model = $derived(sim?.model);
  let typeLabel: Record<string, string> = { shot: 'Video', stills: 'Stills', reposition: 'Reposition', transit: 'Transit', return: 'Return', takeoff: 'Take-off', landing: 'Landing', preflight: 'Ground' };

  // drone frame overlay: 2.39:1 crop inside the 16:9 picture
  let crop = $derived.by(() => {
    const r = snap?.droneRect; if (!r) return null;
    const ch = frame === '2.39' ? r.w / 2.39 : r.h;
    return { ...r, bar: (r.h - ch) / 2 };
  });
  let isMainDrone = $derived(snap?.view === 'drone');
</script>

<svelte:window onkeydown={onKey} />

<canvas bind:this={canvas} class="gl"></canvas>

{#if error}
  <div class="fatal">{error}</div>
{/if}

<!-- drone-camera frame overlay (main view or picture-in-picture) -->
{#if crop && data}
  <div class="dframe" class:small={!isMainDrone} style="left:{crop.x}px;top:{crop.y}px;width:{crop.w}px;height:{crop.h}px">
    {#if crop.bar > 0.5}<div class="mask top" style="height:{crop.bar}px"></div><div class="mask bot" style="height:{crop.bar}px"></div>{/if}
    {#if grid}
      <div class="thirds" style="top:{crop.bar}px;bottom:{crop.bar}px">
        <i style="left:33.333%"></i><i style="left:66.666%"></i><b style="top:33.333%"></b><b style="top:66.666%"></b>
      </div>
    {/if}
    <div class="centre"></div>
    <div class="tag tl">
      {#if cam?.recording}<span class="rec">● REC</span>{:else if cam?.stills}<span class="photo">◉ PHOTO</span>{:else}<span class="stby">STBY</span>{/if}
      <span>{(snap?.lens ?? 'wide').toUpperCase()} · {data.aircraft.lenses[snap?.lens ?? 'wide'].label.split('—')[1]?.split(',')[0]?.trim()}</span>
    </div>
    <div class="tag tr">{frame === '2.39' ? '2.39:1 guide' : '16:9'}</div>
    {#if isMainDrone && st}
      <div class="tag bl">H {f1(st.z - PAD_Z)} m · {f1(st.speed)} m/s · G {f0(st.gimbal)}°</div>
      <div class="tag br">{clock(snap!.t)}</div>
    {/if}
  </div>
{/if}

{#if data}
<div class="hud" class:lclosed={!leftOpen} class:rclosed={!rightOpen} class:narrow style="--top-h:{topH + 12}px;--dock-h:{dockH + 12}px">
  <!-- top bar -->
  <header class="top panel" bind:offsetHeight={topH}>
    <div class="brand">
      <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><use href="#logo" /></svg>
      <span class="name">Cruise Pre-Vis</span>
    </div>
    <select class="ship" aria-label="Ship" title="Ship" value={shipId} disabled={shipBusy || !!rec || !!pdfJob} onchange={(e) => chooseShip((e.target as HTMLSelectElement).value)}>
      {#each ships as s}<option value={s.id}>{s.name}</option>{/each}
    </select>
    <div class="phase-title">
      {#if ph}
        <span class="chip {ph.type}">{ph.id}</span>
        <span class="pname">{ph.name}</span>
        <span class="ptype">{typeLabel[ph.type] ?? ph.type}</span>
      {:else}<span class="pname">—</span>{/if}
    </div>
    <div class="clock">
      <span class="big">{snap ? clock(snap.t) : '--:--:--'}</span>
      <span class="sub">WET · sun {snap ? f1(snap.sun.el) : '–'}° @ {snap ? f0(snap.sun.az) : '–'}°</span>
    </div>
    <nav class="views" aria-label="View">
      {#each views as v}
        <button class:on={snap?.view === v.id} onclick={() => setView(v.id)} title="{v.label} ({v.key})">{narrow ? v.short : v.label}</button>
      {/each}
    </nav>
    <div class="tools">
      {#if narrow}
        <button class:on={leftOpen} onclick={() => { leftOpen = !leftOpen; if (leftOpen) rightOpen = false; }}>Phase</button>
        <button class:on={rightOpen} onclick={() => { rightOpen = !rightOpen; if (rightOpen) leftOpen = false; }}>Telem</button>
      {/if}
      {#if snap?.view === 'orbit'}
        <button onclick={() => sim?.setOrbitTarget(sim.orbitTarget === 'drone' ? 'ship' : 'drone')} title="Orbit around">Around: {sim?.orbitTarget === 'drone' ? 'drone' : 'ship'}</button>
      {/if}
      <button onclick={() => (frame = frame === '16:9' ? '2.39' : '16:9')} title="Frame guide (F)">{frame === '16:9' ? '16:9' : '2.39:1'}</button>
      <button class:on={grid} onclick={() => (grid = !grid)} title="Rule-of-thirds grid (G)">Grid</button>
      <div class="lookgrp" role="group" aria-label="Camera look">
        <button class:on={look === 'graded'} onclick={() => (look = 'graded')} title="Graded picture (L)">Graded</button>
        <button class:on={look === 'dlog'} onclick={() => (look = 'dlog')} title="Flat D-Log M picture, as recorded (L)">D-Log M</button>
      </div>
      <button class:on={blur} onclick={() => (blur = !blur)} title="Motion blur at the planned shutter speed (B)">{narrow ? 'Blur' : 'Motion blur'}</button>
      <button class:on={dof} onclick={() => (dof = !dof)} title="Depth of field from the real focal length and aperture (D)">{narrow ? 'DoF' : 'Depth of field'}</button>
      <button class:on={pol} onclick={() => (pol = !pol)} title="Polariser on the drone's lens: cuts reflections on the water (P)">{narrow ? 'Pol' : 'Polariser'}</button>
      <div class="menuwrap">
        <button class:on={showExport} onclick={() => (showExport = !showExport)} aria-haspopup="menu" aria-expanded={showExport} disabled={!!rec || !!pdfJob}>Export ▾</button>
        {#if showExport}
          <div class="menu panel" role="menu">
            <h3>Animatic video</h3>
            {#if canRecord}
              <button role="menuitem" disabled={!ph?.camera?.recording} onclick={() => ph && exportAnimatic([ph.id], ph.id)}>
                <b>This shot{ph?.camera?.recording ? ` — ${ph.id}` : ''}</b>
                <span>{ph?.camera?.recording ? `${mmss(ph.duration_s)}, recorded in real time` : 'Move to a video shot first'}</span>
              </button>
              <button role="menuitem" onclick={() => exportAnimatic(shotPhases.map((p) => p.id), 'all-shots')}>
                <b>All {shotPhases.length} shots</b>
                <span>{mmss(shotTotalS)}, recorded in real time — keep the app in front</span>
              </button>
            {:else}
              <p class="small muted">This device cannot record video from the picture.</p>
            {/if}
            <h3>Storyboard</h3>
            <button role="menuitem" onclick={exportPdf}>
              <b>Printable storyboard (PDF)</b>
              <span>A4 landscape, one page per phase: drone picture, map, camera, sticks, safety — {(model?.phases.length ?? 0) + 1} pages, with the look set now</span>
            </button>
            <h3>Flight plan</h3>
            <button role="menuitem" onclick={exportKml}>
              <b>Google Earth file (KML)</b>
              <span>Both flights at height, a pin per phase, the ship's track</span>
            </button>
          </div>
        {/if}
      </div>
      <button onclick={() => (showInfo = true)} title="Sources, assumptions, shortcuts">{narrow ? 'i' : 'Info'}</button>
      <button class="theme" onclick={() => (theme = theme === 'night' ? 'day' : 'night')} title="Day / Night (N)" aria-label="Toggle day or night display">
        {theme === 'night' ? '☾' : '☀'}{narrow ? '' : theme === 'night' ? ' Night' : ' Day'}
      </button>
    </div>
  </header>

  <!-- left: camera + phase card -->
  <aside class="left">
    <button class="drawer-tab l" onclick={() => (leftOpen = !leftOpen)} aria-expanded={leftOpen}>{leftOpen ? '‹' : 'Phase ›'}</button>
    {#if leftOpen}
      <div class="panel scroll">
        <section>
          <h3>Camera</h3>
          {#if cam}
            <div class="lens">{cam.lens_label}</div>
            <dl class="grid2">
              <dt>{cam.stills ? 'Stills' : 'Video'}</dt><dd>{cam.resolution}{cam.fps ? ` · ${cam.fps} fps` : ''}</dd>
              <dt>Shutter</dt><dd>{cam.shutter}{cam.shutter_angle_deg && cam.fps ? ` (${cam.shutter_angle_deg}°)` : ''}</dd>
              <dt>ISO</dt><dd>{cam.iso}</dd>
              <dt>Aperture</dt><dd>{cam.aperture}</dd>
              <dt>ND</dt><dd>{cam.nd}</dd>
              <dt>WB</dt><dd>{cam.white_balance.split(',')[0]}</dd>
              <dt>Profile</dt><dd>{cam.color_profile}</dd>
              <dt>Scene</dt><dd>EV₁₀₀ {cam.scene_ev100} · sun {cam.sun_elevation_deg}°</dd>
              {#if snap}
                <dt>Focus</dt><dd>{metres(snap.focusM)} <span class="muted">(on the ship)</span></dd>
                <dt>Sharp</dt><dd>{metres(snap.dofNear)} → {metres(snap.dofFar)}</dd>
                <dt>Lens</dt><dd>{snap.optics.focal_mm} mm · {snap.optics.label}</dd>
              {/if}
            </dl>
          {:else}
            <p class="muted">Not recording in this phase — camera stays on {(flight ?? data.flights[0]).nd_filter}, settings from the next shot.</p>
          {/if}
        </section>
        {#if ph}
          <section>
            <h3>Phase {ph.id} · {mmss(phaseElapsed)} / {mmss(ph.duration_s)}</h3>
            <p>{ph.purpose}</p>
            <p class="muted small"><b>Focus / exposure.</b> {ph.focus_exposure}</p>
          </section>
          {#if seg}
            <section>
              <h3>Stick plan (this third)</h3>
              <p class="small"><b>Left:</b> {seg.left_stick}</p>
              <p class="small"><b>Right:</b> {seg.right_stick}</p>
            </section>
          {/if}
          {#if ph.safety?.length}
            <section>
              <h3>Safety</h3>
              <ul class="small">{#each ph.safety as s}<li>{s}</li>{/each}</ul>
            </section>
          {/if}
          {#if ph.abort?.length}
            <section class="abort">
              <h3>Abort if</h3>
              <ul class="small">{#each ph.abort as s}<li>{s}</li>{/each}</ul>
              <p class="small"><b>Then:</b> {ph.abort_action}</p>
            </section>
          {/if}
        {/if}
      </div>
    {/if}
  </aside>

  <div class="stage" bind:this={stageEl}></div>

  <!-- right: PiP + telemetry -->
  <aside class="right">
    <button class="drawer-tab r" onclick={() => (rightOpen = !rightOpen)} aria-expanded={rightOpen}>{rightOpen ? '›' : '‹ Telemetry'}</button>
    {#if rightOpen}
      <div class="rcol">
        {#if snap?.view !== 'drone'}
          <div class="pip" bind:this={pipEl} aria-label="Drone camera picture-in-picture"></div>
        {/if}
        <div class="panel">
          <h3>Telemetry {#if st}<span class="air" class:on={st.airborne}>{st.airborne ? `AIRBORNE ${mmss(airborneFor)}` : 'ON PAD'}</span>{/if}</h3>
          {#if st}
            <div class="tele">
              <div><span>H (DJI)</span><b>{f1(st.z - PAD_Z)}<small> m</small></b></div>
              <div><span>Above water</span><b>{f1(st.z)}<small> m</small></b></div>
              <div><span>Speed</span><b>{f1(st.speed)}<small> m/s</small></b></div>
              <div><span>Vert. speed</span><b>{f1(st.vz)}<small> m/s</small></b></div>
              <div><span>To ship</span><b>{dist(st.distShip)}</b></div>
              <div class:warn={st.hullClearance < 60}><span>Hull clearance</span><b>{dist(st.hullClearance)}</b></div>
              <div><span>To home</span><b>{dist(st.distHome)}</b></div>
              <div><span>Heading</span><b>{f0(st.heading)}°<small> {compass(st.heading)}</small></b></div>
              <div><span>Gimbal</span><b>{f1(st.gimbal)}°</b></div>
              <div><span>Yaw rate</span><b>{f1(st.yawRate)}<small> °/s</small></b></div>
              <div><span>Tilt fwd / right</span><b>{f0(st.tiltFwd)}° / {f0(st.tiltRight)}°</b></div>
              <div class="wide"><span>Ship-relative</span><b>{f0(st.relFwd)} fwd / {f0(st.relRight)} stbd</b></div>
            </div>
            <div class="shipline">
              <b>Ship</b> {snap!.ss.speed * 1.943844 < 0.05 ? 'stopped' : (snap!.ss.speed * 1.943844).toFixed(1) + ' kn'} · hdg {f0(snap!.ss.heading)}° · {ph?.ship.activity ?? ''}
            </div>
          {/if}
        </div>
      </div>
    {/if}
  </aside>

  <!-- bottom dock: sticks + transport + timeline -->
  <footer class="dock panel" bind:offsetHeight={dockH}>
    {#if st}
      <Stick label="Left stick" x={st.yaw} y={st.throttle} xName="Yaw" yName="Thr" xNeg="⟲ yaw" xPos="yaw ⟳" yNeg="down" yPos="up" />
    {/if}
    <div class="transport">
      <div class="row">
        <button class="pp" onclick={() => sim?.toggle()} aria-label={snap?.playing ? 'Pause' : 'Play'} title="Play / pause (Space)">
          {#if snap?.playing}<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" /><rect x="14" y="5" width="4" height="14" /></svg>
          {:else}<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z" /></svg>{/if}
        </button>
        <button onclick={() => sim?.nextPhase(-1)} title="Previous phase ([)">⏮</button>
        <button onclick={() => sim?.nextPhase(1)} title="Next phase (])">⏭</button>
        <select aria-label="Jump to phase" value={ph?.id ?? ''} onchange={(e) => sim?.jumpToPhase((e.target as HTMLSelectElement).value)}>
          {#each model?.phases ?? [] as p}<option value={p.id}>{p.id} · {p.clock_start} · {p.name}</option>{/each}
        </select>
        <div class="speeds" role="group" aria-label="Speed">
          {#each speeds as s}<button class:on={snap?.speed === s} onclick={() => sim?.setSpeed(s)}>{s}×</button>{/each}
        </div>
      </div>
      {#if model && snap}
        <Timeline phases={model.phases} t0={model.t0} t1={model.t1} t={snap.t} current={ph?.id ?? ''} onseek={(t) => sim?.seek(t)} {events} />
      {/if}
    </div>
    {#if st}
      <Stick label="Right stick" x={st.roll} y={st.pitch} xName="Roll" yName="Pitch" xNeg="left" xPos="right" yNeg="back" yPos="fwd" />
    {/if}
  </footer>
</div>

{#if rec}
  <div class="recbar panel" role="status" style="top:{topH + 28}px">
    <span class="rec">● Recording</span>
    <span>{rec.phaseId} · shot {rec.index + 1} of {rec.total}</span>
    <progress max="1" value={(rec.index + rec.progress) / rec.total}></progress>
    <button onclick={() => sim?.stopAnimatic()}>Stop and save</button>
  </div>
{/if}
{#if pdfJob}
  <div class="recbar panel" role="status" style="top:{topH + 28}px">
    <span>Building the storyboard PDF</span>
    <span class="muted">page {Math.min(pdfJob.done + 1, pdfJob.total)} of {pdfJob.total} · {pdfJob.label}</span>
    <progress class="pdf" max={pdfJob.total} value={pdfJob.done}></progress>
    <button onclick={() => (pdfCancel = true)}>Cancel</button>
  </div>
{/if}
{#if toast}<div class="toast panel" role="status" style="bottom:{dockH + 34}px">{toast}</div>{/if}

{#if showInfo}
  <div class="modal" role="dialog" aria-modal="true" aria-label="About this simulation">
    <div class="panel sheet">
      <button class="close" onclick={() => (showInfo = false)} aria-label="Close">×</button>
      <h2>{data.meta.title}</h2>
      <p class="muted">Plan v{data.meta.version} · generated {data.meta.generated} · {data.aircraft.model}, {data.aircraft.controller}, Mode 2</p>
      <h3>How to read it</h3>
      <ul class="small">
        <li>Everything comes from this ship's plan file, the same file that writes the storyboard. The drone flies a smooth quintic path through the keyframes (position, speed and acceleration all continuous).</li>
        <li>Sticks are derived from the motion: throttle = vertical speed ÷ 6 m/s, yaw = turn rate ÷ 60 °/s, pitch = forward speed ÷ 15 m/s, roll = sideways speed ÷ 15 m/s (linear, Normal mode).</li>
        <li>Body tilt comes from acceleration plus drag; the gimbal stays level and only pitches. Heading of the picture = heading of the aircraft (no gimbal pan).</li>
        <li>H (DJI) is height above the take-off pad, which is 2 m above the water.</li>
      </ul>
      <h3>Assumptions</h3>
      <ul class="small">{#each data.meta.assumptions as a}<li>{a}</li>{/each}</ul>
      <ul class="small">
        <li>{data.geo.bridge.note}; tower height ~190 m and main span ~1013 m used for the model (unverified).</li>
        <li>Cristo Rei ~110 m monument height. Shoreline, terrain and buildings come from {sim?.world.geo.sources.join('; ') ?? 'map data'}; building heights are real where the map records them, otherwise typical for the building type.</li>
        <li>Depth of field uses the real focal length and aperture with focus on the ship. Motion blur uses the planned shutter speed. The D-Log M picture is an approximation of the flat recorded look.</li>
        <li>Wind {data.environment.wind.assumed_ms} m/s from {data.environment.wind.direction_from_deg}° is shown only as ripple drift — it does not push the aircraft.</li>
      </ul>
      <h3>Keyboard</h3>
      <p class="small mono">Space play/pause · ←/→ ±5 s (Shift ±30 s) · [ / ] phase · 1–4 views · +/− speed · F frame · G grid · N day/night · L graded / D-Log M · B motion blur · D depth of field · P polariser · double-click resets zoom</p>
    </div>
  </div>
{/if}
{/if}

<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <symbol id="logo" viewBox="0 0 32 32">
      <circle cx="16" cy="16" r="15" fill="var(--accent)" />
      <path d="M5 20h22l-3 4H8z" fill="var(--panel-solid)" />
      <rect x="11" y="15" width="10" height="5" rx="1" fill="var(--panel-solid)" />
      <circle cx="9" cy="9" r="2.2" fill="none" stroke="var(--panel-solid)" stroke-width="1.4" />
      <circle cx="23" cy="9" r="2.2" fill="none" stroke="var(--panel-solid)" stroke-width="1.4" />
      <path d="M11 10.5l3 1.5h4l3-1.5" stroke="var(--panel-solid)" stroke-width="1.4" fill="none" />
    </symbol>
  </defs>
</svg>

<style>
  .gl { position: fixed; inset: 0; width: 100vw; height: 100vh; display: block; touch-action: none; }
  .fatal { position: fixed; inset: 0; display: grid; place-items: center; color: var(--fg); background: var(--bg); padding: 24px; text-align: center; z-index: 50; }

  .hud { position: fixed; inset: 0; display: grid; pointer-events: none; z-index: 2;
    grid-template-columns: var(--lw, 300px) 1fr var(--rw, 300px); grid-template-rows: auto 1fr auto; gap: 8px; padding: 8px;
    padding-top: max(8px, env(safe-area-inset-top)); padding-left: max(8px, env(safe-area-inset-left)); padding-right: max(8px, env(safe-area-inset-right)); padding-bottom: max(8px, env(safe-area-inset-bottom)); }
  .hud.lclosed { --lw: 28px; }
  .hud.rclosed { --rw: 28px; }
  .hud > * { pointer-events: auto; min-width: 0; min-height: 0; }
  .hud .stage { pointer-events: none; grid-column: 2; grid-row: 2; }
  .left { grid-column: 1; grid-row: 2; } .right { grid-column: 3; grid-row: 2; }

  :global(.panel) { background: var(--panel); color: var(--fg); border: 1px solid var(--line); border-radius: 10px; backdrop-filter: blur(10px) saturate(1.2); -webkit-backdrop-filter: blur(10px) saturate(1.2); }

  .top { grid-column: 1 / -1; grid-row: 1; display: flex; align-items: center; gap: 14px; padding: 6px 10px; flex-wrap: wrap; }
  .brand { display: flex; align-items: center; gap: 7px; }
  .name { font: 700 14px var(--ui); letter-spacing: 0.02em; }
  .phase-title { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1 1 260px; }
  .pname { font: 600 14px var(--ui); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ptype { font: 600 10px var(--ui); color: var(--muted); text-transform: uppercase; letter-spacing: 0.1em; }
  .chip { font: 700 11px var(--mono); padding: 2px 6px; border-radius: 4px; color: #0b1013; background: var(--move); }
  .chip.shot { background: var(--shot); } .chip.stills { background: var(--stills); } .chip.preflight, .chip.takeoff, .chip.landing { background: var(--ground); }
  .clock { display: flex; flex-direction: column; align-items: flex-end; line-height: 1.05; }
  .clock .big { font: 600 18px var(--mono); }
  .clock .sub { font: 500 10px var(--mono); color: var(--muted); }
  .views, .tools, .speeds { display: flex; gap: 4px; flex-wrap: wrap; }
  button, select { font: 600 12px var(--ui); color: var(--fg); background: var(--btn); border: 1px solid var(--line); border-radius: 6px; padding: 5px 9px; cursor: pointer; }
  button:hover { background: var(--btn-hover); }
  button.on { background: var(--accent); color: var(--on-accent); border-color: transparent; }
  select { max-width: 340px; }
  button:disabled, select:disabled { opacity: 0.45; cursor: default; }
  select.ship { max-width: 250px; font-weight: 700; }
  .lookgrp { display: flex; }
  .lookgrp button:first-child { border-radius: 6px 0 0 6px; border-right: 0; }
  .lookgrp button:last-child { border-radius: 0 6px 6px 0; }
  .menuwrap { position: relative; }
  .menu { position: absolute; right: 0; top: calc(100% + 6px); z-index: 12; width: min(320px, 86vw); padding: 10px; display: flex; flex-direction: column; gap: 6px; background: var(--panel-solid); box-shadow: 0 10px 30px rgba(0,0,0,0.35); }
  .menu h3 { margin: 4px 2px 0; }
  .menu button { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; text-align: left; padding: 8px 10px; white-space: normal; }
  .menu button b { font: 600 13px var(--ui); }
  .menu button span { font: 400 11.5px/1.35 var(--ui); color: var(--muted); }
  .recbar { position: fixed; z-index: 15; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 12px; padding: 8px 12px; font: 600 12px var(--ui); background: var(--panel-solid); max-width: 94vw; flex-wrap: wrap; }
  .recbar progress { width: 160px; accent-color: var(--rec); }
  .recbar progress.pdf { accent-color: var(--accent); }
  .toast { position: fixed; z-index: 30; left: 50%; transform: translateX(-50%); padding: 9px 14px; font: 500 13px var(--ui); background: var(--panel-solid); max-width: 92vw; overflow-wrap: anywhere; }

  .left, .right { position: relative; display: flex; flex-direction: column; min-height: 0; }
  .scroll { overflow-y: auto; padding: 10px 12px; max-height: 100%; }
  .rcol { display: flex; flex-direction: column; gap: 8px; min-height: 0; overflow-y: auto; }
  .drawer-tab { position: absolute; top: 0; z-index: 3; padding: 4px 7px; font-size: 12px; }
  .drawer-tab.l { right: -2px; transform: translateX(100%); }
  .drawer-tab.r { left: -2px; transform: translateX(-100%); }
  .lclosed .drawer-tab.l { right: auto; left: 0; transform: none; }
  .rclosed .drawer-tab.r { left: auto; right: 0; transform: none; }

  section { padding: 8px 0; border-bottom: 1px solid var(--line); }
  section:last-child { border-bottom: 0; }
  h3 { margin: 0 0 6px; font: 700 10.5px var(--ui); letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  p { margin: 0 0 6px; font: 400 13px/1.42 var(--ui); }
  .small { font-size: 12px; line-height: 1.42; }
  .muted { color: var(--muted); }
  .mono { font-family: var(--mono); }
  ul { margin: 0; padding-left: 16px; font: 400 12px/1.42 var(--ui); }
  li { margin-bottom: 3px; }
  .abort h3 { color: var(--rec); }
  .lens { font: 600 13px var(--ui); margin-bottom: 6px; }
  .grid2 { display: grid; grid-template-columns: auto 1fr; gap: 3px 10px; margin: 0; }
  .grid2 dt { font: 600 10px var(--ui); text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); padding-top: 2px; }
  .grid2 dd { margin: 0; font: 500 12.5px var(--mono); }

  .pip { width: 100%; aspect-ratio: 16 / 9; border-radius: 8px; border: 1px solid var(--line); background: transparent; flex: 0 0 auto; }
  .right .panel { padding: 10px 12px; }
  .tele { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; }
  .tele div { display: flex; flex-direction: column; min-width: 0; }
  .tele .wide { grid-column: 1 / -1; }
  .tele span { font: 600 9.5px var(--ui); text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
  .tele b { font: 600 15px var(--mono); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tele small { font-size: 10.5px; color: var(--muted); font-weight: 500; }
  .tele .warn b { color: var(--rec); }
  .air { font: 700 9.5px var(--mono); padding: 2px 5px; border-radius: 3px; background: var(--btn); color: var(--muted); }
  .air.on { background: var(--shot); color: #0b1013; }
  .shipline { margin-top: 8px; padding-top: 7px; border-top: 1px solid var(--line); font: 400 12px/1.4 var(--ui); }

  .dock { grid-column: 1 / -1; grid-row: 3; display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 14px; padding: 8px 14px; }
  .transport { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .transport .row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .pp { width: 40px; height: 34px; padding: 0; display: grid; place-items: center; background: var(--accent); border: 0; }
  .pp svg { width: 20px; height: 20px; fill: var(--on-accent); }

  /* drone frame */
  .dframe { position: fixed; z-index: 1; pointer-events: none; outline: 1px solid rgba(255,255,255,0.35); }
  .mask { position: absolute; left: 0; right: 0; background: rgba(0,0,0,0.62); }
  .mask.top { top: 0; } .mask.bot { bottom: 0; }
  .thirds { position: absolute; left: 0; right: 0; }
  .thirds i, .thirds b { position: absolute; background: rgba(255,255,255,0.28); }
  .thirds i { top: 0; bottom: 0; width: 1px; } .thirds b { left: 0; right: 0; height: 1px; }
  .centre { position: absolute; left: 50%; top: 50%; width: 18px; height: 18px; margin: -9px 0 0 -9px;
    background: linear-gradient(rgba(255,255,255,0.6), rgba(255,255,255,0.6)) center/1px 100% no-repeat, linear-gradient(rgba(255,255,255,0.6), rgba(255,255,255,0.6)) center/100% 1px no-repeat; }
  .tag { position: absolute; font: 600 11px var(--mono); color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,0.9); display: flex; gap: 8px; padding: 6px 8px; }
  .tag.tl { left: 0; top: 0; } .tag.tr { right: 0; top: 0; } .tag.bl { left: 0; bottom: 0; } .tag.br { right: 0; bottom: 0; }
  .small .tag { font-size: 9px; padding: 3px 5px; }
  .small .centre { display: none; }
  .rec { color: #ff4d4d; } .photo { color: #ffd166; } .stby { color: #c8d0d4; }

  .modal { position: fixed; inset: 0; z-index: 20; display: grid; place-items: center; background: rgba(0,0,0,0.45); padding: 16px; }
  .sheet { max-width: 720px; width: 100%; max-height: 86vh; overflow: auto; padding: 18px 22px; position: relative; background: var(--panel-solid); }
  .sheet h2 { margin: 0 0 4px; font: 700 18px var(--ui); }
  .sheet h3 { margin-top: 14px; }
  .close { position: absolute; right: 10px; top: 10px; font-size: 18px; line-height: 1; padding: 3px 9px; }

  /* phones and small tablets */
  .narrow { --lw: 0px; --rw: 0px; gap: 6px; padding: 6px; }
  .narrow .top { gap: 6px; padding: 4px 6px; }
  .narrow button, .narrow select { font-size: 11px; padding: 4px 7px; }
  .narrow .name, .narrow .ptype, .narrow .clock .sub, .narrow .drawer-tab { display: none; }
  .narrow .phase-title { flex: 1 1 120px; }
  .narrow .pname { font-size: 12px; }
  .narrow .clock .big { font-size: 13px; }
  .narrow .left, .narrow .right { position: fixed; top: var(--top-h, 52px); bottom: var(--dock-h, 150px); width: min(340px, 88vw); z-index: 4; }
  .narrow .left { left: 6px; } .narrow .right { right: 6px; }
  .narrow .dock { --stick-size: 76px; gap: 8px; padding: 6px 8px; }
  .narrow select { max-width: 150px; }
  .narrow .pip { display: none; }
  @media (max-height: 520px) {
    .narrow .dock { --stick-size: 58px; padding: 4px 8px; gap: 6px; }
    .narrow .transport { gap: 4px; }
  }
  @media (max-width: 560px) {
    .narrow .dock { grid-template-columns: 1fr 1fr; }
    .narrow .transport { grid-column: 1 / -1; order: -1; }
  }
</style>
