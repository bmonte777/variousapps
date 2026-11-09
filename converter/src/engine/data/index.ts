import type { CategoryDef } from '../types';
import { everyday } from './everyday';
import { physics } from './physics';
import { physics2 } from './physics2';
import { electrical } from './electrical';
import { light } from './light';
import { chemistry } from './chemistry';
import { digital2 } from './digital2';
import { regional } from './regional';

/** Display order of the groups in the app. */
export const GROUP_ORDER = [
  'Everyday', 'Physics and engineering', 'Electricity and magnetism', 'Light, sound and radiation',
  'Chemistry', 'Digital', 'Regional and historical',
];

export const CATEGORY_DEFS: CategoryDef[] = [
  ...everyday, ...physics, ...physics2, ...electrical, ...light, ...chemistry, ...digital2, ...regional,
];
