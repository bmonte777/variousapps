// What each module is, where it comes from, when it arrives and how it syncs (plan doc, section 4).

import type { GistKind } from './gistcheck';
import type { ModuleId } from './themes';

export interface ModuleInfo {
  id: Exclude<ModuleId, 'today'>;
  source: string | null; // null = new in Recomp Hub
  phase: string; // "1", "4–6"
  multi: boolean; // several phases
  sync: GistKind | null; // null = stays on the device
}

export const MODULE_INFO: ModuleInfo[] = [
  { id: 'shifts', source: 'ShiftClock · variousapps/shiftclock', phase: '1', multi: false, sync: 'shiftclock' },
  { id: 'workouts', source: 'Kettle · variousapps/kettle', phase: '1', multi: false, sync: 'kettle' },
  { id: 'recomp', source: 'Recomp · LucidField (field-suite-android)', phase: '2', multi: false, sync: 'lucidfield' },
  { id: 'meals', source: null, phase: '4–6', multi: true, sync: null },
  { id: 'tea', source: 'Steep · variousapps/tea', phase: '3', multi: false, sync: null },
];

export function moduleInfo(id: string): ModuleInfo | undefined {
  return MODULE_INFO.find((m) => m.id === id);
}
