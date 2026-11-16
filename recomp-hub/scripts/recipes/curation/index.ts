// Every curated TheMealDB recipe (English + Portuguese text). Add a batch file and list it here.
import type { Curated } from './types.ts';
import { FISH } from './fish.ts';
import { POULTRY } from './poultry.ts';
import { VEG } from './eggs-pulses.ts';

export const CURATED: Curated[] = [...FISH, ...POULTRY, ...VEG];
