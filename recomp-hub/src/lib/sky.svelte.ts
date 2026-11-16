// Circadian's sky band: the sky at the actual time of day behind each screen's header.
// Phases come from the real sunrise and sunset at the place set in Shifts › Settings (Lisbon by
// default), so dawn, day, dusk and a starry night follow the season too. Day and Night display
// modes get their own version of each sky (soft pastels by day, deep tones by night), with the
// header ink chosen for each so the title stays readable.

import { synced } from '../modules/shiftclock/lib/settings.svelte';
import { sunTimes } from '../modules/shiftclock/lib/sun';
import { nowMs, ymd } from '../modules/shiftclock/lib/time';

export type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night';

const MIN = 60_000;

export interface SkyInfo {
  phase: SkyPhase;
  /** 0–1 across the daylight arc (sunrise → sunset), or across the night (sunset → sunrise) */
  progress: number;
  sunrise: number;
  sunset: number;
}

/** The phase of the sky at `now` for a place. */
export function skyAt(now: number, lat: number, lon: number): SkyInfo {
  const d = ymd(now);
  const s = sunTimes(d, lat, lon);
  const { sunrise, sunset } = s;
  let phase: SkyPhase;
  if (now >= sunrise - 50 * MIN && now < sunrise + 70 * MIN) phase = 'dawn';
  else if (now >= sunset - 70 * MIN && now < sunset + 50 * MIN) phase = 'dusk';
  else if (now >= sunrise && now < sunset) phase = 'day';
  else phase = 'night';
  let progress: number;
  if (now >= sunrise && now <= sunset) progress = (now - sunrise) / Math.max(1, sunset - sunrise);
  else {
    // night: from yesterday's / today's sunset to the next sunrise
    const prevSet = now < sunrise ? sunset - 86_400_000 : sunset;
    const nextRise = now < sunrise ? sunrise : sunrise + 86_400_000;
    progress = (now - prevSet) / Math.max(1, nextRise - prevSet);
  }
  return { phase, progress: Math.min(1, Math.max(0, progress)), sunrise, sunset };
}

interface SkyLook {
  sky: string;
  ink: string;
  muted: string;
  glow: string;
}

const stars = (op: number) =>
  [
    [8, 22, 1], [17, 58, 1.4], [26, 14, 1], [33, 40, 1.2], [41, 72, 1], [49, 26, 1.6], [57, 50, 1], [64, 12, 1.2],
    [71, 64, 1], [78, 30, 1.4], [86, 54, 1], [93, 18, 1.2], [12, 80, 1], [37, 86, 1], [61, 82, 1.2], [89, 78, 1],
  ]
    .map(([x, y, r]) => `radial-gradient(${r}px ${r}px at ${x}% ${y}%, rgba(255,255,255,${op}) 50%, transparent 51%)`)
    .join(', ');

/** Sky gradients per phase and display mode. Day mode: pastel skies with dark ink (the night sky keeps light ink). */
export const SKIES: Record<'day' | 'night', Record<SkyPhase, SkyLook>> = {
  day: {
    dawn: { sky: 'linear-gradient(180deg, #FFCFA8 0%, #F6B6C4 45%, #C6D8F6 100%)', ink: '#18213D', muted: '#3D4766', glow: '#FFE2B8' },
    day: { sky: 'linear-gradient(180deg, #9CC7F2 0%, #BFDAF6 48%, #E2EDFA 100%)', ink: '#18213D', muted: '#34405F', glow: '#FFF6D6' },
    dusk: { sky: 'linear-gradient(180deg, #F7B38C 0%, #E9A0B4 46%, #B5B4E6 100%)', ink: '#18213D', muted: '#3A3F63', glow: '#FFD0A0' },
    night: { sky: `${stars(0.95)}, linear-gradient(180deg, #23195C 0%, #1E2A66 60%, #3A4A86 100%)`, ink: '#F2F4FC', muted: '#CDD3EE', glow: '#E9ECF8' },
  },
  night: {
    dawn: { sky: `${stars(0.35)}, linear-gradient(180deg, #2B2160 0%, #5A3A6E 55%, #6E4A5E 100%)`, ink: '#F2F4FC', muted: '#D6D2EA', glow: '#FFB98A' },
    day: { sky: 'linear-gradient(180deg, #1B3A78 0%, #1A2C5E 60%, #121A44 100%)', ink: '#F2F4FC', muted: '#C9D2EE', glow: '#FFE7A8' },
    dusk: { sky: `${stars(0.4)}, linear-gradient(180deg, #4A2A6A 0%, #6A345C 45%, #23195C 100%)`, ink: '#F2F4FC', muted: '#DCD2EA', glow: '#FF9F6E' },
    night: { sky: `${stars(1)}, linear-gradient(180deg, #23195C 0%, #121A44 60%, #070B1C 100%)`, ink: '#E9ECF8', muted: '#A6AECD', glow: '#E9ECF8' },
  },
};

class Sky {
  now = $state(nowMs());
  info: SkyInfo = $derived(skyAt(this.now, synced.plan.lat, synced.plan.lon));

  constructor() {
    if (typeof window !== 'undefined') setInterval(() => (this.now = nowMs()), 60_000);
  }

  /** Writes the sky into the page (only the Circadian look shows it). */
  apply(night: boolean) {
    if (typeof document === 'undefined') return;
    const r = document.documentElement;
    const look = SKIES[night ? 'night' : 'day'][this.info.phase];
    r.dataset.sky = this.info.phase;
    r.style.setProperty('--sky', look.sky);
    r.style.setProperty('--sky-ink', look.ink);
    r.style.setProperty('--sky-muted', look.muted);
    r.style.setProperty('--sky-glow', look.glow);
    // where the sun (or moon) sits in the band: across the arc, high at midday / midnight
    const p = this.info.progress;
    r.style.setProperty('--sky-x', `${(8 + p * 84).toFixed(1)}%`);
    r.style.setProperty('--sky-y', `${(64 - Math.sin(p * Math.PI) * 46).toFixed(1)}px`);
  }
}

export const sky = new Sky();
