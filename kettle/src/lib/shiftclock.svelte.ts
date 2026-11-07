// Reads shiftclock-roster.json from ShiftClock's secret Gist (the Gist ID is set in Settings).
// The last good copy is kept on the device so planning works offline.

import { getMeta, setMeta } from './db';
import { GitHubError, readGistById } from './github';
import { parseRoster, type Roster } from './roster';
import { settings } from './settings.svelte';

export const ROSTER_FILE = 'shiftclock-roster.json';

export const shift = $state({
  roster: null as Roster | null,
  status: 'off' as 'off' | 'loading' | 'ok' | 'error',
  message: '',
  fetchedAt: 0,
});

export async function loadCachedRoster() {
  const raw = await getMeta<string>('roster');
  if (raw) {
    try {
      shift.roster = parseRoster(raw);
      shift.fetchedAt = (await getMeta<number>('rosterAt')) || 0;
      shift.status = 'ok';
      shift.message = `${shift.roster.days.size} days from ShiftClock`;
    } catch {
      /* ignore a bad cache */
    }
  }
}

export async function refreshRoster(): Promise<void> {
  const id = settings.shiftclockGistId.trim();
  if (!id) {
    shift.status = 'off';
    shift.message = 'Add ShiftClock’s Gist ID in Settings to plan around your shifts.';
    shift.roster = null;
    return;
  }
  if (!/^[0-9a-f]{20,40}$/i.test(id)) {
    shift.status = 'error';
    shift.message = 'The ShiftClock Gist ID is the long code at the end of its Gist link.';
    return;
  }
  shift.status = 'loading';
  shift.message = 'Reading the roster…';
  try {
    const files = await readGistById(id);
    const f = files[ROSTER_FILE];
    if (!f?.content) throw new Error(`No ${ROSTER_FILE} in that Gist yet — open ShiftClock and let it sync once.`);
    const r = parseRoster(f.content);
    shift.roster = r;
    shift.fetchedAt = Date.now();
    shift.status = 'ok';
    shift.message = `${r.days.size} days from ShiftClock`;
    await setMeta('roster', f.content);
    await setMeta('rosterAt', shift.fetchedAt);
  } catch (e) {
    shift.status = shift.roster ? 'ok' : 'error';
    shift.message = e instanceof GitHubError && e.status === 404 ? 'ShiftClock Gist not found — check the ID.' : (e as Error).message;
  }
}
