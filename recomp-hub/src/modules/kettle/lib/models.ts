// Kettle's data model. Everything here is plain JSON so it can be stored in IndexedDB and
// synced through the secret Gist as one file per kind.

export type Pattern = 'push' | 'pull' | 'hinge' | 'squat' | 'lunge' | 'carry' | 'core' | 'conditioning';
export const PATTERNS: Pattern[] = ['squat', 'hinge', 'push', 'pull', 'lunge', 'carry', 'core', 'conditioning'];

export type EquipKind = 'kettlebell' | 'dumbbell' | 'band' | 'trx' | 'rope' | 'bodyweight';
export const EQUIP_KINDS: EquipKind[] = ['kettlebell', 'dumbbell', 'band', 'trx', 'rope', 'bodyweight'];
export const EQUIP_LABEL: Record<EquipKind, string> = {
  kettlebell: 'Kettlebell',
  dumbbell: 'Dumbbells',
  band: 'Bands',
  trx: 'TRX',
  rope: 'Jump rope',
  bodyweight: 'Bodyweight',
};

export type Goal = 'strength' | 'circuit' | 'intervals' | 'mobility';
export const GOALS: Goal[] = ['strength', 'circuit', 'intervals', 'mobility'];
export const GOAL_LABEL: Record<Goal, string> = {
  strength: 'Strength',
  circuit: 'Fat-loss circuit',
  intervals: 'Intervals',
  mobility: 'Mobility / recovery',
};

export type Place = 'home' | 'outdoors';
export type Energy = 'low' | 'normal' | 'high';
export type Feel = 'easy' | 'right' | 'hard';
export const FEEL_LABEL: Record<Feel, string> = { easy: 'Too easy', right: 'Just right', hard: 'Too hard' };

/** What a set is measured with. */
export type LoadKind = 'weight' | 'band' | 'rope' | 'none';
export type Mode = 'reps' | 'time';
export type Role = 'main' | 'warmup' | 'cooldown';

// ---------------------------------------------------------------- figures
/** Joint angles of a stick figure, in degrees. Limb angles are measured from straight down,
 *  positive towards the direction the figure faces (+x). The torso is measured from straight up. */
export interface Pose {
  torso: number;
  head?: number; // extra tilt of the head relative to the torso
  thighL: number;
  shinL: number;
  thighR?: number;
  shinR?: number;
  armL: number;
  foreL: number;
  armR?: number;
  foreR?: number;
  /** Fixed hip position instead of standing on the ground (rarely needed). */
  lift?: number; // raise the whole figure off the ground (jumps), in units
}

export type Prop =
  | { type: 'kb'; at: 'both' | 'L' | 'R'; size?: number } // kettlebell held in the hand(s)
  | { type: 'kbFloor'; dx: number } // kettlebell resting on the floor, dx from the hips
  | { type: 'db'; at: 'both' | 'L' | 'R' } // dumbbell(s)
  | { type: 'band'; from: JointRef; to: JointRef | BandAnchor }
  | { type: 'trx'; hands: 'both' | 'L' | 'feet'; anchor: 'front' | 'back' }
  | { type: 'rope'; phases: ('under' | 'over' | 'side')[] }; // one phase per frame (cycled)

export type BandAnchor = 'anchorLow' | 'anchorMid' | 'anchorHigh' | 'anchorBackMid' | 'anchorBackHigh';

export type JointRef = 'handL' | 'handR' | 'hands' | 'footL' | 'footR' | 'feet' | 'kneeL' | 'kneeR' | 'neck' | 'hip';

export interface Figure {
  frames: Pose[];
  props?: Prop[];
  front?: boolean; // seen from the front (jumping jacks, lateral raises)
  ms?: number; // loop length
}

// ---------------------------------------------------------------- library
export interface Exercise {
  id: string;
  name: string;
  equipment: EquipKind; // what it needs (bodyweight = nothing)
  pattern: Pattern;
  muscles: string[];
  mode: Mode;
  load: LoadKind;
  reps?: [number, number]; // rep range for double progression
  secs?: number; // default work time for timed exercises
  roles: Role[]; // where the generator may use it
  impact?: boolean; // jumping / high impact (left out on low energy)
  intensity: 1 | 2 | 3; // how taxing it is
  level: number; // 0–1: where in the owned weights or bands it starts
  unilateral?: boolean; // one side at a time (sets cover both sides)
  needsAnchor?: boolean; // TRX anchor or band anchor point
  cues: string[];
  mistakes: string[];
  easier?: string; // id or plain text
  harder?: string;
  figure: Figure;
  custom?: boolean;
  notes?: string;
}

// ---------------------------------------------------------------- stored items
export type Kind = 'equipment' | 'exercise' | 'template' | 'programme' | 'session' | 'body' | 'plan' | 'walk';

interface Base {
  id: string;
  kind: Kind;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

export interface Band {
  id: string;
  colour: string; // name, e.g. "Red"
  hex: string;
  kg: number; // approximate resistance at full stretch
  type: 'loop' | 'tube' | 'mini';
  carry: boolean;
}
export interface Rope {
  id: string;
  label: string;
  kg: number;
  carry: boolean;
}
export interface Anchor {
  id: string;
  name: string;
  place: 'home' | 'outdoors' | 'both';
}

export interface EquipmentSet extends Base {
  kind: 'equipment';
  bands: Band[];
  dumbbells: { mode: 'none' | 'fixed' | 'adjustable'; fixed: number[]; min: number; max: number; step: number; carry: boolean };
  kettlebells: number[];
  kbCarry: boolean;
  trx: { owned: boolean; anchors: Anchor[]; carry: boolean };
  ropes: Rope[];
  setupDone: boolean;
}

export interface CustomExercise extends Base, Omit<Exercise, 'id'> {
  kind: 'exercise';
}

/** A load prescription or a logged load. */
export interface Load {
  kg?: number;
  bandId?: string;
  ropeId?: string;
}

export interface PlanItem {
  exId: string;
  sets: number;
  reps?: number;
  secs?: number;
  restSec: number; // after each set (straight sets) or after the exercise (circuits)
  load?: Load;
  note?: string;
}

export type BlockKind = 'warmup' | 'straight' | 'circuit' | 'interval' | 'cooldown';
export interface Block {
  kind: BlockKind;
  name: string;
  rounds: number; // circuits and intervals repeat the list; straight sets use 1
  roundRestSec: number;
  items: PlanItem[];
}

export interface SessionPlan {
  goal: Goal;
  minutes: number;
  place: Place;
  energy: Energy;
  title: string;
  blocks: Block[];
  why?: string[]; // short notes on choices (shift, energy)
}

export interface Template extends Base {
  kind: 'template';
  name: string;
  plan: SessionPlan;
}

export interface ProgrammeDay {
  name: string; // "Day A"
  plan: SessionPlan; // base week-1 prescription
}

export interface Programme extends Base {
  kind: 'programme';
  name: string;
  goal: Goal;
  daysPerWeek: number;
  weeks: number;
  minutes: number;
  place: Place;
  startDate: string; // yyyy-mm-dd (a Monday)
  days: ProgrammeDay[];
  active: boolean;
  deloadEvery: number; // 4 = every 4th week is lighter (0 = never)
}

export interface SetLog {
  reps?: number;
  secs?: number;
  load?: Load;
  at: number;
}

export interface EntryLog {
  exId: string;
  name: string;
  pattern: Pattern;
  sets: SetLog[];
  target?: { reps?: number; secs?: number; sets: number; load?: Load };
  feel?: Feel;
  skipped?: boolean;
  swappedFrom?: string;
}

export interface SessionLog extends Base {
  kind: 'session';
  startedAt: number;
  endedAt: number;
  title: string;
  goal: Goal;
  place: Place;
  energy: Energy;
  plannedMinutes: number;
  entries: EntryLog[];
  templateId?: string;
  programmeId?: string;
  programmeWeek?: number;
  programmeDay?: number;
  planId?: string;
  notes?: string;
}

export interface BodyEntry extends Base {
  kind: 'body';
  date: string; // yyyy-mm-dd
  weightKg?: number;
  waistCm?: number;
}

export interface PlanEntry extends Base {
  kind: 'plan';
  date: string; // yyyy-mm-dd
  time: string; // HH:MM
  what: 'session' | 'walk';
  goal?: Goal;
  minutes: number;
  place?: Place;
  energy?: Energy;
  templateId?: string;
  programmeId?: string;
  note?: string;
  remind: boolean;
  doneId?: string; // session or walk that fulfilled it
  auto?: boolean; // laid out by "Plan this week" (replaced when the week is planned again)
  skipped?: boolean;
}

export interface WalkLog extends Base {
  kind: 'walk';
  date: string;
  minutes: number;
}

export type AnyItem = EquipmentSet | CustomExercise | Template | Programme | SessionLog | BodyEntry | PlanEntry | WalkLog;

export const SYNC_FILES: Record<Kind, string> = {
  equipment: 'equipment.json',
  exercise: 'exercises.json',
  template: 'templates.json',
  programme: 'programmes.json',
  session: 'sessions.json',
  body: 'body.json',
  plan: 'plans.json',
  walk: 'walks.json',
};

export function uid(prefix = ''): string {
  const r = Math.random().toString(36).slice(2, 8);
  return prefix + Date.now().toString(36) + r;
}

export function emptyEquipment(): EquipmentSet {
  return {
    id: 'equipment',
    kind: 'equipment',
    createdAt: 0,
    updatedAt: 0,
    bands: [],
    dumbbells: { mode: 'none', fixed: [], min: 2.5, max: 24, step: 2.5, carry: false },
    kettlebells: [],
    kbCarry: false,
    trx: { owned: false, anchors: [], carry: true },
    ropes: [],
    setupDone: false,
  };
}
