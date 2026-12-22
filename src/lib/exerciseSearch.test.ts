import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '@/data/exercises';
import { filterExercises } from './exerciseSearch';

describe('filterExercises', () => {
  it('ranks exact and prefix name matches before substring matches', () => {
    const res = filterExercises(SEED_EXERCISES, { query: 'deadlift' });
    expect(res[0]?.name).toBe('Deadlift');
    expect(res.some((e) => e.name === 'Romanian Deadlift')).toBe(true);
    expect(res.some((e) => e.name === 'Bench Press')).toBe(false);
  });

  it('expands common gym abbreviations like rdl, ohp, db, and tgu', () => {
    const rdl = filterExercises(SEED_EXERCISES, { query: 'rdl' });
    expect(rdl.map((e) => e.name)).toContain('Romanian Deadlift');
    expect(rdl.map((e) => e.name)).toContain('Dumbbell Romanian Deadlift');

    const ohp = filterExercises(SEED_EXERCISES, { query: 'ohp' });
    expect(ohp[0]?.name).toBe('Overhead Press');

    const dbIncline = filterExercises(SEED_EXERCISES, { query: 'incline db' });
    expect(dbIncline.map((e) => e.name)).toContain('Incline Dumbbell Press');

    const tgu = filterExercises(SEED_EXERCISES, { query: 'tgu' });
    expect(tgu[0]?.name).toBe('Turkish Get-Up');
  });

  it('matches across equipment and muscle filters', () => {
    const cableBack = filterExercises(SEED_EXERCISES, {
      query: 'cable',
      muscle: 'lats',
    });
    expect(cableBack.length).toBeGreaterThan(0);
    expect(cableBack.every((e) => e.equipment === 'cable' || e.name.toLowerCase().includes('cable'))).toBe(true);
  });
});
