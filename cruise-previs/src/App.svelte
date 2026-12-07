<script lang="ts">
  import { onMount } from 'svelte';
  import { expoOut } from 'svelte/easing';
  import shipIndex from './data/ships/index.json';
  import { Sim, type Snapshot, type View } from './lib/sim';
  import { clock, compass, mmss, PAD_Z, type ShotsData } from './lib/flight';
  import type { LookMode } from './lib/look';
  import { buildKml } from './lib/kml';
  import { saveFile } from './lib/platform';
  import Stick from './ui/Stick.svelte';
  import Timeline from './ui/Timeline.svelte';
  import Icon, { type IconName } from './ui/Icon.svelte';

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
  let railEl: HTMLElement | undefined = $state();
  let popEl: HTMLElement | undefined = $state();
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
  const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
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
  let pop = $state<'look' | 'export' | null>(null);   // the rail's two popovers
  let expanded = $state(false);                        // the full shot card, opened in place
  let toast = $state('');
  let toastTimer = 0;
  function say(m: string) { toast = m; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => (toast = ''), 6000); }
  let showInfo = $state(false);
  let narrow = $state(false);
  let dockH = $state(130);
  let capH = $state(0);
  let teleAll = $state(false);   // phone: the full telemetry grid on demand
  $effect(() => { document.documentElement.dataset.theme = theme; save('theme', theme); });
  $effect(() => save('frame', frame));
  $effect(() => save('grid', grid ? '1' : '0'));
  $effect(() => { if (sim) sim.setLook(look); save('look', look); });
  $effect(() => { if (sim) sim.look.motionBlur = blur; save('blur', blur ? '1' : '0'); });
  $effect(() => { if (sim) sim.look.dof = dof; save('dof', dof ? '1' : '0'); });
  $effect(() => { if (sim) sim.polariser = pol; save('pol', pol ? '1' : '0'); });

  const speeds = [0.25, 0.5, 1, 2, 4];
  const views: { id: View; label: string; short: string; key: string; icon: IconName }[] = [
    { id: 'drone', label: 'Drone cam', short: 'Cam', key: '1', icon: 'cam' },
    { id: 'chase', label: 'Chase', short: 'Chase', key: '2', icon: 'chase' },
    { id: 'map', label: 'Map', short: 'Map', key: '3', icon: 'map' },
    { id: 'orbit', label: 'Free orbit', short: 'Orbit', key: '4', icon: 'orbit' },
  ];

  onMount(() => {
    const mq = matchMedia('(max-width: 900px), (max-height: 520px)');
    const setN = () => { narrow = mq.matches; };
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
    pop = null;
    try {
      const { blob, ext } = await sim.recordAnimatic(ids);
      say('Saved: ' + await saveFile(`CruisePrevis_${data.ship.id}_${label}.${ext}`, blob));
    } catch (e) { say((e as Error).message); }
  }
  async function exportKml() {
    if (!sim || !data) return;
    pop = null;
    try {
      const blob = new Blob([buildKml(sim.model)], { type: 'application/vnd.google-earth.kml+xml' });
      say('Saved: ' + await saveFile(`CruisePrevis_${data.ship.id}.kml`, blob));
    } catch (e) { say((e as Error).message); }
  }
  let pdfJob = $state<{ done: number; total: number; label: string } | null>(null);
  let pdfCancel = false;
  async function exportPdf() {
    if (!sim || !data || pdfJob) return;
    pop = null; pdfCancel = false; sim.pause();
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
  let busy = $derived(!!snap?.recording || !!pdfJob); // the recording or the storyboard drives the clock and the view
  function step(d: 1 | -1) { if (sim && !busy) sim.nextPhase(d); }

  function onKey(e: KeyboardEvent) {
    if (!sim || (e.target as HTMLElement)?.tagName === 'SELECT') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === 'Escape') { if (pop || showInfo) { pop = null; showInfo = false; } else expanded = false; return; }
    if (busy) return;
    if (k === ' ') { if ((e.target as HTMLElement)?.tagName === 'BUTTON') return; sim.toggle(); e.preventDefault(); }
    else if (k === 'ArrowRight') sim.seek(sim.t + (e.shiftKey ? 30 : 5));
    else if (k === 'ArrowLeft') sim.seek(sim.t - (e.shiftKey ? 30 : 5));
    else if (k === ']' || k === 'PageDown' || k === 'ArrowDown') { sim.nextPhase(1); e.preventDefault(); }
    else if (k === '[' || k === 'PageUp' || k === 'ArrowUp') { sim.nextPhase(-1); e.preventDefault(); }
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
  // a click anywhere outside the open popover (and outside the rail that opened it) closes it
  function onDown(e: PointerEvent) {
    if (!pop) return;
    const t = e.target as Node;
    if (!popEl?.contains(t) && !railEl?.contains(t)) pop = null;
  }

  // ---- the caption is the feed item: wheel or swipe over it steps one phase
  let wheelAcc = 0, wheelLock = 0;
  function onCapWheel(e: WheelEvent) {
    const body = e.currentTarget as HTMLElement;
    const scroller = body.querySelector('.cap-body') as HTMLElement | null;
    if (expanded && scroller && scroller.scrollHeight > scroller.clientHeight + 2) return; // the open card scrolls instead
    const now = performance.now();
    if (now < wheelLock) return;
    wheelAcc += e.deltaY;
    if (Math.abs(wheelAcc) >= 60) { step(wheelAcc > 0 ? 1 : -1); wheelAcc = 0; wheelLock = now + 380; }
  }
  let touch0: { x: number; y: number } | null = null;
  function onCapTouchStart(e: TouchEvent) { const t = e.touches[0]; touch0 = { x: t.clientX, y: t.clientY }; }
  function onCapTouchEnd(e: TouchEvent) {
    if (!touch0 || expanded) { touch0 = null; return; }
    const t = e.changedTouches[0]; const dx = t.clientX - touch0.x, dy = t.clientY - touch0.y; touch0 = null;
    if (Math.abs(dy) > 44 && Math.abs(dy) > Math.abs(dx) * 1.3) step(dy < 0 ? 1 : -1);   // swipe up = next, as in a feed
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
  const distV = (m: number) => (m >= 1000 ? { v: (m / 1000).toFixed(2), u: 'km' } : { v: String(Math.round(m)), u: 'm' });
  let events = $derived(data ? [
    { t: data.ship.t_bridge, label: 'Ship under the 25 de Abril Bridge' },
    { t: data.ship.t_stopped, label: 'Ship stopped 100 m off the berth' },
    { t: data.ship.t_berthed, label: 'Ship alongside' },
  ] : []);
  let model = $derived(sim?.model);
  let typeLabel: Record<string, string> = { shot: 'Video', stills: 'Stills', reposition: 'Reposition', transit: 'Transit', return: 'Return', takeoff: 'Take-off', landing: 'Landing', preflight: 'Ground' };
  // "Wide — Hasselblad 28 mm eq., 4/3 CMOS" → "Wide 28 mm"
  const lensShort = (label: string) => { const n = label.split('—')[0].trim(); const mm = /(\d+)\s*mm/.exec(label)?.[1]; return mm ? `${n} ${mm} mm` : n; };
  let lensNow = $derived(data ? lensShort(data.aircraft.lenses[snap?.lens ?? 'wide'].label) : '');
  let camLine = $derived.by(() => {
    if (!cam) return lensNow;
    const parts = [lensShort(cam.lens_label)];
    if (cam.recording || cam.stills) parts.push(cam.resolution + (cam.fps ? ` · ${cam.fps} fps` : ''));
    parts.push(cam.shutter, `ISO ${cam.iso}`, cam.aperture, cam.nd);
    return parts.join(' · ');
  });
  let phIdx = $derived(model && ph ? model.phases.findIndex((p) => p.id === ph!.id) : -1);
  let nextPh = $derived(model && phIdx >= 0 ? model.phases[phIdx + 1] ?? null : null);
  let hull = $derived(st ? (st.hullClearance < 40 ? 'crit' : st.hullClearance < 60 ? 'warn' : '') : '');
  type Cell = { label: string; v: string; u?: string; core?: boolean; level?: string; note?: string };
  let tele = $derived.by((): Cell[] => {
    if (!st) return [];
    const ds = distV(st.distShip), dh = distV(st.hullClearance), dm = distV(st.distHome);
    return [
      { label: 'H (DJI)', v: f1(st.z - PAD_Z), u: 'm', core: true },
      { label: 'Above water', v: f1(st.z), u: 'm' },
      { label: 'Speed', v: f1(st.speed), u: 'm/s', core: true },
      { label: 'Vert. speed', v: f1(st.vz), u: 'm/s' },
      { label: 'To ship', v: ds.v, u: ds.u, core: true },
      { label: 'Hull clearance', v: dh.v, u: dh.u, core: true, level: hull, note: hull === 'crit' ? 'under 40 m' : hull === 'warn' ? 'under 60 m' : '' },
      { label: 'To home', v: dm.v, u: dm.u },
      { label: 'Heading', v: f0(st.heading) + '°', u: compass(st.heading), core: true },
      { label: 'Gimbal', v: f1(st.gimbal) + '°', core: true },
      { label: 'Yaw rate', v: f1(st.yawRate), u: '°/s' },
      { label: 'Tilt fwd / right', v: `${f0(st.tiltFwd)}° / ${f0(st.tiltRight)}°` },
      { label: 'Ship-relative', v: `${f0(st.relFwd)} / ${f0(st.relRight)}`, u: 'fwd / stbd' },
    ];
  });

  // phase-to-phase snap: the caption block enters from the side it was stepped from
  let prevIdx = -1, snapDir = 1;
  $effect.pre(() => { const i = phIdx; snapDir = i >= prevIdx ? 1 : -1; prevIdx = i; });
  function snapIn(_node: Element) {
    const d = snapDir;
    if (reduceMotion) return { duration: 0 };
    return { duration: 200, easing: expoOut, css: (_t: number, u: number) => `transform: translateY(${(u * 40 * d).toFixed(2)}px)` };
  }
  function focusOnMount(node: HTMLElement) { node.focus(); }

  // drone frame overlay: 2.39:1 crop inside the 16:9 picture
  let crop = $derived.by(() => {
    const r = snap?.droneRect; if (!r) return null;
    const ch = frame === '2.39' ? r.w / 2.39 : r.h;
    return { ...r, bar: (r.h - ch) / 2 };
  });
  let isMainDrone = $derived(snap?.view === 'drone');
  let pipShown = $derived(!!snap && snap.view !== 'drone' && !(narrow && expanded));
  let capTop = $derived(narrow ? 52 : pipShown ? 300 : 132);
</script>

<svelte:window onkeydown={onKey} onpointerdown={onDown} />

<canvas bind:this={canvas} class="gl"></canvas>
<div class="stage" bind:this={stageEl}></div>

{#if error}
  <div class="fatal" role="alert">{error}</div>
{/if}

<!-- drone-camera frame guide (main view or picture-in-picture) -->
{#if crop && data}
  <div class="dframe" class:small={!isMainDrone} style="left:{crop.x}px;top:{crop.y}px;width:{crop.w}px;height:{crop.h}px">
    {#if crop.bar > 0.5}<div class="mask top" style="height:{crop.bar}px"></div><div class="mask bot" style="height:{crop.bar}px"></div>{/if}
    {#if grid}
      <div class="thirds" style="top:{crop.bar}px;bottom:{crop.bar}px">
        <i style="left:33.333%"></i><i style="left:66.666%"></i><b style="top:33.333%"></b><b style="top:66.666%"></b>
      </div>
    {/if}
    <div class="centre"></div>
  </div>
{/if}

{#if data}
<div class="hud" class:compact={narrow} class:open={expanded} style="--dock-h:{dockH}px;--cap-h:{ph ? capH : 0}px">
  <div class="scrim top"></div>
  <div class="scrim bot"></div>
  <div class="scrim right"></div>
  <div class="scrim left"></div>

  <!-- top-left: what the camera is doing now, the ship, and the drone picture when it is not the main view -->
  <div class="lead">
    <div class="status">
      {#if cam?.recording}<span class="state rec"><Icon name="rec" size={16} />REC</span>
      {:else if cam?.stills}<span class="state">PHOTO</span>
      {:else}<span class="state stby">STBY</span>{/if}
      <span class="clock">{snap ? clock(snap.t) : '--:--:--'}</span>
      <span class="sub">{`WET${narrow || !snap ? '' : ` · sun ${f1(snap.sun.el)}° at ${f0(snap.sun.az)}°`} · ${lensNow}`}</span>
    </div>
    <label class="ship">
      <span class="sr">Ship</span>
      <select value={shipId} disabled={shipBusy || busy} onchange={(e) => chooseShip((e.target as HTMLSelectElement).value)}>
        {#each ships as s}<option value={s.id}>{s.name}</option>{/each}
      </select>
      <Icon name="down" size={16} />
    </label>
    {#if pipShown}
      <div class="pip" bind:this={pipEl} aria-label="Drone camera picture-in-picture"></div>
    {/if}
  </div>

  <!-- right: telemetry, then the rail -->
  <div class="side">
    {#if st}
      <section class="tele" class:all={teleAll} aria-label="Telemetry">
        <p class="air" class:on={st.airborne}>{st.airborne ? `Airborne ${mmss(airborneFor)}` : 'On the pad'}</p>
        <dl>
          {#each tele as c}
            <div class:core={c.core} class={c.level}>
              <dt>{c.label}{#if c.note && !narrow}{` · ${c.note}`}{/if}</dt>
              <dd>{c.v}{#if c.u}<small>{c.u}</small>{/if}</dd>
            </div>
          {/each}
        </dl>
        {#if narrow}
          <button class="tele-more" aria-expanded={teleAll} onclick={() => (teleAll = !teleAll)}>{teleAll ? 'Fewer readouts' : 'All readouts'}<Icon name={teleAll ? 'up' : 'down'} size={14} /></button>
        {/if}
        <p class="shipline">Ship {snap!.ss.speed * 1.943844 < 0.05 ? 'stopped' : (snap!.ss.speed * 1.943844).toFixed(1) + ' kn'} · hdg {f0(snap!.ss.heading)}°{#if ph?.ship.activity} · {ph.ship.activity}{/if}</p>
      </section>
    {/if}

    <nav class="rail" bind:this={railEl} aria-label="Views and tools">
      {#each views as v}
        <button class="rb" class:on={snap?.view === v.id} aria-pressed={snap?.view === v.id} onclick={() => setView(v.id)} title="{v.label} ({v.key})">
          <span class="disc"><Icon name={v.icon} /></span><span class="lbl">{v.short}</span>
        </button>
      {/each}
      <span class="gap" aria-hidden="true"></span>
      <button class="rb" class:on={pop === 'look'} aria-haspopup="dialog" aria-expanded={pop === 'look'} onclick={() => (pop = pop === 'look' ? null : 'look')} title="Picture and display options">
        <span class="disc"><Icon name="look" /></span><span class="lbl">Look</span>
      </button>
      <button class="rb" class:on={pop === 'export'} aria-haspopup="menu" aria-expanded={pop === 'export'} disabled={busy} onclick={() => (pop = pop === 'export' ? null : 'export')} title="Export animatic, storyboard or KML">
        <span class="disc"><Icon name="export" /></span><span class="lbl">Export</span>
      </button>
      <button class="rb" onclick={() => { pop = null; showInfo = true; }} title="Sources, assumptions, shortcuts">
        <span class="disc"><Icon name="info" /></span><span class="lbl">Info</span>
      </button>

      {#if pop === 'look'}
        <div class="pop look" bind:this={popEl} role="dialog" aria-label="Picture and display">
          <div class="grp">
          <h2>Picture</h2>
          {@render segRow('Frame guide', 'F', '', [{ v: '16:9', l: '16:9' }, { v: '2.39', l: '2.39:1' }], frame, (v) => (frame = v))}
          {@render swRow('Rule-of-thirds grid', 'G', '', grid, () => (grid = !grid))}
          {@render segRow('Colour', 'L', 'D-Log M is the flat picture as recorded', [{ v: 'graded', l: 'Graded' }, { v: 'dlog', l: 'D-Log M' }], look, (v) => (look = v as LookMode))}
          {@render swRow('Motion blur', 'B', 'At the planned shutter speed', blur, () => (blur = !blur))}
          {@render swRow('Depth of field', 'D', 'From the real focal length and aperture', dof, () => (dof = !dof))}
          {@render swRow('Polariser', 'P', 'Cuts reflections on the water', pol, () => (pol = !pol))}
          </div>
          <div class="grp disp">
          <h2>Display</h2>
          {@render segRow('Contrast', 'N', 'Day is brighter for the phone outdoors', [{ v: 'night', l: 'Night' }, { v: 'day', l: 'Day' }], theme, (v) => (theme = v))}
          {#if snap?.view === 'orbit'}
            {@render segRow('Orbit around', '', '', [{ v: 'ship', l: 'Ship' }, { v: 'drone', l: 'Drone' }], sim?.orbitTarget ?? 'drone', (v) => sim?.setOrbitTarget(v as 'ship' | 'drone'))}
          {/if}
          </div>
        </div>
      {:else if pop === 'export'}
        <div class="pop" bind:this={popEl} role="menu" aria-label="Export">
          <h2>Animatic video</h2>
          {#if canRecord}
            <button class="item" role="menuitem" disabled={!ph?.camera?.recording} onclick={() => ph && exportAnimatic([ph.id], ph.id)}>
              <b>This shot{ph?.camera?.recording ? `, ${ph.id}` : ''}</b>
              <span>{ph?.camera?.recording ? `${mmss(ph.duration_s)}, recorded in real time` : 'Move to a video shot first'}</span>
            </button>
            <button class="item" role="menuitem" onclick={() => exportAnimatic(shotPhases.map((p) => p.id), 'all-shots')}>
              <b>All {shotPhases.length} shots</b>
              <span>{mmss(shotTotalS)}, recorded in real time. Keep the app in front.</span>
            </button>
          {:else}
            <p class="hint">This device cannot record video from the picture.</p>
          {/if}
          <h2>Storyboard</h2>
          <button class="item" role="menuitem" onclick={exportPdf}>
            <b>Printable storyboard (PDF)</b>
            <span>A4 landscape, one page per phase: drone picture, map, camera, sticks, safety. {(model?.phases.length ?? 0) + 1} pages, with the look set now.</span>
          </button>
          <h2>Flight plan</h2>
          <button class="item" role="menuitem" onclick={exportKml}>
            <b>Google Earth file (KML)</b>
            <span>Both flights at height, a pin per phase, the ship's track</span>
          </button>
        </div>
      {/if}
    </nav>
  </div>

  <!-- low-left: the shot card. One phase at a time; wheel or swipe over it to step. -->
  {#if ph}
    <article class="cap" bind:offsetHeight={capH} aria-label="Phase {ph.id}" style="max-height:calc(100dvh - {dockH + 16 + capTop}px)"
      onwheel={onCapWheel} ontouchstart={onCapTouchStart} ontouchend={onCapTouchEnd}>
      {#key ph.id}
        <div class="cap-body" in:snapIn>
          <div class="idrow">
            <span class="pid">{ph.id}</span>
            <span class="kind">{typeLabel[ph.type] ?? ph.type}<br /><span class="time">{mmss(phaseElapsed)} / {mmss(ph.duration_s)}</span></span>
          </div>
          <h1 class="pname">{ph.name}</h1>
          <p class="camline">{camLine}</p>
          <p class="purpose" class:clamp={!expanded}>{ph.purpose}</p>
          {#if expanded}
            <div class="card">
              {#if ph.safety?.length}
                <h3>Safety</h3>
                <ul>{#each ph.safety as s}<li>{s}</li>{/each}</ul>
              {/if}
              {#if ph.abort?.length}
                <h3 class="abort">Abort if</h3>
                <ul>{#each ph.abort as s}<li>{s}</li>{/each}</ul>
                <p><b>Then.</b> {ph.abort_action}</p>
              {/if}
              <h3>Focus and exposure</h3>
              <p>{ph.focus_exposure}</p>
              <h3>Camera</h3>
              {#if cam}
                <dl class="kv">
                  <dt>Lens</dt><dd>{cam.lens_label}</dd>
                  <dt>{cam.stills ? 'Stills' : 'Video'}</dt><dd>{cam.resolution}{cam.fps ? ` · ${cam.fps} fps` : ''}</dd>
                  <dt>Shutter</dt><dd>{cam.shutter}{cam.shutter_angle_deg && cam.fps ? ` (${cam.shutter_angle_deg}°)` : ''}</dd>
                  <dt>ISO</dt><dd>{cam.iso}</dd>
                  <dt>Aperture</dt><dd>{cam.aperture}</dd>
                  <dt>ND</dt><dd>{cam.nd}</dd>
                  <dt>White balance</dt><dd>{cam.white_balance.split(',')[0]}</dd>
                  <dt>Profile</dt><dd>{cam.color_profile}</dd>
                  <dt>Scene</dt><dd>EV₁₀₀ {cam.scene_ev100} · sun {cam.sun_elevation_deg}°</dd>
                  {#if snap}
                    <dt>Focus</dt><dd>{metres(snap.focusM)}, on the ship</dd>
                    <dt>Sharp from</dt><dd>{metres(snap.dofNear)} to {metres(snap.dofFar)}</dd>
                    <dt>Optics</dt><dd>{snap.optics.focal_mm} mm · {snap.optics.label}</dd>
                  {/if}
                </dl>
              {:else}
                <p>Not recording in this phase. The camera stays on {(flight ?? data.flights[0]).nd_filter}, with the settings of the next shot.</p>
              {/if}
              {#if seg}
                <h3>Stick plan, this third</h3>
                <p><b>Left.</b> {seg.left_stick}</p>
                <p><b>Right.</b> {seg.right_stick}</p>
              {/if}
            </div>
          {/if}
        </div>
      {/key}
      <div class="cap-actions">
        <button class="ghost" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>
          {expanded ? 'Less' : 'Shot card'}<Icon name={expanded ? 'down' : 'up'} size={16} />
        </button>
        {#if nextPh}
          <button class="next" onclick={() => step(1)} disabled={busy} title="Next phase (↓ or ])">
            <Icon name="down" size={16} /><span class="nl">Next</span><b>{nextPh.id}</b><span class="nn">{nextPh.name}</span>
          </button>
        {/if}
      </div>
    </article>
  {/if}

  <!-- bottom: sticks either side, as on the controller; transport and timeline between -->
  <footer class="dock" bind:offsetHeight={dockH}>
    {#if st}
      <Stick label="Left stick" x={st.yaw} y={st.throttle} xName="Yaw" yName="Thr" />
    {:else}<span></span>{/if}
    <div class="transport">
      <div class="row">
        <button class="pp" onclick={() => sim?.toggle()} disabled={busy} aria-label={snap?.playing ? 'Pause' : 'Play'} title="Play or pause (Space)">
          <Icon name={snap?.playing ? 'pause' : 'play'} size={22} />
        </button>
        <button class="icon-btn" onclick={() => step(-1)} disabled={busy} aria-label="Previous phase" title="Previous phase (↑ or [)"><Icon name="prev" /></button>
        <button class="icon-btn" onclick={() => step(1)} disabled={busy} aria-label="Next phase" title="Next phase (↓ or ])"><Icon name="next" /></button>
        <label class="phsel">
          <span class="sr">Jump to phase</span>
          <select value={ph?.id ?? ''} disabled={busy} onchange={(e) => sim?.jumpToPhase((e.target as HTMLSelectElement).value)}>
            {#each model?.phases ?? [] as p}<option value={p.id}>{p.id} · {p.clock_start} · {p.name}</option>{/each}
          </select>
          <Icon name="down" size={16} />
        </label>
        <div class="speeds" role="group" aria-label="Playback speed">
          {#each speeds as s}<button class:on={snap?.speed === s} aria-pressed={snap?.speed === s} disabled={busy} onclick={() => sim?.setSpeed(s)}>{s}×</button>{/each}
        </div>
      </div>
      {#if model && snap}
        <Timeline phases={model.phases} t0={model.t0} t1={model.t1} t={snap.t} current={ph?.id ?? ''} onseek={(t) => { if (!busy) sim?.seek(t); }} {events} />
      {/if}
    </div>
    {#if st}
      <Stick label="Right stick" x={st.roll} y={st.pitch} xName="Roll" yName="Pitch" />
    {:else}<span></span>{/if}
  </footer>
</div>

{#if rec}
  <div class="bar-status" role="status">
    <span class="state rec"><Icon name="rec" size={16} />Recording</span>
    <span>{rec.phaseId} · shot {rec.index + 1} of {rec.total}</span>
    <progress max="1" value={(rec.index + rec.progress) / rec.total}></progress>
    <button class="ghost" onclick={() => sim?.stopAnimatic()}>Stop and save</button>
  </div>
{/if}
{#if pdfJob}
  <div class="bar-status" role="status">
    <span>Building the storyboard PDF</span>
    <span class="dim">page {Math.min(pdfJob.done + 1, pdfJob.total)} of {pdfJob.total} · {pdfJob.label}</span>
    <progress max={pdfJob.total} value={pdfJob.done}></progress>
    <button class="ghost" onclick={() => (pdfCancel = true)}>Cancel</button>
  </div>
{/if}
{#if toast}<div class="toast" role="status" style="bottom:{dockH + 20}px">{toast}</div>{/if}

{#if showInfo}
  <div class="veil" role="presentation" onclick={() => (showInfo = false)}></div>
  <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="info-title">
    <button class="icon-btn close" onclick={() => (showInfo = false)} aria-label="Close" use:focusOnMount><Icon name="close" /></button>
    <h2 id="info-title">{data.meta.title}</h2>
    <p class="dim">Plan v{data.meta.version} · generated {data.meta.generated} · {data.aircraft.model}, {data.aircraft.controller}, Mode 2</p>
    <h3>How to read it</h3>
    <ul>
      <li>Everything comes from this ship's plan file, the same file that writes the storyboard. The drone flies a smooth quintic path through the keyframes (position, speed and acceleration all continuous).</li>
      <li>Sticks are derived from the motion: throttle = vertical speed ÷ 6 m/s, yaw = turn rate ÷ 60 °/s, pitch = forward speed ÷ 15 m/s, roll = sideways speed ÷ 15 m/s (linear, Normal mode).</li>
      <li>Body tilt comes from acceleration plus drag; the gimbal stays level and only pitches. Heading of the picture = heading of the aircraft (no gimbal pan).</li>
      <li>H (DJI) is height above the take-off pad, which is 2 m above the water.</li>
      <li>Hull clearance turns yellow under 60 m and red under 40 m, the plan's abort limit.</li>
    </ul>
    <h3>Assumptions</h3>
    <ul>{#each data.meta.assumptions as a}<li>{a}</li>{/each}</ul>
    <ul>
      <li>{data.geo.bridge.note}; tower height ~190 m and main span ~1013 m used for the model (unverified).</li>
      <li>Cristo Rei ~110 m monument height. Shoreline, terrain and buildings come from {sim?.world.geo.sources.join('; ') ?? 'map data'}; building heights are real where the map records them, otherwise typical for the building type.</li>
      <li>Depth of field uses the real focal length and aperture with focus on the ship. Motion blur uses the planned shutter speed. The D-Log M picture is an approximation of the flat recorded look.</li>
      <li>Wind {data.environment.wind.assumed_ms} m/s from {data.environment.wind.direction_from_deg}° is shown only as ripple drift; it does not push the aircraft.</li>
    </ul>
    <h3>Keyboard</h3>
    <dl class="keys">
      <dt><kbd>Space</kbd></dt><dd>Play or pause</dd>
      <dt><kbd>←</kbd> <kbd>→</kbd></dt><dd>Back or forward 5 s, with <kbd>Shift</kbd> 30 s</dd>
      <dt><kbd>↑</kbd> <kbd>↓</kbd> <kbd>[</kbd> <kbd>]</kbd></dt><dd>Previous or next phase (also the wheel or a swipe over the shot card)</dd>
      <dt><kbd>1</kbd>–<kbd>4</kbd></dt><dd>Drone cam, chase, map, free orbit</dd>
      <dt><kbd>+</kbd> <kbd>−</kbd></dt><dd>Playback speed</dd>
      <dt><kbd>F</kbd> <kbd>G</kbd></dt><dd>Frame guide, rule-of-thirds grid</dd>
      <dt><kbd>L</kbd> <kbd>B</kbd> <kbd>D</kbd> <kbd>P</kbd></dt><dd>Graded or D-Log M, motion blur, depth of field, polariser</dd>
      <dt><kbd>N</kbd></dt><dd>Night or Day display</dd>
      <dt><kbd>Esc</kbd></dt><dd>Close what is open</dd>
      <dt>Double-click</dt><dd>Reset the zoom of chase and map</dd>
    </dl>
  </div>
{/if}
{/if}

{#snippet swRow(label: string, key: string, desc: string, on: boolean, toggle: () => void)}
  <div class="opt">
    <div class="ol"><span>{label}{#if key}<kbd>{key}</kbd>{/if}</span>{#if desc}<small>{desc}</small>{/if}</div>
    <button class="switch" role="switch" aria-checked={on} aria-label={label} onclick={toggle}><i></i></button>
  </div>
{/snippet}

{#snippet segRow(label: string, key: string, desc: string, opts: { v: string; l: string }[], cur: string, set: (v: string) => void)}
  <div class="opt">
    <div class="ol"><span>{label}{#if key}<kbd>{key}</kbd>{/if}</span>{#if desc}<small>{desc}</small>{/if}</div>
    <div class="segd" role="group" aria-label={label}>
      {#each opts as o}<button class:on={cur === o.v} aria-pressed={cur === o.v} onclick={() => set(o.v)}>{o.l}</button>{/each}
    </div>
  </div>
{/snippet}

<style>
  .gl { position: fixed; inset: 0; width: 100vw; height: 100vh; display: block; touch-action: none; }
  .stage { position: fixed; inset: 0; pointer-events: none; }
  .fatal { position: fixed; inset: 0; display: grid; place-items: center; color: var(--fg); background: var(--ink); padding: 24px; text-align: center; z-index: 50; font: 500 16px/1.5 var(--ui); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

  /* ---------- the layer over the picture */
  .hud { position: fixed; inset: 0; pointer-events: none; z-index: 2; color: var(--fg);
    --edge: max(28px, env(safe-area-inset-left)); --edge-r: max(24px, env(safe-area-inset-right)); --top: max(20px, env(safe-area-inset-top)); }
  .hud > :not(.scrim) { pointer-events: auto; }
  .scrim { position: absolute; left: 0; right: 0; pointer-events: none; }
  .scrim.top { top: 0; height: var(--scrim-top-h); background: linear-gradient(rgba(0, 0, 0, var(--scrim-top)), rgba(0, 0, 0, calc(var(--scrim-top) * var(--scrim-mid))) 55%, transparent); }
  /* sized from the measured caption: dense from the caption's top edge down */
  .scrim.bot { bottom: 0; height: calc(var(--dock-h) + var(--cap-h) + 150px); min-height: 34vh;
    background: linear-gradient(transparent, rgba(0, 0, 0, calc(var(--scrim-bot) * 0.72)) 150px, rgba(0, 0, 0, var(--scrim-bot))); }
  .scrim.right { top: 0; bottom: 0; left: auto; width: min(560px, 42vw);
    background: linear-gradient(270deg, rgba(0, 0, 0, calc(var(--scrim-top) * 0.7)), rgba(0, 0, 0, calc(var(--scrim-top) * 0.32)) 62%, transparent); }
  .scrim.left { top: 0; bottom: 0; right: auto; width: min(760px, 70vw); opacity: 0; transition: opacity 0.3s var(--ease-out);
    background: linear-gradient(90deg, rgba(0, 0, 0, 0.88), rgba(0, 0, 0, 0.7) 55%, transparent); }
  .open .scrim.left { opacity: 1; }

  button, select { font: 600 13px/1 var(--ui); color: var(--fg); cursor: pointer; }
  button { background: none; border: 0; padding: 0; }
  button:disabled, select:disabled { opacity: 0.4; cursor: default; }
  kbd { font: 600 11px/1 var(--ui); padding: 3px 5px; border: 1px solid var(--line); border-radius: 4px; color: var(--fg-2); }

  .ghost { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 12px; border-radius: 8px; background: var(--fill); border: 1px solid var(--line); }
  .ghost:hover:not(:disabled) { background: var(--fill-hover); }
  .icon-btn { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; }
  .icon-btn:hover:not(:disabled) { background: var(--fill-hover); }

  /* ---------- top-left */
  .lead { position: absolute; left: var(--edge); top: var(--top); display: flex; flex-direction: column; align-items: flex-start; gap: 8px; text-shadow: var(--shade); }
  .status { display: flex; align-items: baseline; gap: 12px; white-space: nowrap; }
  .state { display: inline-flex; align-items: center; gap: 5px; font: 700 13px/1 var(--ui); letter-spacing: 0.06em; align-self: center; }
  .state.rec { color: var(--rec); }
  .state.stby { color: var(--fg-2); }
  .clock { font: 600 22px/1 var(--ui); letter-spacing: -0.01em; }
  .sub { font: 500 13px/1 var(--ui); color: var(--fg-2); }
  .ship { position: relative; display: inline-flex; align-items: center; color: var(--fg); margin-left: -10px; }
  .ship select, .phsel select { appearance: none; -webkit-appearance: none; background: transparent; border: 1px solid transparent; border-radius: 8px;
    padding: 7px 30px 7px 10px; font: 600 15px/1.1 var(--ui); field-sizing: content; max-width: min(360px, 40vw); text-overflow: ellipsis; text-shadow: var(--shade); }
  .ship select:hover:not(:disabled), .phsel select:hover:not(:disabled) { background: var(--fill); border-color: var(--line); }
  .ship :global(.icon), .phsel :global(.icon) { position: absolute; right: 9px; pointer-events: none; }
  .pip { width: 300px; aspect-ratio: 16 / 9; border-radius: 6px; outline: 1px solid var(--line); margin-top: 4px; }

  /* ---------- right: telemetry and rail */
  .side { position: absolute; right: var(--edge-r); top: var(--top); bottom: calc(var(--dock-h) + 8px); display: flex; flex-direction: column; align-items: flex-end; gap: 18px; }
  .tele { text-shadow: var(--shade); text-align: right; }
  .tele dl { display: grid; grid-template-columns: repeat(4, minmax(88px, auto)); gap: 10px 22px; margin: 0; }
  .tele dl > div { min-width: 0; }
  .tele dt { font: 500 12px/1.25 var(--ui); color: var(--fg-3); white-space: nowrap; }
  .tele dd { margin: 2px 0 0; font: 600 18px/1.1 var(--ui); letter-spacing: -0.01em; white-space: nowrap; }
  .tele small { font-size: 12px; font-weight: 500; color: var(--fg-2); margin-left: 0.2em; }
  .tele .warn dt, .tele .warn dd, .tele .warn small { color: var(--warn); }
  .tele .crit dt, .tele .crit dd, .tele .crit small { color: var(--rec); }
  .air { margin: 0 0 8px; font: 600 13px/1 var(--ui); color: var(--fg-3); }
  .air.on { color: var(--fg); }
  .tele-more { display: inline-flex; align-items: center; gap: 4px; margin-top: 4px; font: 600 11px/1 var(--ui); color: var(--fg-2); padding: 5px 0 5px 8px; }
  .shipline { margin: 10px 0 0; font: 500 13px/1.3 var(--ui); color: var(--fg-2); max-width: 470px; margin-left: auto; }

  .rail { position: relative; display: flex; flex-direction: column; align-items: center; gap: 10px; margin-block: auto; }
  .rail .gap { height: 6px; }
  .rb { display: flex; flex-direction: column; align-items: center; gap: 4px; width: 56px; }
  .disc { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; background: rgba(0, 0, 0, 0.5); border: 1px solid var(--line);
    transition: background-color 0.15s, color 0.15s; }
  .rb:not(.on):hover:not(:disabled) .disc { background: rgba(0, 0, 0, 0.6); border-color: rgba(255, 255, 255, 0.5); }
  .rb.on .disc { background: var(--fg); color: var(--ink); border-color: var(--fg); }
  .lbl { font: 600 11px/1 var(--ui); text-shadow: var(--shade); }

  .pop { position: absolute; right: calc(100% + 14px); top: 50%; transform: translateY(-50%); width: 340px; max-height: calc(100dvh - 40px); overflow-y: auto;
    background: var(--sheet); border: 1px solid var(--line); border-radius: 12px; padding: 6px 16px 14px; box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55); z-index: 10; }
  .pop.look { display: flex; flex-direction: column; mask-image: linear-gradient(#000 calc(100% - 22px), transparent); padding-bottom: 22px; }
  .pop h2 { margin: 14px 0 6px; font: 700 15px/1.2 var(--ui); }
  .opt { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 8px 0; border-top: 1px solid rgba(255, 255, 255, 0.1); }
  .pop h2 + .opt { border-top: 0; }
  .compact .pop .disp { order: -1; }
  .ol { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .ol span { display: flex; align-items: center; gap: 8px; font: 500 14px/1.2 var(--ui); }
  .ol small { font: 400 12px/1.3 var(--ui); color: var(--fg-3); }
  .ol kbd { font-size: 10px; padding: 2px 4px; color: var(--fg-3); }
  .switch { flex: 0 0 auto; position: relative; width: 42px; height: 26px; border-radius: 13px; background: rgba(255, 255, 255, 0.2); transition: background-color 0.18s; }
  .switch i { position: absolute; left: 3px; top: 3px; width: 20px; height: 20px; border-radius: 50%; background: var(--fg); transition: transform 0.22s var(--ease-out); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4); }
  .switch[aria-checked='true'] { background: var(--fg); }
  .switch[aria-checked='true'] i { transform: translateX(16px); background: var(--ink); }
  .segd { flex: 0 0 auto; display: flex; padding: 2px; border-radius: 9px; background: rgba(255, 255, 255, 0.12); }
  .segd button { padding: 7px 10px; border-radius: 7px; font-size: 12.5px; color: var(--fg-2); }
  .segd button.on { background: var(--fg); color: var(--ink); }
  .segd button:hover:not(.on) { color: var(--fg); }
  .item { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; width: 100%; text-align: left; padding: 10px; margin: 0 -10px; width: calc(100% + 20px); border-radius: 8px; }
  .item:hover:not(:disabled) { background: rgba(255, 255, 255, 0.1); }
  .item b { font: 600 14px/1.25 var(--ui); }
  .item span { font: 400 12.5px/1.4 var(--ui); color: var(--fg-3); }
  .hint { margin: 0; font: 400 13px/1.4 var(--ui); color: var(--fg-3); }

  /* ---------- low-left: the shot card */
  .cap { position: absolute; left: var(--edge); bottom: calc(var(--dock-h) + 12px); width: min(600px, 46vw); display: flex; flex-direction: column; gap: 14px; text-shadow: var(--shade); }
  .cap-body { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
  .open .cap-body { mask-image: linear-gradient(#000 calc(100% - 28px), transparent); padding-bottom: 20px; }
  .idrow { display: flex; align-items: flex-end; gap: 14px; }
  .pid { font: 600 108px/0.86 var(--display); letter-spacing: -0.01em; }
  .kind { font: 600 13px/1.35 var(--ui); padding-bottom: 2px; }
  .time { font-weight: 500; color: var(--fg-2); }
  .pname { margin: 10px 0 0; font: 650 26px/1.15 var(--ui); letter-spacing: -0.015em; text-wrap: balance; }
  .camline { margin: 8px 0 0; font: 500 14px/1.35 var(--ui); color: var(--fg-2); }
  .purpose { margin: 10px 0 0; font: 400 16px/1.5 var(--ui); max-width: 62ch; }
  .purpose.clamp { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .card { margin-top: 6px; max-width: 62ch; }
  .card p, .card li { font: 400 14px/1.5 var(--ui); color: var(--fg-2); }
  .card p { margin: 8px 0 0; }
  .card b { color: var(--fg); font-weight: 600; }
  .card h3 { margin: 20px 0 4px; font: 650 15px/1.2 var(--ui); }
  .card h3.abort { color: var(--warn); }
  .card ul { margin: 4px 0 0; padding-left: 18px; }
  .card li { margin-bottom: 3px; }
  .kv { display: grid; grid-template-columns: max-content 1fr; gap: 5px 16px; margin: 6px 0 0; }
  .kv dt { font: 500 13px/1.4 var(--ui); color: var(--fg-3); }
  .kv dd { margin: 0; font: 500 14px/1.4 var(--ui); }
  .cap-actions { display: flex; align-items: center; gap: 10px; flex: 0 0 auto; }
  .next { display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 12px 0 8px; border-radius: 8px; min-width: 0; color: var(--fg-2); }
  .next:hover:not(:disabled) { background: var(--fill); color: var(--fg); }
  .next b { font-weight: 700; color: var(--fg); }
  .nn { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nl { font-weight: 500; }

  /* ---------- bottom dock */
  .dock { position: absolute; left: 0; right: 0; bottom: 0; display: grid; grid-template-columns: auto 1fr auto; align-items: end; gap: 28px;
    padding: 0 var(--edge-r) max(16px, env(safe-area-inset-bottom)) var(--edge); --stick-size: 84px; }
  .transport { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding-bottom: 2px; }
  .transport .row { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .pp { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 50%; background: var(--fg); color: var(--ink); margin-right: 4px; flex: 0 0 auto; }
  .pp:hover:not(:disabled) { background: rgba(255, 255, 255, 0.86); }
  .phsel { position: relative; display: inline-flex; align-items: center; min-width: 0; flex: 0 1 auto; margin-left: 4px; }
  .phsel select { font-size: 14px; font-weight: 500; max-width: 420px; width: 100%; }
  .speeds { display: flex; margin-left: auto; padding: 2px; border-radius: 9px; background: rgba(0, 0, 0, 0.35); border: 1px solid var(--line); flex: 0 0 auto; }
  .speeds button { padding: 7px 9px; border-radius: 7px; font-size: 12.5px; color: var(--fg-2); }
  .speeds button.on { background: var(--fg); color: var(--ink); }
  .speeds button:hover:not(.on):not(:disabled) { color: var(--fg); }

  /* ---------- status bars, toast, info sheet */
  .bar-status { position: fixed; z-index: 15; left: 50%; top: max(20px, env(safe-area-inset-top)); transform: translateX(-50%); display: flex; align-items: center; gap: 14px;
    padding: 8px 8px 8px 16px; border-radius: 12px; background: var(--sheet); border: 1px solid var(--line); font: 600 13px var(--ui); max-width: 94vw; flex-wrap: wrap;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5); }
  .bar-status progress { width: 150px; height: 4px; appearance: none; -webkit-appearance: none; border: 0; border-radius: 2px; background: rgba(255, 255, 255, 0.2); overflow: hidden; }
  .bar-status progress::-webkit-progress-bar { background: rgba(255, 255, 255, 0.2); }
  .bar-status progress::-webkit-progress-value { background: var(--fg); }
  .bar-status progress::-moz-progress-bar { background: var(--fg); }
  .dim { color: var(--fg-3); font-weight: 500; }
  .toast { position: fixed; z-index: 30; left: 50%; transform: translateX(-50%); padding: 10px 16px; border-radius: 10px; font: 500 14px/1.4 var(--ui);
    background: var(--sheet); border: 1px solid var(--line); max-width: 92vw; overflow-wrap: anywhere; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5); }

  .veil { position: fixed; inset: 0; z-index: 19; background: rgba(0, 0, 0, 0.45); }
  .sheet { position: fixed; z-index: 20; top: 0; right: 0; bottom: 0; width: min(580px, 100vw); overflow-y: auto; background: var(--sheet); border-left: 1px solid var(--line);
    padding: max(28px, env(safe-area-inset-top)) max(32px, env(safe-area-inset-right)) 32px 32px; color: var(--fg); }
  .sheet h2 { margin: 0 48px 6px 0; font: 650 22px/1.2 var(--ui); letter-spacing: -0.01em; text-wrap: balance; }
  .sheet h3 { margin: 26px 0 8px; font: 650 15px/1.2 var(--ui); }
  .sheet p { margin: 0; font: 400 14px/1.5 var(--ui); }
  .sheet ul { margin: 0 0 8px; padding-left: 18px; }
  .sheet li { font: 400 14px/1.5 var(--ui); color: var(--fg-2); margin-bottom: 5px; }
  .close { position: absolute; right: 18px; top: max(18px, env(safe-area-inset-top)); }
  .keys { display: grid; grid-template-columns: max-content 1fr; gap: 8px 16px; margin: 0; align-items: baseline; }
  .keys dt { font: 500 13px var(--ui); color: var(--fg-3); white-space: nowrap; }
  .keys dd { margin: 0; font: 400 14px/1.45 var(--ui); color: var(--fg-2); }

  /* ---------- drone frame guide */
  .dframe { position: fixed; z-index: 1; pointer-events: none; }
  .dframe.small { outline: 1px solid var(--line); border-radius: 6px; overflow: hidden; }
  .mask { position: absolute; left: 0; right: 0; background: rgba(0, 0, 0, 0.7); }
  .mask.top { top: 0; } .mask.bot { bottom: 0; }
  .thirds { position: absolute; left: 0; right: 0; }
  .thirds i, .thirds b { position: absolute; background: rgba(255, 255, 255, 0.3); }
  .thirds i { top: 0; bottom: 0; width: 1px; } .thirds b { left: 0; right: 0; height: 1px; }
  .centre { position: absolute; left: 50%; top: 50%; width: 20px; height: 20px; margin: -10px 0 0 -10px;
    background: linear-gradient(rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0.7)) center/1px 100% no-repeat, linear-gradient(rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0.7)) center/100% 1px no-repeat; }
  .small .centre { display: none; }

  /* ---------- shorter desktop windows */
  @media (max-height: 820px) {
    .pid { font-size: 72px; }
    .pname { font-size: 23px; }
    .tele dl { gap: 8px 20px; }
    .tele dd { font-size: 17px; }
    .disc { width: 40px; height: 40px; }
    .rail { gap: 8px; }
  }

  /* ---------- phones (landscape) and small tablets: same world, less room */
  .compact { --edge: max(12px, env(safe-area-inset-left)); --edge-r: max(8px, env(safe-area-inset-right)); --top: max(8px, env(safe-area-inset-top)); }
  .compact .scrim.top { height: calc(var(--scrim-top-h) * 0.62); }
  .compact .status { gap: 8px; }
  .compact .clock { font-size: 16px; }
  .compact .sub { font-size: 11.5px; }
  .compact .state { font-size: 11.5px; }
  .compact .lead { gap: 2px; }
  .compact .ship { margin-left: -8px; }
  .compact .ship select { font-size: 13px; padding: 5px 26px 5px 8px; max-width: 230px; }
  .compact .pip { width: 172px; margin-top: 2px; }
  .open.compact .ship { display: none; }

  .compact .side { flex-direction: row; align-items: flex-start; bottom: max(8px, env(safe-area-inset-bottom)); gap: 12px; }
  .compact .rail { align-self: center; gap: 4px; margin-block: 0; }
  .compact .rail .gap { height: 2px; }
  .compact .rb { width: 40px; }
  .compact .disc { width: 36px; height: 36px; }
  .compact .disc :global(.icon) { width: 18px; height: 18px; }
  .compact .lbl { display: none; }
  .compact .tele dl { grid-template-columns: repeat(3, auto); gap: 4px 14px; }
  .compact .tele:not(.all) dl > div:not(.core) { display: none; }
  .compact .tele.all dl { grid-template-columns: repeat(4, auto); }
  .compact .tele dt { font-size: 10.5px; }
  .compact .tele dd { font-size: 14px; margin-top: 1px; }
  .compact .tele small { font-size: 10.5px; }
  .compact .air { font-size: 11px; margin-bottom: 4px; }
  .compact .tele:not(.all) .shipline { display: none; }
  .compact .shipline { font-size: 11px; max-width: 330px; margin-top: 4px; }
  .compact .scrim.right { width: 56vw; }
  .compact .pop { width: min(320px, calc(100vw - 80px)); max-height: calc(100dvh - 16px); }

  .compact .cap { bottom: calc(var(--dock-h) + 4px); width: min(420px, 56vw); gap: 6px; }
  .compact .pid { font-size: 40px; }
  .compact .idrow { gap: 10px; }
  .compact .kind { font-size: 11.5px; padding-bottom: 0; }
  .compact .pname { margin-top: 4px; font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .open.compact .pname { white-space: normal; }
  .compact .camline { margin-top: 3px; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .compact .purpose { display: none; font-size: 14px; }
  .open.compact .purpose { display: block; }
  .open.compact .cap { width: min(520px, calc(100vw - 120px)); }
  .compact .card p, .compact .card li { font-size: 13px; }
  .compact .ghost, .compact .next { height: 30px; font-size: 12px; }
  .compact .nn { display: none; }

  .compact .dock { --stick-size: 54px; gap: 12px; padding: 0 calc(var(--edge-r) + 52px) max(6px, env(safe-area-inset-bottom)) var(--edge); }
  .compact .transport { gap: 6px; }
  .compact .transport .row { gap: 2px; }
  .compact .pp { width: 36px; height: 36px; }
  .compact .icon-btn { width: 32px; height: 32px; }
  .compact .phsel select { font-size: 12px; padding: 5px 24px 5px 6px; max-width: 190px; }
  .compact .speeds button { padding: 5px 6px; font-size: 11px; }
  .bar-status { font-size: 12px; }
</style>
