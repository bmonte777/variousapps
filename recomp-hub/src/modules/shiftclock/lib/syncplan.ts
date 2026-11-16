// ShiftClock's sync decisions as pure functions (no Svelte, no network), so the hub's sync and the
// tests run exactly the same code. The logic is the standalone ShiftClock's (shiftclock/src/lib/
// sync.svelte.ts + data.svelte.ts › applyRemote), unchanged:
//   pull: per record, the newer one wins (missing records are added); newer synced settings win
//   push: when anything here is newer or missing there, write shiftclock-sync.json (everything),
//         shiftclock-roster.json (the public roster for Kettle) and shiftclock.json (who wrote)
// Recomp Hub adds two safety rules: a sync file that exists but cannot be read stops the sync
// (it is never overwritten), and a device with nothing of its own yet only pulls.

import type { EngineInput } from './engine.ts';
import { DEFAULT_TYPES, type PlanSettings, type RosterDay, type ShiftType } from './models.ts';
import { buildRosterFile } from './rosterfile.ts';

export const SYNC_FILE = 'shiftclock-sync.json';
export const ROSTER_FILE = 'shiftclock-roster.json';
export const NOTE_FILE = 'shiftclock.json';

/** The synced settings, as stored (the shape of settings.svelte.ts › SyncedSettings). */
export interface SyncedLike {
  plan: PlanSettings;
  alerts: Record<string, { mode: string; lead: number }>;
  mapping: unknown;
  updatedAt: number;
}

export interface SyncDoc {
  v: 1;
  days: RosterDay[];
  types: ShiftType[];
  settings: SyncedLike;
}

export interface LocalState {
  days: Record<string, RosterDay>;
  types: ShiftType[];
  settings: SyncedLike;
  /** the roster changed here since the last push */
  dirty: boolean;
}

export interface SyncPlan {
  days: Record<string, RosterDay>;
  types: ShiftType[];
  /** records taken from the Gist */
  changed: boolean;
  /** newer settings from the Gist, to replace the local ones (already normalised by the caller) */
  remoteSettings: SyncedLike | null;
  /** files to write, or null for nothing */
  writes: Record<string, string> | null;
}

export class UnreadableFile extends Error {}

export function parseSyncDoc(text: string | undefined | null): SyncDoc | null {
  if (!text) return null;
  try {
    return JSON.parse(text) as SyncDoc;
  } catch {
    throw new UnreadableFile(`${SYNC_FILE} could not be read — it is left as it is`);
  }
}

/** data.svelte.ts › applyRemote: newer records from another device win; returns whether anything changed. */
export function applyRemote(days: Record<string, RosterDay>, types: ShiftType[], rDays: RosterDay[], rTypes: ShiftType[]): boolean {
  let changed = false;
  for (const r of rDays) {
    const l = days[r.date];
    if (!l || r.updatedAt > l.updatedAt) {
      days[r.date] = r;
      changed = true;
    }
  }
  for (const r of rTypes) {
    const i = types.findIndex((x) => x.id === r.id);
    if (i < 0) {
      types.push(r);
      changed = true;
    } else if (r.updatedAt > types[i].updatedAt) {
      types[i] = r;
      changed = true;
    }
  }
  return changed;
}

/** True once a device holds something of its own: a roster day, an edited shift type or edited settings. */
export function hasOwnData(days: Record<string, RosterDay>, types: ShiftType[], settings: SyncedLike): boolean {
  if (Object.keys(days).length) return true;
  if (settings.updatedAt > 0) return true;
  const def = new Map(DEFAULT_TYPES.map((t) => [t.id, JSON.stringify(t)]));
  return types.some((t) => {
    const { updatedAt, ...rest } = t;
    void updatedAt;
    return def.get(t.id) !== JSON.stringify(rest);
  });
}

/**
 * One sync, decided: pull what is newer in the Gist, then the files to write (if any).
 * `normalise` turns the Gist's settings into a full settings object (settings.svelte.ts › normaliseSynced).
 */
export function planSync(
  local: LocalState,
  files: Record<string, { content?: string } | undefined>,
  opts: { normalise: (s: Partial<SyncedLike> | null | undefined) => SyncedLike; device?: string; now?: Date },
): SyncPlan {
  const days: Record<string, RosterDay> = { ...local.days };
  const types: ShiftType[] = local.types.map((t) => ({ ...t }));
  const remote = parseSyncDoc(files[SYNC_FILE]?.content);
  const own = hasOwnData(local.days, local.types, local.settings);

  // pull
  let changed = false;
  let remoteSettings: SyncedLike | null = null;
  let settings = local.settings;
  if (remote) {
    changed = applyRemote(days, types, remote.days || [], remote.types || []);
    const rs = opts.normalise(remote.settings);
    if (rs.updatedAt > settings.updatedAt) {
      remoteSettings = rs;
      settings = rs;
    }
  }

  // push when anything here is newer or missing there
  const rDays = new Map((remote?.days || []).map((d) => [d.date, d.updatedAt]));
  const rTypes = new Map((remote?.types || []).map((t) => [t.id, t.updatedAt]));
  const localDays = Object.values(days);
  const needDays = localDays.some((d) => (rDays.get(d.date) ?? -1) < d.updatedAt) || rDays.size !== localDays.length;
  const needTypes = types.some((t) => (rTypes.get(t.id) ?? -1) < t.updatedAt) || rTypes.size !== types.length;
  const needSettings = !remote || settings.updatedAt > (remote.settings?.updatedAt || 0);
  const needRoster = !files[ROSTER_FILE] || local.dirty;
  let writes: Record<string, string> | null = null;
  // a device with nothing of its own yet never writes: it only takes what is in the Gist
  if ((needDays || needTypes || needSettings || needRoster) && (remote || own)) {
    const doc: SyncDoc = { v: 1, days: localDays, types, settings };
    const input: EngineInput = { days, types: Object.fromEntries(types.map((t) => [t.id, t])), plan: settings.plan };
    const roster = buildRosterFile(input, types);
    writes = {
      [SYNC_FILE]: JSON.stringify(doc),
      [ROSTER_FILE]: JSON.stringify(roster, null, 1),
      [NOTE_FILE]: JSON.stringify({ app: 'ShiftClock', v: 1, updated: (opts.now ?? new Date()).toISOString(), device: opts.device || undefined }, null, 1),
    };
  }
  return { days, types, changed, remoteSettings, writes };
}
