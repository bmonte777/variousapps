/** Per-session (not synced) working state: fetched map data, last plan, map mode. */
import type { Obstacle, OsmFeature, Plan, LatLon, DaySummary, HourRow, Mission } from './engine';

export type MapMode = 'browse' | 'subject' | 'draw' | 'shape' | 'takeoff' | 'courtyard' | 'obstacle' | 'aim';

export const session = $state<{
  features: OsmFeature[] | null;
  obstacles: Obstacle[] | null;
  plan: Plan | null;
  planFor: string | null;
  mode: MapMode;
  draft: LatLon[];
  busy: string;
  error: string;
  info: string;
  visible: Record<string, boolean>;
  forecast: DaySummary[] | null;
  hours: HourRow[] | null;
  /** Resume and re-fly files made after planning (also offered on the Controller page). */
  extra: Mission[];
  /** Bumped to make the map fly to the current place again. */
  flyNonce: number;
  /** Last splat coverage check. */
  coverage: import('./planner').CoverageState | null;
  showCoverage: boolean;
}>({ features: null, obstacles: null, plan: null, planFor: null, mode: 'browse', draft: [], busy: '', error: '', info: '', visible: {}, forecast: null, hours: null, extra: [], flyNonce: 0, coverage: null, showCoverage: true });

export async function busy<T>(label: string, fn: () => Promise<T>): Promise<T | undefined> {
  session.busy = label;
  session.error = '';
  try {
    return await fn();
  } catch (e) {
    session.error = (e as Error).message ?? String(e);
    return undefined;
  } finally {
    session.busy = '';
  }
}
