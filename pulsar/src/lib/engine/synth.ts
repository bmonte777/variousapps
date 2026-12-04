// The sound engine: every instrument is synthesised live with the Web Audio API
// (oscillators, filtered noise, FM bells). No samples, no network.
import type { NoteEvent } from './composer';
import { midiToFreq } from './theory';
import { LAYERS, type Layer, type StyleDef } from './styles';

export interface Macros {
  /** 0–1: drum density, arrangement push, filter movement. */
  energy: number;
  /** 0–1: dark → bright. */
  brightness: number;
  /** 0–1: dry → huge reverb and echo. */
  space: number;
  /** 0–1: 0.5 is the track's own tempo; ±15 %. */
  tempo: number;
  /** 0–1 master volume. */
  volume: number;
}

export const DEFAULT_MACROS: Macros = { energy: 0.6, brightness: 0.65, space: 0.5, tempo: 0.5, volume: 0.8 };

export const tempoFactor = (t: number) => 0.85 + 0.3 * t;

type Ctx = BaseAudioContext;

const noiseCache = new WeakMap<Ctx, AudioBuffer>();
const waveCache = new WeakMap<Ctx, Map<string, PeriodicWave>>();
const curveCache = new Map<string, Float32Array<ArrayBuffer>>();

function noiseBuffer(ctx: Ctx): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
    const d = b.getChannelData(0);
    let s = 12345;
    for (let i = 0; i < d.length; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      d[i] = (s / 0x7fffffff) * 2 - 1;
    }
    noiseCache.set(ctx, b);
  }
  return b;
}

function pulseWave(ctx: Ctx, duty: number): PeriodicWave {
  let m = waveCache.get(ctx);
  if (!m) waveCache.set(ctx, (m = new Map()));
  const key = `p${duty}`;
  let w = m.get(key);
  if (!w) {
    const n = 64;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let k = 1; k < n; k++) real[k] = ((2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty));
    w = ctx.createPeriodicWave(real, imag);
    m.set(key, w);
  }
  return w;
}

function driveCurve(amount: number): Float32Array<ArrayBuffer> {
  const key = amount.toFixed(2);
  let c = curveCache.get(key);
  if (!c) {
    c = new Float32Array(1024);
    for (let i = 0; i < c.length; i++) {
      const x = (i / (c.length - 1)) * 2 - 1;
      c[i] = Math.tanh(x * amount) / Math.tanh(amount);
    }
    curveCache.set(key, c);
  }
  return c;
}

/** A reverb impulse response: decaying stereo noise that darkens as it fades. */
export function makeImpulse(ctx: Ctx, seconds: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let s = ch ? 987654 : 13579;
    let lp = 0;
    const pre = Math.floor(ctx.sampleRate * 0.018);
    for (let i = 0; i < len; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const white = (s / 0x7fffffff) * 2 - 1;
      const t = i / len;
      const k = 0.15 + 0.8 * t; // more smoothing (darker) later in the tail
      lp = lp + (1 - k) * (white - lp);
      d[i] = i < pre ? 0 : lp * Math.pow(1 - t, 2.6) * 0.9;
    }
  }
  return ir;
}

export class Engine {
  readonly ctx: Ctx;
  readonly input: GainNode;
  readonly output: GainNode;
  readonly analyser: AnalyserNode;
  readonly fade: GainNode;
  private tone: BiquadFilterNode;
  private comp: DynamicsCompressorNode;
  private limiter: DynamicsCompressorNode;
  private duck: GainNode;
  private reverb: ConvolverNode;
  private revIn: GainNode;
  private dlyIn: GainNode;
  private dlyL: DelayNode;
  private dlyR: DelayNode;
  private dlyFb: GainNode;
  private layerIn = {} as Record<Layer, GainNode>;
  private layerMute = {} as Record<Layer, GainNode>;
  private layerRev = {} as Record<Layer, GainNode>;
  private layerDly = {} as Record<Layer, GainNode>;
  private style: StyleDef | null = null;
  private macros: Macros = { ...DEFAULT_MACROS };
  private lastFreq: Partial<Record<string, number>> = {};
  private irSeconds = 0;

  constructor(ctx: Ctx, destination: AudioNode = ctx.destination) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.duck = ctx.createGain();
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.Q.value = 0.5;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16;
    this.comp.ratio.value = 3;
    this.comp.attack.value = 0.012;
    this.comp.release.value = 0.22;
    this.comp.knee.value = 8;
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -3;
    this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.002;
    this.limiter.release.value = 0.1;
    this.limiter.knee.value = 0;
    this.fade = ctx.createGain();
    this.output = ctx.createGain();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.78;

    // Effects
    this.reverb = ctx.createConvolver();
    this.revIn = ctx.createGain();
    const revOut = ctx.createGain();
    revOut.gain.value = 0.9;
    this.revIn.connect(this.reverb).connect(revOut).connect(this.input);
    this.dlyIn = ctx.createGain();
    this.dlyL = ctx.createDelay(3);
    this.dlyR = ctx.createDelay(3);
    this.dlyFb = ctx.createGain();
    this.dlyFb.gain.value = 0.38;
    const dlyTone = ctx.createBiquadFilter();
    dlyTone.type = 'lowpass';
    dlyTone.frequency.value = 3200;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 250;
    const merger = ctx.createChannelMerger(2);
    this.dlyIn.connect(hp).connect(this.dlyL);
    this.dlyL.connect(this.dlyR);
    this.dlyR.connect(dlyTone).connect(this.dlyFb).connect(this.dlyL);
    this.dlyL.connect(merger, 0, 0);
    this.dlyR.connect(merger, 0, 1);
    const dlyOut = ctx.createGain();
    dlyOut.gain.value = 0.7;
    merger.connect(dlyOut).connect(this.input);

    for (const l of LAYERS) {
      const inp = ctx.createGain();
      const mute = ctx.createGain();
      const rev = ctx.createGain();
      const dly = ctx.createGain();
      inp.connect(mute);
      mute.connect(l === 'drums' ? this.input : this.duck);
      mute.connect(rev).connect(this.revIn);
      mute.connect(dly).connect(this.dlyIn);
      this.layerIn[l] = inp;
      this.layerMute[l] = mute;
      this.layerRev[l] = rev;
      this.layerDly[l] = dly;
    }
    this.duck.connect(this.input);
    this.input.connect(this.tone).connect(this.comp).connect(this.limiter).connect(this.fade).connect(this.output);
    this.output.connect(this.analyser);
    this.output.connect(destination);
    this.applyMacros(true);
  }

  setStyle(style: StyleDef) {
    this.style = style;
    if (Math.abs(this.irSeconds - style.reverbSeconds) > 0.01) {
      this.reverb.buffer = makeImpulse(this.ctx, style.reverbSeconds);
      this.irSeconds = style.reverbSeconds;
    }
    this.lastFreq = {};
    this.applyMacros(true);
  }

  setMacros(m: Partial<Macros>) {
    this.macros = { ...this.macros, ...m };
    this.applyMacros(false);
  }

  /** Seconds per 16th step; sets the echo to a dotted eighth. */
  setStepSeconds(spb: number) {
    const t = this.ctx.currentTime;
    const d = Math.min(2.9, spb * 3);
    this.dlyL.delayTime.setTargetAtTime(d, t, 0.05);
    this.dlyR.delayTime.setTargetAtTime(d, t, 0.05);
  }

  setLayerOn(l: Layer, on: boolean, immediate = false) {
    const g = this.layerMute[l].gain;
    const t = this.ctx.currentTime;
    if (immediate) g.setValueAtTime(on ? 1 : 0, t);
    else {
      g.cancelScheduledValues(t);
      g.setTargetAtTime(on ? 1 : 0, t, 0.04);
    }
  }

  private applyMacros(immediate: boolean) {
    const t = this.ctx.currentTime;
    const set = (p: AudioParam, v: number) => (immediate ? p.setValueAtTime(v, t) : p.setTargetAtTime(v, t, 0.06));
    const m = this.macros;
    set(this.tone.frequency, Math.min(this.ctx.sampleRate / 2 - 200, 1200 * Math.pow(16.6, m.brightness)));
    set(this.output.gain, Math.pow(m.volume, 1.6) * 0.95);
    const st = this.style;
    if (!st) return;
    for (const l of LAYERS) {
      const mx = st.mix[l];
      set(this.layerIn[l].gain, mx.level);
      set(this.layerRev[l].gain, mx.rev * m.space * 1.7);
      set(this.layerDly[l].gain, mx.dly * Math.min(1.4, m.space * 1.8));
    }
    set(this.dlyFb.gain, 0.22 + m.space * 0.3);
  }

  // ==================================================================== playing notes
  play(ev: NoteEvent, t: number, spb: number) {
    const st = this.style;
    if (!st) return;
    const dur = Math.max(0.02, ev.len * spb);
    const out = this.layerIn[ev.layer];
    const v = ev.vel;
    const bs = 0.45 + 1.3 * this.macros.brightness;
    const en = this.macros.energy;
    switch (ev.inst) {
      case 'kick': return this.kick(out, t, v, st.id === 'techno' ? 0.05 : 0.085, st.id === 'techno' ? 0.34 : 0.44);
      case 'kickSoft': return this.kickSoft(out, t, v);
      case 'kickChip': return this.kickChip(out, t, v);
      case 'snare': return this.snare(out, t, v, st.id === 'synthwave' ? 0.32 : 0.2);
      case 'snareChip': return this.noiseHit(out, t, v * 0.55, 'lowpass', 7000, 0.7, 0.11);
      case 'clap': return this.clap(out, t, v);
      case 'hat': return this.noiseHit(out, t, v * 0.32, 'highpass', st.id === 'techno' ? 9500 : 7800, 0.7, 0.045);
      case 'ohat': return this.noiseHit(out, t, v * 0.3, 'highpass', st.id === 'techno' ? 8500 : 7200, 0.7, st.id === 'techno' ? 0.16 : 0.26);
      case 'hatChip': return this.noiseHit(out, t, v * 0.3, 'highpass', 6000, 0.7, 0.03);
      case 'shaker': return this.shaker(out, t, v);
      case 'rim': return this.rim(out, t, v);
      case 'tom': return this.tom(out, t, v, ev.midi ?? 45);
      case 'crash': return this.noiseHit(out, t, v * 0.22, 'highpass', 4200, 0.6, 1.9);
      case 'crashChip': return this.noiseHit(out, t, v * 0.22, 'lowpass', 9000, 0.6, 0.7);
      case 'riser': return this.riser(out, t, dur, v);
      case 'bassSaw': return this.bassSaw(out, t, dur, ev.midi!, v, bs, en);
      case 'bassTechno': return this.bassTechno(out, t, dur, ev.midi!, v, bs);
      case 'sub': return this.sub(out, t, dur, ev.midi!, v);
      case 'bassChip': return this.simple(out, t, dur, ev.midi!, v * 0.55, 'triangle', 0.002, 0.03);
      case 'padSaw': return this.padSaw(out, t, dur, ev.notes!, v, bs);
      case 'padAmbient': return this.padAmbient(out, t, dur, ev.notes!, v, bs);
      case 'stab': return this.stab(out, t, dur, ev.notes!, v, bs);
      case 'padChip':
        for (const n of ev.notes!) this.simple(out, t, dur, n, (v * 0.22) / ev.notes!.length, 'square', 0.004, 0.03);
        return;
      case 'arpSaw': return this.arpSaw(out, t, dur, ev.midi!, v, bs, en);
      case 'bell': return this.bell(out, t, ev.midi!, v);
      case 'bleep': return this.bleep(out, t, dur, ev.midi!, v, bs);
      case 'arpChip': return this.simple(out, t, dur, ev.midi!, v * 0.2, pulseWave(this.ctx, 0.25), 0.001, 0.012);
      case 'leadSaw': return this.leadSaw(out, t, dur, ev.midi!, v, bs, !!ev.slide);
      case 'leadAmbient': return this.leadAmbient(out, t, dur, ev.midi!, v);
      case 'acid': return this.acid(out, t, dur, ev.midi!, v, bs, en, !!ev.accent, !!ev.slide);
      case 'leadChip': return this.leadChip(out, t, dur, ev.midi!, v, !!ev.slide);
    }
  }

  // ---------------------------------------------------------------- building blocks
  private osc(type: OscillatorType | PeriodicWave, freq: number, t: number): OscillatorNode {
    const o = this.ctx.createOscillator();
    if (type instanceof PeriodicWave) o.setPeriodicWave(type);
    else o.type = type;
    o.frequency.setValueAtTime(freq, t);
    return o;
  }

  private gain(v = 0): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = v;
    return g;
  }

  private filter(type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = this.hz(freq);
    f.Q.value = q;
    return f;
  }

  private hz(f: number) {
    return Math.max(20, Math.min(this.ctx.sampleRate / 2 - 200, f));
  }

  private noise(t: number, stop: number): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = noiseBuffer(this.ctx);
    s.loop = true;
    s.start(t, (t * 7.31) % 1.5);
    s.stop(stop);
    return s;
  }

  /** ADSR on a gain param; returns when the voice can stop. */
  private adsr(p: AudioParam, t: number, end: number, a: number, d: number, s: number, r: number, peak: number): number {
    const aEnd = t + a;
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(peak, aEnd);
    const tc = Math.max(0.005, d / 3);
    const rel = Math.max(end, aEnd);
    p.setTargetAtTime(s * peak, aEnd, tc);
    const vAtRel = s * peak + (peak - s * peak) * Math.exp(-(rel - aEnd) / tc);
    p.setValueAtTime(vAtRel, rel);
    p.setTargetAtTime(0, rel, Math.max(0.004, r / 4));
    return rel + r * 1.6 + 0.05;
  }

  private perc(p: AudioParam, t: number, peak: number, decay: number) {
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(peak, t + 0.002);
    p.exponentialRampToValueAtTime(0.0001, t + decay);
  }

  private pan(x: number): AudioNode {
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, x));
    return p;
  }

  private pump(t: number, v: number) {
    const st = this.style;
    if (!st || st.pump <= 0) return;
    const depth = st.pump * (0.45 + this.macros.energy * 0.55) * v;
    const g = this.duck.gain;
    g.setValueAtTime(1, t);
    g.linearRampToValueAtTime(1 - depth, t + 0.012);
    g.setTargetAtTime(1, t + 0.03, 0.09);
  }

  // ---------------------------------------------------------------- drums
  private kick(out: AudioNode, t: number, v: number, drop: number, decay: number) {
    const o = this.osc('sine', 165, t);
    o.frequency.exponentialRampToValueAtTime(46, t + drop);
    const g = this.gain();
    this.perc(g.gain, t, v * 0.95, decay);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + decay + 0.05);
    const n = this.noise(t, t + 0.03);
    const ng = this.gain();
    this.perc(ng.gain, t, v * 0.18, 0.012);
    n.connect(this.filter('highpass', 2500)).connect(ng).connect(out);
    this.pump(t, v);
  }

  private kickSoft(out: AudioNode, t: number, v: number) {
    const o = this.osc('sine', 95, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.14);
    const g = this.gain();
    this.perc(g.gain, t, v * 0.6, 0.65);
    o.connect(this.filter('lowpass', 300)).connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.7);
  }

  private kickChip(out: AudioNode, t: number, v: number) {
    const o = this.osc('triangle', 230, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.07);
    const g = this.gain();
    this.perc(g.gain, t, v * 0.8, 0.14);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.16);
  }

  private snare(out: AudioNode, t: number, v: number, decay: number) {
    const n = this.noise(t, t + decay + 0.05);
    const ng = this.gain();
    this.perc(ng.gain, t, v * 0.55, decay);
    n.connect(this.filter('highpass', 700)).connect(this.filter('peaking', 2400, 1)).connect(ng).connect(out);
    const o = this.osc('triangle', 200, t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    const og = this.gain();
    this.perc(og.gain, t, v * 0.42, 0.11);
    o.connect(og).connect(out);
    o.start(t);
    o.stop(t + 0.14);
  }

  private clap(out: AudioNode, t: number, v: number) {
    const n = this.noise(t, t + 0.3);
    const g = this.gain();
    const p = g.gain;
    p.setValueAtTime(0, t);
    for (let i = 0; i < 3; i++) {
      const s = t + i * 0.011;
      p.setValueAtTime(v * 0.5, s);
      p.exponentialRampToValueAtTime(v * 0.08, s + 0.009);
    }
    p.setValueAtTime(v * 0.45, t + 0.034);
    p.exponentialRampToValueAtTime(0.0001, t + 0.22);
    n.connect(this.filter('bandpass', 1150, 1.3)).connect(g).connect(out);
  }

  private noiseHit(out: AudioNode, t: number, v: number, type: BiquadFilterType, f: number, q: number, decay: number) {
    const n = this.noise(t, t + decay + 0.05);
    const g = this.gain();
    this.perc(g.gain, t, v, decay);
    n.connect(this.filter(type, f, q)).connect(g).connect(out);
  }

  private shaker(out: AudioNode, t: number, v: number) {
    const n = this.noise(t, t + 0.14);
    const g = this.gain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v * 0.28, t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    n.connect(this.filter('bandpass', 5600, 1.4)).connect(this.pan(Math.sin(t * 3) * 0.4)).connect(g).connect(out);
  }

  private rim(out: AudioNode, t: number, v: number) {
    const o = this.osc('triangle', 1650, t);
    const g = this.gain();
    this.perc(g.gain, t, v * 0.35, 0.035);
    o.connect(this.filter('bandpass', 1800, 4)).connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.05);
    this.noiseHit(out, t, v * 0.15, 'bandpass', 3200, 2, 0.025);
  }

  private tom(out: AudioNode, t: number, v: number, midi: number) {
    const f = midiToFreq(midi);
    const o = this.osc('sine', f * 1.3, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.8, t + 0.25);
    const g = this.gain();
    this.perc(g.gain, t, v * 0.65, 0.38);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.4);
  }

  private riser(out: AudioNode, t: number, dur: number, v: number) {
    const n = this.noise(t, t + dur + 0.05);
    const f = this.filter('bandpass', 300, 3.5);
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(this.hz(7000), t + dur);
    const g = this.gain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v * 0.32, t + dur * 0.97);
    g.gain.linearRampToValueAtTime(0, t + dur);
    n.connect(f).connect(g).connect(out);
  }

  // ---------------------------------------------------------------- bass
  private bassSaw(out: AudioNode, t: number, dur: number, midi: number, v: number, bs: number, en: number) {
    const f = midiToFreq(midi);
    const end = t + dur;
    const a = this.osc('sawtooth', f, t);
    const b = this.osc('sine', f / 2, t);
    const lp = this.filter('lowpass', 200, 5);
    const cut = (160 + 700 * en) * bs;
    lp.frequency.setValueAtTime(this.hz(cut * 4), t);
    lp.frequency.setTargetAtTime(this.hz(cut), t + 0.005, 0.06);
    const g = this.gain();
    const bg = this.gain(0.5);
    const stop = this.adsr(g.gain, t, end, 0.004, 0.2, 0.72, 0.06, v * 0.5);
    a.connect(lp).connect(g).connect(out);
    b.connect(bg).connect(g);
    a.start(t);
    b.start(t);
    a.stop(stop);
    b.stop(stop);
  }

  private bassTechno(out: AudioNode, t: number, dur: number, midi: number, v: number, bs: number) {
    const f = midiToFreq(midi);
    const a = this.osc('sawtooth', f, t);
    const s = this.osc('sine', f, t);
    const lp = this.filter('lowpass', 200, 3);
    lp.frequency.setValueAtTime(this.hz(1100 * bs), t);
    lp.frequency.setTargetAtTime(this.hz(170 * bs), t + 0.003, 0.035);
    const g = this.gain();
    const stop = this.adsr(g.gain, t, t + dur, 0.003, 0.1, 0.35, 0.04, v * 0.55);
    a.connect(lp).connect(g).connect(out);
    s.connect(this.gain(0.6)).connect(g);
    a.start(t);
    s.start(t);
    a.stop(stop);
    s.stop(stop);
  }

  private sub(out: AudioNode, t: number, dur: number, midi: number, v: number) {
    const f = midiToFreq(midi);
    const a = this.osc('sine', f, t);
    const b = this.osc('triangle', f * 2, t);
    const g = this.gain();
    const stop = this.adsr(g.gain, t, t + dur, 0.8, 1, 0.9, 1.8, v * 0.42);
    a.connect(g);
    b.connect(this.filter('lowpass', 500)).connect(this.gain(0.18)).connect(g);
    g.connect(out);
    a.start(t);
    b.start(t);
    a.stop(stop);
    b.stop(stop);
  }

  // ---------------------------------------------------------------- pads
  private padSaw(out: AudioNode, t: number, dur: number, notes: number[], v: number, bs: number) {
    const end = t + dur;
    const lp = this.filter('lowpass', 800 * bs, 1.2);
    lp.frequency.setValueAtTime(this.hz(700 * bs), t);
    lp.frequency.linearRampToValueAtTime(this.hz(2600 * bs), t + Math.min(1.4, dur * 0.6));
    lp.frequency.setTargetAtTime(this.hz(1800 * bs), t + Math.min(1.4, dur * 0.6), 0.8);
    const g = this.gain();
    const per = 0.42 / Math.sqrt(notes.length);
    const stop = this.adsr(g.gain, t, end, 0.45, 1.2, 0.85, 1.3, v * per);
    lp.connect(g).connect(out);
    notes.forEach((m, i) => {
      const f = midiToFreq(m);
      for (const [det, side] of [[-9, -0.55], [9, 0.55]] as const) {
        const o = this.osc('sawtooth', f, t);
        o.detune.value = det + i * 1.5;
        o.connect(this.pan(side)).connect(lp);
        o.start(t);
        o.stop(stop);
      }
    });
  }

  private padAmbient(out: AudioNode, t: number, dur: number, notes: number[], v: number, bs: number) {
    const end = t + dur;
    const lp = this.filter('lowpass', 900 * bs, 0.9);
    const lfo = this.osc('sine', 0.09, t);
    const lfoG = this.gain(380 * bs);
    lfo.connect(lfoG).connect(lp.frequency);
    const g = this.gain();
    const per = 0.5 / Math.sqrt(notes.length);
    const stop = this.adsr(g.gain, t, end, 2.6, 2, 0.9, 4.2, v * per);
    lp.connect(g).connect(out);
    lfo.start(t);
    lfo.stop(stop);
    notes.forEach((m, i) => {
      const f = midiToFreq(m);
      const a = this.osc('sawtooth', f, t);
      a.detune.value = -6 + i;
      const b = this.osc('triangle', f, t);
      b.detune.value = 7 - i;
      a.connect(this.gain(0.55)).connect(this.pan(-0.6 + (i % 2) * 0.25)).connect(lp);
      b.connect(this.pan(0.6 - (i % 2) * 0.25)).connect(lp);
      a.start(t);
      b.start(t);
      a.stop(stop);
      b.stop(stop);
    });
  }

  private stab(out: AudioNode, t: number, dur: number, notes: number[], v: number, bs: number) {
    const lp = this.filter('lowpass', 3000, 5);
    lp.frequency.setValueAtTime(this.hz(3200 * bs), t);
    lp.frequency.setTargetAtTime(this.hz(420 * bs), t + 0.004, 0.06);
    const g = this.gain();
    const stop = this.adsr(g.gain, t, t + dur, 0.002, 0.12, 0.25, 0.12, (v * 0.5) / Math.sqrt(notes.length));
    lp.connect(g).connect(out);
    for (const m of notes) {
      for (const det of [-7, 7]) {
        const o = this.osc('sawtooth', midiToFreq(m), t);
        o.detune.value = det;
        o.connect(lp);
        o.start(t);
        o.stop(stop);
      }
    }
  }

  // ---------------------------------------------------------------- arps & bells
  private arpSaw(out: AudioNode, t: number, dur: number, midi: number, v: number, bs: number, en: number) {
    const f = midiToFreq(midi);
    const a = this.osc('sawtooth', f, t);
    const b = this.osc('square', f, t);
    b.detune.value = 8;
    const lp = this.filter('lowpass', 1000, 4);
    lp.frequency.setValueAtTime(this.hz(1200 + 3600 * bs * (0.4 + en * 0.6)), t);
    lp.frequency.setTargetAtTime(this.hz(550 * bs), t + 0.003, 0.05);
    const g = this.gain();
    const stop = this.adsr(g.gain, t, t + dur, 0.002, 0.14, 0.25, 0.09, v * 0.22);
    a.connect(lp);
    b.connect(this.gain(0.5)).connect(lp);
    lp.connect(this.pan(midi % 2 ? 0.35 : -0.35)).connect(g).connect(out);
    a.start(t);
    b.start(t);
    a.stop(stop);
    b.stop(stop);
  }

  private bell(out: AudioNode, t: number, midi: number, v: number) {
    const f = midiToFreq(midi);
    const car = this.osc('sine', f, t);
    const mod = this.osc('sine', f * 3.5, t);
    const idx = this.gain();
    idx.gain.setValueAtTime(f * 2.2, t);
    idx.gain.exponentialRampToValueAtTime(f * 0.05, t + 1.6);
    mod.connect(idx).connect(car.frequency);
    const g = this.gain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v * 0.2, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
    car.connect(this.pan(((midi * 7) % 11) / 11 - 0.5)).connect(g).connect(out);
    car.start(t);
    mod.start(t);
    car.stop(t + 3.5);
    mod.stop(t + 3.5);
  }

  private bleep(out: AudioNode, t: number, dur: number, midi: number, v: number, bs: number) {
    const f = midiToFreq(midi);
    const o = this.osc('square', f, t);
    const lp = this.filter('lowpass', 2000 * bs, 7);
    lp.frequency.setValueAtTime(this.hz(2600 * bs), t);
    lp.frequency.setTargetAtTime(this.hz(700 * bs), t + 0.002, 0.04);
    const g = this.gain();
    const stop = this.adsr(g.gain, t, t + dur, 0.002, 0.06, 0.1, 0.05, v * 0.2);
    o.connect(lp).connect(this.pan(midi % 3 === 0 ? -0.3 : 0.3)).connect(g).connect(out);
    o.start(t);
    o.stop(stop);
  }

  private simple(out: AudioNode, t: number, dur: number, midi: number, peak: number, type: OscillatorType | PeriodicWave, a: number, r: number) {
    const o = this.osc(type, midiToFreq(midi), t);
    const g = this.gain();
    const stop = this.adsr(g.gain, t, t + dur, a, 0.05, 0.85, r, peak);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(stop);
  }

  // ---------------------------------------------------------------- leads
  private glideFrom(key: string, o: OscillatorNode[], f: number, t: number, slide: boolean, time = 0.06) {
    const prev = this.lastFreq[key];
    if (slide && prev && Math.abs(Math.log2(prev / f)) < 1.6) {
      for (const x of o) {
        x.frequency.setValueAtTime(prev, t);
        x.frequency.exponentialRampToValueAtTime(f, t + time);
      }
    }
    this.lastFreq[key] = f;
  }

  private vibrato(o: OscillatorNode[], t: number, end: number, rate: number, cents: number, delay: number) {
    const lfo = this.osc('sine', rate, t);
    const depth = this.gain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(0, t + delay);
    depth.gain.linearRampToValueAtTime(cents, t + delay + 0.25);
    lfo.connect(depth);
    for (const x of o) depth.connect(x.detune);
    lfo.start(t);
    lfo.stop(end);
  }

  private leadSaw(out: AudioNode, t: number, dur: number, midi: number, v: number, bs: number, slide: boolean) {
    const f = midiToFreq(midi);
    const a = this.osc('sawtooth', f, t);
    const b = this.osc('sawtooth', f, t);
    a.detune.value = -7;
    b.detune.value = 7;
    this.glideFrom('lead', [a, b], f, t, slide);
    const lp = this.filter('lowpass', 2600 * bs, 2);
    const g = this.gain();
    const stop = this.adsr(g.gain, t, t + dur, 0.012, 0.25, 0.75, 0.2, v * 0.24);
    this.vibrato([a, b], t, stop, 5.4, 14, 0.18);
    a.connect(this.pan(-0.2)).connect(lp);
    b.connect(this.pan(0.2)).connect(lp);
    lp.connect(g).connect(out);
    a.start(t);
    b.start(t);
    a.stop(stop);
    b.stop(stop);
  }

  private leadAmbient(out: AudioNode, t: number, dur: number, midi: number, v: number) {
    const f = midiToFreq(midi);
    const a = this.osc('triangle', f, t);
    const b = this.osc('sine', f * 2, t);
    const g = this.gain();
    const stop = this.adsr(g.gain, t, t + dur, 0.4, 0.6, 0.8, 2.2, v * 0.26);
    this.vibrato([a, b], t, stop, 4.2, 9, 0.5);
    a.connect(g);
    b.connect(this.gain(0.18)).connect(g);
    g.connect(out);
    a.start(t);
    b.start(t);
    a.stop(stop);
    b.stop(stop);
  }

  private acid(out: AudioNode, t: number, dur: number, midi: number, v: number, bs: number, en: number, accent: boolean, slide: boolean) {
    const f = midiToFreq(midi);
    const o = this.osc('sawtooth', f, t);
    this.glideFrom('acid', [o], f, t, slide, 0.05);
    const base = (220 + 1400 * (0.35 + en * 0.75)) * (0.5 + bs * 0.5);
    const lp = this.filter('lowpass', base, accent ? 17 : 13);
    lp.frequency.setValueAtTime(this.hz(base * (accent ? 5.5 : 3.2)), t);
    lp.frequency.setTargetAtTime(this.hz(base), t + 0.003, accent ? 0.09 : 0.06);
    const sh = this.ctx.createWaveShaper();
    sh.curve = driveCurve(2.4);
    const g = this.gain();
    const stop = this.adsr(g.gain, t, t + dur, 0.003, 0.2, 0.6, 0.035, v * 0.32);
    o.connect(lp).connect(sh).connect(g).connect(out);
    o.start(t);
    o.stop(stop);
  }

  private leadChip(out: AudioNode, t: number, dur: number, midi: number, v: number, slide: boolean) {
    const f = midiToFreq(midi);
    const o = this.osc(pulseWave(this.ctx, 0.25), f, t);
    this.glideFrom('chip', [o], f, t, slide, 0.03);
    const g = this.gain();
    const stop = this.adsr(g.gain, t, t + dur * 0.95, 0.002, 0.08, 0.85, 0.03, v * 0.2);
    if (dur > 0.25) this.vibrato([o], t, stop, 6.2, 18, 0.16);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(stop);
  }
}
