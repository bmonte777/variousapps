// The built-in exercise library: 95 exercises across kettlebell, dumbbells, bands, TRX,
// jump rope and bodyweight. Every figure is drawn from joint angles (see figures.ts):
// limbs are measured from straight down, positive = towards where the figure faces.

import type { EquipKind, Exercise, Figure, LoadKind, Mode, Pattern, Pose, Prop, Role } from './models.ts';

// ---------------------------------------------------------------- pose helpers
const STAND: Pose = { torso: 0, thighL: 0, shinL: 0, armL: 0, foreL: 0 };
const p = (o: Partial<Pose> = {}): Pose => ({ ...STAND, ...o });

/** Straight body face-down (head to the right), t = torso angle from vertical. */
const plank = (t: number, arm: number, fore: number, o: Partial<Pose> = {}): Pose => p({ torso: t, thighL: -t, shinL: -t, armL: arm, foreL: fore, head: 8, ...o });
/** Lying on the back, head to the left. */
const supine = (o: Partial<Pose> = {}): Pose => p({ torso: -90, thighL: 90, shinL: 90, armL: 90, foreL: 90, ...o });
/** On hands and knees, head to the right. */
const allFours = (o: Partial<Pose> = {}): Pose => p({ torso: 90, head: 5, thighL: 0, shinL: -90, armL: 0, foreL: 0, ...o });

const squatBottom = (o: Partial<Pose> = {}) => p({ torso: 32, thighL: 82, shinL: -24, ...o });
const hingeBottom = (o: Partial<Pose> = {}) => p({ torso: 72, head: -12, thighL: 12, shinL: -8, ...o });
const lungeBottom = (o: Partial<Pose> = {}) => p({ torso: 6, thighL: 84, shinL: 0, thighR: -18, shinR: -96, ...o });
const splitStance = (o: Partial<Pose> = {}) => p({ torso: 2, thighL: 22, shinL: 0, thighR: -20, shinR: -8, ...o });
const goblet = { armL: 18, foreL: 165 };
const rack = { armL: 10, foreL: 168 };
const overhead = { armL: 178, foreL: 180 };
const forward = { armL: 90, foreL: 90 };

const fig = (frames: Pose[], props?: Prop[], extra: Partial<Figure> = {}): Figure => ({ frames, props, ...extra });

// ---------------------------------------------------------------- exercise builder
interface Spec {
  id: string;
  name: string;
  eq: EquipKind;
  pat: Pattern;
  mus: string[];
  mode?: Mode;
  load?: LoadKind;
  reps?: [number, number];
  secs?: number;
  roles?: Role[];
  impact?: boolean;
  int?: 1 | 2 | 3;
  level?: number;
  uni?: boolean;
  anchor?: boolean;
  cues: string[];
  mistakes: string[];
  easier?: string;
  harder?: string;
  figure: Figure;
}

const defaultLoad: Record<EquipKind, LoadKind> = { kettlebell: 'weight', dumbbell: 'weight', band: 'band', rope: 'rope', trx: 'none', bodyweight: 'none' };

function ex(s: Spec): Exercise {
  const mode = s.mode ?? (s.secs ? 'time' : 'reps');
  return {
    id: s.id,
    name: s.name,
    equipment: s.eq,
    pattern: s.pat,
    muscles: s.mus,
    mode,
    load: s.load ?? defaultLoad[s.eq],
    reps: mode === 'reps' ? (s.reps ?? [8, 12]) : undefined,
    secs: mode === 'time' ? (s.secs ?? 30) : undefined,
    roles: s.roles ?? ['main'],
    impact: s.impact,
    intensity: s.int ?? 2,
    level: s.level ?? 0.5,
    unilateral: s.uni,
    needsAnchor: s.anchor,
    cues: s.cues,
    mistakes: s.mistakes,
    easier: s.easier,
    harder: s.harder,
    figure: s.figure,
  };
}

// ================================================================ KETTLEBELL (17)
const kettlebell: Exercise[] = [
  ex({
    id: 'kb-swing', name: 'Two-hand swing', eq: 'kettlebell', pat: 'hinge', mus: ['glutes', 'hamstrings', 'core', 'grip'], reps: [12, 20], int: 3, level: 0.5,
    cues: ['Hinge: hips back, shins nearly vertical', 'Snap the hips — the bell floats to chest height', 'Arms are ropes, not levers', 'Stand tall: glutes and abs tight at the top'],
    mistakes: ['Squatting the swing', 'Lifting the bell with the shoulders', 'Leaning back at the top', 'Rounding the lower back at the bottom'],
    easier: 'kb-deadlift', harder: 'kb-one-arm-swing',
    figure: fig([hingeBottom({ armL: -8, foreL: -8 }), p({ torso: -2, armL: 88, foreL: 88 })], [{ type: 'kb', at: 'both' }]),
  }),
  ex({
    id: 'kb-one-arm-swing', name: 'One-arm swing', eq: 'kettlebell', pat: 'hinge', mus: ['glutes', 'hamstrings', 'obliques', 'grip'], reps: [10, 16], int: 3, level: 0.4, uni: true,
    cues: ['Same hinge as the two-hand swing', 'Square shoulders — resist the twist', 'Free arm follows the bell', 'Switch hands at the top or between sets'],
    mistakes: ['Letting the shoulder get yanked forward', 'Twisting the torso', 'Short, choppy hip snap'],
    easier: 'kb-swing', harder: 'kb-snatch',
    figure: fig([hingeBottom({ armL: -8, foreL: -8, armR: 20, foreR: 20 }), p({ torso: -2, armL: 88, foreL: 88, armR: 20, foreR: 30 })], [{ type: 'kb', at: 'L' }]),
  }),
  ex({
    id: 'kb-deadlift', name: 'Kettlebell deadlift', eq: 'kettlebell', pat: 'hinge', mus: ['glutes', 'hamstrings', 'back'], reps: [8, 15], int: 2, level: 1,
    cues: ['Bell between the feet, under the hips', 'Push hips back, flat back', 'Drive the floor away', 'Lock out with glutes, not by leaning back'],
    mistakes: ['Bell too far in front', 'Rounded back', 'Squatting it up instead of hinging'],
    easier: 'band-deadlift', harder: 'kb-swing',
    figure: fig([hingeBottom({ torso: 66, thighL: 22, shinL: -12, armL: 0, foreL: 0 }), p({ armL: 4, foreL: 4 })], [{ type: 'kb', at: 'both' }]),
  }),
  ex({
    id: 'kb-goblet-squat', name: 'Goblet squat', eq: 'kettlebell', pat: 'squat', mus: ['quads', 'glutes', 'core'], reps: [8, 12], int: 2, level: 0.5,
    cues: ['Hold the bell by the horns at your chest', 'Sit between the heels', 'Elbows inside the knees at the bottom', 'Drive up through the whole foot'],
    mistakes: ['Heels lifting', 'Knees caving in', 'Chest dropping forward'],
    easier: 'bw-squat', harder: 'kb-front-squat',
    figure: fig([p(goblet), squatBottom({ armL: 30, foreL: 160 })], [{ type: 'kb', at: 'both', size: 5 }]),
  }),
  ex({
    id: 'kb-front-squat', name: 'Single-bell front squat', eq: 'kettlebell', pat: 'squat', mus: ['quads', 'glutes', 'core', 'obliques'], reps: [6, 10], int: 2, level: 0.6, uni: true,
    cues: ['Bell in the rack: wrist straight, elbow tucked', 'Brace against the uneven load', 'Sit down, stay tall', 'Swap sides each set'],
    mistakes: ['Leaning towards the bell', 'Bent wrist', 'Half reps'],
    easier: 'kb-goblet-squat', harder: 'db-thruster',
    figure: fig([p({ ...rack, armR: 20, foreR: 20 }), squatBottom({ ...rack, armR: 50, foreR: 60 })], [{ type: 'kb', at: 'L', size: 5 }]),
  }),
  ex({
    id: 'kb-clean', name: 'Kettlebell clean', eq: 'kettlebell', pat: 'hinge', mus: ['glutes', 'hamstrings', 'back', 'grip'], reps: [6, 10], int: 2, level: 0.4, uni: true,
    cues: ['Small swing back between the legs', 'Pull the elbow close, hips drive', 'Hand slides around the bell — no flop', 'Finish in a solid rack'],
    mistakes: ['Bell banging the forearm', 'Curling it up with the arm', 'Elbow flaring out'],
    easier: 'kb-deadlift', harder: 'kb-clean-press',
    figure: fig([hingeBottom({ armL: -10, foreL: -10, armR: 10, foreR: 10 }), p({ ...rack, armR: 10, foreR: 10 })], [{ type: 'kb', at: 'L', size: 5 }]),
  }),
  ex({
    id: 'kb-press', name: 'Kettlebell press', eq: 'kettlebell', pat: 'push', mus: ['shoulders', 'triceps', 'core'], reps: [5, 10], int: 2, level: 0, uni: true,
    cues: ['Start from a tight rack', 'Squeeze glutes and abs before pressing', 'Press up and slightly out, biceps by the ear', 'Lower under control back to the rack'],
    mistakes: ['Leaning back to press', 'Wrist bent back', 'Shrugging the shoulder'],
    easier: 'band-overhead-press', harder: 'kb-clean-press',
    figure: fig([p({ ...rack, armR: 10, foreR: 10 }), p({ ...overhead, armR: 10, foreR: 10 })], [{ type: 'kb', at: 'L', size: 5 }]),
  }),
  ex({
    id: 'kb-clean-press', name: 'Clean and press', eq: 'kettlebell', pat: 'push', mus: ['shoulders', 'glutes', 'hamstrings', 'core'], reps: [5, 8], int: 3, level: 0.2, uni: true,
    cues: ['Clean to the rack', 'Pause — brace', 'Press to lockout', 'Lower to rack, then back down between the legs'],
    mistakes: ['Pressing straight off the clean without a pause', 'Losing the hinge on the way down'],
    easier: 'kb-press', harder: 'kb-snatch',
    figure: fig([hingeBottom({ armL: -10, foreL: -10, armR: 10, foreR: 10 }), p({ ...rack, armR: 10, foreR: 10 }), p({ ...overhead, armR: 10, foreR: 10 })], [{ type: 'kb', at: 'L', size: 5 }]),
  }),
  ex({
    id: 'kb-row', name: 'Bent-over kettlebell row', eq: 'kettlebell', pat: 'pull', mus: ['back', 'lats', 'biceps'], reps: [8, 12], int: 2, level: 0.7, uni: true,
    cues: ['Hinge to about 45°, back flat', 'Pull the bell to your hip pocket', 'Elbow brushes the ribs', 'Lower slowly, feel the stretch'],
    mistakes: ['Jerking with the body', 'Shrugging to the ear', 'Rounding the back'],
    easier: 'band-row', harder: 'db-renegade-row',
    figure: fig([hingeBottom({ torso: 62, armL: 0, foreL: 0 }), hingeBottom({ torso: 62, armL: -55, foreL: 15 })], [{ type: 'kb', at: 'L', size: 5 }]),
  }),
  ex({
    id: 'kb-high-pull', name: 'Kettlebell high pull', eq: 'kettlebell', pat: 'pull', mus: ['upper back', 'shoulders', 'glutes'], reps: [8, 12], int: 3, level: 0.4, uni: true,
    cues: ['Swing the bell back', 'Drive the hips, then pull the elbow high and back', 'Bell stops at chest height', 'Let it swing back down'],
    mistakes: ['Arm pulls before the hips finish', 'Elbow dropping', 'Leaning back'],
    easier: 'kb-swing', harder: 'kb-snatch',
    figure: fig([hingeBottom({ armL: -8, foreL: -8, armR: 10, foreR: 10 }), p({ armL: 95, foreL: -150, armR: 15, foreR: 15 })], [{ type: 'kb', at: 'L', size: 5 }]),
  }),
  ex({
    id: 'kb-snatch', name: 'Kettlebell snatch', eq: 'kettlebell', pat: 'conditioning', mus: ['glutes', 'hamstrings', 'shoulders', 'grip'], reps: [6, 12], int: 3, level: 0.2, uni: true,
    cues: ['Powerful swing, then a high pull', 'Punch the hand through as the bell turns over', 'Lock out overhead, biceps by the ear', 'Drop back into the swing'],
    mistakes: ['Bell flopping onto the wrist', 'Pressing it out instead of pulling', 'Rushing before the swing is solid'],
    easier: 'kb-high-pull', harder: 'Heavier bell or longer sets',
    figure: fig([hingeBottom({ armL: -8, foreL: -8, armR: 10, foreR: 10 }), p({ armL: 95, foreL: -150, armR: 15, foreR: 15 }), p({ ...overhead, armR: 10, foreR: 10 })], [{ type: 'kb', at: 'L', size: 5 }]),
  }),
  ex({
    id: 'kb-halo', name: 'Kettlebell halo', eq: 'kettlebell', pat: 'core', mus: ['shoulders', 'upper back', 'core'], reps: [6, 10], int: 1, level: 0, roles: ['main', 'warmup'],
    cues: ['Hold the bell upside down by the horns', 'Circle it close around the head', 'Ribs down, glutes tight', 'Change direction halfway'],
    mistakes: ['Moving the head instead of the bell', 'Arching the back', 'Big, loose circles'],
    easier: 'band-dislocate', harder: 'Heavier bell',
    figure: fig([p({ armL: 150, foreL: -170, armR: 150, foreR: -170 }), p({ armL: 175, foreL: 120, armR: 175, foreR: 120 }), p({ armL: 120, foreL: -120, armR: 120, foreR: -120 })], [{ type: 'kb', at: 'both', size: 4.5 }]),
  }),
  ex({
    id: 'kb-suitcase-carry', name: 'Suitcase carry', eq: 'kettlebell', pat: 'carry', mus: ['obliques', 'grip', 'core', 'traps'], secs: 40, int: 2, level: 1, uni: true,
    cues: ['Bell in one hand at your side', 'Stand perfectly upright', 'Walk slow and smooth', 'Switch hands halfway'],
    mistakes: ['Leaning away from or towards the bell', 'Shrugging', 'Rushing the steps'],
    easier: 'kb-rack-carry', harder: 'Heavier bell or longer walk',
    figure: fig([splitStance({ armL: 4, foreL: 4, armR: 15, foreR: 15 }), splitStance({ thighL: -18, shinL: -6, thighR: 20, shinR: 0, armL: 4, foreL: 4, armR: -15, foreR: -15 })], [{ type: 'kb', at: 'L' }]),
  }),
  ex({
    id: 'kb-rack-carry', name: 'Rack carry', eq: 'kettlebell', pat: 'carry', mus: ['core', 'upper back', 'shoulders'], secs: 40, int: 1, level: 0.6, uni: true,
    cues: ['Clean the bell to the rack', 'Breathe behind the brace', 'Tall walk, short steps', 'Switch sides halfway'],
    mistakes: ['Leaning back', 'Letting the elbow drift out', 'Holding your breath'],
    easier: 'kb-suitcase-carry', harder: 'Heavier bell',
    figure: fig([splitStance({ ...rack, armR: 15, foreR: 15 }), splitStance({ thighL: -18, shinL: -6, thighR: 20, shinR: 0, ...rack, armR: -15, foreR: -15 })], [{ type: 'kb', at: 'L', size: 5 }]),
  }),
  ex({
    id: 'kb-get-up', name: 'Turkish get-up', eq: 'kettlebell', pat: 'core', mus: ['shoulders', 'core', 'glutes', 'full body'], reps: [1, 3], int: 2, level: 0, uni: true,
    cues: ['Eyes on the bell, arm locked', 'Roll to the elbow, then the hand', 'Bridge the hips and sweep the leg', 'Reverse every step on the way down'],
    mistakes: ['Bent arm under the bell', 'Rushing the transitions', 'Looking away from the bell'],
    easier: 'Practise with a shoe balanced on the fist', harder: 'Heavier bell',
    figure: fig([supine({ armL: 180, foreL: 180, armR: 80, foreR: 80, thighL: 150, shinL: 10 }), p({ torso: -45, thighL: 90, shinL: 90, thighR: 150, shinR: 10, armL: 180, foreL: 180, armR: -22, foreR: -22 }), p({ ...overhead })], [{ type: 'kb', at: 'L', size: 4.5 }]),
  }),
  ex({
    id: 'kb-windmill', name: 'Kettlebell windmill', eq: 'kettlebell', pat: 'core', mus: ['obliques', 'hamstrings', 'shoulders'], reps: [5, 8], int: 1, level: 0, uni: true, roles: ['main', 'cooldown'],
    cues: ['Bell locked out overhead', 'Push the hip out to the side', 'Slide the free hand down the leg', 'Eyes stay on the bell'],
    mistakes: ['Bending the arm under the bell', 'Squatting instead of hinging sideways', 'Rotating too far'],
    easier: 'Without weight, hand on hip', harder: 'Heavier bell',
    figure: fig([p({ armL: 180, foreL: 180, armR: 10, foreR: 10, thighL: 12, thighR: 12 }), p({ torso: -55, armL: 180, foreL: 180, armR: -10, foreR: -10, thighL: 12, thighR: 12 })], [{ type: 'kb', at: 'L', size: 4.5 }], { front: true }),
  }),
  ex({
    id: 'kb-rack-lunge', name: 'Rack reverse lunge', eq: 'kettlebell', pat: 'lunge', mus: ['quads', 'glutes', 'core'], reps: [6, 10], int: 2, level: 0.4, uni: true,
    cues: ['Bell in the rack, tall torso', 'Step back softly, knee to just above the floor', 'Front shin stays near vertical', 'Push through the front heel to stand'],
    mistakes: ['Front knee shooting forward', 'Leaning towards the bell', 'Banging the back knee'],
    easier: 'bw-reverse-lunge', harder: 'Heavier bell or two-bell rack',
    figure: fig([p({ ...rack, armR: 15, foreR: 15 }), lungeBottom({ ...rack, armR: 15, foreR: 15 })], [{ type: 'kb', at: 'L', size: 5 }]),
  }),
];

// ================================================================ DUMBBELLS (15)
const dumbbells: Exercise[] = [
  ex({
    id: 'db-goblet-squat', name: 'Dumbbell goblet squat', eq: 'dumbbell', pat: 'squat', mus: ['quads', 'glutes', 'core'], reps: [8, 12], level: 0.6,
    cues: ['Hold one end of the dumbbell at your chest', 'Sit between the heels', 'Chest proud, elbows down', 'Drive up through the whole foot'],
    mistakes: ['Heels lifting', 'Knees caving in', 'Bouncing out of the bottom'],
    easier: 'bw-squat', harder: 'db-thruster',
    figure: fig([p(goblet), squatBottom({ armL: 30, foreL: 160 })], [{ type: 'db', at: 'L' }]),
  }),
  ex({
    id: 'db-rdl', name: 'Romanian deadlift', eq: 'dumbbell', pat: 'hinge', mus: ['hamstrings', 'glutes', 'back'], reps: [8, 12], level: 0.7,
    cues: ['Soft knees, push hips back', 'Dumbbells slide down the thighs', 'Stop when the hamstrings are long', 'Squeeze the glutes to stand'],
    mistakes: ['Rounding the back', 'Bending the knees into a squat', 'Dumbbells drifting forward'],
    easier: 'band-good-morning', harder: 'db-single-leg-rdl',
    figure: fig([p({ armL: 4, foreL: 4 }), hingeBottom({ armL: 2, foreL: 2 })], [{ type: 'db', at: 'both' }]),
  }),
  ex({
    id: 'db-single-leg-rdl', name: 'Single-leg RDL', eq: 'dumbbell', pat: 'hinge', mus: ['hamstrings', 'glutes', 'balance'], reps: [6, 10], int: 2, level: 0.4, uni: true,
    cues: ['Weight in the opposite hand', 'Hinge as the back leg rises', 'Hips stay square to the floor', 'Stand tall, then switch'],
    mistakes: ['Opening the hip to the side', 'Rounding the back', 'Rushing the balance'],
    easier: 'db-rdl', harder: 'Heavier dumbbell',
    figure: fig([p({ armL: 2, foreL: 2 }), p({ torso: 80, head: -10, thighL: 8, shinL: -4, thighR: -84, shinR: -86, armL: 0, foreL: 0, armR: 0, foreR: 0 })], [{ type: 'db', at: 'L' }]),
  }),
  ex({
    id: 'db-floor-press', name: 'Floor press', eq: 'dumbbell', pat: 'push', mus: ['chest', 'triceps', 'shoulders'], reps: [8, 12], level: 0.6,
    cues: ['Lie on your back, knees bent', 'Upper arms at about 45° from the body', 'Lower until the elbows kiss the floor', 'Press up over the shoulders'],
    mistakes: ['Elbows flared straight out', 'Bouncing the elbows', 'Pressing towards the face'],
    easier: 'bw-pushup', harder: 'Heavier dumbbells or pause at the floor',
    figure: fig([supine({ thighL: 150, shinL: 10, armL: 180, foreL: 180 }), supine({ thighL: 150, shinL: 10, armL: 90, foreL: 180 })], [{ type: 'db', at: 'both' }]),
  }),
  ex({
    id: 'db-overhead-press', name: 'Standing overhead press', eq: 'dumbbell', pat: 'push', mus: ['shoulders', 'triceps', 'core'], reps: [6, 10], level: 0.3,
    cues: ['Dumbbells at shoulder height', 'Glutes and abs tight', 'Press straight up, biceps by the ears', 'Lower to the shoulders under control'],
    mistakes: ['Leaning back', 'Shrugging', 'Locking out with bent wrists'],
    easier: 'band-overhead-press', harder: 'db-thruster',
    figure: fig([p({ armL: 12, foreL: 175 }), p(overhead)], [{ type: 'db', at: 'both' }]),
  }),
  ex({
    id: 'db-row', name: 'Bent-over row', eq: 'dumbbell', pat: 'pull', mus: ['back', 'lats', 'biceps'], reps: [8, 12], level: 0.6,
    cues: ['Hinge to about 45°, back flat', 'Pull the dumbbells to the hips', 'Squeeze the shoulder blades', 'Lower slowly'],
    mistakes: ['Standing up as you pull', 'Shrugging', 'Pulling to the chest'],
    easier: 'band-row', harder: 'db-renegade-row',
    figure: fig([hingeBottom({ torso: 62, armL: 0, foreL: 0 }), hingeBottom({ torso: 62, armL: -55, foreL: 15 })], [{ type: 'db', at: 'both' }]),
  }),
  ex({
    id: 'db-renegade-row', name: 'Renegade row', eq: 'dumbbell', pat: 'pull', mus: ['back', 'core', 'shoulders'], reps: [6, 10], int: 3, level: 0.3, uni: true,
    cues: ['High plank on the dumbbells, feet wide', 'Row one dumbbell to the hip', 'Hips stay level — no rocking', 'Alternate sides'],
    mistakes: ['Hips twisting', 'Feet too narrow', 'Sagging lower back'],
    easier: 'db-row', harder: 'Add a push-up between rows',
    figure: fig([plank(65, 0, 0), plank(65, 0, 0, { armL: -60, foreL: 30 })], [{ type: 'db', at: 'both' }]),
  }),
  ex({
    id: 'db-reverse-lunge', name: 'Dumbbell reverse lunge', eq: 'dumbbell', pat: 'lunge', mus: ['quads', 'glutes'], reps: [8, 12], level: 0.5, uni: true,
    cues: ['Dumbbells at your sides', 'Step back, lower the back knee', 'Front shin near vertical', 'Drive through the front heel'],
    mistakes: ['Short step', 'Torso folding forward', 'Front knee caving'],
    easier: 'bw-reverse-lunge', harder: 'db-split-squat',
    figure: fig([p({ armL: 3, foreL: 3 }), lungeBottom({ armL: 3, foreL: 3 })], [{ type: 'db', at: 'both' }]),
  }),
  ex({
    id: 'db-split-squat', name: 'Split squat', eq: 'dumbbell', pat: 'lunge', mus: ['quads', 'glutes'], reps: [8, 12], level: 0.5, uni: true,
    cues: ['Long stance, back heel up', 'Drop straight down', 'Knee tracks over the toes', 'Finish all reps, then switch'],
    mistakes: ['Feet on a tightrope', 'Bouncing', 'Leaning forward'],
    easier: 'db-reverse-lunge', harder: 'Heavier dumbbells or slow 3-second lowering',
    figure: fig([splitStance({ thighL: 20, thighR: -26, shinR: -14, armL: 3, foreL: 3 }), lungeBottom({ armL: 3, foreL: 3 })], [{ type: 'db', at: 'both' }]),
  }),
  ex({
    id: 'db-farmer-carry', name: "Farmer's carry", eq: 'dumbbell', pat: 'carry', mus: ['grip', 'traps', 'core'], secs: 40, int: 2, level: 1,
    cues: ['Heavy dumbbells at your sides', 'Shoulders down and back', 'Short, quick steps', 'Breathe and stay tall'],
    mistakes: ['Shrugging', 'Leaning forward', 'Letting the dumbbells swing'],
    easier: 'db-suitcase-carry', harder: 'Heavier dumbbells',
    figure: fig([splitStance({ armL: 3, foreL: 3 }), splitStance({ thighL: -18, shinL: -6, thighR: 20, shinR: 0, armL: 3, foreL: 3 })], [{ type: 'db', at: 'both' }]),
  }),
  ex({
    id: 'db-suitcase-carry', name: 'Dumbbell suitcase carry', eq: 'dumbbell', pat: 'carry', mus: ['obliques', 'grip', 'core'], secs: 40, int: 2, level: 0.9, uni: true,
    cues: ['One dumbbell, one side', 'Stay perfectly upright', 'Walk slowly', 'Switch hands halfway'],
    mistakes: ['Side-bending', 'Shrugging', 'Holding the breath'],
    easier: "db-farmer-carry", harder: 'Heavier dumbbell',
    figure: fig([splitStance({ armL: 3, foreL: 3, armR: 15, foreR: 15 }), splitStance({ thighL: -18, shinL: -6, thighR: 20, shinR: 0, armL: 3, foreL: 3, armR: -15, foreR: -15 })], [{ type: 'db', at: 'L' }]),
  }),
  ex({
    id: 'db-thruster', name: 'Dumbbell thruster', eq: 'dumbbell', pat: 'conditioning', mus: ['quads', 'glutes', 'shoulders'], reps: [8, 12], int: 3, level: 0.3,
    cues: ['Dumbbells at the shoulders', 'Squat down, chest up', 'Drive up and press in one move', 'Lower to the shoulders as you sit'],
    mistakes: ['Pressing before the legs finish', 'Heels lifting', 'Arching the back overhead'],
    easier: 'db-goblet-squat', harder: 'Heavier dumbbells',
    figure: fig([squatBottom({ armL: 30, foreL: 165 }), p(overhead)], [{ type: 'db', at: 'both' }]),
  }),
  ex({
    id: 'db-lateral-raise', name: 'Lateral raise', eq: 'dumbbell', pat: 'push', mus: ['shoulders'], reps: [10, 15], int: 1, level: 0,
    cues: ['Slight bend in the elbows', 'Lead with the elbows out to the side', 'Stop at shoulder height', 'Lower slowly'],
    mistakes: ['Swinging the body', 'Shrugging', 'Going too heavy'],
    easier: 'Lighter dumbbells or one arm at a time', harder: 'Slow 3-second lowering',
    figure: fig([p({ armL: 8, foreL: 8 }), p({ armL: 88, foreL: 82 })], [{ type: 'db', at: 'both' }], { front: true }),
  }),
  ex({
    id: 'db-curl', name: 'Biceps curl', eq: 'dumbbell', pat: 'pull', mus: ['biceps', 'forearms'], reps: [10, 15], int: 1, level: 0.2,
    cues: ['Elbows pinned to your sides', 'Curl up, palms facing up', 'Squeeze at the top', 'Lower all the way'],
    mistakes: ['Swinging the hips', 'Elbows drifting forward', 'Half reps'],
    easier: 'band-curl', harder: 'Slow lowering',
    figure: fig([p({ armL: 2, foreL: 4 }), p({ armL: 4, foreL: 150 })], [{ type: 'db', at: 'both' }]),
  }),
  ex({
    id: 'db-overhead-triceps', name: 'Overhead triceps extension', eq: 'dumbbell', pat: 'push', mus: ['triceps'], reps: [10, 15], int: 1, level: 0.3,
    cues: ['Hold one dumbbell overhead with both hands', 'Elbows point forward, close to the head', 'Lower behind the head', 'Extend fully'],
    mistakes: ['Elbows flaring', 'Arching the back', 'Bouncing at the bottom'],
    easier: 'band-pushdown', harder: 'Heavier dumbbell',
    figure: fig([p(overhead), p({ armL: 168, foreL: 10 })], [{ type: 'db', at: 'L' }]),
  }),
];

// ================================================================ BANDS (14)
const bands: Exercise[] = [
  ex({
    id: 'band-pull-apart', name: 'Band pull-apart', eq: 'band', pat: 'pull', mus: ['upper back', 'rear shoulders'], reps: [12, 20], int: 1, level: 0.2, roles: ['main', 'warmup'],
    cues: ['Arms straight out at chest height', 'Pull the band apart to your chest', 'Squeeze the shoulder blades', 'Return slowly'],
    mistakes: ['Shrugging', 'Bending the elbows a lot', 'Snapping back'],
    easier: 'Lighter band or wider grip', harder: 'band-face-pull',
    figure: fig([p({ armL: 80, foreL: 25 }), p({ armL: 90, foreL: 90 })], [{ type: 'band', from: 'handL', to: 'handR' }], { front: true }),
  }),
  ex({
    id: 'band-row', name: 'Band row', eq: 'band', pat: 'pull', mus: ['back', 'lats', 'biceps'], reps: [10, 15], int: 1, level: 0.5, anchor: true,
    cues: ['Anchor the band at chest height', 'Step back until it is taut', 'Pull elbows back past the ribs', 'Pause, then return slowly'],
    mistakes: ['Leaning back to pull', 'Shrugging', 'Letting the band snap you forward'],
    easier: 'Step closer to the anchor', harder: 'trx-row',
    figure: fig([p({ armL: 90, foreL: 90 }), p({ armL: 10, foreL: 95 })], [{ type: 'band', from: 'hands', to: 'anchorMid' }]),
  }),
  ex({
    id: 'band-face-pull', name: 'Band face pull', eq: 'band', pat: 'pull', mus: ['rear shoulders', 'upper back'], reps: [12, 20], int: 1, level: 0.2, anchor: true, roles: ['main', 'warmup'],
    cues: ['Anchor the band at head height', 'Pull towards your forehead', 'Elbows high and wide', 'Finish with thumbs pointing back'],
    mistakes: ['Elbows dropping', 'Leaning back', 'Too heavy a band'],
    easier: 'band-pull-apart', harder: 'trx-y-fly',
    figure: fig([p({ armL: 120, foreL: 120 }), p({ armL: 100, foreL: -160 })], [{ type: 'band', from: 'hands', to: 'anchorHigh' }]),
  }),
  ex({
    id: 'band-chest-press', name: 'Band chest press', eq: 'band', pat: 'push', mus: ['chest', 'triceps', 'shoulders'], reps: [10, 15], int: 1, level: 0.5, anchor: true,
    cues: ['Anchor behind you at chest height', 'Staggered stance, lean slightly forward', 'Press straight out', 'Control the return'],
    mistakes: ['Elbows flaring', 'Band rubbing the arm', 'Arching the back'],
    easier: 'bw-knee-pushup', harder: 'bw-pushup',
    figure: fig([splitStance({ torso: 8, armL: -30, foreL: 90 }), splitStance({ torso: 8, armL: 88, foreL: 88 })], [{ type: 'band', from: 'hands', to: 'anchorBackMid' }]),
  }),
  ex({
    id: 'band-overhead-press', name: 'Band overhead press', eq: 'band', pat: 'push', mus: ['shoulders', 'triceps'], reps: [10, 15], int: 1, level: 0.4,
    cues: ['Stand on the band, hands at the shoulders', 'Brace the abs', 'Press straight up', 'Lower to the shoulders'],
    mistakes: ['Leaning back', 'Shrugging', 'Band slipping from under the feet'],
    easier: 'Lighter band', harder: 'db-overhead-press',
    figure: fig([p({ armL: 12, foreL: 175 }), p(overhead)], [{ type: 'band', from: 'handL', to: 'footL' }]),
  }),
  ex({
    id: 'band-squat', name: 'Band squat', eq: 'band', pat: 'squat', mus: ['quads', 'glutes'], reps: [10, 15], int: 1, level: 0.5,
    cues: ['Stand on the band, hands at the shoulders', 'Sit down between the heels', 'Chest up', 'Stand tall against the band'],
    mistakes: ['Knees caving', 'Heels lifting', 'Elbows dropping forward'],
    easier: 'bw-squat', harder: 'kb-goblet-squat',
    figure: fig([p({ armL: 12, foreL: 175 }), squatBottom({ armL: 30, foreL: 170 })], [{ type: 'band', from: 'handL', to: 'footL' }]),
  }),
  ex({
    id: 'band-good-morning', name: 'Band good morning', eq: 'band', pat: 'hinge', mus: ['hamstrings', 'glutes', 'back'], reps: [10, 15], int: 1, level: 0.5,
    cues: ['Band under the feet, loop behind the neck', 'Soft knees, hips back', 'Flat back the whole way', 'Squeeze glutes to stand'],
    mistakes: ['Rounding the back', 'Squatting down', 'Neck craning forward'],
    easier: 'Lighter band', harder: 'db-rdl',
    figure: fig([p({ armL: -30, foreL: 150 }), hingeBottom({ armL: 10, foreL: 160 })], [{ type: 'band', from: 'neck', to: 'feet' }]),
  }),
  ex({
    id: 'band-deadlift', name: 'Band deadlift', eq: 'band', pat: 'hinge', mus: ['glutes', 'hamstrings', 'back'], reps: [10, 15], int: 1, level: 0.7,
    cues: ['Stand on the band, hands outside the knees', 'Hips back, back flat', 'Drive through the floor', 'Lock out with the glutes'],
    mistakes: ['Rounding the back', 'Leaning back at the top', 'Band too slack'],
    easier: 'bw-glute-bridge', harder: 'kb-deadlift',
    figure: fig([hingeBottom({ torso: 66, thighL: 22, shinL: -12, armL: 0, foreL: 0 }), p({ armL: 4, foreL: 4 })], [{ type: 'band', from: 'hands', to: 'feet' }]),
  }),
  ex({
    id: 'band-pallof', name: 'Pallof press', eq: 'band', pat: 'core', mus: ['obliques', 'core'], reps: [8, 12], int: 1, level: 0.4, uni: true, anchor: true,
    cues: ['Anchor at chest height, stand side-on', 'Hands at the chest', 'Press straight out — don’t rotate', 'Hold two seconds, return'],
    mistakes: ['Twisting towards the anchor', 'Standing too close', 'Holding the breath'],
    easier: 'Step closer to the anchor', harder: 'Half-kneeling or longer holds',
    figure: fig([p({ armL: 30, foreL: 140, head: 0 }), p({ armL: 90, foreL: 90, head: 0 })], [{ type: 'band', from: 'hands', to: 'anchorMid' }]),
  }),
  ex({
    id: 'band-lateral-walk', name: 'Banded side steps', eq: 'band', pat: 'squat', mus: ['glutes', 'hips'], reps: [10, 16], int: 1, level: 0.3, roles: ['main', 'warmup'],
    cues: ['Mini band above the knees', 'Quarter squat, chest up', 'Step wide, follow with the other foot', 'Keep tension the whole time'],
    mistakes: ['Feet touching', 'Standing up tall', 'Knees caving'],
    easier: 'Band higher up the thighs', harder: 'Band at the ankles',
    figure: fig([p({ torso: 10, thighL: 30, shinL: -15, thighR: 30, shinR: -15, armL: 40, foreL: 120, armR: 40, foreR: 120 }), p({ torso: 10, thighL: 18, shinL: -15, thighR: 40, shinR: -15, armL: 40, foreL: 120, armR: 40, foreR: 120 })], [{ type: 'band', from: 'kneeL', to: 'kneeR' }], { front: true }),
  }),
  ex({
    id: 'band-glute-bridge', name: 'Banded glute bridge', eq: 'band', pat: 'hinge', mus: ['glutes', 'hamstrings'], reps: [12, 20], int: 1, level: 0.3,
    cues: ['Mini band above the knees', 'Feet close to the hips', 'Push knees out, drive hips up', 'Squeeze two seconds at the top'],
    mistakes: ['Arching the lower back', 'Pushing through the toes', 'Knees falling in'],
    easier: 'bw-glute-bridge', harder: 'Single-leg bridge',
    figure: fig([supine({ thighL: 140, shinL: 0, armL: 90, foreL: 90 }), p({ torso: -112, thighL: 110, shinL: 0, armL: 112, foreL: 100 })], [{ type: 'band', from: 'kneeL', to: 'kneeR' }]),
  }),
  ex({
    id: 'band-curl', name: 'Band curl', eq: 'band', pat: 'pull', mus: ['biceps'], reps: [12, 20], int: 1, level: 0.3,
    cues: ['Stand on the band', 'Elbows pinned to your sides', 'Curl up, squeeze', 'Lower slowly'],
    mistakes: ['Swinging', 'Elbows drifting forward', 'Wrists bending'],
    easier: 'Lighter band', harder: 'db-curl',
    figure: fig([p({ armL: 2, foreL: 4 }), p({ armL: 4, foreL: 150 })], [{ type: 'band', from: 'hands', to: 'feet' }]),
  }),
  ex({
    id: 'band-pushdown', name: 'Band triceps pushdown', eq: 'band', pat: 'push', mus: ['triceps'], reps: [12, 20], int: 1, level: 0.3, anchor: true,
    cues: ['Anchor the band high', 'Elbows pinned to your sides', 'Push down to straight arms', 'Return to 90° slowly'],
    mistakes: ['Elbows moving forward', 'Leaning over the hands', 'Half reps'],
    easier: 'Lighter band', harder: 'db-overhead-triceps',
    figure: fig([p({ torso: 6, armL: 6, foreL: 100 }), p({ torso: 6, armL: 6, foreL: 8 })], [{ type: 'band', from: 'hands', to: 'anchorHigh' }]),
  }),
  ex({
    id: 'band-dislocate', name: 'Band shoulder pass-through', eq: 'band', pat: 'core', mus: ['shoulders', 'chest', 'upper back'], reps: [8, 12], int: 1, level: 0, roles: ['warmup', 'cooldown'],
    cues: ['Wide grip on a light band', 'Straight arms', 'Sweep overhead and behind you', 'Come back the same way'],
    mistakes: ['Bending the elbows', 'Grip too narrow', 'Arching the back'],
    easier: 'Wider grip', harder: 'Slightly narrower grip',
    figure: fig([p({ armL: 70, foreL: 70 }), p(overhead), p({ armL: -30, foreL: -30 })], [{ type: 'band', from: 'handL', to: 'handR' }]),
  }),
];

// ================================================================ TRX (12)
const trx: Exercise[] = [
  ex({
    id: 'trx-row', name: 'TRX row', eq: 'trx', pat: 'pull', mus: ['back', 'lats', 'biceps'], reps: [8, 15], level: 0.5, anchor: true,
    cues: ['Lean back, body in a straight plank', 'Pull your chest to the handles', 'Elbows close, shoulder blades squeezed', 'Lower under control'],
    mistakes: ['Hips sagging', 'Shrugging', 'Dropping fast'],
    easier: 'Walk the feet back (more upright)', harder: 'Walk the feet in (lower angle)',
    figure: fig([p({ torso: -34, head: 10, thighL: 34, shinL: 34, armL: 146, foreL: 146 }), p({ torso: -30, head: 10, thighL: 30, shinL: 30, armL: 50, foreL: 172 })], [{ type: 'trx', hands: 'both', anchor: 'front' }]),
  }),
  ex({
    id: 'trx-chest-press', name: 'TRX chest press', eq: 'trx', pat: 'push', mus: ['chest', 'triceps', 'core'], reps: [8, 15], level: 0.5, anchor: true,
    cues: ['Face away from the anchor, arms straight', 'Lean forward in a plank', 'Lower the chest between the hands', 'Press back up'],
    mistakes: ['Hips sagging', 'Straps rubbing the arms', 'Elbows flaring'],
    easier: 'Step forward (more upright)', harder: 'Step back (more lean)',
    figure: fig([p({ torso: 30, head: 0, thighL: -30, shinL: -30, armL: 120, foreL: 120 }), p({ torso: 38, head: 0, thighL: -38, shinL: -38, armL: 30, foreL: 150 })], [{ type: 'trx', hands: 'both', anchor: 'back' }]),
  }),
  ex({
    id: 'trx-squat', name: 'TRX assisted squat', eq: 'trx', pat: 'squat', mus: ['quads', 'glutes'], reps: [10, 15], int: 1, level: 0.5, anchor: true,
    cues: ['Hold the handles, arms long', 'Sit back and down', 'Use the straps only as much as you need', 'Stand tall'],
    mistakes: ['Pulling up with the arms', 'Heels lifting', 'Knees caving'],
    easier: 'More help from the arms', harder: 'trx-pistol',
    figure: fig([p({ armL: 70, foreL: 70 }), squatBottom({ torso: 20, armL: 80, foreL: 80 })], [{ type: 'trx', hands: 'both', anchor: 'front' }]),
  }),
  ex({
    id: 'trx-pistol', name: 'TRX single-leg squat', eq: 'trx', pat: 'squat', mus: ['quads', 'glutes', 'balance'], reps: [5, 10], int: 2, level: 0.5, uni: true, anchor: true,
    cues: ['Stand on one leg, other leg forward', 'Sit back slowly', 'Straps for balance', 'Drive up through the heel'],
    mistakes: ['Knee collapsing in', 'Pulling with the arms', 'Rounding the back'],
    easier: 'trx-squat', harder: 'Less help from the arms',
    figure: fig([p({ thighR: 40, shinR: 40, armL: 70, foreL: 70 }), squatBottom({ torso: 28, thighR: 80, shinR: 80, armL: 80, foreL: 80 })], [{ type: 'trx', hands: 'both', anchor: 'front' }]),
  }),
  ex({
    id: 'trx-lunge', name: 'TRX reverse lunge', eq: 'trx', pat: 'lunge', mus: ['quads', 'glutes'], reps: [8, 12], int: 2, level: 0.5, uni: true, anchor: true,
    cues: ['Hold the handles, step back', 'Back knee towards the floor', 'Front shin vertical', 'Push back to standing'],
    mistakes: ['Pulling with the arms', 'Short step', 'Leaning forward'],
    easier: 'bw-reverse-lunge', harder: 'Foot in the strap (suspended lunge)',
    figure: fig([p({ armL: 70, foreL: 70 }), lungeBottom({ armL: 75, foreL: 75 })], [{ type: 'trx', hands: 'both', anchor: 'front' }]),
  }),
  ex({
    id: 'trx-y-fly', name: 'TRX Y-fly', eq: 'trx', pat: 'pull', mus: ['upper back', 'rear shoulders'], reps: [10, 15], int: 1, level: 0.3, anchor: true, roles: ['main', 'warmup'],
    cues: ['Lean back, arms in front', 'Raise straight arms into a Y', 'Thumbs up, shoulders down', 'Lower slowly'],
    mistakes: ['Bending the elbows', 'Arching the back', 'Shrugging'],
    easier: 'Stand more upright', harder: 'Walk the feet in',
    figure: fig([p({ torso: -24, head: 8, thighL: 24, shinL: 24, armL: 125, foreL: 125 }), p({ torso: -20, head: 8, thighL: 20, shinL: 20, armL: 168, foreL: 168 })], [{ type: 'trx', hands: 'both', anchor: 'front' }]),
  }),
  ex({
    id: 'trx-curl', name: 'TRX biceps curl', eq: 'trx', pat: 'pull', mus: ['biceps'], reps: [10, 15], int: 1, level: 0.3, anchor: true,
    cues: ['Lean back, palms up, arms straight', 'Curl hands to the forehead', 'Elbows stay high and still', 'Lower slowly'],
    mistakes: ['Elbows dropping', 'Hips sagging', 'Rushing'],
    easier: 'Stand more upright', harder: 'Walk the feet in',
    figure: fig([p({ torso: -28, head: 8, thighL: 28, shinL: 28, armL: 140, foreL: 140 }), p({ torso: -24, head: 8, thighL: 24, shinL: 24, armL: 140, foreL: -130 })], [{ type: 'trx', hands: 'both', anchor: 'front' }]),
  }),
  ex({
    id: 'trx-triceps', name: 'TRX triceps extension', eq: 'trx', pat: 'push', mus: ['triceps'], reps: [10, 15], int: 1, level: 0.3, anchor: true,
    cues: ['Face away, arms straight overhead', 'Lean into the straps', 'Bend only at the elbows', 'Press back to straight arms'],
    mistakes: ['Elbows flaring', 'Hips sagging', 'Moving the shoulders'],
    easier: 'Step forward (more upright)', harder: 'Step back',
    figure: fig([p({ torso: 24, head: 0, thighL: -24, shinL: -24, armL: 150, foreL: 150 }), p({ torso: 30, head: 0, thighL: -30, shinL: -30, armL: 150, foreL: 30 })], [{ type: 'trx', hands: 'both', anchor: 'back' }]),
  }),
  ex({
    id: 'trx-hamstring-curl', name: 'TRX hamstring curl', eq: 'trx', pat: 'hinge', mus: ['hamstrings', 'glutes'], reps: [8, 12], int: 2, level: 0.5, anchor: true,
    cues: ['Heels in the foot cradles, lying on your back', 'Lift the hips into a bridge', 'Curl the heels to the hips', 'Extend slowly, hips stay up'],
    mistakes: ['Hips dropping', 'Arching the lower back', 'Swinging'],
    easier: 'band-glute-bridge', harder: 'Single-leg curl',
    figure: fig([p({ torso: -100, thighL: 100, shinL: 100, armL: 100, foreL: 100 }), p({ torso: -118, thighL: 140, shinL: -10, armL: 118, foreL: 100 })], [{ type: 'trx', hands: 'feet', anchor: 'front' }]),
  }),
  ex({
    id: 'trx-plank', name: 'TRX plank', eq: 'trx', pat: 'core', mus: ['core', 'shoulders'], secs: 30, int: 2, level: 0.5, anchor: true,
    cues: ['Feet in the cradles, forearms down', 'Body in one straight line', 'Squeeze glutes, ribs down', 'Breathe steadily'],
    mistakes: ['Hips sagging', 'Hips piked high', 'Holding the breath'],
    easier: 'bw-plank', harder: 'trx-pike',
    figure: fig([plank(78, -10, 80), plank(80, -10, 82)], [{ type: 'trx', hands: 'feet', anchor: 'back' }]),
  }),
  ex({
    id: 'trx-pike', name: 'TRX pike', eq: 'trx', pat: 'core', mus: ['core', 'shoulders', 'hip flexors'], reps: [6, 12], int: 3, level: 0.5, anchor: true,
    cues: ['Feet in the cradles, high plank', 'Lift the hips high, legs straight', 'Shoulders over the hands', 'Lower back to a plank'],
    mistakes: ['Bending the knees', 'Shoulders drifting back', 'Sagging on the way down'],
    easier: 'trx-mountain-climber', harder: 'Pike push-up at the top',
    figure: fig([plank(64, 0, 0), p({ torso: 160, head: 10, thighL: -150, shinL: -150, armL: 0, foreL: 0 })], [{ type: 'trx', hands: 'feet', anchor: 'back' }]),
  }),
  ex({
    id: 'trx-mountain-climber', name: 'TRX mountain climber', eq: 'trx', pat: 'conditioning', mus: ['core', 'hip flexors', 'shoulders'], secs: 30, int: 3, level: 0.5, anchor: true,
    cues: ['Feet in the cradles, high plank', 'Drive one knee to the chest', 'Switch legs with control', 'Hips stay level'],
    mistakes: ['Hips bouncing', 'Shoulders behind the hands', 'Straps swinging wildly'],
    easier: 'bw-mountain-climber', harder: 'trx-pike',
    figure: fig([plank(64, 0, 0, { thighL: 62, shinL: -50 }), plank(64, 0, 0, { thighR: 62, shinR: -50 })], [{ type: 'trx', hands: 'feet', anchor: 'back' }]),
  }),
];

// ================================================================ JUMP ROPE (6)
const rope = (phases: ('under' | 'over' | 'side')[]): Prop[] => [{ type: 'rope', phases }];
const ropeHands = { armL: 22, foreL: 70, armR: 22, foreR: 70 };
const ropes: Exercise[] = [
  ex({
    id: 'rope-basic', name: 'Basic bounce', eq: 'rope', pat: 'conditioning', mus: ['calves', 'shoulders', 'cardio'], secs: 45, int: 2, impact: true, level: 0.5, roles: ['main', 'warmup'],
    cues: ['Elbows close, turn from the wrists', 'Small bounces on the balls of the feet', 'Just high enough to clear the rope', 'Relax the shoulders'],
    mistakes: ['Jumping too high', 'Big arm circles', 'Landing on the heels'],
    easier: 'rope-side-swing', harder: 'rope-high-knees',
    figure: fig([p({ ...ropeHands, lift: 0 }), p({ ...ropeHands, lift: 6, shinL: -6, shinR: -6 })], rope(['over', 'under']), { front: true, ms: 900 }),
  }),
  ex({
    id: 'rope-alternate', name: 'Alternate-foot step', eq: 'rope', pat: 'conditioning', mus: ['calves', 'cardio'], secs: 45, int: 2, impact: true, level: 0.5,
    cues: ['Jog in place over the rope', 'One foot lands at a time', 'Light and quiet feet', 'Steady rhythm'],
    mistakes: ['Kicking the heels high', 'Arms flapping'],
    easier: 'rope-basic', harder: 'rope-high-knees',
    figure: fig([p({ ...ropeHands, thighR: 30, shinR: -20 }), p({ ...ropeHands, thighL: 30, shinL: -20 })], rope(['over', 'under']), { front: true, ms: 900 }),
  }),
  ex({
    id: 'rope-high-knees', name: 'High-knee skips', eq: 'rope', pat: 'conditioning', mus: ['hip flexors', 'calves', 'cardio'], secs: 30, int: 3, impact: true, level: 0.5,
    cues: ['Drive each knee to hip height', 'Turn the rope a little faster', 'Stay tall', 'Land softly'],
    mistakes: ['Leaning back', 'Slowing the rope to match the legs'],
    easier: 'rope-alternate', harder: 'rope-double-under',
    figure: fig([p({ ...ropeHands, thighR: 85, shinR: -5 }), p({ ...ropeHands, thighL: 85, shinL: -5 })], rope(['over', 'under']), { front: true, ms: 800 }),
  }),
  ex({
    id: 'rope-double-under', name: 'Double-unders', eq: 'rope', pat: 'conditioning', mus: ['calves', 'shoulders', 'cardio'], reps: [5, 20], int: 3, impact: true, level: 0.2,
    cues: ['One higher bounce, two fast turns', 'Wrists do the work', 'Toes pointed slightly down', 'Practise singles between attempts'],
    mistakes: ['Piking the legs', 'Arms swinging wide', 'Tensing up'],
    easier: 'rope-basic', harder: 'Unbroken sets',
    figure: fig([p({ ...ropeHands, lift: 2 }), p({ ...ropeHands, lift: 12, shinL: -12, shinR: -12 })], rope(['under', 'over']), { front: true, ms: 700 }),
  }),
  ex({
    id: 'rope-side-swing', name: 'Side swings (no jump)', eq: 'rope', pat: 'conditioning', mus: ['shoulders', 'core', 'cardio'], secs: 45, int: 1, level: 0.5, roles: ['main', 'warmup'],
    cues: ['Both handles together', 'Swing the rope beside one hip, then the other', 'Bounce lightly or just step', 'Keep it rhythmic'],
    mistakes: ['Tense shoulders', 'Rope hitting the floor hard'],
    easier: 'Slower swings', harder: 'rope-basic',
    figure: fig([p({ armL: 30, foreL: 60, armR: 30, foreR: 60 }), p({ armL: 34, foreL: 66, armR: 34, foreR: 66, thighL: 8, shinL: 4 })], rope(['side', 'side']), { ms: 1000 }),
  }),
  ex({
    id: 'rope-boxer', name: 'Boxer skip', eq: 'rope', pat: 'conditioning', mus: ['calves', 'cardio'], secs: 45, int: 2, impact: true, level: 0.5,
    cues: ['Shift weight side to side', 'Two light bounces per foot', 'Feet barely leave the floor', 'Relaxed, steady pace'],
    mistakes: ['Jumping too high', 'Stiff ankles'],
    easier: 'rope-basic', harder: 'rope-high-knees',
    figure: fig([p({ ...ropeHands, thighR: 14, shinR: -14 }), p({ ...ropeHands, thighL: 14, shinL: -14 })], rope(['over', 'under']), { front: true, ms: 900 }),
  }),
];

// ================================================================ BODYWEIGHT (18)
const bodyweight: Exercise[] = [
  ex({
    id: 'bw-squat', name: 'Air squat', eq: 'bodyweight', pat: 'squat', mus: ['quads', 'glutes'], reps: [12, 20], int: 1, roles: ['main', 'warmup'],
    cues: ['Feet shoulder-width, toes slightly out', 'Sit between the heels', 'Arms forward for balance', 'Stand all the way up'],
    mistakes: ['Heels lifting', 'Knees caving in', 'Half reps'],
    easier: 'Squat to a chair', harder: 'kb-goblet-squat',
    figure: fig([p({ armL: 10, foreL: 10 }), squatBottom(forward)]),
  }),
  ex({
    id: 'bw-squat-jump', name: 'Squat jump', eq: 'bodyweight', pat: 'conditioning', mus: ['quads', 'glutes', 'calves'], reps: [8, 15], int: 3, impact: true,
    cues: ['Quarter to half squat', 'Explode up, arms swing', 'Land softly, knees bent', 'Reset and go again'],
    mistakes: ['Landing stiff-legged', 'Knees caving on landing'],
    easier: 'bw-squat', harder: 'Continuous jumps',
    figure: fig([squatBottom({ torso: 36, thighL: 70, shinL: -24, armL: -40, foreL: -40 }), p({ ...overhead, lift: 14, shinL: -10 })]),
  }),
  ex({
    id: 'bw-reverse-lunge', name: 'Reverse lunge', eq: 'bodyweight', pat: 'lunge', mus: ['quads', 'glutes'], reps: [10, 16], int: 1, uni: true, roles: ['main', 'warmup'],
    cues: ['Step back, lower the back knee', 'Front shin near vertical', 'Torso tall', 'Drive through the front heel'],
    mistakes: ['Short step', 'Front knee shooting forward', 'Banging the knee down'],
    easier: 'Hold something for balance', harder: 'db-reverse-lunge',
    figure: fig([p({ armL: 10, foreL: 60 }), lungeBottom({ armL: 10, foreL: 60 })]),
  }),
  ex({
    id: 'bw-pushup', name: 'Push-up', eq: 'bodyweight', pat: 'push', mus: ['chest', 'triceps', 'shoulders', 'core'], reps: [6, 15], int: 2,
    cues: ['Hands under the shoulders', 'Body in one straight line', 'Lower the chest to just above the floor', 'Elbows at about 45°'],
    mistakes: ['Hips sagging', 'Elbows flared straight out', 'Head poking forward'],
    easier: 'bw-knee-pushup', harder: 'Feet raised or slow lowering',
    figure: fig([plank(65, 0, 0), plank(72, -55, 30)]),
  }),
  ex({
    id: 'bw-knee-pushup', name: 'Knee push-up', eq: 'bodyweight', pat: 'push', mus: ['chest', 'triceps', 'shoulders'], reps: [8, 15], int: 1,
    cues: ['Knees down, body straight from knees to head', 'Hands under the shoulders', 'Chest to the floor', 'Push the floor away'],
    mistakes: ['Hips piked', 'Elbows flared'],
    easier: 'Push-up against a wall', harder: 'bw-pushup',
    figure: fig([p({ torso: 50, head: 8, thighL: -50, shinL: -100, armL: 0, foreL: 0 }), p({ torso: 66, head: 8, thighL: -66, shinL: -100, armL: -55, foreL: 30 })]),
  }),
  ex({
    id: 'bw-glute-bridge', name: 'Glute bridge', eq: 'bodyweight', pat: 'hinge', mus: ['glutes', 'hamstrings'], reps: [12, 20], int: 1, roles: ['main', 'warmup'],
    cues: ['Lie on your back, feet close to the hips', 'Drive through the heels', 'Squeeze glutes at the top', 'Lower slowly'],
    mistakes: ['Arching the lower back', 'Feet too far away'],
    easier: 'Smaller range', harder: 'band-glute-bridge',
    figure: fig([supine({ thighL: 140, shinL: 0 }), p({ torso: -112, thighL: 110, shinL: 0, armL: 112, foreL: 100 })]),
  }),
  ex({
    id: 'bw-superman', name: 'Superman', eq: 'bodyweight', pat: 'hinge', mus: ['back', 'glutes'], reps: [10, 15], int: 1,
    cues: ['Lie face down, arms overhead', 'Lift arms, chest and legs together', 'Look at the floor', 'Hold one second, lower'],
    mistakes: ['Cranking the neck up', 'Jerky lifts'],
    easier: 'Lift arms or legs only', harder: 'Longer holds',
    figure: fig([p({ torso: 90, head: 0, thighL: -90, shinL: -90, armL: 90, foreL: 90 }), p({ torso: 80, head: -4, thighL: -100, shinL: -100, armL: 76, foreL: 76 })]),
  }),
  ex({
    id: 'bw-plank', name: 'Front plank', eq: 'bodyweight', pat: 'core', mus: ['core', 'shoulders'], secs: 40, int: 1,
    cues: ['Forearms under the shoulders', 'Body in one straight line', 'Squeeze glutes, ribs down', 'Breathe steadily'],
    mistakes: ['Hips sagging', 'Hips piked high', 'Holding the breath'],
    easier: 'Plank on the knees', harder: 'trx-plank',
    figure: fig([plank(76, -6, 82), plank(76, -6, 82, { head: 0 })]),
  }),
  ex({
    id: 'bw-side-plank', name: 'Side plank', eq: 'bodyweight', pat: 'core', mus: ['obliques', 'core'], secs: 30, int: 1, uni: true,
    cues: ['Elbow under the shoulder', 'Feet stacked or staggered', 'Lift the hips into a straight line', 'Switch sides halfway'],
    mistakes: ['Hips dropping', 'Rolling forward'],
    easier: 'Bottom knee down', harder: 'Top arm reaching up',
    figure: fig([p({ torso: 72, head: 0, thighL: -72, shinL: -72, armL: 0, foreL: 90, armR: 160, foreR: 160 }), p({ torso: 68, head: 0, thighL: -68, shinL: -68, armL: 0, foreL: 90, armR: 175, foreR: 175 })]),
  }),
  ex({
    id: 'bw-dead-bug', name: 'Dead bug', eq: 'bodyweight', pat: 'core', mus: ['core'], reps: [8, 12], int: 1,
    cues: ['On your back, arms up, knees at 90°', 'Press the lower back into the floor', 'Lower opposite arm and leg slowly', 'Return and switch'],
    mistakes: ['Lower back arching off the floor', 'Moving too fast'],
    easier: 'Legs only', harder: 'Hold a light weight',
    figure: fig([supine({ thighL: 180, shinL: 90, armL: 180, foreL: 180 }), supine({ thighL: 180, shinL: 90, thighR: 100, shinR: 95, armL: 180, foreL: 180, armR: 270, foreR: 270 })]),
  }),
  ex({
    id: 'bw-hollow', name: 'Hollow hold', eq: 'bodyweight', pat: 'core', mus: ['core'], secs: 25, int: 2,
    cues: ['Lower back pressed down', 'Arms by the ears, legs long', 'Shoulders and feet just off the floor', 'Breathe short and steady'],
    mistakes: ['Arching the back', 'Holding the breath'],
    easier: 'Bend the knees', harder: 'Rock gently',
    figure: fig([p({ torso: -75, head: 10, thighL: 105, shinL: 105, armL: -100, foreL: -100 }), p({ torso: -78, head: 10, thighL: 102, shinL: 102, armL: -96, foreL: -96 })]),
  }),
  ex({
    id: 'bw-mountain-climber', name: 'Mountain climbers', eq: 'bodyweight', pat: 'conditioning', mus: ['core', 'hip flexors', 'shoulders'], secs: 30, int: 3,
    cues: ['High plank, hands under shoulders', 'Drive knees to the chest in turn', 'Hips low and level', 'Quick, light feet'],
    mistakes: ['Hips bouncing high', 'Shoulders behind the hands'],
    easier: 'Slow climbers', harder: 'trx-mountain-climber',
    figure: fig([plank(65, 0, 0, { thighL: 62, shinL: -50 }), plank(65, 0, 0, { thighR: 62, shinR: -50 })], undefined, { ms: 900 }),
  }),
  ex({
    id: 'bw-burpee', name: 'Burpee', eq: 'bodyweight', pat: 'conditioning', mus: ['full body', 'cardio'], reps: [6, 12], int: 3, impact: true,
    cues: ['Squat down, hands to the floor', 'Jump or step back to a plank', 'Feet back in', 'Jump up, arms overhead'],
    mistakes: ['Sagging plank', 'Landing heavy'],
    easier: 'Step back instead of jumping', harder: 'Add a push-up',
    figure: fig([squatBottom({ torso: 60, armL: 0, foreL: 0 }), plank(65, 0, 0), p({ ...overhead, lift: 10, shinL: -10 })]),
  }),
  ex({
    id: 'bw-jumping-jack', name: 'Jumping jacks', eq: 'bodyweight', pat: 'conditioning', mus: ['cardio', 'shoulders', 'calves'], secs: 40, int: 2, impact: true, roles: ['main', 'warmup'],
    cues: ['Jump feet out as the arms go up', 'Land softly on the balls of the feet', 'Steady rhythm', 'Breathe'],
    mistakes: ['Landing on the heels', 'Bent, lazy arms'],
    easier: 'Step jacks (no jump)', harder: 'Faster pace',
    figure: fig([p({ armL: 8, foreL: 8 }), p({ thighL: 18, shinL: 18, armL: 165, foreL: 170 })], undefined, { front: true, ms: 900 }),
  }),
  ex({
    id: 'bw-high-knees', name: 'High knees', eq: 'bodyweight', pat: 'conditioning', mus: ['hip flexors', 'calves', 'cardio'], secs: 30, int: 3, impact: true,
    cues: ['Run in place, knees to hip height', 'Pump the arms', 'Stay tall', 'Light, quick feet'],
    mistakes: ['Leaning back', 'Landing heavy'],
    easier: 'Marching high knees', harder: 'rope-high-knees',
    figure: fig([p({ thighL: 88, shinL: 0, armL: -40, foreL: 50, armR: 40, foreR: 120 }), p({ thighR: 88, shinR: 0, armL: 40, foreL: 120, armR: -40, foreR: 50 })], undefined, { ms: 700 }),
  }),
  ex({
    id: 'bw-step-jack', name: 'Step jacks', eq: 'bodyweight', pat: 'conditioning', mus: ['cardio', 'shoulders'], secs: 40, int: 1, roles: ['main', 'warmup'],
    cues: ['Step one foot out as the arms rise', 'Back to centre, then the other side', 'Keep a brisk rhythm', 'No jumping needed'],
    mistakes: ['Shuffling without arm drive'],
    easier: 'Arms to shoulder height only', harder: 'bw-jumping-jack',
    figure: fig([p({ armL: 8, foreL: 8 }), p({ thighL: 22, shinL: 22, armL: 165, foreL: 170, armR: 165, foreR: 170 })], undefined, { front: true, ms: 1200 }),
  }),
  ex({
    id: 'bw-bear-crawl', name: 'Bear hold', eq: 'bodyweight', pat: 'core', mus: ['core', 'shoulders', 'quads'], secs: 30, int: 2,
    cues: ['On hands and toes, knees an inch off the floor', 'Back flat as a table', 'Hands under shoulders, knees under hips', 'Breathe and hold'],
    mistakes: ['Hips high', 'Knees touching down'],
    easier: 'Knees down between holds', harder: 'Crawl forward and back',
    figure: fig([p({ torso: 90, head: 8, thighL: 0, shinL: -95, armL: 0, foreL: 0, lift: 0 }), p({ torso: 88, head: 8, thighL: 4, shinL: -86, armL: 0, foreL: 0 })]),
  }),
];

// ================================================================ MOBILITY, WARM-UP AND COOL-DOWN (bodyweight, 14)
const mobility: Exercise[] = [
  ex({
    id: 'mob-inchworm', name: 'Inchworm', eq: 'bodyweight', pat: 'core', mus: ['hamstrings', 'shoulders', 'core'], reps: [5, 8], int: 1, roles: ['warmup', 'main'],
    cues: ['Fold forward, hands to the floor', 'Walk the hands out to a plank', 'Walk them back to the feet', 'Roll up tall'],
    mistakes: ['Rushing', 'Sagging plank'],
    easier: 'Bend the knees', harder: 'Add a push-up',
    figure: fig([p({ torso: 128, head: 10, thighL: 2, shinL: 2, armL: 0, foreL: 0 }), plank(66, 0, 0)]),
  }),
  ex({
    id: 'mob-worlds-greatest', name: "World's greatest stretch", eq: 'bodyweight', pat: 'lunge', mus: ['hips', 'hamstrings', 'upper back'], reps: [4, 6], int: 1, uni: true, roles: ['warmup', 'cooldown'],
    cues: ['Long lunge, hand down inside the front foot', 'Elbow towards the instep', 'Rotate and reach to the ceiling', 'Switch sides'],
    mistakes: ['Back knee bent', 'Rushing the rotation'],
    easier: 'Back knee down', harder: 'Add a hamstring straightening',
    figure: fig([p({ torso: 70, head: 10, thighL: 92, shinL: 0, thighR: -60, shinR: -60, armL: 0, foreL: 0, armR: 0, foreR: 0 }), p({ torso: 70, head: -20, thighL: 92, shinL: 0, thighR: -60, shinR: -60, armL: 0, foreL: 0, armR: 175, foreR: 175 })]),
  }),
  ex({
    id: 'mob-cat-cow', name: 'Cat–cow', eq: 'bodyweight', pat: 'core', mus: ['back', 'core'], reps: [6, 10], int: 1, roles: ['warmup', 'cooldown'],
    cues: ['Hands under shoulders, knees under hips', 'Round the spine up, chin to chest', 'Then drop the belly, look up', 'Move with the breath'],
    mistakes: ['Moving only the neck', 'Rushing'],
    easier: 'Smaller range', harder: 'Add a hip circle',
    figure: fig([allFours({ head: 40, torso: 84 }), allFours({ head: -30, torso: 96 })]),
  }),
  ex({
    id: 'mob-leg-swing', name: 'Leg swings', eq: 'bodyweight', pat: 'lunge', mus: ['hips', 'hamstrings'], reps: [10, 15], int: 1, uni: true, roles: ['warmup'],
    cues: ['Hold a wall or post', 'Swing one leg forward and back', 'Stay tall, relaxed', 'Switch legs'],
    mistakes: ['Leaning with the swing', 'Forcing the range'],
    easier: 'Smaller swings', harder: 'Side-to-side swings',
    figure: fig([p({ thighL: 70, shinL: 60, armR: 70, foreR: 70 }), p({ thighL: -40, shinL: -40, armR: 70, foreR: 70 })]),
  }),
  ex({
    id: 'mob-arm-circles', name: 'Arm circles', eq: 'bodyweight', pat: 'push', mus: ['shoulders'], secs: 30, int: 1, roles: ['warmup'],
    cues: ['Arms out to the sides', 'Small circles growing bigger', 'Reverse halfway', 'Shoulders down'],
    mistakes: ['Shrugging', 'Arching the back'],
    easier: 'One arm at a time', harder: 'Bigger, slower circles',
    figure: fig([p({ armL: 70, foreL: 70 }), p({ armL: 110, foreL: 110 }), p({ armL: 90, foreL: 90 })], undefined, { front: true }),
  }),
  ex({
    id: 'mob-deep-squat', name: 'Deep squat hold', eq: 'bodyweight', pat: 'squat', mus: ['hips', 'ankles', 'back'], secs: 40, int: 1, roles: ['warmup', 'cooldown', 'main'],
    cues: ['Sit as low as you can, heels down', 'Elbows push the knees out', 'Chest tall', 'Breathe slowly'],
    mistakes: ['Heels lifting', 'Rounding hard'],
    easier: 'Hold onto something', harder: 'Gentle side-to-side shifts',
    figure: fig([squatBottom({ torso: 26, thighL: 96, shinL: -34, armL: 40, foreL: 130 }), squatBottom({ torso: 20, thighL: 98, shinL: -36, armL: 44, foreL: 140 })]),
  }),
  ex({
    id: 'mob-hip-flexor', name: 'Half-kneeling hip flexor stretch', eq: 'bodyweight', pat: 'lunge', mus: ['hip flexors', 'quads'], secs: 40, int: 1, uni: true, roles: ['cooldown'],
    cues: ['One knee down, front foot flat', 'Squeeze the glute of the back leg', 'Shift the hips gently forward', 'Switch sides halfway'],
    mistakes: ['Arching the lower back', 'Leaning the torso forward'],
    easier: 'Smaller shift', harder: 'Reach the arm overhead',
    figure: fig([p({ thighL: 90, shinL: 0, thighR: 0, shinR: -90 }), p({ thighL: 80, shinL: -12, thighR: -16, shinR: -96, armR: 170, foreR: 170 })]),
  }),
  ex({
    id: 'mob-child', name: "Child's pose", eq: 'bodyweight', pat: 'core', mus: ['back', 'hips', 'shoulders'], secs: 45, int: 1, roles: ['cooldown'],
    cues: ['Knees wide, sit back on the heels', 'Arms long in front', 'Forehead to the floor', 'Breathe into the back'],
    mistakes: ['Forcing the hips down'],
    easier: 'Pillow under the hips', harder: 'Walk the hands to each side',
    figure: fig([p({ torso: 118, head: 6, thighL: 78, shinL: -90, armL: 98, foreL: 98 }), p({ torso: 126, head: 6, thighL: 80, shinL: -90, armL: 94, foreL: 94 })]),
  }),
  ex({
    id: 'mob-forward-fold', name: 'Seated forward fold', eq: 'bodyweight', pat: 'hinge', mus: ['hamstrings', 'back'], secs: 45, int: 1, roles: ['cooldown'],
    cues: ['Sit tall, legs straight', 'Hinge forward from the hips', 'Reach for the shins or feet', 'Relax and breathe'],
    mistakes: ['Rounding from the neck only', 'Bouncing'],
    easier: 'Bend the knees', harder: 'Band around the feet',
    figure: fig([p({ torso: 20, thighL: 90, shinL: 90, armL: 80, foreL: 80 }), p({ torso: 62, thighL: 90, shinL: 90, armL: 70, foreL: 76 })]),
  }),
  ex({
    id: 'mob-figure-four', name: 'Figure-four stretch', eq: 'bodyweight', pat: 'hinge', mus: ['glutes', 'hips'], secs: 40, int: 1, uni: true, roles: ['cooldown'],
    cues: ['Lie on your back, ankle over the opposite knee', 'Pull the bottom thigh towards you', 'Keep the head down', 'Switch sides halfway'],
    mistakes: ['Lifting the head and shoulders', 'Forcing it'],
    easier: 'Keep the bottom foot on the floor', harder: 'Gently press the top knee away',
    figure: fig([supine({ thighL: 150, shinL: 20, thighR: 140, shinR: 80, armL: 150, foreL: 160 }), supine({ thighL: 165, shinL: 40, thighR: 160, shinR: 95, armL: 155, foreL: 170 })]),
  }),
  ex({
    id: 'mob-bird-dog', name: 'Bird dog', eq: 'bodyweight', pat: 'core', mus: ['core', 'back', 'glutes'], reps: [6, 10], int: 1, uni: true, roles: ['warmup', 'main', 'cooldown'],
    cues: ['Hands under shoulders, knees under hips', 'Reach one arm and the opposite leg long', 'Hips stay square, back flat', 'Pause, return, switch'],
    mistakes: ['Arching the back as the leg lifts', 'Hips rolling open', 'Rushing'],
    easier: 'Leg only', harder: 'Elbow to knee between reps',
    figure: fig([allFours(), allFours({ thighR: -90, shinR: -90, armL: 180, foreL: 180 })]),
  }),
  ex({
    id: 'mob-open-book', name: 'Open book', eq: 'bodyweight', pat: 'core', mus: ['upper back', 'chest'], reps: [5, 8], int: 1, uni: true, roles: ['warmup', 'cooldown'],
    cues: ['Lie on your side, knees bent to 90°', 'Arms straight out in front, palms together', 'Open the top arm across to the other side', 'Eyes follow the hand, knees stay down'],
    mistakes: ['Knees lifting apart', 'Forcing the shoulder to the floor'],
    easier: 'Smaller arc', harder: 'Hold each opening for a breath',
    figure: fig([p({ torso: -90, thighL: 180, shinL: 90, armL: 0, foreL: 0, head: 0 }), p({ torso: -90, thighL: 180, shinL: 90, armL: 0, foreL: 0, armR: 180, foreR: 180, head: 0 })]),
  }),
  ex({
    id: 'mob-quad-stretch', name: 'Standing quad stretch', eq: 'bodyweight', pat: 'lunge', mus: ['quads', 'hip flexors'], secs: 40, int: 1, uni: true, roles: ['cooldown'],
    cues: ['Hold a wall or post', 'Pull one heel towards the glute', 'Knees together, hips tucked under', 'Switch legs halfway'],
    mistakes: ['Arching the back', 'Knee drifting forward or out'],
    easier: 'Lying on your side', harder: 'Gently push the hips forward',
    figure: fig([p({ thighL: -6, shinL: -170, armL: -20, foreL: -20, armR: 70, foreR: 70 }), p({ thighL: -12, shinL: -172, armL: -26, foreL: -24, armR: 70, foreR: 70 })]),
  }),
  ex({
    id: 'mob-calf-stretch', name: 'Calf stretch', eq: 'bodyweight', pat: 'lunge', mus: ['calves', 'ankles'], secs: 40, int: 1, uni: true, roles: ['cooldown', 'warmup'],
    cues: ['Hands on a wall, one foot back', 'Back heel down, back leg straight', 'Lean in until the calf stretches', 'Switch legs halfway'],
    mistakes: ['Back heel lifting', 'Toes turned out'],
    easier: 'Shorter step back', harder: 'Bend the back knee for the lower calf',
    figure: fig([p({ torso: 22, thighL: 30, shinL: 0, thighR: -26, shinR: -26, armL: 90, foreL: 90 }), p({ torso: 28, thighL: 36, shinL: 6, thighR: -30, shinR: -30, armL: 96, foreL: 96 })]),
  }),
];

export const BUILTIN: Exercise[] = [...kettlebell, ...dumbbells, ...bands, ...trx, ...ropes, ...bodyweight, ...mobility];

export const BUILTIN_BY_ID: Map<string, Exercise> = new Map(BUILTIN.map((e) => [e.id, e]));
