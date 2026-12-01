/** Per-session (not synced) working state: fetched map data, last plan, map mode. */
import type { Obstacle, OsmFeature, Plan, LatLon, DaySummary } from './engine';

export type MapMode = 'browse' | 'subject' | 'draw' | 'takeoff' | 'courtyard' | 'obstacle';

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
}>({ features: null, obstacles: null, plan: null, planFor: null, mode: 'browse', draft: [], busy: '', error: '', info: '', visible: {}, forecast: null });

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
