import { SEED_EXERCISES } from '@/data/exercises';
import { db } from './db';
import type { Profile } from './types';

export const DEFAULT_PROFILE: Profile = {
  id: 'me',
  sex: 'unspecified',
  bodyweightKg: 80,
  units: 'kg',
  restDefaultSec: 120,
};

let seedingInFlight: Promise<void> | null = null;

/** Seed the exercise library + default profile on first run. Idempotent and
 * safe against concurrent callers (e.g. React StrictMode double-invoke). */
export function ensureSeeded(): Promise<void> {
  if (!seedingInFlight) {
    seedingInFlight = doSeed().catch((err) => {
      seedingInFlight = null; // allow a retry on failure
      throw err;
    });
  }
  return seedingInFlight;
}

/** Backfill any missing built-in exercises without disturbing existing or custom entries. */
export async function syncSeedExercises(): Promise<number> {
  const existingKeys = new Set(await db.exercises.toCollection().primaryKeys());
  const missing = SEED_EXERCISES.filter((ex) => !existingKeys.has(ex.id));
  if (missing.length > 0) {
    await db.exercises.bulkPut(missing);
  }
  return missing.length;
}

async function doSeed(): Promise<void> {
  await syncSeedExercises();
  const profile = await db.profile.get('me');
  if (!profile) {
    await db.profile.put(DEFAULT_PROFILE);
  }
}
