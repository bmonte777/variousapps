// Recomp Hub: the roster comes from the Shifts module in memory (src/lib/clock.svelte.ts) instead
// of shiftclock-roster.json in ShiftClock's Gist. Same Roster shape, parsed by Kettle's own code.
// The Shifts module still writes shiftclock-roster.json for the standalone Kettle.

import { clock } from '../../../lib/clock.svelte';
import { L } from '../../../lib/tr.svelte';
import type { Roster } from './roster';

export const ROSTER_FILE = 'shiftclock-roster.json';

export const shift = {
  get roster(): Roster | null {
    return clock.roster;
  },
  get status(): 'off' | 'ok' {
    return clock.hasRoster ? 'ok' : 'off';
  },
  get message(): string {
    return clock.roster ? L('{0} days from Shifts', clock.roster.days.size) : L('Add your roster in Shifts to plan around your shifts.');
  },
  fetchedAt: 0,
};

/** Kept for the standalone code paths: the roster is always current, nothing to fetch. */
export async function loadCachedRoster() {}
export async function refreshRoster() {}
