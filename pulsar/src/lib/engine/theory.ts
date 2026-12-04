// Just enough music theory: scales, chords built from scale degrees, smooth voicings.

export const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
} as const;

export type ScaleName = keyof typeof SCALES;

export const SCALE_LABEL: Record<ScaleName, string> = {
  minor: 'minor',
  dorian: 'dorian',
  phrygian: 'phrygian',
  major: 'major',
  lydian: 'lydian',
  mixolydian: 'mixolydian',
};

export const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

/** MIDI note of a scale degree (any integer; 7 = the octave above degree 0). Octave 4 → middle C area. */
export function degreeToMidi(root: number, scale: readonly number[], degree: number, octave: number): number {
  const n = scale.length;
  const o = Math.floor(degree / n);
  const d = ((degree % n) + n) % n;
  return 12 * (octave + 1) + root + scale[d] + 12 * o;
}

export function midiToFreq(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

/** Pitch classes (0–11) of a chord stacked in thirds on a scale degree. */
export function chordPcs(root: number, scale: readonly number[], degree: number, extra: number[] = []): number[] {
  const steps = [0, 2, 4, ...extra];
  return steps.map((s) => ((degreeToMidi(root, scale, degree + s, 0) % 12) + 12) % 12);
}

/** Place each pitch class in the octave nearest `center`, so chords move smoothly. */
export function voiceChord(pcs: number[], center: number): number[] {
  const out: number[] = [];
  for (const pc of pcs) {
    let best = pc;
    let bestD = Infinity;
    for (let o = 0; o < 10; o++) {
      const m = pc + 12 * o;
      const d = Math.abs(m - center);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    while (out.includes(best)) best += 12;
    out.push(best);
  }
  return out.sort((a, b) => a - b);
}

/** Bring a note into [lo, hi) by octaves. */
export function fold(m: number, lo: number, hi: number): number {
  while (m < lo) m += 12;
  while (m >= hi) m -= 12;
  return m;
}

export function keyLabel(root: number, scale: ScaleName): string {
  return `${NOTE_NAMES[((root % 12) + 12) % 12]} ${SCALE_LABEL[scale]}`;
}
