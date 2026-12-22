import { MUSCLE_LABEL, type Equipment, type MuscleGroup } from '@/data/muscles';
import type { Exercise } from '@/db/types';

/** Common gym shorthand expanded during search so queries like "rdl", "ohp",
 * or "db bench" find the expected lifts immediately. */
const QUERY_ALIASES: Record<string, string> = {
  db: 'dumbbell',
  bb: 'barbell',
  kb: 'kettlebell',
  bw: 'bodyweight',
  ez: 'ez-bar',
  ohp: 'overhead press',
  rdl: 'romanian deadlift',
  sldl: 'stiff-leg deadlift',
  cgbp: 'close-grip bench press',
  bss: 'bulgarian split squat',
  ghr: 'glute ham raise',
  tgu: 'turkish get-up',
};

function expandQuery(raw: string): string[] {
  const words = raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const out: string[] = [];
  for (const w of words) {
    const expanded = QUERY_ALIASES[w];
    if (expanded) out.push(...expanded.split(/\s+/));
    else out.push(w);
  }
  return out;
}

function searchScore(ex: Exercise, rawQuery: string, tokens: string[]): number {
  const name = ex.name.toLowerCase();
  const normalizedName = name.replace(/[-']/g, ' ');
  const raw = rawQuery.trim().toLowerCase();
  const expandedPhrase = tokens.join(' ');

  if (name === raw || name === expandedPhrase) return 0;
  if (name.startsWith(raw) || name.startsWith(expandedPhrase)) return 1;
  if (name.includes(raw) || normalizedName.includes(expandedPhrase)) return 2;

  const allInName = tokens.every((t) => name.includes(t) || normalizedName.includes(t));
  if (allInName) return 3;

  const haystack = [
    name,
    normalizedName,
    ex.equipment,
    ex.equipment.replace(/-/g, ' '),
    ex.pattern.replace(/-/g, ' '),
    ...ex.primaryMuscles.map((m) => MUSCLE_LABEL[m].toLowerCase()),
    ...ex.secondaryMuscles.map((m) => MUSCLE_LABEL[m].toLowerCase()),
  ].join(' ');

  if (tokens.every((t) => haystack.includes(t))) return 4;
  return -1;
}

export interface ExerciseFilterOptions {
  query: string;
  muscle?: MuscleGroup | 'all';
  equipment?: Equipment | 'all';
  limit?: number;
}

/**
 * Filter and relevance-rank exercises by text query (with gym-shorthand
 * expansion), muscle group, and equipment.
 */
export function filterExercises(
  exercises: Exercise[],
  { query, muscle = 'all', equipment = 'all', limit }: ExerciseFilterOptions,
): Exercise[] {
  const trimmed = query.trim();
  const tokens = trimmed ? expandQuery(trimmed) : [];

  const matches: { ex: Exercise; score: number }[] = [];
  for (const ex of exercises) {
    if (
      muscle !== 'all' &&
      !ex.primaryMuscles.includes(muscle) &&
      !ex.secondaryMuscles.includes(muscle)
    ) {
      continue;
    }
    if (equipment !== 'all' && ex.equipment !== equipment) continue;

    if (tokens.length === 0) {
      matches.push({ ex, score: 0 });
    } else {
      const score = searchScore(ex, trimmed, tokens);
      if (score >= 0) matches.push({ ex, score });
    }
  }

  matches.sort((a, b) => a.score - b.score || a.ex.name.localeCompare(b.ex.name));
  const sorted = matches.map((m) => m.ex);
  return limit ? sorted.slice(0, limit) : sorted;
}
