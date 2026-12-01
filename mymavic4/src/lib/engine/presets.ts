/**
 * Subject types: one click sets sensible capture options for the kind of thing being flown.
 * The planner still sizes everything from the real outline and heights (LiDAR when available).
 */
import type { CineRecipe, DetailLevel, PlanOptions } from './types';
import type { CameraMode } from './camera';

export interface SubjectPreset {
  id: string;
  label: string;
  /** What it is for, one line. */
  hint: string;
  /** Planning mode it belongs to. */
  kind: 'subject' | 'area' | 'corridor';
  options: Partial<Pick<PlanOptions, 'detail' | 'splat' | 'courtyardRing' | 'teleDetail' | 'mergeSplat' | 'facadeStandoff'>> & { cameraMode?: CameraMode; cinematic?: Partial<Record<CineRecipe, boolean>> };
  /** Façade scan on the longest sides (count). */
  facades?: number;
  area?: { pattern: 'grid' | 'crosshatch' | 'oblique4' | 'oblique5' | 'spiral' | 'spiral3d'; agl: number };
  corridor?: { width: number; agl: number; oblique: boolean };
}

const d = (detail: DetailLevel) => detail;

export const SUBJECT_PRESETS: SubjectPreset[] = [
  { id: 'castle', label: 'Castle / fort', hint: 'Walls, towers and a courtyard: full rings, courtyard ring, 70 mm detail on the battlements.', kind: 'subject',
    options: { detail: d('maximum'), splat: true, courtyardRing: true, teleDetail: true, mergeSplat: true, cinematic: { orbit: true, reveal: true, topDown: true, arc: true } } },
  { id: 'church', label: 'Church / chapel', hint: 'Tall front and bell tower: rings plus a façade scan of the main front, 70 mm on the tower.', kind: 'subject', facades: 1,
    options: { detail: d('high'), splat: true, courtyardRing: false, teleDetail: true, mergeSplat: true, cinematic: { orbit: true, reveal: true, crane: true } } },
  { id: 'tower', label: 'Tower / lighthouse', hint: 'Tall and slim: more rings stacked up the height, tight cap, 70 mm detail at the top.', kind: 'subject',
    options: { detail: d('maximum'), splat: true, courtyardRing: false, teleDetail: true, mergeSplat: true, cinematic: { orbit: true, crane: true, pullOut: true } } },
  { id: 'statue', label: 'Statue / monument', hint: 'Small and detailed: close rings, top cap, 25 MP is plenty; push-in shot.', kind: 'subject',
    options: { detail: d('high'), splat: true, courtyardRing: false, teleDetail: false, mergeSplat: true, cameraMode: 'wide25', cinematic: { orbit: true, pushIn: true } } },
  { id: 'house', label: 'House / villa', hint: 'Quick rings and cap, façade scan of the front, one orbit for video.', kind: 'subject', facades: 1,
    options: { detail: d('standard'), splat: true, courtyardRing: false, teleDetail: false, mergeSplat: true, cinematic: { orbit: true, reveal: true } } },
  { id: 'ruins', label: 'Ruins / archaeological site', hint: 'Low walls over a wide area: high-detail rings plus a straight-down cap for the plan view.', kind: 'subject',
    options: { detail: d('high'), splat: true, courtyardRing: true, teleDetail: false, mergeSplat: true, cameraMode: 'wide100', cinematic: { topDown: true, orbit: true } } },
  { id: 'tree', label: 'Tree', hint: 'Soft edges: more rings, wider clearance, no tele.', kind: 'subject',
    options: { detail: d('maximum'), splat: true, courtyardRing: false, teleDetail: false, mergeSplat: true, cinematic: { orbit: true, crane: true } } },
  { id: 'facade', label: 'Façade / street front', hint: 'One long front: façade scan of the longest side plus light rings for context.', kind: 'subject', facades: 1,
    options: { detail: d('quick'), splat: true, courtyardRing: false, teleDetail: true, mergeSplat: true, facadeStandoff: 0, cinematic: { truck: true } } },
  { id: 'bridge', label: 'Bridge / viaduct', hint: 'Corridor along the deck, angled from both sides.', kind: 'corridor',
    options: { cameraMode: 'wide100' }, corridor: { width: 30, agl: 50, oblique: true } },
  { id: 'wall', label: 'City wall / aqueduct', hint: 'Corridor along the line, angled from both sides, lower and closer.', kind: 'corridor',
    options: {}, corridor: { width: 15, agl: 35, oblique: true } },
  { id: 'village', label: 'Village / site map', hint: 'Area with 4-direction obliques plus straight down — best for a 3D model and an orthophoto.', kind: 'area',
    options: { cameraMode: 'wide100' }, area: { pattern: 'oblique5', agl: 70 } },
  { id: 'quarry', label: 'Quarry / round site', hint: 'Spiral 3D: straight-down spiral plus four angled spirals.', kind: 'area',
    options: {}, area: { pattern: 'spiral3d', agl: 60 } },
];
