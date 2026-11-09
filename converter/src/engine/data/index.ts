import type { CategoryDef } from '../types';
import { everyday } from './everyday';
import { physics } from './physics';

/** Display order of the groups in the app. */
export const GROUP_ORDER = ['Everyday', 'Physics and engineering', 'Digital'];

export const CATEGORY_DEFS: CategoryDef[] = [...everyday, ...physics];
