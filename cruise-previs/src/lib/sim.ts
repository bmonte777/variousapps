// Renderer, cameras and the clock. The UI (Svelte) reads `snapshot` every frame and drives the sim
// through play/pause/seek/speed/view setters, ship selection, camera-look toggles and exports.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DEG, Model, PAD_Z, clock, type DroneState, type Phase, type ShipState, type ShotsData } from './flight';
import { LOCATOR_LAYER, MAP_LAYER, World, enu } from './scene';
import { CameraLook, OPTICS, dofLimits, type LookMode, type Optics } from './look';

export type View = 'drone' | 'chase' | 'map' | 'orbit';
export type Rect = { x: number; y: number; w: number; h: number };
type Lens = 'wide' | 'medium' | 'tele';
/** A north-up map crop: centre (m east, m north), half-height in metres, width ÷ height. */
const MAP_PRINT_GAIN = 2.6;
export type MapFrame = { cx: number; cy: number; half: number; aspect: number };

export interface Snapshot {
  t: number; playing: boolean; speed: number; view: View;
  st: DroneState; ss: ShipState; phase: (Phase & { flightId: string }) | null;
  lens: Lens; sun: { el: number; az: number };
  droneRect: Rect | null; // where the drone-camera picture is, in CSS px (main or PiP)
  mapMpp: number;
  focusM: number; dofNear: number; dofFar: number; shutterS: number; optics: Optics;
  recording: { phaseId: string; index: number; total: number; progress: number } | null;
}

export class Sim {
  model!: Model; world: World; renderer: THREE.WebGLRenderer; canvas: HTMLCanvasElement;
  droneCam = new THREE.PerspectiveCamera(39.6, 16 / 9, 0.3, 40000);
  private prevCam = new THREE.PerspectiveCamera(39.6, 16 / 9, 0.3, 40000);
  chaseCam = new THREE.PerspectiveCamera(55, 1, 0.05, 40000);
  orbitCam = new THREE.PerspectiveCamera(50, 1, 0.5, 60000);
  mapCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 20000);
  orbit: OrbitControls;
  look: CameraLook; polariser = true;
  t = 0; playing = false; speed = 1; view: View = 'chase';
  orbitTarget: 'drone' | 'ship' = 'drone';
  chaseDist = 7; mapZoom = 1; mapPan = new THREE.Vector2();
  stageEl: HTMLElement | null = null; pipEl: HTMLElement | null = null;
  snapshot!: Snapshot;
  onFrame: ((s: Snapshot) => void) | null = null;
  private last = performance.now(); private wall = 0; private raf = 0; private prevTarget = new THREE.Vector3();
  private shipNow = new THREE.Matrix4(); private shipPrev = new THREE.Matrix4(); private shipBox = new THREE.Vector3();
  lowDetail: boolean;
  private mapFrame: MapFrame | null = null; private mapHighlight = true; private quiet = false;
  private rec: {
    ids: string[]; index: number; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; recorder: MediaRecorder; chunks: Blob[];
    resolve: (b: Blob) => void; reject: (e: Error) => void; saved: { view: View; speed: number; playing: boolean; t: number }; mime: string;
  } | null = null;

  constructor(canvas: HTMLCanvasElement, data: ShotsData) {
    this.canvas = canvas;
    const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) < 700;
    this.lowDetail = mobile;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, logarithmicDepthBuffer: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.9;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
    this.world = new World(data, this.renderer, mobile);
    this.look = new CameraLook(mobile ? 0 : 4);
    this.mapCam.layers.enable(MAP_LAYER);
    this.chaseCam.layers.enable(LOCATOR_LAYER); this.orbitCam.layers.enable(LOCATOR_LAYER);
    this.mapCam.up.set(0, 0, -1);
    for (const c of [this.droneCam, this.prevCam, this.chaseCam, this.orbitCam]) c.rotation.order = 'YXZ';
    this.orbit = new OrbitControls(this.orbitCam, canvas);
    this.orbit.enableDamping = true; this.orbit.maxPolarAngle = Math.PI * 0.495; this.orbit.minDistance = 0.5; this.orbit.maxDistance = 9000;
    this.orbit.enabled = false;
    this.setShip(data, true);
    this.bindInput();
  }

  /** Load another ship's plan, staying in the same phase at the same point through it. */
  setShip(data: ShotsData, first = false) {
    const old = first ? null : this.model.phaseAt(this.t);
    const frac = old ? (this.t - old.t_start) / Math.max(old.t_end - old.t_start, 1e-6) : 0;
    this.model = new Model(data);
    this.world.setModel(this.model);
    const s = data.ship;
    this.shipBox.set(s.beam_m / 2 + 6, s.funnel_top_m + 15, s.length_m / 2 + 10);
    const target = old ? this.model.phases.find((p) => p.id === old.id) : this.model.phases.find((p) => p.type === 'shot');
    this.t = target ? target.t_start + (old ? frac * (target.t_end - target.t_start) : 0) : this.model.t0;
    this.resetOrbit();
  }

  // ------------------------------------------------------------------ controls
  play() { this.playing = true; } pause() { this.playing = false; } toggle() { this.playing = !this.playing; }
  seek(t: number) { this.t = THREE.MathUtils.clamp(t, this.model.t0, this.model.t1); }
  setSpeed(s: number) { this.speed = s; }
  setView(v: View) { this.view = v; this.orbit.enabled = v === 'orbit'; if (v === 'orbit') this.resetOrbit(); }
  setLook(mode: LookMode) { this.look.mode = mode; }
  jumpToPhase(id: string) { const p = this.model.phases.find((q) => q.id === id); if (p) this.seek(p.t_start + 0.01); }
  nextPhase(dir: 1 | -1) {
    const ps = this.model.phases; const cur = this.model.phaseAt(this.t);
    let i = cur ? ps.findIndex((p) => p.id === cur.id) : 0;
    if (dir < 0 && cur && this.t - cur.t_start > 2) { this.seek(cur.t_start + 0.01); return; }
    i = THREE.MathUtils.clamp(i + dir, 0, ps.length - 1); this.seek(ps[i].t_start + 0.01);
  }
  resetOrbit() {
    const st = this.model.state(this.t);
    const tgt = this.orbitTarget === 'drone' ? enu(st.x, st.y, st.z) : (() => { const s = this.model.shipState(this.t); return enu(s.x, s.y, 25); })();
    const dist = this.orbitTarget === 'drone' ? 6 : this.model.data.ship.length_m * 2;
    this.orbit.target.copy(tgt);
    this.orbitCam.position.copy(tgt).add(new THREE.Vector3(0.75, 0.3, 0.6).normalize().multiplyScalar(dist));
    this.prevTarget.copy(tgt); this.orbit.update();
  }
  setOrbitTarget(w: 'drone' | 'ship') { this.orbitTarget = w; this.resetOrbit(); }

  private bindInput() {
    // wheel / pinch: chase distance and map zoom (orbit uses OrbitControls)
    this.canvas.addEventListener('wheel', (e) => {
      if (this.view === 'chase') { this.chaseDist = THREE.MathUtils.clamp(this.chaseDist * Math.exp(e.deltaY * 0.001), 1.5, 400); e.preventDefault(); }
      if (this.view === 'map') { this.mapZoom = THREE.MathUtils.clamp(this.mapZoom * Math.exp(e.deltaY * 0.001), 0.05, 12); e.preventDefault(); }
    }, { passive: false });
    let drag: { x: number; y: number } | null = null; const touches = new Map<number, { x: number; y: number }>(); let pinch0 = 0;
    this.canvas.addEventListener('pointerdown', (e) => { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { x: e.clientX, y: e.clientY }; if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); } });
    window.addEventListener('pointerup', (e) => { touches.delete(e.pointerId); if (!touches.size) drag = null; });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        const [a, b] = [...touches.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch0 > 0) { const f = pinch0 / d; if (this.view === 'map') this.mapZoom = THREE.MathUtils.clamp(this.mapZoom * f, 0.05, 12); if (this.view === 'chase') this.chaseDist = THREE.MathUtils.clamp(this.chaseDist * f, 1.5, 400); }
        pinch0 = d; return;
      }
      if (drag && this.view === 'map') {
        const mpp = this.snapshot?.mapMpp ?? 1;
        this.mapPan.x -= (e.clientX - drag.x) * mpp; this.mapPan.y += (e.clientY - drag.y) * mpp;
      }
      drag = { x: e.clientX, y: e.clientY };
    });
    this.canvas.addEventListener('dblclick', () => { this.mapPan.set(0, 0); this.mapZoom = 1; this.chaseDist = 7; });
  }

  // ------------------------------------------------------------------ animatic recording
  static canRecord() { return typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype; }
  /** Record the drone-camera picture of the given phases, in real time, with burnt-in shot data. */
  recordAnimatic(ids: string[]): Promise<{ blob: Blob; ext: string }> {
    if (this.rec) return Promise.reject(new Error('Already recording'));
    const mime = ['video/mp4;codecs=avc1.640028', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime) return Promise.reject(new Error('This device cannot record video'));
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
    const ctx = c.getContext('2d')!;
    const recorder = new MediaRecorder(c.captureStream(30), { mimeType: mime, videoBitsPerSecond: 8_000_000 });
    return new Promise((resolve, reject) => {
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = () => resolve({ blob: new Blob(chunks, { type: mime.split(';')[0] }), ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' });
      recorder.onerror = () => reject(new Error('Recording failed'));
      this.rec = { ids, index: 0, canvas: c, ctx, recorder, chunks, resolve: () => {}, reject, saved: { view: this.view, speed: this.speed, playing: this.playing, t: this.t }, mime };
      this.setView('drone'); this.speed = 1; this.jumpToPhase(ids[0]); this.t -= 0.01; this.playing = true;
      recorder.start(1000);
    });
  }
  stopAnimatic() {
    const r = this.rec; if (!r) return;
    this.rec = null;
    if (r.recorder.state !== 'inactive') r.recorder.stop();
    this.setView(r.saved.view); this.speed = r.saved.speed; this.playing = false; this.t = r.saved.t;
  }
  private recordFrame(s: Snapshot) {
    const r = this.rec!; const rect = s.droneRect; if (!rect) return;
    const pr = this.canvas.width / this.canvas.clientWidth, { ctx } = r, p = s.phase, cam = p?.camera;
    ctx.drawImage(this.canvas, rect.x * pr, rect.y * pr, rect.w * pr, rect.h * pr, 0, 0, 1280, 720);
    const g = ctx.createLinearGradient(0, 620, 0, 720); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.7)');
    ctx.fillStyle = g; ctx.fillRect(0, 620, 1280, 100);
    const g2 = ctx.createLinearGradient(0, 0, 0, 70); g2.addColorStop(0, 'rgba(0,0,0,0.6)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, 1280, 70);
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic';
    ctx.font = '600 24px system-ui, Segoe UI, Roboto, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(p ? `${p.id}  ${p.name}` : '', 24, 40);
    ctx.textAlign = 'right'; ctx.font = '500 20px ui-monospace, Consolas, monospace'; ctx.fillText(clock(s.t), 1256, 38);
    ctx.textAlign = 'left'; ctx.font = '500 18px ui-monospace, Consolas, monospace';
    if (cam) ctx.fillText(`${cam.lens_label.split('—')[0].trim()} · ${cam.stills ? 'stills' : '4K/' + (cam.fps ?? 60)} · ${cam.shutter} · ISO ${cam.iso} · ${cam.aperture} · ${cam.nd}`, 24, 672);
    ctx.fillText(`H ${(s.st.z - PAD_Z).toFixed(0)} m · ${s.st.speed.toFixed(1)} m/s · hdg ${s.st.heading.toFixed(0)}° · gimbal ${s.st.gimbal.toFixed(0)}° · ship ${s.st.distShip.toFixed(0)} m`, 24, 700);
    ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillText(this.model.data.ship.name, 1256, 700);
    // advance through the list of phases
    const cur = this.model.phases.find((q) => q.id === r.ids[r.index])!;
    if (this.t >= cur.t_end - 0.02) {
      if (r.index + 1 < r.ids.length) { r.index++; this.jumpToPhase(r.ids[r.index]); }
      else this.stopAnimatic();
    }
  }

  // ------------------------------------------------------------------ stills for the storyboard PDF
  /** Where a phase happens: a north-up map frame that holds its whole path and the ship. */
  phaseMapFrame(p: Phase, aspect: number): MapFrame {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const add = (x: number, y: number) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    const n = 40;
    for (let i = 0; i <= n; i++) { const t = p.t_start + (p.t_end - p.t_start) * i / n; const st = this.model.state(t); add(st.x, st.y); }
    for (const t of [p.t_start, (p.t_start + p.t_end) / 2, p.t_end]) { const s = this.model.shipState(t); add(s.x, s.y); }
    const half = Math.max((y1 - y0) / 2, (x1 - x0) / 2 / aspect) * 1.3 + this.model.data.ship.length_m * 0.75 + 60;
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, half, aspect };
  }
  /** A map frame that holds both flights, the take-off point and the berth. */
  missionMapFrame(aspect: number): MapFrame {
    let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
    for (const f of this.model.data.flights) for (const k of f.keyframes) { x0 = Math.min(x0, k.x); x1 = Math.max(x1, k.x); y0 = Math.min(y0, k.y); y1 = Math.max(y1, k.y); }
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, half: Math.max((y1 - y0) / 2, (x1 - x0) / 2 / aspect) * 1.12 + 120, aspect };
  }
  /**
   * Render one still at time t into `out` (its width and height set the picture size): the drone
   * camera's picture with the current look, or the north-up map cropped to `map`. Nothing the user
   * set (time, view, zoom) is changed. Returns the state at t.
   */
  capture(t: number, out: HTMLCanvasElement, map?: MapFrame, highlight = true): Snapshot {
    const saved = { t: this.t, view: this.view, playing: this.playing, stage: this.stageEl, pip: this.pipEl };
    this.t = THREE.MathUtils.clamp(t, this.model.t0, this.model.t1); this.view = map ? 'map' : 'drone'; this.playing = false;
    this.stageEl = null; this.pipEl = null; this.mapFrame = map ?? null; this.mapHighlight = highlight; this.quiet = true;
    const exposure = this.renderer.toneMappingExposure, dof = this.look.dof;
    if (!map && !this.model.state(this.t).airborne) this.look.dof = false;       // on the pad the lens sits 5 cm off the ground: keep the view readable
    if (map) this.renderer.toneMappingExposure = exposure * MAP_PRINT_GAIN;   // dawn light is too dark on paper
    try {
      this.frame();
      const s = this.snapshot, c = this.canvas, pr = c.width / c.clientWidth, ctx = out.getContext('2d')!;
      if (map) {
        const ch = Math.min(c.height, c.width / map.aspect), cw = ch * map.aspect;
        ctx.drawImage(c, (c.width - cw) / 2, (c.height - ch) / 2, cw, ch, 0, 0, out.width, out.height);
      } else if (s.droneRect) {
        const r = s.droneRect; ctx.drawImage(c, r.x * pr, r.y * pr, r.w * pr, r.h * pr, 0, 0, out.width, out.height);
      }
      return s;
    } finally {
      this.t = saved.t; this.view = saved.view; this.playing = saved.playing; this.stageEl = saved.stage; this.pipEl = saved.pip;
      this.mapFrame = null; this.mapHighlight = true; this.quiet = false; this.renderer.toneMappingExposure = exposure; this.look.dof = dof;
    }
  }

  // ------------------------------------------------------------------ loop
  start() { const loop = () => { this.frame(); this.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop); }
  stop() { cancelAnimationFrame(this.raf); }

  private rectOf(el: HTMLElement | null): Rect | null {
    if (!el) return null; const r = el.getBoundingClientRect(); const c = this.canvas.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return null;
    return { x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height };
  }
  private fit169(r: Rect): Rect {
    let w = r.w, h = w * 9 / 16; if (h > r.h) { h = r.h; w = h * 16 / 9; }
    return { x: Math.round(r.x + (r.w - w) / 2), y: Math.round(r.y + (r.h - h) / 2), w: Math.round(w), h: Math.round(h) };
  }
  private poseDroneCam(cam: THREE.PerspectiveCamera, st: DroneState, vfov: number) {
    // at the gimbal, yaw = aircraft heading (no gimbal pan), pitch = gimbal, horizon level
    cam.fov = vfov; cam.aspect = 16 / 9; cam.updateProjectionMatrix();
    const h = st.heading * DEG;
    cam.position.copy(enu(st.x, st.y, st.z + 0.05)).add(new THREE.Vector3(Math.sin(h) * 0.13, 0, -Math.cos(h) * 0.13));
    cam.rotation.set(st.gimbal * DEG, -h, 0);
    cam.updateMatrixWorld();
  }

  frame() {
    const now = performance.now(); const dt = Math.min((now - this.last) / 1000, 0.1); this.last = now; this.wall += dt;
    if (this.playing) { this.t += dt * this.speed; if (this.t >= this.model.t1) { this.t = this.model.t1; this.playing = false; } }
    const R = this.renderer, W = this.canvas.clientWidth, H = this.canvas.clientHeight;
    if (this.canvas.width !== Math.round(W * R.getPixelRatio()) || this.canvas.height !== Math.round(H * R.getPixelRatio())) R.setSize(W, H, false);

    this.world.updateSun(this.t);
    const { st, ss } = this.world.update(this.t, this.wall);
    const phase = this.model.phaseAt(this.t);
    const lens = (phase?.camera?.lens ?? 'wide') as Lens;
    const L = this.model.data.aircraft.lenses[lens];
    const optics = OPTICS[lens];
    const fnum = parseFloat((phase?.camera?.aperture ?? 'f/2.8').replace('f/', '')) || 2.8;
    const sh = /1\/(\d+)/.exec(phase?.camera?.shutter ?? ''); const shutterS = sh ? 1 / +sh[1] : 1 / 120;
    const focusM = Math.max(st.distShip, 5);
    const dof = dofLimits(optics, fnum, focusM);

    this.poseDroneCam(this.droneCam, st, L.vfov_deg);
    this.poseDroneCam(this.prevCam, this.model.state(this.t - shutterS), L.vfov_deg);
    this.world.shipMatrix(this.t, this.shipNow); this.world.shipMatrix(this.t - shutterS, this.shipPrev);

    // chase: behind and above, looking along the heading
    const h = st.heading * DEG, cd = this.chaseDist;
    const fwd = new THREE.Vector3(Math.sin(h), 0, -Math.cos(h));
    const dronePos = enu(st.x, st.y, st.z);
    this.chaseCam.position.copy(dronePos).addScaledVector(fwd, -cd).add(new THREE.Vector3(0, cd * 0.32, 0));
    if (this.chaseCam.position.y < 0.6) this.chaseCam.position.y = 0.6;
    this.chaseCam.lookAt(dronePos.clone().addScaledVector(fwd, cd * 0.6).add(new THREE.Vector3(0, cd * 0.05, 0)));

    // orbit: keep the target locked to the chosen subject
    if (this.view === 'orbit') {
      const tgt = this.orbitTarget === 'drone' ? dronePos : enu(ss.x, ss.y, 25);
      const delta = tgt.clone().sub(this.prevTarget); this.prevTarget.copy(tgt);
      this.orbit.target.add(delta); this.orbitCam.position.add(delta); this.orbit.update();
    }

    // map: north up, auto-framing drone + ship
    const mx = (st.x + ss.x) / 2, my = (st.y + ss.y) / 2;
    const span = Math.max(Math.hypot(st.x - ss.x, st.y - ss.y) * 0.7 + 300, 900) * this.mapZoom;

    const full: Rect = { x: 0, y: 0, w: W, h: H };
    const stage = this.rectOf(this.stageEl) ?? full;
    let droneRect: Rect | null = null; let mapMpp = 1;
    const water = this.world.water;

    R.setScissorTest(true);
    const setRect = (r: Rect) => { R.setViewport(r.x, H - r.y - r.h, r.w, r.h); R.setScissor(r.x, H - r.y - r.h, r.w, r.h); };
    const draw = (cam: THREE.Camera, r: Rect, clear = true) => {
      setRect(r);
      if (clear) { R.setClearColor('#05080a'); R.clear(); }
      this.world.sky.position.copy(cam.position);
      water.uniforms.uPol.value = 0;                          // the polariser is on the drone's lens only
      // no haze from 8 km up: zero the density (swapping fog off would recompile every material)
      const fog = this.world.scene.fog as THREE.FogExp2; const dens = fog.density;
      const wm = water.material; const wc = wm.color.getHex(), we = wm.envMapIntensity;
      if (cam === this.mapCam) { fog.density = 0; wm.color.set('#3f6c7c'); wm.envMapIntensity = 0.25; } // a readable chart, not a dark mirror
      R.render(this.world.scene, cam);
      fog.density = dens; wm.color.setHex(wc); wm.envMapIntensity = we;
    };
    const drawDrone = (r: Rect) => {
      setRect(r);
      this.world.sky.position.copy(this.droneCam.position);
      water.uniforms.uPol.value = this.polariser ? 1 : 0;
      const pr = R.getPixelRatio();
      this.look.render(R, this.world.scene, this.droneCam, r.w * pr, r.h * pr, this.prevCam, this.shipNow, this.shipPrev, this.shipBox, optics, fnum, focusM, () => setRect(r));
    };
    R.setViewport(0, 0, W, H); R.setScissor(0, 0, W, H); R.setClearColor('#05080a'); R.clear();

    const mainCam = this.view === 'drone' ? this.droneCam : this.view === 'chase' ? this.chaseCam : this.view === 'orbit' ? this.orbitCam : this.mapCam;
    if (this.view === 'drone') {
      droneRect = this.fit169(stage); drawDrone(droneRect);
    } else {
      if (this.view === 'map') {
        const a = W / H; const mf = this.mapFrame;
        const hs = mf ? mf.half * H / Math.min(H, W / mf.aspect) : span;
        const mcx = mf ? mf.cx : mx + this.mapPan.x, mcy = mf ? mf.cy : my + this.mapPan.y;
        this.mapCam.left = -hs * a; this.mapCam.right = hs * a; this.mapCam.top = hs; this.mapCam.bottom = -hs;
        this.mapCam.position.set(mcx, 8000, -mcy); this.mapCam.lookAt(mcx, 0, -mcy);
        this.mapCam.updateProjectionMatrix();
        mapMpp = (2 * hs) / H;
        this.world.scaleMapMarkers(mapMpp);
        this.world.setLineResolution(W, H);
        this.world.setPhaseLine(this.mapHighlight ? phase?.id ?? '' : '', W, H);
        const range = Math.max(Math.hypot(st.x - ss.x, st.y - ss.y) * 1.25, 200);
        this.world.setWedge(st.x, st.y, st.heading, L.hfov_deg, range);
      } else {
        const c = mainCam as THREE.PerspectiveCamera; c.aspect = W / H; c.updateProjectionMatrix();
      }
      draw(mainCam, full, false);
      const pip = this.rectOf(this.pipEl);
      if (pip) { droneRect = this.fit169(pip); drawDrone(droneRect); }
    }
    R.setScissorTest(false);

    const r = this.rec;
    const cur = r ? this.model.phases.find((q) => q.id === r.ids[r.index]) : null;
    this.snapshot = {
      t: this.t, playing: this.playing, speed: this.speed, view: this.view, st, ss, phase, lens, sun: this.model.sunAt(this.t), droneRect, mapMpp,
      focusM, dofNear: dof.near, dofFar: dof.far, shutterS, optics,
      recording: r && cur ? { phaseId: cur.id, index: r.index, total: r.ids.length, progress: THREE.MathUtils.clamp((this.t - cur.t_start) / (cur.t_end - cur.t_start), 0, 1) } : null,
    };
    if (this.quiet) return;
    if (this.rec) this.recordFrame(this.snapshot);
    this.onFrame?.(this.snapshot);
  }
}
