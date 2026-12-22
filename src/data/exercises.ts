import type { Equipment, MovementPattern, MuscleGroup } from './muscles';

export interface SeedExercise {
  id: string;
  name: string;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  equipment: Equipment;
  pattern: MovementPattern;
  category: 'compound' | 'isolation';
  bigLift: boolean;
  standardKey?: string;
  custom?: boolean;
}

function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

type E = [
  name: string,
  equipment: Equipment,
  pattern: MovementPattern,
  category: 'compound' | 'isolation',
  primary: MuscleGroup[],
  secondary: MuscleGroup[],
  big?: boolean,
  standardKey?: string,
];

function e(...args: E): SeedExercise {
  const [name, equipment, pattern, category, primary, secondary, big, standardKey] = args;
  return {
    id: slug(name),
    name,
    equipment,
    pattern,
    category,
    primaryMuscles: primary,
    secondaryMuscles: secondary,
    bigLift: !!big,
    standardKey,
  };
}

const list: SeedExercise[] = [
  // Big barbell lifts (strength-standard eligible)
  e('Back Squat', 'barbell', 'squat', 'compound', ['quads', 'glutes'], ['hamstrings', 'lower-back', 'abs'], true, 'back-squat'),
  e('Front Squat', 'barbell', 'squat', 'compound', ['quads'], ['glutes', 'abs', 'upper-back'], true, 'front-squat'),
  e('Bench Press', 'barbell', 'horizontal-push', 'compound', ['chest'], ['triceps', 'shoulders'], true, 'bench-press'),
  e('Deadlift', 'barbell', 'hinge', 'compound', ['glutes', 'hamstrings', 'lower-back'], ['quads', 'traps', 'forearms'], true, 'deadlift'),
  e('Overhead Press', 'barbell', 'vertical-push', 'compound', ['shoulders'], ['triceps', 'traps', 'abs'], true, 'overhead-press'),
  e('Barbell Row', 'barbell', 'horizontal-pull', 'compound', ['upper-back', 'lats'], ['biceps', 'rear-delts', 'lower-back'], true, 'barbell-row'),

  // ---- Squat / quad ----
  e('Box Squat', 'barbell', 'squat', 'compound', ['quads', 'glutes'], ['hamstrings']),
  e('Pause Squat', 'barbell', 'squat', 'compound', ['quads', 'glutes'], ['hamstrings', 'abs']),
  e('Safety Bar Squat', 'barbell', 'squat', 'compound', ['quads', 'glutes'], ['upper-back']),
  e('Goblet Squat', 'dumbbell', 'squat', 'compound', ['quads', 'glutes'], ['abs']),
  e('Hack Squat', 'machine', 'squat', 'compound', ['quads'], ['glutes']),
  e('Leg Press', 'machine', 'squat', 'compound', ['quads', 'glutes'], ['hamstrings']),
  e('Smith Machine Squat', 'smith', 'squat', 'compound', ['quads', 'glutes'], ['hamstrings']),
  e('Bulgarian Split Squat', 'dumbbell', 'lunge', 'compound', ['quads', 'glutes'], ['hamstrings', 'adductors']),
  e('Walking Lunge', 'dumbbell', 'lunge', 'compound', ['quads', 'glutes'], ['hamstrings']),
  e('Reverse Lunge', 'dumbbell', 'lunge', 'compound', ['glutes', 'quads'], ['hamstrings']),
  e('Step Up', 'dumbbell', 'lunge', 'compound', ['quads', 'glutes'], ['hamstrings']),
  e('Sissy Squat', 'bodyweight', 'squat', 'isolation', ['quads'], []),
  e('Leg Extension', 'machine', 'isolation', 'isolation', ['quads'], []),
  e('Pistol Squat', 'bodyweight', 'squat', 'compound', ['quads', 'glutes'], ['abs']),
  e('Zercher Squat', 'barbell', 'squat', 'compound', ['quads', 'glutes'], ['upper-back', 'abs']),

  // ---- Hinge / posterior chain ----
  e('Romanian Deadlift', 'barbell', 'hinge', 'compound', ['hamstrings', 'glutes'], ['lower-back', 'forearms']),
  e('Stiff-Leg Deadlift', 'barbell', 'hinge', 'compound', ['hamstrings'], ['glutes', 'lower-back']),
  e('Sumo Deadlift', 'barbell', 'hinge', 'compound', ['glutes', 'hamstrings'], ['adductors', 'quads', 'traps']),
  e('Trap Bar Deadlift', 'trap-bar', 'hinge', 'compound', ['glutes', 'quads'], ['hamstrings', 'traps']),
  e('Deficit Deadlift', 'barbell', 'hinge', 'compound', ['glutes', 'hamstrings'], ['quads', 'lower-back']),
  e('Rack Pull', 'barbell', 'hinge', 'compound', ['glutes', 'traps'], ['lower-back', 'forearms']),
  e('Good Morning', 'barbell', 'hinge', 'compound', ['hamstrings', 'lower-back'], ['glutes']),
  e('Hip Thrust', 'barbell', 'hinge', 'compound', ['glutes'], ['hamstrings']),
  e('Glute Bridge', 'barbell', 'hinge', 'compound', ['glutes'], ['hamstrings']),
  e('Kettlebell Swing', 'kettlebell', 'hinge', 'compound', ['glutes', 'hamstrings'], ['lower-back', 'shoulders']),
  e('Back Extension', 'bodyweight', 'hinge', 'isolation', ['lower-back'], ['glutes', 'hamstrings']),
  e('Lying Leg Curl', 'machine', 'isolation', 'isolation', ['hamstrings'], ['calves']),
  e('Seated Leg Curl', 'machine', 'isolation', 'isolation', ['hamstrings'], []),
  e('Nordic Curl', 'bodyweight', 'isolation', 'isolation', ['hamstrings'], ['glutes']),
  e('Cable Pull-Through', 'cable', 'hinge', 'compound', ['glutes', 'hamstrings'], ['lower-back']),

  // ---- Horizontal push (chest) ----
  e('Incline Bench Press', 'barbell', 'horizontal-push', 'compound', ['chest', 'shoulders'], ['triceps']),
  e('Decline Bench Press', 'barbell', 'horizontal-push', 'compound', ['chest'], ['triceps']),
  e('Close-Grip Bench Press', 'barbell', 'horizontal-push', 'compound', ['triceps', 'chest'], ['shoulders']),
  e('Dumbbell Bench Press', 'dumbbell', 'horizontal-push', 'compound', ['chest'], ['triceps', 'shoulders']),
  e('Incline Dumbbell Press', 'dumbbell', 'horizontal-push', 'compound', ['chest', 'shoulders'], ['triceps']),
  e('Machine Chest Press', 'machine', 'horizontal-push', 'compound', ['chest'], ['triceps', 'shoulders']),
  e('Smith Machine Bench Press', 'smith', 'horizontal-push', 'compound', ['chest'], ['triceps']),
  e('Push-Up', 'bodyweight', 'horizontal-push', 'compound', ['chest'], ['triceps', 'shoulders', 'abs']),
  e('Dips', 'bodyweight', 'horizontal-push', 'compound', ['chest', 'triceps'], ['shoulders']),
  e('Dumbbell Fly', 'dumbbell', 'isolation', 'isolation', ['chest'], ['shoulders']),
  e('Cable Fly', 'cable', 'isolation', 'isolation', ['chest'], ['shoulders']),
  e('Pec Deck', 'machine', 'isolation', 'isolation', ['chest'], []),
  e('Incline Cable Fly', 'cable', 'isolation', 'isolation', ['chest'], ['shoulders']),
  e('Svend Press', 'plate', 'isolation', 'isolation', ['chest'], []),

  // ---- Vertical push (shoulders) ----
  e('Seated Dumbbell Press', 'dumbbell', 'vertical-push', 'compound', ['shoulders'], ['triceps', 'traps']),
  e('Arnold Press', 'dumbbell', 'vertical-push', 'compound', ['shoulders'], ['triceps']),
  e('Push Press', 'barbell', 'vertical-push', 'compound', ['shoulders'], ['triceps', 'quads', 'glutes']),
  e('Machine Shoulder Press', 'machine', 'vertical-push', 'compound', ['shoulders'], ['triceps']),
  e('Landmine Press', 'barbell', 'vertical-push', 'compound', ['shoulders', 'chest'], ['triceps', 'abs']),
  e('Pike Push-Up', 'bodyweight', 'vertical-push', 'compound', ['shoulders'], ['triceps']),
  e('Lateral Raise', 'dumbbell', 'isolation', 'isolation', ['shoulders'], []),
  e('Cable Lateral Raise', 'cable', 'isolation', 'isolation', ['shoulders'], []),
  e('Front Raise', 'dumbbell', 'isolation', 'isolation', ['shoulders'], []),
  e('Rear Delt Fly', 'dumbbell', 'isolation', 'isolation', ['rear-delts'], ['upper-back']),
  e('Reverse Pec Deck', 'machine', 'isolation', 'isolation', ['rear-delts'], ['upper-back']),
  e('Face Pull', 'cable', 'horizontal-pull', 'isolation', ['rear-delts', 'traps'], ['upper-back']),
  e('Upright Row', 'barbell', 'vertical-pull', 'compound', ['traps', 'shoulders'], ['biceps']),

  // ---- Vertical pull (back / lats) ----
  e('Pull-Up', 'bodyweight', 'vertical-pull', 'compound', ['lats', 'upper-back'], ['biceps', 'forearms']),
  e('Chin-Up', 'bodyweight', 'vertical-pull', 'compound', ['lats', 'biceps'], ['upper-back']),
  e('Lat Pulldown', 'cable', 'vertical-pull', 'compound', ['lats'], ['biceps', 'upper-back']),
  e('Close-Grip Pulldown', 'cable', 'vertical-pull', 'compound', ['lats'], ['biceps']),
  e('Neutral-Grip Pulldown', 'cable', 'vertical-pull', 'compound', ['lats'], ['biceps', 'upper-back']),
  e('Straight-Arm Pulldown', 'cable', 'isolation', 'isolation', ['lats'], ['triceps']),
  e('Assisted Pull-Up', 'machine', 'vertical-pull', 'compound', ['lats'], ['biceps']),

  // ---- Horizontal pull (rows) ----
  e('Pendlay Row', 'barbell', 'horizontal-pull', 'compound', ['upper-back', 'lats'], ['biceps', 'rear-delts']),
  e('T-Bar Row', 'barbell', 'horizontal-pull', 'compound', ['upper-back', 'lats'], ['biceps']),
  e('Dumbbell Row', 'dumbbell', 'horizontal-pull', 'compound', ['lats', 'upper-back'], ['biceps']),
  e('Chest-Supported Row', 'machine', 'horizontal-pull', 'compound', ['upper-back'], ['lats', 'biceps']),
  e('Seated Cable Row', 'cable', 'horizontal-pull', 'compound', ['upper-back', 'lats'], ['biceps', 'rear-delts']),
  e('Inverted Row', 'bodyweight', 'horizontal-pull', 'compound', ['upper-back'], ['lats', 'biceps']),
  e('Meadows Row', 'barbell', 'horizontal-pull', 'compound', ['lats', 'upper-back'], ['biceps']),
  e('Seal Row', 'barbell', 'horizontal-pull', 'compound', ['upper-back', 'lats'], ['biceps']),

  // ---- Traps ----
  e('Barbell Shrug', 'barbell', 'isolation', 'isolation', ['traps'], ['forearms']),
  e('Dumbbell Shrug', 'dumbbell', 'isolation', 'isolation', ['traps'], ['forearms']),
  e('Farmer Carry', 'dumbbell', 'carry', 'compound', ['traps', 'forearms'], ['abs', 'glutes']),

  // ---- Biceps ----
  e('Barbell Curl', 'barbell', 'isolation', 'isolation', ['biceps'], ['forearms']),
  e('EZ-Bar Curl', 'ez-bar', 'isolation', 'isolation', ['biceps'], ['forearms']),
  e('Dumbbell Curl', 'dumbbell', 'isolation', 'isolation', ['biceps'], ['forearms']),
  e('Hammer Curl', 'dumbbell', 'isolation', 'isolation', ['biceps', 'forearms'], []),
  e('Incline Dumbbell Curl', 'dumbbell', 'isolation', 'isolation', ['biceps'], []),
  e('Preacher Curl', 'ez-bar', 'isolation', 'isolation', ['biceps'], []),
  e('Cable Curl', 'cable', 'isolation', 'isolation', ['biceps'], ['forearms']),
  e('Concentration Curl', 'dumbbell', 'isolation', 'isolation', ['biceps'], []),
  e('Spider Curl', 'dumbbell', 'isolation', 'isolation', ['biceps'], []),

  // ---- Triceps ----
  e('Triceps Pushdown', 'cable', 'isolation', 'isolation', ['triceps'], []),
  e('Rope Pushdown', 'cable', 'isolation', 'isolation', ['triceps'], []),
  e('Overhead Triceps Extension', 'dumbbell', 'isolation', 'isolation', ['triceps'], []),
  e('Skull Crusher', 'ez-bar', 'isolation', 'isolation', ['triceps'], []),
  e('Cable Overhead Extension', 'cable', 'isolation', 'isolation', ['triceps'], []),
  e('Bench Dip', 'bodyweight', 'isolation', 'isolation', ['triceps'], ['chest']),
  e('Diamond Push-Up', 'bodyweight', 'horizontal-push', 'compound', ['triceps', 'chest'], ['shoulders']),
  e('Kickback', 'dumbbell', 'isolation', 'isolation', ['triceps'], []),

  // ---- Forearms ----
  e('Wrist Curl', 'barbell', 'isolation', 'isolation', ['forearms'], []),
  e('Reverse Wrist Curl', 'barbell', 'isolation', 'isolation', ['forearms'], []),
  e('Reverse Curl', 'ez-bar', 'isolation', 'isolation', ['forearms', 'biceps'], []),
  e('Wrist Roller', 'plate', 'isolation', 'isolation', ['forearms'], []),
  e('Dead Hang', 'bodyweight', 'carry', 'isolation', ['forearms'], ['lats']),

  // ---- Quads/Glutes accessory ----
  e('Cable Kickback', 'cable', 'isolation', 'isolation', ['glutes'], ['hamstrings']),
  e('Hip Abduction', 'machine', 'isolation', 'isolation', ['abductors', 'glutes'], []),
  e('Hip Adduction', 'machine', 'isolation', 'isolation', ['adductors'], []),
  e('Frog Pump', 'bodyweight', 'hinge', 'isolation', ['glutes'], []),

  // ---- Calves ----
  e('Standing Calf Raise', 'machine', 'isolation', 'isolation', ['calves'], []),
  e('Seated Calf Raise', 'machine', 'isolation', 'isolation', ['calves'], []),
  e('Leg Press Calf Raise', 'machine', 'isolation', 'isolation', ['calves'], []),
  e('Dumbbell Calf Raise', 'dumbbell', 'isolation', 'isolation', ['calves'], []),

  // ---- Abs / core ----
  e('Plank', 'bodyweight', 'core', 'isolation', ['abs'], ['obliques', 'lower-back']),
  e('Hanging Leg Raise', 'bodyweight', 'core', 'isolation', ['abs'], ['obliques']),
  e('Cable Crunch', 'cable', 'core', 'isolation', ['abs'], []),
  e('Ab Wheel Rollout', 'bodyweight', 'core', 'compound', ['abs'], ['lats', 'shoulders']),
  e('Russian Twist', 'plate', 'core', 'isolation', ['obliques', 'abs'], []),
  e('Sit-Up', 'bodyweight', 'core', 'isolation', ['abs'], []),
  e('Bicycle Crunch', 'bodyweight', 'core', 'isolation', ['abs', 'obliques'], []),
  e('Side Plank', 'bodyweight', 'core', 'isolation', ['obliques'], ['abs']),
  e('Dead Bug', 'bodyweight', 'core', 'isolation', ['abs'], []),
  e('Pallof Press', 'cable', 'core', 'isolation', ['obliques', 'abs'], []),
  e('Woodchopper', 'cable', 'core', 'isolation', ['obliques'], ['abs']),
  e('Toes to Bar', 'bodyweight', 'core', 'compound', ['abs'], ['lats', 'forearms']),
  e('Mountain Climber', 'bodyweight', 'core', 'compound', ['abs'], ['shoulders', 'quads']),

  // ---- Olympic / power ----
  e('Power Clean', 'barbell', 'olympic', 'compound', ['glutes', 'hamstrings', 'traps'], ['quads', 'shoulders']),
  e('Hang Clean', 'barbell', 'olympic', 'compound', ['traps', 'glutes'], ['hamstrings', 'shoulders']),
  e('Clean and Jerk', 'barbell', 'olympic', 'compound', ['glutes', 'shoulders', 'quads'], ['traps', 'hamstrings']),
  e('Snatch', 'barbell', 'olympic', 'compound', ['glutes', 'shoulders', 'traps'], ['hamstrings', 'quads']),
  e('Power Snatch', 'barbell', 'olympic', 'compound', ['glutes', 'traps', 'shoulders'], ['hamstrings']),
  e('Clean Pull', 'barbell', 'olympic', 'compound', ['traps', 'glutes'], ['hamstrings', 'forearms']),
  e('Push Jerk', 'barbell', 'olympic', 'compound', ['shoulders', 'quads'], ['triceps', 'glutes']),

  // ---- Conditioning / carries ----
  e('Suitcase Carry', 'dumbbell', 'carry', 'compound', ['obliques', 'forearms'], ['traps', 'abs']),
  e('Sled Push', 'machine', 'carry', 'compound', ['quads', 'glutes'], ['calves']),
  e('Battle Ropes', 'band', 'carry', 'compound', ['shoulders'], ['abs', 'forearms']),
  e('Burpee', 'bodyweight', 'core', 'compound', ['quads', 'chest'], ['shoulders', 'abs']),
  e('Box Jump', 'bodyweight', 'squat', 'compound', ['quads', 'glutes'], ['calves']),

  // ---- Extra dumbbell / machine variety ----
  e('Dumbbell Deadlift', 'dumbbell', 'hinge', 'compound', ['glutes', 'hamstrings'], ['lower-back']),
  e('Dumbbell Squat', 'dumbbell', 'squat', 'compound', ['quads', 'glutes'], ['hamstrings']),
  e('Dumbbell Overhead Press', 'dumbbell', 'vertical-push', 'compound', ['shoulders'], ['triceps']),
  e('Dumbbell Pullover', 'dumbbell', 'isolation', 'isolation', ['lats', 'chest'], ['triceps']),
  e('Cable Crossover', 'cable', 'isolation', 'isolation', ['chest'], ['shoulders']),
  e('Machine Row', 'machine', 'horizontal-pull', 'compound', ['upper-back', 'lats'], ['biceps']),
  e('Machine Rear Delt', 'machine', 'isolation', 'isolation', ['rear-delts'], []),
  e('Machine Bicep Curl', 'machine', 'isolation', 'isolation', ['biceps'], []),
  e('Machine Tricep Extension', 'machine', 'isolation', 'isolation', ['triceps'], []),
  e('Machine Abduction', 'machine', 'isolation', 'isolation', ['abductors'], []),
  e('Landmine Row', 'barbell', 'horizontal-pull', 'compound', ['lats', 'upper-back'], ['biceps']),
  e('Landmine Squat', 'barbell', 'squat', 'compound', ['quads', 'glutes'], ['abs']),
  e('Jefferson Curl', 'barbell', 'hinge', 'isolation', ['lower-back', 'hamstrings'], []),
  e('Copenhagen Plank', 'bodyweight', 'core', 'isolation', ['adductors'], ['obliques']),
  e('Reverse Hyper', 'machine', 'hinge', 'isolation', ['glutes', 'lower-back'], ['hamstrings']),
  e('Glute Ham Raise', 'bodyweight', 'hinge', 'compound', ['hamstrings', 'glutes'], ['calves']),
  e('Cable Row Single Arm', 'cable', 'horizontal-pull', 'compound', ['lats'], ['biceps', 'upper-back']),
  e('Incline Machine Press', 'machine', 'horizontal-push', 'compound', ['chest', 'shoulders'], ['triceps']),
  e('Cable Lateral Raise Single', 'cable', 'isolation', 'isolation', ['shoulders'], []),
  e('Zottman Curl', 'dumbbell', 'isolation', 'isolation', ['biceps', 'forearms'], []),
  e('Cable Hammer Curl', 'cable', 'isolation', 'isolation', ['biceps', 'forearms'], []),
  e('JM Press', 'barbell', 'horizontal-push', 'compound', ['triceps'], ['chest']),
  e('Tate Press', 'dumbbell', 'isolation', 'isolation', ['triceps'], []),
  e('Cable Woodchop Low', 'cable', 'core', 'isolation', ['obliques'], ['abs']),
  e('Hip Thrust Machine', 'machine', 'hinge', 'compound', ['glutes'], ['hamstrings']),
  e('Belt Squat', 'machine', 'squat', 'compound', ['quads', 'glutes'], ['hamstrings']),

  // ---- Expanded staples: Squat / quad / lunge ----
  e('Pendulum Squat', 'machine', 'squat', 'compound', ['quads', 'glutes'], ['hamstrings']),
  e('V-Squat', 'machine', 'squat', 'compound', ['quads', 'glutes'], ['hamstrings']),
  e('Overhead Squat', 'barbell', 'squat', 'compound', ['quads', 'glutes', 'shoulders'], ['abs', 'upper-back']),
  e('Single-Leg Press', 'machine', 'squat', 'compound', ['quads', 'glutes'], ['hamstrings']),
  e('Barbell Lunge', 'barbell', 'lunge', 'compound', ['quads', 'glutes'], ['hamstrings']),
  e('Barbell Split Squat', 'barbell', 'lunge', 'compound', ['quads', 'glutes'], ['hamstrings']),
  e('Smith Machine Split Squat', 'smith', 'lunge', 'compound', ['quads', 'glutes'], ['hamstrings']),
  e('Lateral Lunge', 'dumbbell', 'lunge', 'compound', ['quads', 'glutes', 'adductors'], ['hamstrings']),
  e('Curtsy Lunge', 'dumbbell', 'lunge', 'compound', ['glutes', 'quads'], ['adductors', 'abductors']),
  e('Wall Sit', 'bodyweight', 'squat', 'isolation', ['quads'], ['glutes']),
  e('Jump Squat', 'bodyweight', 'squat', 'compound', ['quads', 'glutes'], ['calves']),

  // ---- Expanded staples: Hinge / posterior chain / glutes ----
  e('Dumbbell Romanian Deadlift', 'dumbbell', 'hinge', 'compound', ['hamstrings', 'glutes'], ['lower-back', 'forearms']),
  e('Single-Leg Romanian Deadlift', 'dumbbell', 'hinge', 'compound', ['hamstrings', 'glutes'], ['lower-back', 'abs']),
  e('Smith Machine Romanian Deadlift', 'smith', 'hinge', 'compound', ['hamstrings', 'glutes'], ['lower-back']),
  e('Smith Machine Hip Thrust', 'smith', 'hinge', 'compound', ['glutes'], ['hamstrings']),
  e('Single-Leg Hip Thrust', 'bodyweight', 'hinge', 'compound', ['glutes'], ['hamstrings']),
  e('Kas Glute Bridge', 'barbell', 'hinge', 'compound', ['glutes'], ['hamstrings']),
  e('Standing Leg Curl', 'machine', 'isolation', 'isolation', ['hamstrings'], []),
  e('Block Pull', 'barbell', 'hinge', 'compound', ['glutes', 'hamstrings', 'lower-back'], ['traps', 'forearms']),
  e('Pause Deadlift', 'barbell', 'hinge', 'compound', ['glutes', 'hamstrings', 'lower-back'], ['quads', 'traps', 'forearms']),
  e('Snatch-Grip Deadlift', 'barbell', 'hinge', 'compound', ['hamstrings', 'glutes', 'upper-back'], ['lower-back', 'traps', 'forearms']),
  e('Glute Kickback Machine', 'machine', 'isolation', 'isolation', ['glutes'], ['hamstrings']),
  e('Standing Cable Hip Abduction', 'cable', 'isolation', 'isolation', ['abductors', 'glutes'], []),
  e('Banded Clamshell', 'band', 'isolation', 'isolation', ['abductors', 'glutes'], []),
  e('Monster Walk', 'band', 'carry', 'isolation', ['abductors', 'glutes'], []),

  // ---- Expanded staples: Chest / horizontal push ----
  e('Decline Dumbbell Press', 'dumbbell', 'horizontal-push', 'compound', ['chest'], ['triceps', 'shoulders']),
  e('Smith Machine Incline Bench Press', 'smith', 'horizontal-push', 'compound', ['chest', 'shoulders'], ['triceps']),
  e('Pause Bench Press', 'barbell', 'horizontal-push', 'compound', ['chest'], ['triceps', 'shoulders']),
  e('Spoto Press', 'barbell', 'horizontal-push', 'compound', ['chest'], ['triceps', 'shoulders']),
  e('Larsen Press', 'barbell', 'horizontal-push', 'compound', ['chest'], ['triceps', 'shoulders']),
  e('Floor Press', 'barbell', 'horizontal-push', 'compound', ['chest', 'triceps'], ['shoulders']),
  e('Dumbbell Floor Press', 'dumbbell', 'horizontal-push', 'compound', ['chest', 'triceps'], ['shoulders']),
  e('Incline Dumbbell Fly', 'dumbbell', 'isolation', 'isolation', ['chest'], ['shoulders']),
  e('Low-to-High Cable Fly', 'cable', 'isolation', 'isolation', ['chest'], ['shoulders']),
  e('High-to-Low Cable Fly', 'cable', 'isolation', 'isolation', ['chest'], ['shoulders']),
  e('Assisted Dip', 'machine', 'horizontal-push', 'compound', ['chest', 'triceps'], ['shoulders']),
  e('Weighted Dip', 'bodyweight', 'horizontal-push', 'compound', ['chest', 'triceps'], ['shoulders']),
  e('Incline Push-Up', 'bodyweight', 'horizontal-push', 'compound', ['chest'], ['triceps', 'shoulders']),
  e('Decline Push-Up', 'bodyweight', 'horizontal-push', 'compound', ['chest', 'shoulders'], ['triceps', 'abs']),

  // ---- Expanded staples: Shoulders / vertical push ----
  e('Seated Barbell Overhead Press', 'barbell', 'vertical-push', 'compound', ['shoulders'], ['triceps', 'traps']),
  e('Smith Machine Overhead Press', 'smith', 'vertical-push', 'compound', ['shoulders'], ['triceps']),
  e('Z Press', 'barbell', 'vertical-push', 'compound', ['shoulders'], ['triceps', 'abs']),
  e('Machine Lateral Raise', 'machine', 'isolation', 'isolation', ['shoulders'], []),
  e('Cable Rear Delt Fly', 'cable', 'isolation', 'isolation', ['rear-delts'], ['upper-back']),
  e('Cable Y-Raise', 'cable', 'isolation', 'isolation', ['shoulders', 'rear-delts'], ['traps']),
  e('Cable Front Raise', 'cable', 'isolation', 'isolation', ['shoulders'], []),
  e('Plate Front Raise', 'plate', 'isolation', 'isolation', ['shoulders'], []),
  e('Dumbbell Upright Row', 'dumbbell', 'vertical-pull', 'compound', ['traps', 'shoulders'], ['biceps']),
  e('Band Pull-Apart', 'band', 'horizontal-pull', 'isolation', ['rear-delts', 'upper-back'], ['traps']),
  e('Handstand Push-Up', 'bodyweight', 'vertical-push', 'compound', ['shoulders', 'triceps'], ['abs', 'traps']),
  e('Kettlebell Overhead Press', 'kettlebell', 'vertical-push', 'compound', ['shoulders'], ['triceps', 'abs']),
  e('Lu Raise', 'dumbbell', 'isolation', 'isolation', ['shoulders'], ['traps']),

  // ---- Expanded staples: Vertical pull / lats ----
  e('Weighted Pull-Up', 'bodyweight', 'vertical-pull', 'compound', ['lats', 'upper-back'], ['biceps', 'forearms']),
  e('Weighted Chin-Up', 'bodyweight', 'vertical-pull', 'compound', ['lats', 'biceps'], ['upper-back', 'forearms']),
  e('Wide-Grip Lat Pulldown', 'cable', 'vertical-pull', 'compound', ['lats', 'upper-back'], ['biceps']),
  e('Underhand Lat Pulldown', 'cable', 'vertical-pull', 'compound', ['lats', 'biceps'], ['upper-back']),
  e('Single-Arm Lat Pulldown', 'cable', 'vertical-pull', 'compound', ['lats'], ['biceps']),
  e('Machine Lat Pulldown', 'machine', 'vertical-pull', 'compound', ['lats'], ['biceps', 'upper-back']),
  e('Machine Pullover', 'machine', 'isolation', 'isolation', ['lats'], ['chest', 'triceps']),
  e('Muscle-Up', 'bodyweight', 'vertical-pull', 'compound', ['lats', 'chest', 'triceps'], ['upper-back', 'shoulders', 'abs']),

  // ---- Expanded staples: Rows / traps ----
  e('Chest-Supported T-Bar Row', 'machine', 'horizontal-pull', 'compound', ['upper-back', 'lats'], ['biceps', 'rear-delts']),
  e('Chest-Supported Dumbbell Row', 'dumbbell', 'horizontal-pull', 'compound', ['upper-back', 'lats'], ['biceps', 'rear-delts']),
  e('Wide-Grip Seated Cable Row', 'cable', 'horizontal-pull', 'compound', ['upper-back', 'rear-delts'], ['lats', 'biceps']),
  e('Kroc Row', 'dumbbell', 'horizontal-pull', 'compound', ['lats', 'upper-back'], ['forearms', 'biceps']),
  e('Gorilla Row', 'kettlebell', 'horizontal-pull', 'compound', ['lats', 'upper-back'], ['biceps', 'lower-back']),
  e('Renegade Row', 'dumbbell', 'horizontal-pull', 'compound', ['lats', 'abs'], ['upper-back', 'shoulders']),
  e('Cable Shrug', 'cable', 'isolation', 'isolation', ['traps'], ['forearms']),
  e('Trap Bar Shrug', 'trap-bar', 'isolation', 'isolation', ['traps'], ['forearms']),

  // ---- Expanded staples: Biceps ----
  e('Bayesian Cable Curl', 'cable', 'isolation', 'isolation', ['biceps'], []),
  e('Machine Preacher Curl', 'machine', 'isolation', 'isolation', ['biceps'], []),
  e('Dumbbell Preacher Curl', 'dumbbell', 'isolation', 'isolation', ['biceps'], []),
  e('Cross-Body Hammer Curl', 'dumbbell', 'isolation', 'isolation', ['biceps', 'forearms'], []),
  e('Drag Curl', 'barbell', 'isolation', 'isolation', ['biceps'], ['forearms']),
  e('Reverse Barbell Curl', 'barbell', 'isolation', 'isolation', ['forearms', 'biceps'], []),

  // ---- Expanded staples: Triceps ----
  e('Machine Dip', 'machine', 'horizontal-push', 'compound', ['triceps', 'chest'], ['shoulders']),
  e('Single-Arm Cable Pushdown', 'cable', 'isolation', 'isolation', ['triceps'], []),
  e('Cross-Body Cable Tricep Extension', 'cable', 'isolation', 'isolation', ['triceps'], []),
  e('EZ-Bar Overhead Triceps Extension', 'ez-bar', 'isolation', 'isolation', ['triceps'], []),
  e('Dumbbell Skull Crusher', 'dumbbell', 'isolation', 'isolation', ['triceps'], []),
  e('Cable Tricep Kickback', 'cable', 'isolation', 'isolation', ['triceps'], []),

  // ---- Expanded staples: Calves / lower leg ----
  e('Smith Machine Calf Raise', 'smith', 'isolation', 'isolation', ['calves'], []),
  e('Donkey Calf Raise', 'machine', 'isolation', 'isolation', ['calves'], []),
  e('Single-Leg Calf Raise', 'bodyweight', 'isolation', 'isolation', ['calves'], []),
  e('Tibialis Raise', 'bodyweight', 'isolation', 'isolation', ['calves'], []),

  // ---- Expanded staples: Abs / core ----
  e('Crunch', 'bodyweight', 'core', 'isolation', ['abs'], []),
  e('Machine Ab Crunch', 'machine', 'core', 'isolation', ['abs'], []),
  e('Hanging Knee Raise', 'bodyweight', 'core', 'isolation', ['abs'], ['obliques']),
  e("Captain's Chair Leg Raise", 'bodyweight', 'core', 'isolation', ['abs'], ['obliques']),
  e('Decline Sit-Up', 'bodyweight', 'core', 'isolation', ['abs'], ['obliques']),
  e('Reverse Crunch', 'bodyweight', 'core', 'isolation', ['abs'], []),
  e('Hollow Body Hold', 'bodyweight', 'core', 'isolation', ['abs'], ['obliques']),
  e('Dragon Flag', 'bodyweight', 'core', 'compound', ['abs'], ['lats', 'obliques']),
  e('L-Sit', 'bodyweight', 'core', 'compound', ['abs'], ['triceps', 'quads']),
  e('V-Up', 'bodyweight', 'core', 'isolation', ['abs'], []),
  e('Flutter Kicks', 'bodyweight', 'core', 'isolation', ['abs'], []),
  e('Bird Dog', 'bodyweight', 'core', 'isolation', ['abs', 'lower-back'], ['glutes']),
  e('Landmine Rotation', 'barbell', 'core', 'compound', ['obliques', 'abs'], ['shoulders']),

  // ---- Expanded staples: Olympic / kettlebell / conditioning ----
  e('Clean', 'barbell', 'olympic', 'compound', ['glutes', 'quads', 'traps'], ['hamstrings', 'shoulders']),
  e('Split Jerk', 'barbell', 'olympic', 'compound', ['shoulders', 'quads'], ['triceps', 'glutes']),
  e('Hang Snatch', 'barbell', 'olympic', 'compound', ['glutes', 'traps', 'shoulders'], ['hamstrings', 'quads']),
  e('Snatch Pull', 'barbell', 'olympic', 'compound', ['traps', 'glutes', 'hamstrings'], ['lower-back', 'forearms']),
  e('Turkish Get-Up', 'kettlebell', 'core', 'compound', ['shoulders', 'abs', 'glutes'], ['quads', 'triceps']),
  e('Kettlebell Clean', 'kettlebell', 'olympic', 'compound', ['glutes', 'hamstrings', 'traps'], ['forearms', 'shoulders']),
  e('Kettlebell Snatch', 'kettlebell', 'olympic', 'compound', ['glutes', 'shoulders', 'traps'], ['hamstrings', 'forearms']),
  e('Barbell Thruster', 'barbell', 'squat', 'compound', ['quads', 'shoulders', 'glutes'], ['triceps', 'abs']),
  e('Sled Pull', 'machine', 'carry', 'compound', ['hamstrings', 'quads', 'glutes'], ['calves', 'upper-back']),
  e('Overhead Carry', 'kettlebell', 'carry', 'compound', ['shoulders', 'abs'], ['traps', 'triceps']),
  e('Trap Bar Carry', 'trap-bar', 'carry', 'compound', ['traps', 'forearms'], ['abs', 'glutes', 'quads']),
  e('Broad Jump', 'bodyweight', 'squat', 'compound', ['glutes', 'quads'], ['hamstrings', 'calves']),
];

export const SEED_EXERCISES: SeedExercise[] = list;
export const SEED_EXERCISE_COUNT = list.length;
