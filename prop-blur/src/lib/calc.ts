// The maths. Everything here is pure and unit-tested in scripts/test-calc.ts.
//
// Propeller speed:  prop RPM = engine RPM × reduction-gear ratio
// Blur angle:       θ = prop RPM ÷ 60 × 360° × t  =  6 × prop RPM × t
// Shutter time:     t = θ ÷ (6 × prop RPM)
// Full disc:        θ ≥ 360° ÷ blade count

export interface ShutterStop {
  label: string;
  seconds: number;
}

/** Sony A7R V stills shutter speeds in 1/3-stop steps, fast → slow. */
export const A7R_V_SHUTTERS: ShutterStop[] = [
  { label: '1/8000', seconds: 1 / 8000 },
  { label: '1/6400', seconds: 1 / 6400 },
  { label: '1/5000', seconds: 1 / 5000 },
  { label: '1/4000', seconds: 1 / 4000 },
  { label: '1/3200', seconds: 1 / 3200 },
  { label: '1/2500', seconds: 1 / 2500 },
  { label: '1/2000', seconds: 1 / 2000 },
  { label: '1/1600', seconds: 1 / 1600 },
  { label: '1/1250', seconds: 1 / 1250 },
  { label: '1/1000', seconds: 1 / 1000 },
  { label: '1/800', seconds: 1 / 800 },
  { label: '1/640', seconds: 1 / 640 },
  { label: '1/500', seconds: 1 / 500 },
  { label: '1/400', seconds: 1 / 400 },
  { label: '1/320', seconds: 1 / 320 },
  { label: '1/250', seconds: 1 / 250 },
  { label: '1/200', seconds: 1 / 200 },
  { label: '1/160', seconds: 1 / 160 },
  { label: '1/125', seconds: 1 / 125 },
  { label: '1/100', seconds: 1 / 100 },
  { label: '1/80', seconds: 1 / 80 },
  { label: '1/60', seconds: 1 / 60 },
  { label: '1/50', seconds: 1 / 50 },
  { label: '1/40', seconds: 1 / 40 },
  { label: '1/30', seconds: 1 / 30 },
  { label: '1/25', seconds: 1 / 25 },
  { label: '1/20', seconds: 1 / 20 },
  { label: '1/15', seconds: 1 / 15 },
  { label: '1/13', seconds: 1 / 13 },
  { label: '1/10', seconds: 1 / 10 },
  { label: '1/8', seconds: 1 / 8 },
  { label: '1/6', seconds: 1 / 6 },
  { label: '1/5', seconds: 1 / 5 },
  { label: '1/4', seconds: 1 / 4 },
  { label: '1/3.2', seconds: 0.3125 },
  { label: '1/2.5', seconds: 0.4 },
  { label: '1/2', seconds: 0.5 },
  { label: '1/1.6', seconds: 0.625 },
  { label: '1/1.3', seconds: 1 / 1.3 },
  { label: '1"', seconds: 1 },
  { label: '1.3"', seconds: 1.3 },
  { label: '1.6"', seconds: 1.6 },
  { label: '2"', seconds: 2 },
  { label: '2.5"', seconds: 2.5 },
  { label: '3.2"', seconds: 3.2 },
  { label: '4"', seconds: 4 },
  { label: '5"', seconds: 5 },
  { label: '6"', seconds: 6 },
  { label: '8"', seconds: 8 },
  { label: '10"', seconds: 10 },
  { label: '13"', seconds: 13 },
  { label: '15"', seconds: 15 },
  { label: '20"', seconds: 20 },
  { label: '25"', seconds: 25 },
  { label: '30"', seconds: 30 },
];

/** The table the brief asks for: every 1/3-stop setting from 1/1000 to 1/30. */
export const TABLE_SHUTTERS: ShutterStop[] = A7R_V_SHUTTERS.filter(
  (s) => s.seconds >= 1 / 1000 - 1e-12 && s.seconds <= 1 / 30 + 1e-12,
);

export const APERTURES: number[] = [
  1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22,
];

export const BLUR_PRESETS = [
  { id: 'hint', name: 'Hint of blur', degrees: 30, hint: 'a crisp blade with a soft trailing edge' },
  { id: 'arc', name: 'Strong arc', degrees: 90, hint: 'a painted arc you can read in the frame' },
  { id: 'half', name: 'Half disc', degrees: 180, hint: 'half the disc swept, gaps still visible' },
  { id: 'full', name: 'Full disc', degrees: 0, hint: 'each blade reaches the next blade’s gap' },
] as const;

export type BlurMode = (typeof BLUR_PRESETS)[number]['id'] | 'custom';

export interface NdFilter {
  label: string;
  stops: number;
}

export const ND_FILTERS: NdFilter[] = [
  { label: 'ND2', stops: 1 },
  { label: 'ND4', stops: 2 },
  { label: 'ND8', stops: 3 },
  { label: 'ND16', stops: 4 },
  { label: 'ND32', stops: 5 },
  { label: 'ND64', stops: 6 },
  { label: 'ND128', stops: 7 },
  { label: 'ND256', stops: 8 },
  { label: 'ND512', stops: 9 },
  { label: 'ND1024', stops: 10 },
];

export const LIGHT_LEVELS = [
  { id: 'sunny', name: 'Sunny', ev: 15, note: 'Sunny 16: hard shadows, bright airshow sky' },
  { id: 'hazy', name: 'Hazy sun', ev: 14, note: 'Thin cloud, softer shadows' },
  { id: 'overcast', name: 'Overcast', ev: 13, note: 'Grey sky, no distinct shadows' },
  { id: 'sunset', name: 'Sunset', ev: 12, note: 'Low warm light, long shadows' },
] as const;

export function propRpm(engineRpm: number, gearRatio: number): number {
  return Math.max(0, engineRpm) * Math.max(0, gearRatio);
}

/** Angle turned during an exposure, in degrees. */
export function blurAngle(rpm: number, seconds: number): number {
  return 6 * Math.max(0, rpm) * Math.max(0, seconds);
}

/** Exposure that gives a wanted sweep angle. */
export function shutterForAngle(rpm: number, degrees: number): number {
  if (rpm <= 0 || degrees <= 0) return Number.POSITIVE_INFINITY;
  return degrees / (6 * rpm);
}

/** The gap each blade has to cross for a continuous disc. */
export function fullDiscAngle(blades: number): number {
  return 360 / Math.max(1, Math.round(blades));
}

export function fullDiscShutter(rpm: number, blades: number): number {
  return shutterForAngle(rpm, fullDiscAngle(blades));
}

/** Nearest A7R V setting, measured in log time (how photographers think about stops).
 *  A tie goes to the faster shutter so a test never accidentally over-blurs. */
export function nearestShutter(seconds: number, list: ShutterStop[] = A7R_V_SHUTTERS): ShutterStop {
  if (!Number.isFinite(seconds) || seconds <= 0) return list[list.length - 1];
  let best = list[0];
  let bestD = Number.POSITIVE_INFINITY;
  for (const s of list) {
    const d = Math.abs(Math.log(s.seconds / seconds));
    if (d < bestD - 1e-12) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

/** The exact time in a human form: 1/95.4 s, 1/100 s, 2.5 s. */
export function formatShutter(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  if (seconds >= 1) {
    const rounded = Math.round(seconds * 10) / 10;
    return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)} s`;
  }
  const inv = 1 / seconds;
  if (Math.abs(inv - Math.round(inv)) < 0.035) return `1/${Math.round(inv)} s`;
  if (inv >= 100) return `1/${inv.toFixed(0)} s`;
  return `1/${inv.toFixed(1)} s`;
}

export function formatSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  if (seconds >= 1) return `${seconds.toFixed(2)} s`;
  if (seconds >= 0.01) return `${(seconds * 1000).toFixed(2)} ms`;
  return `${(seconds * 1000).toFixed(3)} ms`;
}

export function formatDegrees(deg: number): string {
  if (!Number.isFinite(deg)) return '—';
  if (Math.abs(deg - Math.round(deg)) < 0.05) return `${Math.round(deg)}°`;
  if (deg >= 100) return `${Math.round(deg)}°`;
  if (deg >= 10) return `${deg.toFixed(1)}°`;
  return `${deg.toFixed(2)}°`;
}

export type LookTone = 'sharp' | 'hint' | 'arc' | 'near' | 'disc';

export interface Look {
  name: string;
  note: string;
  tone: LookTone;
}

/** A blade-count-aware description of what the exposure will look like. */
export function lookForAngle(degrees: number, blades: number): Look {
  const gap = fullDiscAngle(blades);
  const frac = degrees / gap;
  if (frac < 0.04) {
    return { name: 'Sharp', note: 'blades read as separate, almost still', tone: 'sharp' };
  }
  if (frac < 0.5) {
    return { name: 'Hint of blur', note: 'a crisp blade with a soft trailing edge', tone: 'hint' };
  }
  if (frac < 0.9) {
    return { name: 'Strong arc', note: 'a clear painted arc behind each blade', tone: 'arc' };
  }
  if (frac < 1) {
    return { name: 'Near full disc', note: 'the gaps are closing; one more click finishes it', tone: 'near' };
  }
  return { name: 'Full disc', note: 'the blades merge into a continuous disc', tone: 'disc' };
}

export type PanLevel = 'easy' | 'tricky' | 'expert';

export interface TableRow {
  shutter: ShutterStop;
  angle: number;
  look: Look;
}

/** Every 1/3-stop setting from 1/1000 to 1/30, with its real blur angle and look. */
export function tableFor(rpm: number, blades: number): TableRow[] {
  return TABLE_SHUTTERS.map((shutter) => {
    const angle = blurAngle(rpm, shutter.seconds);
    return { shutter, angle, look: lookForAngle(angle, blades) };
  });
}

export interface PanResult {
  level: PanLevel;
  label: string;
  load: number;
  note: string;
}

/** A simple, honest rule of thumb: pan load = focal length × shutter time.
 *  Thresholds are tuned for airshow passes and are explained in How it works. */
export function panDifficulty(focalMm: number, seconds: number): PanResult {
  const load = Math.max(0, focalMm) * Math.max(0, seconds);
  if (load < 1.5) {
    return {
      level: 'easy',
      label: 'Easy',
      load,
      note: 'A comfortable pan. Keep the aircraft in the zone and let the burst run.',
    };
  }
  if (load < 4) {
    return {
      level: 'tricky',
      label: 'Tricky',
      load,
      note: 'You will need a smooth, constant follow-through. Start the pan before the shutter.',
    };
  }
  return {
    level: 'expert',
    label: 'Expert',
    load,
    note: 'A slow shutter at this focal length. Brace, pre-focus the flight line and accept a lower hit rate.',
  };
}

export function evAt(aperture: number, seconds: number): number {
  if (aperture <= 0 || seconds <= 0) return Number.NaN;
  return Math.log2((aperture * aperture) / seconds);
}

/** Stops of ND needed to take the metered light down to the target shutter. */
export function ndStopsFor(ambientEv: number, aperture: number, targetSeconds: number): number {
  return ambientEv - evAt(aperture, targetSeconds);
}

export interface NdResult {
  stops: number;
  needed: boolean;
  lower: NdFilter | null;
  upper: NdFilter | null;
  nearest: NdFilter | null;
  lowerShutter: number | null;
  upperShutter: number | null;
  exactShutter: number | null;
  message: string;
}

export function ndResult(ambientEv: number, aperture: number, targetSeconds: number): NdResult {
  const stops = ndStopsFor(ambientEv, aperture, targetSeconds);
  const target = Math.max(0, targetSeconds);
  const lower = [...ND_FILTERS].reverse().find((f) => f.stops <= stops + 1e-9) || null;
  const upper = ND_FILTERS.find((f) => f.stops >= stops - 1e-9) || null;
  const nearest = [...ND_FILTERS].sort((a, b) => Math.abs(a.stops - stops) - Math.abs(b.stops - stops))[0] || null;
  // The unfiltered shutter at this aperture is target ÷ 2^stops. Fitting a filter of
  // k stops makes the shutter target × 2^(k − stops): weaker ND lands faster than target.
  const at = (filter: NdFilter | null) =>
    filter && Number.isFinite(target) && Number.isFinite(stops) ? target * 2 ** (filter.stops - stops) : null;
  if (!Number.isFinite(stops)) {
    return { stops: NaN, needed: false, lower, upper, nearest, lowerShutter: null, upperShutter: null, exactShutter: null, message: 'Set a shutter speed first.' };
  }
  if (stops < 0.05) {
    return {
      stops,
      needed: false,
      lower,
      upper,
      nearest,
      lowerShutter: at(lower),
      upperShutter: at(upper),
      exactShutter: target,
      message:
        stops < -0.05
          ? 'No ND: this shutter is already slower than the light allows. Open the aperture or raise ISO.'
          : 'No ND needed: the light already lands on this shutter.',
    };
  }
  let message = `${stops.toFixed(2)} stops of ND.`;
  if (stops < 1) {
    message += ' That is less than the smallest standard filter (ND2 = 1 stop): an ND2 lands about a third of a stop slower than target, or shoot the next faster setting.';
  } else if (stops > 10) {
    message += ' That is beyond ND1024; stack filters, stop the lens down, or use a slower shutter.';
  } else {
    message += ` ${lower ? `${lower.label} (${lower.stops} stops)` : 'No single filter'} keeps the shutter at or faster than target${upper ? `; ${upper.label} (${upper.stops} stops) is the next standard step slower.` : '.'}`;
  }
  return {
    stops,
    needed: true,
    lower,
    upper,
    nearest,
    lowerShutter: at(lower),
    upperShutter: at(upper),
    exactShutter: target * 2 ** stops,
    message,
  };
}

export function ndVerdict(stops: number): string {
  if (!Number.isFinite(stops)) return '—';
  if (stops < -0.05) return 'Too dark';
  if (stops < 0.05) return 'No ND';
  if (stops <= 10) return `${stops.toFixed(1)} stops`;
  return 'Beyond ND1024';
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
