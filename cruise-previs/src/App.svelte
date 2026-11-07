<script lang="ts">
  import { onMount } from 'svelte';
  import shots from './data/shots.json';
  import { Sim, type Snapshot, type View } from './lib/sim';
  import { clock, compass, mmss, PAD_Z, type ShotsData } from './lib/flight';
  import Stick from './ui/Stick.svelte';
  import Timeline from './ui/Timeline.svelte';

  const data = shots as unknown as ShotsData;
  let canvas: HTMLCanvasElement;
  let stageEl: HTMLDivElement;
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
  let leftOpen = $state(true);
  let rightOpen = $state(true);
  let showInfo = $state(false);
  let narrow = $state(false);
  let topH = $state(52);
  let dockH = $state(150);
  $effect(() => { document.documentElement.dataset.theme = theme; save('theme', theme); });
  $effect(() => save('frame', frame));
  $effect(() => save('grid', grid ? '1' : '0'));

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
    try {
      const s = new Sim(canvas, data);
      s.stageEl = stageEl;
      s.setView((load('view', 'chase') as View));
      s.onFrame = (v) => { snap = v; };
      // deep links: ?view=drone&phase=A5&t=600&frame=2.39&theme=day
      const q = new URLSearchParams(location.search);
      const qv = q.get('view'); if (qv && views.some((v) => v.id === qv)) s.setView(qv as View);
      const qp = q.get('phase'); if (qp) s.jumpToPhase(qp);
      const qt = q.get('t'); if (qt !== null && !Number.isNaN(+qt)) s.seek(+qt);
      const qf = q.get('frame'); if (qf === '2.39' || qf === '16:9') frame = qf;
      const qth = q.get('theme'); if (qth === 'day' || qth === 'night') theme = qth;
      if (q.get('play') === '1') s.play();
      if (q.get('orbit') === 'ship') s.setOrbitTarget('ship');
      s.start();
      sim = s;
    } catch (e) {
      error = 'WebGL could not start on this device: ' + (e as Error).message;
    }
    return () => { sim?.stop(); mq.removeEventListener('change', setN); };
  });
  $effect(() => { if (sim) sim.pipEl = pipEl ?? null; });

  function setView(v: View) { sim?.setView(v); save('view', v); }

  function onKey(e: KeyboardEvent) {
    if (!sim || (e.target as HTMLElement)?.tagName === 'SELECT') return;
    const k = e.key;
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
  let flight = $derived(data.flights.find((f) => f.id === ph?.flightId) ?? data.flights[0]);
  let airborneFor = $derived(snap && st?.airborne ? snap.t - flight.t_takeoff : 0);
  const f1 = (v: number) => (Math.abs(v) < 0.05 ? '0.0' : v.toFixed(1)).replace('-', '−');
  const f0 = (v: number) => Math.round(v).toString().replace('-', '−');
  const dist = (m: number) => (m >= 1000 ? (m / 1000).toFixed(2) + ' km' : Math.round(m) + ' m');
  const events = [
    { t: data.ship.t_bridge, label: 'Ship under the 25 de Abril Bridge' },
    { t: data.ship.t_stopped, label: 'Ship stopped 100 m off the berth' },
    { t: data.ship.t_berthed, label: 'Ship alongside' },
  ];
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
{#if crop}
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

<div class="hud" class:lclosed={!leftOpen} class:rclosed={!rightOpen} class:narrow style="--top-h:{topH + 12}px;--dock-h:{dockH + 12}px">
  <!-- top bar -->
  <header class="top panel" bind:offsetHeight={topH}>
    <div class="brand">
      <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><use href="#logo" /></svg>
      <span class="name">Cruise Pre-Vis</span>
    </div>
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
            </dl>
          {:else}
            <p class="muted">Not recording in this phase — camera stays on {data.flights[0].nd_filter}, settings from the next shot.</p>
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

{#if showInfo}
  <div class="modal" role="dialog" aria-modal="true" aria-label="About this simulation">
    <div class="panel sheet">
      <button class="close" onclick={() => (showInfo = false)} aria-label="Close">×</button>
      <h2>{data.meta.title}</h2>
      <p class="muted">Plan v{data.meta.version} · generated {data.meta.generated} · {data.aircraft.model}, {data.aircraft.controller}, Mode 2</p>
      <h3>How to read it</h3>
      <ul class="small">
        <li>Everything comes from <code>shots.json</code>, the same file that writes the storyboard. The drone flies a cubic Hermite path through the keyframes.</li>
        <li>Sticks are derived from the motion: throttle = vertical speed ÷ 6 m/s, yaw = turn rate ÷ 60 °/s, pitch = forward speed ÷ 15 m/s, roll = sideways speed ÷ 15 m/s (linear, Normal mode).</li>
        <li>Body tilt comes from acceleration plus drag; the gimbal stays level and only pitches. Heading of the picture = heading of the aircraft (no gimbal pan).</li>
        <li>H (DJI) is height above the take-off pad, which is 2 m above the water.</li>
      </ul>
      <h3>Assumptions</h3>
      <ul class="small">{#each data.meta.assumptions as a}<li>{a}</li>{/each}</ul>
      <ul class="small">
        <li>{data.geo.bridge.note}; tower height ~190 m and main span ~1013 m used for the model (unverified).</li>
        <li>Cristo Rei ~110 m monument height; Lisbon relief and the city blocks are schematic.</li>
        <li>Wind {data.environment.wind.assumed_ms} m/s from {data.environment.wind.direction_from_deg}° is shown only as ripple drift — it does not push the aircraft.</li>
      </ul>
      <h3>Keyboard</h3>
      <p class="small mono">Space play/pause · ←/→ ±5 s (Shift ±30 s) · [ / ] phase · 1–4 views · +/− speed · F frame · G grid · N day/night · double-click resets zoom</p>
    </div>
  </div>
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
  code { font-family: var(--mono); font-size: 0.95em; }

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
