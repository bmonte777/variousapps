// Every curated TheMealDB recipe (English + Portuguese text). Add a batch file and list it here.
import type { Curated } from './types.ts';
import { FISH } from './fish.ts';
import { POULTRY } from './poultry.ts';
import { VEG } from './eggs-pulses.ts';
import { FISH2 } from './fish-2.ts';
import { POULTRY2 } from './poultry-2.ts';
import { MINCE } from './mince.ts';
import { VEG2 } from './eggs-pulses-2.ts';

export const CURATED: Curated[] = [...FISH, ...POULTRY, ...VEG, ...FISH2, ...POULTRY2, ...MINCE, ...VEG2];
