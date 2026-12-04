// The four styles: tempo, harmony, arrangement and mix. The composer reads these.
import type { ScaleName } from './theory';

export type StyleId = 'synthwave' | 'ambient' | 'techno' | 'chiptune';
export type Layer = 'drums' | 'bass' | 'pads' | 'arp' | 'lead';
export const LAYERS: Layer[] = ['drums', 'bass', 'pads', 'arp', 'lead'];

export type DrumMode = 'full' | 'light';

export interface Section {
  name: string;
  bars: number;
  layers: Layer[];
  drums?: DrumMode;
  /** Multiplies the Energy knob for this section. */
  lift?: number;
  /** Noise sweep in the last two bars. */
  riser?: boolean;
  /** Cymbal on the first beat. */
  crash?: boolean;
  /** Lead plays its second (answer) phrase. */
  answer?: boolean;
}

export interface StyleDef {
  id: StyleId;
  label: string;
  blurb: string;
  bpm: [number, number];
  scales: ScaleName[];
  /** Chord progressions as scale degrees (0 = I/i). */
  progressions: number[][];
  chordBars: number[];
  /** First pass through the song. */
  intro: Section[];
  /** Repeats forever after the intro, with a new progression and melody each time. */
  cycle: Section[];
  /** Words for the track names. */
  names: [string[], string[]];
  reverbSeconds: number;
  /** Per-layer level and reverb/delay sends (before the Space knob). */
  mix: Record<Layer, { level: number; rev: number; dly: number }>;
  /** Layer names as they read on the pads for this style. */
  layerNames: Record<Layer, string>;
  /** Sidechain pump on the kick. */
  pump: number;
}

const ALL: Layer[] = ['drums', 'bass', 'pads', 'arp', 'lead'];

export const STYLES: Record<StyleId, StyleDef> = {
  synthwave: {
    id: 'synthwave',
    label: 'Synthwave',
    blurb: '80s night drive — big pads, pumping bass, gated snares',
    bpm: [92, 112],
    scales: ['minor', 'minor', 'dorian'],
    progressions: [
      [0, 5, 2, 6],
      [0, 6, 5, 6],
      [5, 6, 0, 0],
      [0, 3, 5, 4],
      [3, 5, 0, 6],
      [0, 5, 3, 6],
    ],
    chordBars: [1, 2, 2],
    intro: [
      { name: 'Intro', bars: 8, layers: ['pads', 'drums'], drums: 'light' },
      { name: 'Build', bars: 8, layers: ['pads', 'bass', 'arp', 'drums'], drums: 'light', riser: true },
    ],
    cycle: [
      { name: 'Drive', bars: 16, layers: ALL, crash: true },
      { name: 'Break', bars: 8, layers: ['pads', 'arp', 'lead'], lift: 0.6, answer: true, riser: true },
      { name: 'Chorus', bars: 16, layers: ALL, lift: 1.25, crash: true, answer: true },
      { name: 'Cruise', bars: 8, layers: ['pads', 'bass', 'arp', 'drums'], riser: true },
    ],
    names: [
      ['Neon', 'Midnight', 'Chrome', 'Sunset', 'Velvet', 'Laser', 'Electric', 'Crimson', 'Turbo', 'Ocean', 'Night', 'Golden'],
      ['Drive', 'Highway', 'Horizon', 'Skyline', 'Arcade', 'Boulevard', 'Nights', 'Runner', 'Dreams', 'Coast', 'Overdrive', 'City'],
    ],
    reverbSeconds: 2.8,
    mix: {
      drums: { level: 0.9, rev: 0.22, dly: 0 },
      bass: { level: 0.72, rev: 0.02, dly: 0 },
      pads: { level: 0.36, rev: 0.45, dly: 0.08 },
      arp: { level: 0.3, rev: 0.25, dly: 0.35 },
      lead: { level: 0.34, rev: 0.32, dly: 0.3 },
    },
    layerNames: { drums: 'Drums', bass: 'Bass', pads: 'Pads', arp: 'Arp', lead: 'Lead' },
    pump: 0.5,
  },
  ambient: {
    id: 'ambient',
    label: 'Ambient',
    blurb: 'Slow, floating space music — warm pads and glassy bells',
    bpm: [66, 80],
    scales: ['lydian', 'major', 'dorian', 'mixolydian'],
    progressions: [
      [0, 4, 5, 3],
      [0, 1],
      [0, 3],
      [5, 3, 0, 4],
      [0, 5, 3, 4],
      [3, 0],
    ],
    chordBars: [2, 4],
    intro: [
      { name: 'Drift', bars: 8, layers: ['pads'] },
      { name: 'Rise', bars: 16, layers: ['pads', 'bass', 'arp'] },
    ],
    cycle: [
      { name: 'Bloom', bars: 16, layers: ALL, drums: 'light' },
      { name: 'Float', bars: 16, layers: ['pads', 'bass', 'arp', 'lead', 'drums'], answer: true, lift: 1.2 },
      { name: 'Still', bars: 8, layers: ['pads', 'lead'], lift: 0.5 },
      { name: 'Rise', bars: 8, layers: ['pads', 'bass', 'arp'] },
    ],
    names: [
      ['Silent', 'Distant', 'Floating', 'Polar', 'Slow', 'Glass', 'Lunar', 'Deep', 'Soft', 'Endless', 'Blue', 'Quiet'],
      ['Nebula', 'Tides', 'Drift', 'Aurora', 'Orbit', 'Fields', 'Haze', 'Bloom', 'Light', 'Echoes', 'Waters', 'Snow'],
    ],
    reverbSeconds: 5,
    mix: {
      drums: { level: 0.5, rev: 0.4, dly: 0.15 },
      bass: { level: 0.55, rev: 0.1, dly: 0 },
      pads: { level: 0.42, rev: 0.7, dly: 0.12 },
      arp: { level: 0.26, rev: 0.65, dly: 0.5 },
      lead: { level: 0.26, rev: 0.7, dly: 0.4 },
    },
    layerNames: { drums: 'Pulse', bass: 'Drone', pads: 'Pads', arp: 'Bells', lead: 'Melody' },
    pump: 0,
  },
  techno: {
    id: 'techno',
    label: 'Techno',
    blurb: 'Hypnotic warehouse grooves — four-to-the-floor and acid lines',
    bpm: [124, 132],
    scales: ['minor', 'phrygian', 'dorian'],
    progressions: [[0], [0, 6], [0, 0, 0, 1], [0, 5], [0, 0, 6, 5]],
    chordBars: [4],
    intro: [
      { name: 'Intro', bars: 16, layers: ['drums', 'arp'], drums: 'light' },
      { name: 'Groove', bars: 16, layers: ['drums', 'bass', 'arp'], riser: true },
    ],
    cycle: [
      { name: 'Peak', bars: 16, layers: ['drums', 'bass', 'pads', 'lead'], crash: true },
      { name: 'Breakdown', bars: 8, layers: ['pads', 'arp', 'lead'], lift: 0.6, riser: true },
      { name: 'Drive', bars: 32, layers: ALL, lift: 1.3, crash: true },
      { name: 'Groove', bars: 16, layers: ['drums', 'bass', 'arp'], riser: true },
    ],
    names: [
      ['Concrete', 'Steel', 'Pulse', 'Night', 'Signal', 'Warehouse', 'Iron', 'Static', 'Cold', 'Binary', 'Dark', 'Basement'],
      ['Machine', 'Tunnel', 'Circuit', 'Shift', 'Loop', 'Engine', 'Code', 'Grid', 'Motion', 'System', 'Ritual', 'Factory'],
    ],
    reverbSeconds: 2.2,
    mix: {
      drums: { level: 0.95, rev: 0.1, dly: 0 },
      bass: { level: 0.62, rev: 0, dly: 0 },
      pads: { level: 0.3, rev: 0.4, dly: 0.55 },
      arp: { level: 0.24, rev: 0.25, dly: 0.35 },
      lead: { level: 0.3, rev: 0.12, dly: 0.25 },
    },
    layerNames: { drums: 'Drums', bass: 'Bass', pads: 'Stabs', arp: 'Sequence', lead: 'Acid' },
    pump: 0.35,
  },
  chiptune: {
    id: 'chiptune',
    label: 'Chiptune',
    blurb: '8-bit game music — square waves, fast arpeggios, catchy tunes',
    bpm: [136, 158],
    scales: ['major', 'major', 'minor', 'mixolydian'],
    progressions: [
      [0, 4, 5, 3],
      [5, 3, 0, 4],
      [0, 5, 3, 4],
      [0, 3, 4, 0],
      [0, 5, 6, 0],
      [3, 4, 2, 5],
    ],
    chordBars: [1, 2],
    intro: [{ name: 'Start', bars: 4, layers: ['arp', 'drums'], drums: 'light' }],
    cycle: [
      { name: 'Level', bars: 8, layers: ['drums', 'bass', 'arp', 'lead'] },
      { name: 'Chorus', bars: 8, layers: ALL, lift: 1.25, crash: true, answer: true },
      { name: 'Bonus', bars: 8, layers: ['bass', 'pads', 'arp', 'lead'], lift: 0.7, answer: true },
      { name: 'Chorus', bars: 8, layers: ALL, lift: 1.3, crash: true },
    ],
    names: [
      ['Pixel', 'Turbo', 'Super', 'Mega', 'Hyper', 'Bit', 'Power', 'Star', 'Retro', 'Cosmic', 'Ultra', 'Lucky'],
      ['Quest', 'Castle', 'Dash', 'Rocket', 'Kingdom', 'Island', 'Boss', 'Jump', 'Galaxy', 'Coin', 'Hero', 'World'],
    ],
    reverbSeconds: 1.4,
    mix: {
      drums: { level: 0.6, rev: 0.05, dly: 0 },
      bass: { level: 0.6, rev: 0, dly: 0 },
      pads: { level: 0.14, rev: 0.12, dly: 0 },
      arp: { level: 0.16, rev: 0.1, dly: 0.12 },
      lead: { level: 0.24, rev: 0.12, dly: 0.15 },
    },
    layerNames: { drums: 'Noise', bass: 'Bass', pads: 'Chords', arp: 'Arp', lead: 'Melody' },
    pump: 0,
  },
};

export const STYLE_IDS: StyleId[] = ['synthwave', 'ambient', 'techno', 'chiptune'];
