/** Stand-in for the app's src/lib/session.svelte.ts: working state, and progress messages for Claude. */
import type { Obstacle, OsmFeature, Plan, LatLon, DaySummary, HourRow, Mission } from '../../../src/lib/engine';

export type MapMode = 'browse' | 'subject' | 'draw' | 'shape' | 'takeoff' | 'courtyard' | 'obstacle' | 'aim';

let onBusy: ((msg: string) => void) | null = null;
/** Messages the planner shows while it works (LiDAR downloads…) go to this listener. */
export function setBusyListener(fn: ((msg: string) => void) | null) { onBusy = fn; }

let busyText = '';
export const session = {
  features: null as OsmFeature[] | null,
  obstacles: null as Obstacle[] | null,
  plan: null as Plan | null,
  planFor: null as string | null,
  mode: 'browse' as MapMode,
  draft: [] as LatLon[],
  get busy() { return busyText; },
  set busy(v: string) { busyText = v; if (v) onBusy?.(v); },
  error: '',
  info: '',
  visible: {} as Record<string, boolean>,
  forecast: null as DaySummary[] | null,
  hours: null as HourRow[] | null,
  extra: [] as Mission[],
  flyNonce: 0,
  coverage: null as unknown,
  showCoverage: true,
};

export async function busy<T>(label: string, fn: () => Promise<T>): Promise<T | undefined> {
  session.busy = label;
  try { return await fn(); } finally { session.busy = ''; }
}
