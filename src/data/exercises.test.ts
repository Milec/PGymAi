import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/db';
import { syncSeedExercises } from '@/db/seed';
import { SEED_EXERCISES } from './exercises';
import { EQUIPMENT, MUSCLE_GROUPS, PATTERNS } from './muscles';

describe('SEED_EXERCISES catalog integrity', () => {
  it('has unique ids and unique case-insensitive names', () => {
    const ids = new Set<string>();
    const names = new Set<string>();
    for (const ex of SEED_EXERCISES) {
      expect(ex.id).toBeTruthy();
      expect(ids.has(ex.id), `duplicate id: ${ex.id}`).toBe(false);
      ids.add(ex.id);

      const lower = ex.name.toLowerCase();
      expect(names.has(lower), `duplicate name: ${ex.name}`).toBe(false);
      names.add(lower);
    }
  });

  it('uses valid equipment, movement patterns, categories, and muscle groups', () => {
    const validEquip = new Set<string>(EQUIPMENT);
    const validPatterns = new Set<string>(PATTERNS);
    const validMuscles = new Set<string>(MUSCLE_GROUPS);

    for (const ex of SEED_EXERCISES) {
      expect(validEquip.has(ex.equipment), `invalid equipment on ${ex.name}`).toBe(true);
      expect(validPatterns.has(ex.pattern), `invalid pattern on ${ex.name}`).toBe(true);
      expect(['compound', 'isolation']).toContain(ex.category);
      expect(ex.primaryMuscles.length, `missing primaryMuscles on ${ex.name}`).toBeGreaterThan(0);
      for (const m of [...ex.primaryMuscles, ...ex.secondaryMuscles]) {
        expect(validMuscles.has(m), `invalid muscle ${m} on ${ex.name}`).toBe(true);
      }
    }
  });

  it('includes key gym staples added in the catalog audit', () => {
    const names = new Set(SEED_EXERCISES.map((e) => e.name));
    const mustHave = [
      'Dumbbell Romanian Deadlift',
      'Single-Leg Romanian Deadlift',
      'Pendulum Squat',
      'Smith Machine Incline Bench Press',
      'Pause Bench Press',
      'Assisted Dip',
      'Weighted Pull-Up',
      'Machine Lateral Raise',
      'Cable Rear Delt Fly',
      'Band Pull-Apart',
      'Chest-Supported T-Bar Row',
      'Bayesian Cable Curl',
      'Machine Preacher Curl',
      'Crunch',
      'Machine Ab Crunch',
      'Hanging Knee Raise',
      'Turkish Get-Up',
      'Tibialis Raise',
    ];
    for (const name of mustHave) {
      expect(names.has(name), `expected staple missing: ${name}`).toBe(true);
    }
  });
});

describe('syncSeedExercises backfill', () => {
  beforeEach(async () => {
    await db.exercises.clear();
  });

  it('backfills newly added built-in exercises without touching custom exercises', async () => {
    // Simulate an existing user DB with only the first 5 exercises plus a custom one.
    await db.exercises.bulkPut([
      ...SEED_EXERCISES.slice(0, 5),
      {
        id: 'custom-my-lift',
        name: 'My Custom Lift',
        primaryMuscles: ['chest'],
        secondaryMuscles: [],
        equipment: 'cable',
        pattern: 'isolation',
        category: 'isolation',
        bigLift: false,
        custom: true,
      },
    ]);

    const added = await syncSeedExercises();
    expect(added).toBe(SEED_EXERCISES.length - 5);

    const total = await db.exercises.count();
    expect(total).toBe(SEED_EXERCISES.length + 1);
    expect(await db.exercises.get('custom-my-lift')).toBeTruthy();

    // Second run is a no-op.
    expect(await syncSeedExercises()).toBe(0);
  });
});
