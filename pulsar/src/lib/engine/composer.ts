// The composer: a seed and a style become an endless, structured piece of music.
// `song.bar(n, energy)` returns the notes of bar n. It is a pure function of the seed,
// the bar number and the Energy knob, so the same seed always gives the same song.
import { Rng, rngFor } from './rng';
import { SCALES, type ScaleName, chordPcs, degreeToMidi, fold, keyLabel, voiceChord } from './theory';
import { LAYERS, STYLES, type Layer, type Section, type StyleDef, type StyleId } from './styles';

export type Inst =
  // drums & fx
  | 'kick' | 'snare' | 'clap' | 'hat' | 'ohat' | 'tom' | 'rim' | 'shaker' | 'crash' | 'riser'
  | 'kickSoft' | 'kickChip' | 'snareChip' | 'hatChip' | 'crashChip'
  // tonal
  | 'bassSaw' | 'bassTechno' | 'sub' | 'bassChip'
  | 'padSaw' | 'padAmbient' | 'stab' | 'padChip'
  | 'arpSaw' | 'bell' | 'bleep' | 'arpChip'
  | 'leadSaw' | 'leadAmbient' | 'acid' | 'leadChip';

export interface NoteEvent {
  layer: Layer;
  inst: Inst;
  /** Position in the bar in 16th-note steps (0–15.99). */
  step: number;
  /** Length in steps. */
  len: number;
  midi?: number;
  notes?: number[];
  /** 0–1 */
  vel: number;
  slide?: boolean;
  accent?: boolean;
  /** Effects (riser, crash) ignore the arrangement. */
  fx?: boolean;
}

export interface Position {
  cycle: number;
  section: Section;
  sectionNumber: number;
  barInSection: number;
  barsLeft: number;
  next: Section;
}

interface MotifNote {
  step: number;
  len: number;
  off: number;
  vel: number;
}

const LEAD_SHAPE: Record<string, { lens: [number, number][]; rest: number; restLens: number[]; lo: number; hi: number; octave: number; strongEvery: number }> = {
  synthwave: { lens: [[2, 2], [4, 4], [6, 2], [8, 1], [3, 1]], rest: 0.16, restLens: [2, 2, 4], lo: 62, hi: 86, octave: 4, strongEvery: 8 },
  chiptune: { lens: [[1, 1], [2, 5], [3, 1], [4, 2], [6, 1]], rest: 0.1, restLens: [1, 2], lo: 67, hi: 91, octave: 5, strongEvery: 4 },
  ambient: { lens: [[6, 2], [8, 3], [12, 2], [16, 1]], rest: 0.32, restLens: [4, 8], lo: 64, hi: 86, octave: 4, strongEvery: 8 },
  techno: { lens: [[2, 1]], rest: 0, restLens: [2], lo: 60, hi: 80, octave: 4, strongEvery: 8 },
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class Song {
  readonly style: StyleDef;
  readonly root: number;
  readonly scaleName: ScaleName;
  readonly scale: readonly number[];
  readonly bpm: number;
  readonly name: string;
  readonly key: string;
  private readonly introBars: number;
  private readonly cycleBars: number;
  private motifCache = new Map<string, MotifNote[]>();
  private posCache = new Map<number, Position>();

  constructor(readonly styleId: StyleId, readonly seed: number) {
    this.style = STYLES[styleId];
    const r = rngFor(seed, 1);
    this.name = `${r.pick(this.style.names[0])} ${r.pick(this.style.names[1])}`;
    this.root = rngFor(seed, 2).int(0, 11);
    this.scaleName = rngFor(seed, 4).pick(this.style.scales);
    this.scale = SCALES[this.scaleName];
    this.bpm = rngFor(seed, 3).int(this.style.bpm[0], this.style.bpm[1]);
    this.key = keyLabel(this.root, this.scaleName);
    this.introBars = this.style.intro.reduce((s, x) => s + x.bars, 0);
    this.cycleBars = this.style.cycle.reduce((s, x) => s + x.bars, 0);
  }

  // ------------------------------------------------------------------ structure
  position(bar: number): Position {
    const hit = this.posCache.get(bar);
    if (hit) return hit;
    const st = this.style;
    let pos: Position;
    if (bar < this.introBars) {
      let b = bar;
      let i = 0;
      while (b >= st.intro[i].bars) b -= st.intro[i++].bars;
      const next = i + 1 < st.intro.length ? st.intro[i + 1] : st.cycle[0];
      pos = { cycle: 0, section: st.intro[i], sectionNumber: i, barInSection: b, barsLeft: st.intro[i].bars - b, next };
    } else {
      const rel = bar - this.introBars;
      const cycle = 1 + Math.floor(rel / this.cycleBars);
      let b = rel % this.cycleBars;
      let i = 0;
      while (b >= st.cycle[i].bars) b -= st.cycle[i++].bars;
      const next = st.cycle[(i + 1) % st.cycle.length];
      pos = {
        cycle,
        section: st.cycle[i],
        sectionNumber: st.intro.length + (cycle - 1) * st.cycle.length + i,
        barInSection: b,
        barsLeft: st.cycle[i].bars - b,
        next,
      };
    }
    if (this.posCache.size > 512) this.posCache.clear();
    this.posCache.set(bar, pos);
    return pos;
  }

  /** The intro and the first cycle share their harmony so the song settles before it changes. */
  private harmonyKey(cycle: number) {
    return Math.max(0, cycle - 1);
  }

  harmony(cycle: number): { prog: number[]; chordBars: number } {
    const r = rngFor(this.seed, 10, this.harmonyKey(cycle));
    const prog = r.pick(this.style.progressions);
    const chordBars = r.pick(this.style.chordBars);
    return { prog, chordBars };
  }

  transpose(cycle: number): number {
    if (this.styleId === 'chiptune' && cycle % 3 === 2) return 2;
    return 0;
  }

  chordDegree(bar: number): number {
    const pos = this.position(bar);
    const { prog, chordBars } = this.harmony(pos.cycle);
    return prog[Math.floor(pos.barInSection / chordBars) % prog.length];
  }

  activeLayers(bar: number, auto: boolean): Layer[] {
    return auto ? this.position(bar).section.layers : LAYERS;
  }

  // ------------------------------------------------------------------ melody
  private motif(cycle: number, answer: boolean, variant: 'A' | 'A2' | 'B'): MotifNote[] {
    const key = `${this.harmonyKey(cycle)}:${answer ? 1 : 0}:${variant}`;
    const hit = this.motifCache.get(key);
    if (hit) return hit;
    const shape = LEAD_SHAPE[this.styleId];
    const base = this.makeMotif(new Rng(rngFor(this.seed, 20, this.harmonyKey(cycle), answer ? 1 : 0).next() * 2 ** 32), shape, 0, 32, 0);
    let out = base;
    if (variant === 'A2') {
      const r = rngFor(this.seed, 21, this.harmonyKey(cycle), answer ? 1 : 0);
      out = base.map((n, i) => (i >= base.length - 2 ? { ...n, off: clamp(n.off + r.pick([-2, -1, 1, 2, 3]), -3, 9) } : n));
    } else if (variant === 'B') {
      const r = rngFor(this.seed, 22, this.harmonyKey(cycle), answer ? 1 : 0);
      const first = base.filter((n) => n.step < 16).map((n) => ({ ...n, len: Math.min(n.len, 16 - n.step) }));
      const last = first.length ? first[first.length - 1].off : 0;
      const second = this.makeMotif(r, shape, 16, 28, last);
      out = [...first, ...second, { step: 28, len: 4, off: 0, vel: 0.85 }];
      out = out.filter((n, i, a) => i === a.length - 1 || n.step + 0 < 28);
    }
    this.motifCache.set(key, out);
    return out;
  }

  private makeMotif(r: Rng, shape: (typeof LEAD_SHAPE)[string], from: number, to: number, startOff: number): MotifNote[] {
    const notes: MotifNote[] = [];
    let s = from;
    let prev = startOff;
    while (s < to) {
      if (s > from && r.chance(shape.rest)) {
        s += r.pick(shape.restLens);
        continue;
      }
      let len = r.weighted(shape.lens);
      if (s + len > to) len = to - s;
      const strong = s % shape.strongEvery === 0;
      const off = strong ? r.pick([0, 2, 4, 0, 2, 7]) : clamp(prev + r.pick([-2, -1, 1, 1, 2, -1, 3]), -3, 9);
      notes.push({ step: s, len, off, vel: strong ? 0.9 : r.float(0.6, 0.8) });
      prev = off;
      s += len;
    }
    return notes;
  }

  // ------------------------------------------------------------------ the bar
  bar(bar: number, energyKnob: number, auto = true): NoteEvent[] {
    const pos = this.position(bar);
    const e = clamp(energyKnob * (pos.section.lift ?? 1), 0, 1);
    const tier = e < 0.34 ? 0 : e < 0.67 ? 1 : 2;
    const { prog, chordBars } = this.harmony(pos.cycle);
    const ci = Math.floor(pos.barInSection / chordBars) % prog.length;
    const degree = prog[ci];
    const chordStart = pos.barInSection % chordBars === 0;
    const tr = this.transpose(pos.cycle);
    const active = auto ? pos.section.layers : LAYERS;
    const drumMode = auto ? (pos.section.drums ?? 'full') : 'full';
    const ctx: Ctx = { song: this, bar, pos, e, tier, degree, chordBars, chordStart, tr, drumMode, out: [] };
    const gen = GENERATORS[this.styleId];
    for (const layer of LAYERS) if (active.includes(layer)) gen[layer](ctx);
    fx(ctx);
    for (const ev of ctx.out) {
      if (ev.midi !== undefined) ev.midi += tr;
      if (ev.notes) ev.notes = ev.notes.map((n) => n + tr);
    }
    return ctx.out.sort((a, b) => a.step - b.step);
  }

  /** Lead notes for this bar from the 8-bar phrase A A' A B. */
  leadNotes(ctx: Ctx): MotifNote[] {
    const phraseBar = ctx.pos.barInSection % 8;
    const variant = phraseBar < 2 || (phraseBar >= 4 && phraseBar < 6) ? 'A' : phraseBar < 4 ? 'A2' : 'B';
    const half = phraseBar % 2;
    const m = this.motif(ctx.pos.cycle, !!ctx.pos.section.answer, variant);
    return m.filter((n) => n.step >= half * 16 && n.step < half * 16 + 16).map((n) => ({ ...n, step: n.step - half * 16 }));
  }

  midiOf(degree: number, octave: number): number {
    return degreeToMidi(this.root, this.scale, degree, octave);
  }

  pcs(degree: number, extra: number[] = []): number[] {
    return chordPcs(this.root, this.scale, degree, extra);
  }
}

interface Ctx {
  song: Song;
  bar: number;
  pos: Position;
  e: number;
  tier: 0 | 1 | 2;
  degree: number;
  chordBars: number;
  chordStart: boolean;
  tr: number;
  drumMode: 'full' | 'light';
  out: NoteEvent[];
}

type Gen = Record<Layer, (c: Ctx) => void>;

const r4 = (c: Ctx, salt: number) => rngFor(c.song.seed, 100 + salt, c.bar);
const rc = (c: Ctx, salt: number) => rngFor(c.song.seed, 200 + salt, Math.max(0, c.pos.cycle - 1));
const push = (c: Ctx, ev: NoteEvent) => c.out.push(ev);
const fillBar = (c: Ctx) => c.pos.barsLeft === 1 && c.pos.next !== c.pos.section;

function fx(c: Ctx) {
  const s = c.pos.section;
  if (s.riser && c.pos.barsLeft === 2) push(c, { layer: 'drums', inst: 'riser', step: 0, len: 32, vel: 0.5 + c.e * 0.4, fx: true });
  if (s.crash && c.pos.barInSection === 0) {
    push(c, { layer: 'drums', inst: c.song.styleId === 'chiptune' ? 'crashChip' : 'crash', step: 0, len: 16, vel: 0.8, fx: true });
  }
}

/** Lead from the phrase, as MIDI notes in the style's range. */
function lead(c: Ctx, inst: Inst, velScale = 1) {
  const sh = LEAD_SHAPE[c.song.styleId];
  const notes = c.song.leadNotes(c);
  let prevEnd = -1;
  for (const n of notes) {
    const midi = fold(c.song.midiOf(c.degree + n.off, sh.octave), sh.lo, sh.hi);
    push(c, { layer: 'lead', inst, step: n.step, len: n.len, midi, vel: n.vel * velScale, slide: n.step === prevEnd });
    prevEnd = n.step + n.len;
  }
}

function arpTones(c: Ctx, lo: number, hi: number, extra: number[] = []): number[] {
  const base = voiceChord(c.song.pcs(c.degree, extra), (lo + hi) / 2 - 6);
  const tones = [...base, ...base.map((m) => m + 12)].map((m) => fold(m, lo, hi));
  return [...new Set(tones)].sort((a, b) => a - b);
}

// ======================================================================== SYNTHWAVE
const synthwave: Gen = {
  drums(c) {
    const r = r4(c, 1);
    const v = rc(c, 1);
    if (c.drumMode === 'light') {
      for (let s = 0; s < 16; s += 2) push(c, { layer: 'drums', inst: 'hat', step: s, len: 1, vel: s % 4 === 2 ? 0.42 : 0.28 });
      if (c.tier >= 1) push(c, { layer: 'drums', inst: 'kick', step: 0, len: 4, vel: 0.7 });
      if (c.tier >= 2 && c.pos.barInSection % 2 === 1) push(c, { layer: 'drums', inst: 'kick', step: 8, len: 4, vel: 0.6 });
      return;
    }
    const fourFloor = c.tier === 2 && v.chance(0.6);
    const extra = v.pick([10, 14, 11, -1]);
    const kicks = fourFloor ? [0, 4, 8, 12] : [0, 8];
    if (!fourFloor && extra > 0 && c.tier >= 1) kicks.push(extra);
    for (const k of kicks) push(c, { layer: 'drums', inst: 'kick', step: k, len: 4, vel: k % 8 === 0 ? 1 : 0.8 });
    const fill = fillBar(c);
    push(c, { layer: 'drums', inst: 'snare', step: 4, len: 4, vel: 0.9 });
    if (!fill) push(c, { layer: 'drums', inst: 'snare', step: 12, len: 4, vel: 0.95 });
    if (c.tier >= 1) {
      push(c, { layer: 'drums', inst: 'clap', step: 4, len: 2, vel: 0.5 });
      if (!fill) push(c, { layer: 'drums', inst: 'clap', step: 12, len: 2, vel: 0.5 });
    }
    const hatStep = c.tier === 2 ? 1 : 2;
    for (let s = 0; s < (fill ? 12 : 16); s += hatStep) {
      const open = c.tier === 2 && s % 4 === 2;
      push(c, { layer: 'drums', inst: open ? 'ohat' : 'hat', step: s, len: 1, vel: (s % 4 === 2 ? 0.55 : 0.32) + r.float(-0.05, 0.05) });
    }
    if (fill) {
      const toms = [50, 47, 45, 43];
      for (let i = 0; i < 4; i++) push(c, { layer: 'drums', inst: 'tom', step: 12 + i, len: 2, midi: toms[i], vel: 0.75 + i * 0.05 });
      if (c.tier === 2) for (let s = 8; s < 12; s++) push(c, { layer: 'drums', inst: 'snare', step: s, len: 1, vel: 0.35 + (s - 8) * 0.1 });
    }
  },
  bass(c) {
    const pat = rc(c, 2).pick(['octave', 'pump', 'gallop', 'pump', 'octave']);
    const rootMidi = fold(c.song.midiOf(c.degree, 1), 33, 45);
    if (c.tier === 0) {
      push(c, { layer: 'bass', inst: 'bassSaw', step: 0, len: 7, midi: rootMidi, vel: 0.85 });
      push(c, { layer: 'bass', inst: 'bassSaw', step: 8, len: 7, midi: rootMidi, vel: 0.75 });
      return;
    }
    const style = c.tier === 2 ? pat : pat === 'gallop' ? 'pump' : pat;
    if (style === 'gallop') {
      for (let b = 0; b < 16; b += 4) {
        push(c, { layer: 'bass', inst: 'bassSaw', step: b, len: 1.6, midi: rootMidi, vel: 0.95 });
        push(c, { layer: 'bass', inst: 'bassSaw', step: b + 2, len: 0.9, midi: rootMidi, vel: 0.7 });
        push(c, { layer: 'bass', inst: 'bassSaw', step: b + 3, len: 0.9, midi: rootMidi + 12, vel: 0.75 });
      }
    } else {
      for (let s = 0; s < 16; s += 2) {
        const up = style === 'octave' && s % 4 === 2;
        push(c, { layer: 'bass', inst: 'bassSaw', step: s, len: 1.7, midi: up ? rootMidi + 12 : rootMidi, vel: s % 4 === 0 ? 0.95 : 0.75 });
      }
    }
  },
  pads(c) {
    if (!c.chordStart) return;
    const extra = rc(c, 3).chance(0.5) ? [6] : [];
    const notes = voiceChord(c.song.pcs(c.degree, extra), 62);
    push(c, { layer: 'pads', inst: 'padSaw', step: 0, len: c.chordBars * 16 - 0.25, notes, vel: 0.8 });
  },
  arp(c) {
    const v = rc(c, 4);
    const kind = v.pick(['up', 'updown', 'pattern', 'up']);
    const tones = arpTones(c, 60, 86);
    const seq = kind === 'pattern' ? Array.from({ length: 8 }, () => v.int(0, tones.length - 1)) : [];
    const rate = c.tier === 0 ? 2 : 1;
    let i = 0;
    for (let s = 0; s < 16; s += rate, i++) {
      let idx: number;
      if (kind === 'up') idx = i % tones.length;
      else if (kind === 'updown') {
        const span = Math.max(1, tones.length * 2 - 2);
        const k = i % span;
        idx = k < tones.length ? k : span - k;
      } else idx = seq[i % 8] % tones.length;
      push(c, { layer: 'arp', inst: 'arpSaw', step: s, len: rate * 0.8, midi: tones[idx], vel: s % 4 === 0 ? 0.9 : 0.65 });
    }
  },
  lead(c) {
    lead(c, 'leadSaw', c.pos.section.lift && c.pos.section.lift < 1 ? 0.75 : 1);
  },
};

// ======================================================================== AMBIENT
const ambient: Gen = {
  drums(c) {
    if (c.tier === 0 && c.drumMode === 'light') {
      for (let s = 0; s < 16; s += 4) push(c, { layer: 'drums', inst: 'shaker', step: s + 2, len: 1, vel: 0.22 });
      return;
    }
    const step = c.tier === 2 ? 1 : 2;
    for (let s = 0; s < 16; s += step) push(c, { layer: 'drums', inst: 'shaker', step: s, len: 1, vel: s % 4 === 2 ? 0.3 : 0.16 });
    if (c.tier === 2 || c.pos.barInSection % 2 === 0) push(c, { layer: 'drums', inst: 'kickSoft', step: 0, len: 8, vel: 0.7 });
    if (c.tier === 2) push(c, { layer: 'drums', inst: 'rim', step: 8, len: 2, vel: 0.35 });
    if (c.tier >= 1 && c.drumMode === 'full') push(c, { layer: 'drums', inst: 'kickSoft', step: 10, len: 6, vel: 0.45 });
  },
  bass(c) {
    if (!c.chordStart) return;
    push(c, { layer: 'bass', inst: 'sub', step: 0, len: c.chordBars * 16, midi: fold(c.song.midiOf(c.degree, 1), 36, 48), vel: 0.8 });
  },
  pads(c) {
    if (!c.chordStart) return;
    const extra = rc(c, 3).pick([[6], [8], [6, 8]]);
    const notes = voiceChord(c.song.pcs(c.degree, extra), 60);
    push(c, { layer: 'pads', inst: 'padAmbient', step: 0, len: c.chordBars * 16, notes, vel: 0.8 });
  },
  arp(c) {
    const r = r4(c, 4);
    const tones = arpTones(c, 72, 96, [8]);
    const p = 0.16 + 0.14 * c.tier;
    for (let s = 0; s < 16; s += 2) {
      if (r.chance(p)) push(c, { layer: 'arp', inst: 'bell', step: s, len: 6, midi: r.pick(tones), vel: r.float(0.45, 0.85) });
    }
  },
  lead(c) {
    lead(c, 'leadAmbient', 0.8);
  },
};

// ======================================================================== TECHNO
const techno: Gen = {
  drums(c) {
    const r = r4(c, 1);
    const v = rc(c, 1);
    const fill = fillBar(c);
    for (const k of [0, 4, 8, 12]) {
      if (fill && k === 12) continue;
      push(c, { layer: 'drums', inst: 'kick', step: k, len: 4, vel: 1 });
    }
    for (const s of [2, 6, 10, 14]) push(c, { layer: 'drums', inst: 'ohat', step: s, len: 1.5, vel: 0.42 });
    if (c.drumMode === 'light') return;
    if (c.tier >= 1 || c.pos.section.name !== 'Intro') {
      push(c, { layer: 'drums', inst: 'clap', step: 4, len: 2, vel: 0.7 });
      push(c, { layer: 'drums', inst: 'clap', step: 12, len: 2, vel: 0.7 });
    }
    if (c.tier >= 1) {
      for (let s = 0; s < 16; s++) {
        if (s % 4 === 2) continue;
        push(c, { layer: 'drums', inst: 'hat', step: s, len: 0.5, vel: (s % 2 ? 0.22 : 0.32) + r.float(-0.04, 0.04) });
      }
    }
    if (c.tier === 2) {
      const percs = v.pick([[3, 11], [7, 13, 14], [3, 6, 11], [10, 15]]);
      for (const s of percs) push(c, { layer: 'drums', inst: 'rim', step: s, len: 1, vel: 0.45 });
    }
    if (fill) for (let s = 12; s < 16; s++) push(c, { layer: 'drums', inst: 'clap', step: s, len: 1, vel: 0.4 + (s - 12) * 0.12 });
  },
  bass(c) {
    const v = rc(c, 2);
    const pattern = c.tier === 0 ? [2, 6, 10, 14] : v.pick([[2, 6, 10, 14], [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15], [2, 3, 6, 7, 10, 11, 14, 15], [3, 6, 7, 10, 14, 15]]);
    const rootMidi = fold(c.song.midiOf(c.degree, 1), 33, 45);
    const ups = new Set(Array.from({ length: 2 }, () => v.pick(pattern)));
    for (const s of pattern) {
      const m = ups.has(s) && c.tier === 2 ? rootMidi + 12 : rootMidi;
      push(c, { layer: 'bass', inst: 'bassTechno', step: s, len: 0.85, midi: m, vel: s % 4 === 2 ? 0.95 : 0.75 });
    }
  },
  pads(c) {
    const v = rc(c, 3);
    const pattern = v.pick([[3], [3, 10], [6, 14], [2, 11], [3, 7, 14], [10]]);
    const notes = voiceChord(c.song.pcs(c.degree, [6]), 60);
    const everyOther = v.chance(0.4) && c.tier < 2;
    if (everyOther && c.bar % 2 === 1) return;
    for (const s of pattern) push(c, { layer: 'pads', inst: 'stab', step: s, len: 1.5, notes, vel: 0.85 });
  },
  arp(c) {
    const v = rc(c, 4);
    const L = v.pick([3, 5, 6, 7, 3]);
    const tones = arpTones(c, 60, 82);
    const seq = Array.from({ length: L }, (_, i) => (i === 0 ? tones[0] : v.pick(tones)));
    const gate = Array.from({ length: L }, (_, i) => i === 0 || v.chance(0.7));
    for (let s = 0; s < 16; s++) {
      if (c.tier === 0 && s % 2 === 1) continue;
      const g = c.bar * 16 + s;
      const k = g % L;
      if (!gate[k]) continue;
      push(c, { layer: 'arp', inst: 'bleep', step: s, len: 0.7, midi: seq[k], vel: k === 0 ? 0.9 : 0.6 });
    }
  },
  lead(c) {
    // Acid line: a 16-step pattern per cycle, mutated a little every 4 bars.
    const base = rc(c, 5);
    const steps = Array.from({ length: 16 }, (_, s) => ({
      on: s === 0 || base.chance(0.62),
      off: base.pick([0, 0, 0, 2, 4, 6, 7, -1, 1]),
      up: base.chance(0.22),
      accent: base.chance(0.3),
      slide: base.chance(0.2),
    }));
    const mut = rngFor(c.song.seed, 300, c.pos.cycle, Math.floor(c.pos.barInSection / 4));
    for (let i = 0; i < 3; i++) {
      const s = mut.int(1, 15);
      steps[s] = { ...steps[s], on: mut.chance(0.6), off: mut.pick([0, 2, 4, 7, -1]) };
    }
    for (let s = 0; s < 16; s++) {
      const st = steps[s];
      if (!st.on) continue;
      if (c.tier === 0 && !st.accent && s % 4 !== 0) continue;
      const m = fold(c.song.midiOf(c.degree + st.off, 2), 36, 55) + (st.up ? 12 : 0);
      push(c, { layer: 'lead', inst: 'acid', step: s, len: st.slide ? 1.05 : 0.6, midi: m, vel: st.accent ? 1 : 0.62, accent: st.accent, slide: s > 0 && steps[s - 1].on && steps[s - 1].slide });
    }
  },
};

// ======================================================================== CHIPTUNE
const chiptune: Gen = {
  drums(c) {
    const v = rc(c, 1);
    const fill = fillBar(c);
    if (c.drumMode === 'light') {
      push(c, { layer: 'drums', inst: 'kickChip', step: 0, len: 2, vel: 0.8 });
      for (let s = 0; s < 16; s += 2) push(c, { layer: 'drums', inst: 'hatChip', step: s, len: 0.5, vel: s % 4 === 2 ? 0.5 : 0.3 });
      return;
    }
    const extra = v.pick([6, 10, 11, 7]);
    for (const k of [0, 8, ...(c.tier >= 1 ? [extra] : [])]) push(c, { layer: 'drums', inst: 'kickChip', step: k, len: 2, vel: 0.95 });
    push(c, { layer: 'drums', inst: 'snareChip', step: 4, len: 2, vel: 0.85 });
    if (!fill) push(c, { layer: 'drums', inst: 'snareChip', step: 12, len: 2, vel: 0.85 });
    const hs = c.tier === 2 ? 1 : 2;
    for (let s = 0; s < (fill ? 8 : 16); s += hs) push(c, { layer: 'drums', inst: 'hatChip', step: s, len: 0.5, vel: s % 4 === 2 ? 0.5 : 0.28 });
    if (fill) for (let s = 8; s < 16; s++) push(c, { layer: 'drums', inst: 'snareChip', step: s, len: 1, vel: 0.35 + (s - 8) * 0.08 });
  },
  bass(c) {
    const rootMidi = fold(c.song.midiOf(c.degree, 2), 40, 52);
    const fifth = fold(c.song.midiOf(c.degree + 4, 2), rootMidi, rootMidi + 12);
    if (c.tier === 0) {
      for (let s = 0; s < 16; s += 4) push(c, { layer: 'bass', inst: 'bassChip', step: s, len: 3.5, midi: rootMidi, vel: 0.9 });
      return;
    }
    const busy = c.tier === 2 && rc(c, 2).chance(0.5);
    if (busy) {
      const pat = [rootMidi, rootMidi + 12, fifth, rootMidi + 12];
      for (let s = 0; s < 16; s++) push(c, { layer: 'bass', inst: 'bassChip', step: s, len: 0.9, midi: pat[s % 4], vel: s % 4 === 0 ? 0.95 : 0.7 });
    } else {
      for (let s = 0; s < 16; s += 2) push(c, { layer: 'bass', inst: 'bassChip', step: s, len: 1.8, midi: s % 4 === 2 ? rootMidi + 12 : rootMidi, vel: 0.9 });
    }
  },
  pads(c) {
    const mode = rc(c, 3).pick(['hold', 'offbeat', 'offbeat']);
    const notes = voiceChord(c.song.pcs(c.degree), 66);
    if (mode === 'hold') {
      if (c.chordStart) push(c, { layer: 'pads', inst: 'padChip', step: 0, len: c.chordBars * 16 - 0.5, notes: notes.slice(1), vel: 0.6 });
    } else {
      for (const s of [2, 6, 10, 14]) push(c, { layer: 'pads', inst: 'padChip', step: s, len: 1, notes, vel: 0.75 });
    }
  },
  arp(c) {
    const tones = arpTones(c, 72, 88).slice(0, 4);
    const per = c.tier === 2 ? 2 : 1;
    for (let s = 0; s < 16; s++) {
      for (let k = 0; k < per; k++) {
        const g = (c.bar * 16 + s) * per + k;
        push(c, { layer: 'arp', inst: 'arpChip', step: s + k / per, len: 1 / per, midi: tones[g % 3], vel: 0.7 });
      }
    }
  },
  lead(c) {
    lead(c, 'leadChip');
  },
};

const GENERATORS: Record<StyleId, Gen> = { synthwave, ambient, techno, chiptune };
