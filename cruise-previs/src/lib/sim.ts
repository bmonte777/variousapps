// Renderer, cameras and the clock. The UI (Svelte) reads `snapshot` every frame and drives the sim
// through play/pause/seek/speed/view setters.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DEG, Model, type DroneState, type Phase, type ShipState, type ShotsData } from './flight';
import { LOCATOR_LAYER, MAP_LAYER, World, enu } from './scene';

export type View = 'drone' | 'chase' | 'map' | 'orbit';
export type Rect = { x: number; y: number; w: number; h: number };

export interface Snapshot {
  t: number; playing: boolean; speed: number; view: View;
  st: DroneState; ss: ShipState; phase: (Phase & { flightId: string }) | null;
  lens: 'wide' | 'medium' | 'tele'; sun: { el: number; az: number };
  droneRect: Rect | null; // where the drone-camera picture is, in CSS px (main or PiP)
  mapMpp: number;
}

export class Sim {
  model: Model; world: World; renderer: THREE.WebGLRenderer; canvas: HTMLCanvasElement;
  droneCam = new THREE.PerspectiveCamera(39.6, 16 / 9, 0.3, 40000);
  chaseCam = new THREE.PerspectiveCamera(55, 1, 0.05, 40000);
  orbitCam = new THREE.PerspectiveCamera(50, 1, 0.5, 60000);
  mapCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 20000);
  orbit: OrbitControls;
  t: number; playing = false; speed = 1; view: View = 'chase';
  orbitTarget: 'drone' | 'ship' = 'drone';
  chaseDist = 7; mapZoom = 1; mapPan = new THREE.Vector2();
  stageEl: HTMLElement | null = null; pipEl: HTMLElement | null = null;
  snapshot!: Snapshot;
  onFrame: ((s: Snapshot) => void) | null = null;
  private last = performance.now(); private wall = 0; private raf = 0; private prevTarget = new THREE.Vector3();
  quality: 'high' | 'low';

  constructor(canvas: HTMLCanvasElement, data: ShotsData) {
    this.canvas = canvas;
    this.model = new Model(data);
    const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) < 700;
    this.quality = mobile ? 'low' : 'high';
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, logarithmicDepthBuffer: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.9;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
    this.world = new World(this.model, this.renderer);
    if (mobile) this.world.sun.shadow.mapSize.set(1024, 1024);
    this.mapCam.layers.enable(MAP_LAYER);
    this.chaseCam.layers.enable(LOCATOR_LAYER); this.orbitCam.layers.enable(LOCATOR_LAYER);
    this.mapCam.up.set(0, 0, -1);
    for (const c of [this.droneCam, this.chaseCam, this.orbitCam]) c.rotation.order = 'YXZ';
    this.orbit = new OrbitControls(this.orbitCam, canvas);
    this.orbit.enableDamping = true; this.orbit.maxPolarAngle = Math.PI * 0.495; this.orbit.minDistance = 0.5; this.orbit.maxDistance = 9000;
    this.orbit.enabled = false;
    // start at the first shot so the opening frame is meaningful
    const first = this.model.phases.find((p) => p.type === 'shot');
    this.t = first ? first.t_start : this.model.t0;
    this.resetOrbit();
    this.bindInput();
  }

  // ------------------------------------------------------------------ controls
  play() { this.playing = true; } pause() { this.playing = false; } toggle() { this.playing = !this.playing; }
  seek(t: number) { this.t = THREE.MathUtils.clamp(t, this.model.t0, this.model.t1); }
  setSpeed(s: number) { this.speed = s; }
  setView(v: View) { this.view = v; this.orbit.enabled = v === 'orbit'; if (v === 'orbit') this.resetOrbit(); }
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
    const dist = this.orbitTarget === 'drone' ? 6 : 600;
    this.orbit.target.copy(tgt);
    this.orbitCam.position.copy(tgt).add(new THREE.Vector3(-0.6, 0.35, 0.7).normalize().multiplyScalar(dist));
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
    return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h };
  }

  frame() {
    const now = performance.now(); const dt = Math.min((now - this.last) / 1000, 0.1); this.last = now; this.wall += dt;
    if (this.playing) { this.t += dt * this.speed; if (this.t >= this.model.t1) { this.t = this.model.t1; this.playing = false; } }
    const R = this.renderer, W = this.canvas.clientWidth, H = this.canvas.clientHeight;
    if (this.canvas.width !== Math.round(W * R.getPixelRatio()) || this.canvas.height !== Math.round(H * R.getPixelRatio())) R.setSize(W, H, false);

    this.world.updateSun(this.t, R);
    const { st, ss } = this.world.update(this.t, this.wall);
    const phase = this.model.phaseAt(this.t);
    const lens = (phase?.camera?.lens ?? 'wide') as 'wide' | 'medium' | 'tele';
    const L = this.model.data.aircraft.lenses[lens];

    // drone camera: at the gimbal, yaw = aircraft heading (no gimbal pan), pitch = gimbal, horizon level
    this.droneCam.fov = L.vfov_deg; this.droneCam.aspect = 16 / 9; this.droneCam.updateProjectionMatrix();
    this.droneCam.position.copy(enu(st.x, st.y, st.z + 0.05));
    this.droneCam.rotation.set(st.gimbal * DEG, -st.heading * DEG, 0);
    this.droneCam.position.add(new THREE.Vector3(Math.sin(st.heading * DEG) * 0.13, 0, -Math.cos(st.heading * DEG) * 0.13));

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

    R.setScissorTest(true);
    const draw = (cam: THREE.Camera, r: Rect, clear = true) => {
      R.setViewport(r.x, H - r.y - r.h, r.w, r.h); R.setScissor(r.x, H - r.y - r.h, r.w, r.h);
      if (clear) { R.setClearColor('#05080a'); R.clear(); }
      this.world.sky.position.copy(cam.position);
      // no haze from 8 km up: zero the density (swapping fog off would recompile every material)
      const fog = this.world.scene.fog as THREE.FogExp2; const dens = fog.density;
      const wm = this.world.water.material as THREE.MeshStandardMaterial; const wc = wm.color.getHex(), we = wm.envMapIntensity;
      if (cam === this.mapCam) { fog.density = 0; wm.color.set('#3f6c7c'); wm.envMapIntensity = 0.25; } // a readable chart, not a dark mirror
      R.render(this.world.scene, cam);
      fog.density = dens; wm.color.setHex(wc); wm.envMapIntensity = we;
    };
    R.setViewport(0, 0, W, H); R.setScissor(0, 0, W, H); R.setClearColor('#05080a'); R.clear();

    const mainCam = this.view === 'drone' ? this.droneCam : this.view === 'chase' ? this.chaseCam : this.view === 'orbit' ? this.orbitCam : this.mapCam;
    if (this.view === 'drone') {
      droneRect = this.fit169(stage); draw(this.droneCam, droneRect);
    } else {
      if (this.view === 'map') {
        const a = W / H; const hs = span; this.mapCam.left = -hs * a; this.mapCam.right = hs * a; this.mapCam.top = hs; this.mapCam.bottom = -hs;
        this.mapCam.position.set(mx + this.mapPan.x, 8000, -(my + this.mapPan.y)); this.mapCam.lookAt(mx + this.mapPan.x, 0, -(my + this.mapPan.y));
        this.mapCam.updateProjectionMatrix();
        mapMpp = (2 * hs) / H;
        this.world.scaleMapMarkers(mapMpp);
        this.world.setLineResolution(W, H);
        this.world.setPhaseLine(phase?.id ?? '', W, H);
        const range = Math.max(Math.hypot(st.x - ss.x, st.y - ss.y) * 1.25, 200);
        this.world.setWedge(st.x, st.y, st.heading, L.hfov_deg, range);
      } else {
        const c = mainCam as THREE.PerspectiveCamera; c.aspect = W / H; c.updateProjectionMatrix();
      }
      draw(mainCam, full, false);
      const pip = this.rectOf(this.pipEl);
      if (pip) { droneRect = this.fit169(pip); draw(this.droneCam, droneRect); }
    }
    R.setScissorTest(false);

    this.snapshot = { t: this.t, playing: this.playing, speed: this.speed, view: this.view, st, ss, phase, lens, sun: this.model.sunAt(this.t), droneRect, mapMpp };
    this.onFrame?.(this.snapshot);
  }
}
