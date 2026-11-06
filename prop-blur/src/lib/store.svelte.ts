import {
  fullDiscAngle,
  fullDiscShutter,
  lookForAngle,
  nearestShutter,
  panDifficulty,
  propRpm,
  shutterForAngle,
  tableFor,
  ndResult,
  type BlurMode,
} from './calc';
import { aircraftById, PRESETS, type Aircraft, type Phase, type PhaseRpm } from './aircraft';
import { saveSettings, settings } from './settings.svelte';

export interface WorkState {
  aircraftId: string;
  phase: Phase;
  rotor: 'main' | 'tail';
  engineRpm: number;
  gearRatio: number;
  blades: number;
  phases: PhaseRpm;
  blurMode: BlurMode;
  customAngle: number;
  focal: number;
  aperture: number;
  lightMode: 'preset' | 'ev';
  lightPreset: string;
  ev: number;
}

const KEY = 'pbc.state.v1';
const CRAFT_KEY = 'pbc.craft.v1';

const defaultState: WorkState = {
  aircraftId: 'spitfire-merlin',
  phase: 'takeoff',
  rotor: 'main',
  engineRpm: 3000,
  gearRatio: 0.477,
  blades: 4,
  phases: { ground: 1100, takeoff: 3000, cruise: 2650 },
  blurMode: 'full',
  customAngle: 90,
  focal: 400,
  aperture: 8,
  lightMode: 'preset',
  lightPreset: 'sunny',
  ev: 15,
};

function loadState(): WorkState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...defaultState, ...(JSON.parse(raw) as Partial<WorkState>) };
  } catch {
    /* ignore */
  }
  return { ...defaultState };
}

function loadCustom(): Aircraft[] {
  try {
    const raw = localStorage.getItem(CRAFT_KEY);
    if (raw) {
      const list = JSON.parse(raw);
      if (Array.isArray(list)) return list.filter(isAircraft).map((a) => ({ ...a, custom: true }));
    }
  } catch {
    /* ignore */
  }
  return [];
}

function isAircraft(a: unknown): a is Aircraft {
  if (!a || typeof a !== 'object') return false;
  const x = a as Record<string, unknown>;
  return (
    typeof x.id === 'string' &&
    typeof x.name === 'string' &&
    typeof x.engineRpm === 'number' &&
    typeof x.gearRatio === 'number' &&
    typeof x.blades === 'number' &&
    typeof x.phases === 'object'
  );
}

function saveState() {
  try {
    localStorage.setItem(KEY, JSON.stringify($state.snapshot(store.state)));
  } catch {
    /* ignore */
  }
}

function saveCustom() {
  try {
    localStorage.setItem(CRAFT_KEY, JSON.stringify($state.snapshot(store.custom)));
  } catch {
    /* ignore */
  }
}

class Store {
  state: WorkState = $state(loadState());
  custom: Aircraft[] = $state(loadCustom());

  get aircraft(): Aircraft {
    return aircraftById(this.state.aircraftId, this.custom);
  }

  get isRotor(): boolean {
    return this.aircraft.category === 'helicopter' && !!this.aircraft.rotors;
  }

  get rotorSpec() {
    return this.aircraft.rotors?.find((r) => r.id === this.state.rotor);
  }

  get rpm(): number {
    return propRpm(this.state.engineRpm, this.state.gearRatio);
  }

  get gap(): number {
    return fullDiscAngle(this.state.blades);
  }

  get targetAngle(): number {
    if (this.state.blurMode === 'full') return this.gap;
    if (this.state.blurMode === 'custom') return this.state.customAngle;
    return { hint: 30, arc: 90, half: 180 }[this.state.blurMode as 'hint' | 'arc' | 'half'] ?? this.state.customAngle;
  }

  get targetLabel(): string {
    if (this.state.blurMode === 'full') return 'Full disc';
    if (this.state.blurMode === 'custom') return `${this.state.customAngle}°`;
    return { hint: 'Hint of blur', arc: 'Strong arc', half: 'Half disc' }[this.state.blurMode as 'hint' | 'arc' | 'half'] ?? '';
  }

  get shutter(): number {
    return this.state.blurMode === 'full'
      ? fullDiscShutter(this.rpm, this.state.blades)
      : shutterForAngle(this.rpm, this.targetAngle);
  }

  get nearest() {
    return nearestShutter(this.shutter);
  }

  get actualAngle(): number {
    return 6 * this.rpm * this.nearest.seconds;
  }

  get look() {
    return lookForAngle(this.targetAngle, this.state.blades);
  }

  get actualLook() {
    return lookForAngle(this.actualAngle, this.state.blades);
  }

  get pan() {
    return panDifficulty(this.state.focal, this.nearest.seconds);
  }

  get table() {
    return tableFor(this.rpm, this.state.blades);
  }

  get nd() {
    return ndResult(this.state.ev, this.state.aperture, this.shutter);
  }

  get isEdited(): boolean {
    const a = this.aircraft;
    const expectedBlades = this.rotorSpec ? this.rotorSpec.blades : a.blades;
    return (
      Math.abs(this.state.engineRpm - this.phaseRpm) > 0.5 ||
      Math.abs(this.state.gearRatio - a.gearRatio) > 0.0005 ||
      this.state.blades !== expectedBlades
    );
  }

  get phaseRpm(): number {
    if (this.rotorSpec) return this.rotorSpec.rpm;
    return this.state.phases[this.state.phase] ?? this.state.engineRpm;
  }

  set(patch: Partial<WorkState>, persist = true) {
    Object.assign(this.state, patch);
    if (persist) saveState();
  }

  selectAircraft(id: string) {
    const a = aircraftById(id, this.custom);
    const rotor = a.rotors?.[0];
    this.set({
      aircraftId: a.id,
      rotor: rotor?.id || 'main',
      engineRpm: rotor ? rotor.rpm : a.phases.takeoff,
      gearRatio: a.gearRatio,
      blades: rotor ? rotor.blades : a.blades,
      phases: { ...a.phases },
      phase: 'takeoff',
    });
  }

  applyPresetValues() {
    const a = this.aircraft;
    const rotor = this.rotorSpec;
    const phases = { ...a.phases };
    const rpm = rotor ? rotor.rpm : (phases[this.state.phase] ?? a.engineRpm);
    this.set({
      engineRpm: rpm,
      gearRatio: a.gearRatio,
      blades: rotor ? rotor.blades : a.blades,
      phases,
    });
  }

  setPhase(phase: Phase) {
    const rpm = this.rotorSpec ? this.rotorSpec.rpm : this.state.phases[phase];
    this.set({ phase, engineRpm: rpm });
  }

  setRotor(rotor: 'main' | 'tail') {
    const spec = this.aircraft.rotors?.find((r) => r.id === rotor);
    if (!spec) return;
    this.set({ rotor, engineRpm: spec.rpm, blades: spec.blades });
  }

  setBlurMode(mode: BlurMode) {
    this.set({ blurMode: mode });
  }

  setAngle(deg: number) {
    this.set({ blurMode: 'custom', customAngle: Math.round(deg) });
  }

  setFocal(mm: number) {
    this.set({ focal: Math.round(mm) });
  }

  setAperture(n: number) {
    this.set({ aperture: n });
  }

  setLightPreset(ev: number) {
    this.set({ lightMode: 'preset', ev });
  }

  setEv(ev: number) {
    this.set({ lightMode: 'ev', ev });
  }

  saveAsCustom(name: string) {
    const a = this.aircraft;
    const id = `custom-${Date.now().toString(36)}`;
    const craft: Aircraft = {
      id,
      name: name.trim() || `${a.name} (my numbers)`,
      short: (name.trim() || a.short).slice(0, 24),
      category: a.category,
      engine: a.engine,
      engineRpm: this.state.engineRpm,
      gearRatio: this.state.gearRatio,
      blades: this.state.blades,
      phases: { ...this.state.phases },
      rotors: a.rotors ? a.rotors.map((r) => ({ ...r })) : undefined,
      rotorNote: a.rotorNote,
      sourceLabel: 'My own values',
      sourceUrl: '',
      confidence: 'approximate',
      note: `Based on ${a.name}. Phase RPMs and core values saved by the user.`,
      custom: true,
    };
    this.custom.push(craft);
    saveCustom();
    this.set({ aircraftId: id });
    return craft;
  }

  updateCustom(id: string, patch: Partial<Aircraft>) {
    const i = this.custom.findIndex((a) => a.id === id);
    if (i < 0) return;
    this.custom[i] = { ...this.custom[i], ...patch, custom: true };
    saveCustom();
    if (this.state.aircraftId === id) this.applyPresetValues();
  }

  deleteCustom(id: string) {
    this.custom = this.custom.filter((a) => a.id !== id);
    saveCustom();
    if (this.state.aircraftId === id) {
      this.set({ aircraftId: PRESETS[0].id });
      this.applyPresetValues();
    }
  }

  exportBackup() {
    return {
      app: 'Prop-Blur Calc',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: { ...settings },
      state: { ...$state.snapshot(this.state) },
      custom: $state.snapshot(this.custom),
    };
  }

  importBackup(raw: string): string {
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error('That file is not valid JSON.');
    }
    if (!data || typeof data !== 'object') throw new Error('That backup is empty or unreadable.');
    const d = data as Record<string, unknown>;
    if (d.app !== 'Prop-Blur Calc') throw new Error('That is not a Prop-Blur Calc backup.');
    const incomingCustom = Array.isArray(d.custom) ? d.custom.filter(isAircraft).map((a) => ({ ...a, custom: true })) : [];
    const byId = new Map(this.custom.map((a) => [a.id, a]));
    for (const a of incomingCustom) byId.set(a.id, a);
    this.custom = [...byId.values()];
    saveCustom();
    if (d.settings && typeof d.settings === 'object') {
      Object.assign(settings, d.settings);
      saveSettings();
    }
    if (d.state && typeof d.state === 'object') {
      const st = d.state as Partial<WorkState>;
      this.set({ ...defaultState, ...st });
    }
    return `Imported ${incomingCustom.length} custom aircraft and your settings.`;
  }

  resetAll() {
    this.set({ ...defaultState });
    this.custom = [];
    saveCustom();
    saveSettings();
  }
}

export const store = new Store();

export function persist() {
  saveState();
}
