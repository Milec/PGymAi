/**
 * STRIDE AI Agent Protocol (Remote MCP over Streamable HTTP + REST API).
 *
 * Pure Web-Standard TypeScript (no Deno/Node-only imports) so the exact same
 * handler runs inside the Supabase Edge Function AND under Vitest unit tests.
 *
 * Capabilities:
 * - Read: profile, workouts, exercise history, nutrition, hydration, programs, plans, full export.
 * - Non-destructive write (create/update only, no deletes): food_logs, foods, water_logs, workouts, plans.
 */

export type AgentSection =
  | 'profile'
  | 'workouts'
  | 'programs'
  | 'custom_exercises'
  | 'plans'
  | 'food_logs'
  | 'foods'
  | 'water_logs';

export type WritableEntity = 'food_logs' | 'foods' | 'water_logs' | 'workouts' | 'plans';

export const ALL_SECTIONS: readonly AgentSection[] = [
  'profile',
  'workouts',
  'programs',
  'custom_exercises',
  'plans',
  'food_logs',
  'foods',
  'water_logs',
] as const;

export interface AgentMacroSet {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  // Backwards-compatible aliases if older test fixtures or external records omit the G suffix
  protein?: number;
  carbs?: number;
  fat?: number;
}

export interface AgentProfile {
  id?: string;
  name?: string;
  sex?: string;
  bodyweightKg?: number;
  heightCm?: number;
  age?: number;
  units?: 'kg' | 'lb';
  restDefaultSec?: number;
  prs?: Record<string, number>;
  nutrition?: {
    targets?: AgentMacroSet;
    auto?: Record<string, unknown>;
  };
  hydration?: {
    targetMl?: number;
    auto?: boolean;
    mode?: string;
  };
  updatedAt?: number;
}

export interface AgentLoggedSet {
  id: string;
  weightKg: number;
  reps: number;
  rpe?: number;
  completed: boolean;
  notes?: string;
  targetReps?: number | [number, number];
  targetText?: string;
}

export interface AgentWorkoutEntry {
  id: string;
  exerciseId: string;
  sets: AgentLoggedSet[];
  notes?: string;
}

export interface AgentWorkout {
  id: string;
  startedAt: number;
  finishedAt?: number;
  title: string;
  entries: AgentWorkoutEntry[];
  programId?: string;
  weekIndex?: number;
  dayIndex?: number;
  bodyweightKgAtTime?: number;
  updatedAt?: number;
}

export interface AgentCustomExercise {
  id: string;
  name: string;
  primaryMuscles?: string[];
  secondaryMuscles?: string[];
  equipment?: string;
  pattern?: string;
  category?: string;
  custom?: boolean;
  updatedAt?: number;
}

export interface AgentProgram {
  id: string;
  name: string;
  author?: string;
  description?: string;
  units?: 'kg' | 'lb';
  data?: unknown;
  importedAt?: number;
  active?: boolean;
  updatedAt?: number;
}

export interface AgentPlan {
  id: string;
  name: string;
  exercises: Array<{
    id: string;
    exerciseId: string;
    sets: number;
    reps?: number;
    weightKg?: number;
  }>;
  createdAt?: number;
  lastUsedAt?: number;
  updatedAt?: number;
}

export interface AgentFoodLog {
  id: string;
  date: string;
  meal: 'breakfast' | 'lunch' | 'dinner' | 'snacks';
  name: string;
  brand?: string;
  per100: AgentMacroSet;
  amountG: number;
  servingG?: number;
  barcode?: string;
  loggedAt: number;
  updatedAt?: number;
}

export interface AgentSavedFood {
  id: string;
  name: string;
  brand?: string;
  barcode?: string;
  per100: AgentMacroSet;
  servingG?: number;
  custom?: boolean;
  lastUsedAt?: number;
  updatedAt?: number;
}

export interface AgentWaterLog {
  id: string;
  date: string;
  ml: number;
  loggedAt: number;
  updatedAt?: number;
}

export interface AgentSnapshot {
  schemaVersion: number;
  readOnly?: boolean;
  generatedAt: string;
  profile?: AgentProfile | null;
  workouts?: AgentWorkout[];
  programs?: AgentProgram[];
  custom_exercises?: AgentCustomExercise[];
  plans?: AgentPlan[];
  food_logs?: AgentFoodLog[];
  foods?: AgentSavedFood[];
  water_logs?: AgentWaterLog[];
}

export interface ReadQuery {
  sections?: AgentSection[];
  since?: number;
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
}

export interface WriteResult {
  ok: boolean;
  entity: WritableEntity;
  id: string;
  updatedAt: number;
  record: Record<string, unknown>;
}

export type DataFetcher = (token: string, query: ReadQuery) => Promise<AgentSnapshot>;
export type DataWriter = (
  token: string,
  entity: WritableEntity,
  record: Record<string, unknown>,
) => Promise<WriteResult>;

export interface AgentHandlerOptions {
  publicBaseUrl?: string;
  writeData?: DataWriter;
}

export class AgentAuthError extends Error {
  constructor(message = 'Invalid or revoked agent token') {
    super(message);
    this.name = 'AgentAuthError';
  }
}

export class AgentBadRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AgentBadRequestError';
  }
}

// ---------------------------------------------------------------------------
// Formatting, Unit Conversion & Analytics Helpers
// ---------------------------------------------------------------------------

const KG_TO_LB = 2.2046226218;
const LB_TO_KG = 1 / KG_TO_LB;
const OZ_TO_ML = 29.5735295625;
const ACRONYMS = new Set(['rdl', 'ohp', 'db', 'bb', 'ez', 'kb', 'trx', 'ghd', 'ab']);
const VALID_MEALS = new Set(['breakfast', 'lunch', 'dinner', 'snacks']);

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function kgToDisplay(kg: number, unit: 'kg' | 'lb'): number {
  return round1(unit === 'lb' ? kg * KG_TO_LB : kg);
}

function generateId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${Date.now().toString(36)}_${hex}`;
}

export function slugifyExercise(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/** Read macro values handling STRIDE's canonical `proteinG/carbsG/fatG` keys. */
function readMacroNumbers(m?: AgentMacroSet | null) {
  return {
    kcal: Number(m?.kcal ?? 0),
    proteinG: Number(m?.proteinG ?? m?.protein ?? 0),
    carbsG: Number(m?.carbsG ?? m?.carbs ?? 0),
    fatG: Number(m?.fatG ?? m?.fat ?? 0),
  };
}

/** Epley estimated 1RM formula (matches STRIDE's default in src/lib/e1rm.ts). */
export function estimateE1rmKg(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return round1(weightKg);
  return round1(weightKg * (1 + reps / 30));
}

export function resolveExerciseName(
  exerciseId: string,
  customExercises: AgentCustomExercise[] = [],
): string {
  const custom = customExercises.find((e) => e.id === exerciseId);
  if (custom?.name) return custom.name;
  return exerciseId
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) =>
      ACRONYMS.has(word.toLowerCase())
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(' ');
}

function isoDateFromMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function enrichWorkouts(
  workouts: AgentWorkout[],
  customExercises: AgentCustomExercise[],
  unit: 'kg' | 'lb',
  exerciseQuery?: string,
) {
  const needle = exerciseQuery?.trim().toLowerCase() ?? '';
  return workouts
    .map((w) => {
      const entries = (w.entries ?? [])
        .map((entry) => {
          const exerciseName = resolveExerciseName(entry.exerciseId, customExercises);
          let bestE1rmKg = 0;
          const sets = (entry.sets ?? []).map((s) => {
            const e1rmKg = s.completed ? estimateE1rmKg(s.weightKg, s.reps) : 0;
            if (e1rmKg > bestE1rmKg) bestE1rmKg = e1rmKg;
            return {
              weightKg: round1(s.weightKg),
              weightDisplay: kgToDisplay(s.weightKg, unit),
              unit,
              reps: s.reps,
              rpe: s.rpe,
              completed: s.completed,
              e1rmKg: e1rmKg || undefined,
              notes: s.notes,
            };
          });
          return {
            exerciseId: entry.exerciseId,
            exerciseName,
            notes: entry.notes,
            bestE1rmKg: bestE1rmKg || undefined,
            bestE1rmDisplay: bestE1rmKg ? kgToDisplay(bestE1rmKg, unit) : undefined,
            sets,
          };
        })
        .filter((entry) =>
          needle
            ? entry.exerciseId.toLowerCase().includes(needle) ||
              entry.exerciseName.toLowerCase().includes(needle)
            : true,
        );

      const completedSets = entries.flatMap((e) => e.sets.filter((s) => s.completed));
      const totalVolumeKg = round1(
        completedSets.reduce((sum, s) => sum + s.weightKg * s.reps, 0),
      );
      const durationMin =
        w.finishedAt && w.startedAt && w.finishedAt > w.startedAt
          ? Math.round((w.finishedAt - w.startedAt) / 60_000)
          : undefined;

      return {
        id: w.id,
        title: w.title,
        date: isoDateFromMs(w.startedAt),
        startedAt: new Date(w.startedAt).toISOString(),
        finishedAt: w.finishedAt ? new Date(w.finishedAt).toISOString() : undefined,
        durationMin,
        programId: w.programId,
        weekIndex: w.weekIndex,
        dayIndex: w.dayIndex,
        completedSets: completedSets.length,
        totalVolumeKg,
        totalVolumeDisplay: kgToDisplay(totalVolumeKg, unit),
        unit,
        entries,
      };
    })
    .filter((w) => (needle ? w.entries.length > 0 : true));
}

export function summarizeExercises(
  workouts: AgentWorkout[],
  customExercises: AgentCustomExercise[],
  unit: 'kg' | 'lb',
  query?: string,
) {
  const needle = query?.trim().toLowerCase() ?? '';
  const map = new Map<
    string,
    {
      exerciseId: string;
      exerciseName: string;
      sessionsCount: number;
      lastTrained: string;
      bestE1rmKg: number;
      heaviestWeightKg: number;
      history: Array<{
        date: string;
        workoutTitle: string;
        bestE1rmKg: number;
        bestE1rmDisplay: number;
        topSet: { weightKg: number; weightDisplay: number; reps: number; rpe?: number };
        totalSets: number;
      }>;
    }
  >();

  const sorted = [...workouts].sort((a, b) => b.startedAt - a.startedAt);
  for (const w of sorted) {
    const date = isoDateFromMs(w.startedAt);
    for (const entry of w.entries ?? []) {
      const name = resolveExerciseName(entry.exerciseId, customExercises);
      if (
        needle &&
        !entry.exerciseId.toLowerCase().includes(needle) &&
        !name.toLowerCase().includes(needle)
      ) {
        continue;
      }
      const completed = (entry.sets ?? []).filter((s) => s.completed && s.reps > 0);
      if (!completed.length) continue;

      let sessionBestE1rm = 0;
      let topSet = completed[0];
      for (const s of completed) {
        const e1rm = estimateE1rmKg(s.weightKg, s.reps);
        if (e1rm > sessionBestE1rm) {
          sessionBestE1rm = e1rm;
          topSet = s;
        }
      }

      const existing = map.get(entry.exerciseId);
      const historyItem = {
        date,
        workoutTitle: w.title,
        bestE1rmKg: sessionBestE1rm,
        bestE1rmDisplay: kgToDisplay(sessionBestE1rm, unit),
        topSet: {
          weightKg: round1(topSet.weightKg),
          weightDisplay: kgToDisplay(topSet.weightKg, unit),
          reps: topSet.reps,
          rpe: topSet.rpe,
        },
        totalSets: completed.length,
      };

      if (!existing) {
        map.set(entry.exerciseId, {
          exerciseId: entry.exerciseId,
          exerciseName: name,
          sessionsCount: 1,
          lastTrained: date,
          bestE1rmKg: sessionBestE1rm,
          heaviestWeightKg: Math.max(...completed.map((s) => s.weightKg)),
          history: [historyItem],
        });
      } else {
        existing.sessionsCount += 1;
        if (date > existing.lastTrained) existing.lastTrained = date;
        if (sessionBestE1rm > existing.bestE1rmKg) existing.bestE1rmKg = sessionBestE1rm;
        const maxW = Math.max(...completed.map((s) => s.weightKg));
        if (maxW > existing.heaviestWeightKg) existing.heaviestWeightKg = maxW;
        if (existing.history.length < 20) existing.history.push(historyItem);
      }
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.bestE1rmKg - a.bestE1rmKg)
    .map((item) => ({
      ...item,
      unit,
      bestE1rmDisplay: kgToDisplay(item.bestE1rmKg, unit),
      heaviestWeightDisplay: kgToDisplay(item.heaviestWeightKg, unit),
    }));
}

export function summarizeNutrition(foodLogs: AgentFoodLog[], profile?: AgentProfile | null) {
  const byDay = new Map<
    string,
    { date: string; kcal: number; proteinG: number; carbsG: number; fatG: number; entriesCount: number }
  >();

  const entries = foodLogs.map((entry) => {
    const scale = (entry.amountG ?? 0) / 100;
    const per100 = readMacroNumbers(entry.per100);
    const kcal = Math.round(per100.kcal * scale);
    const proteinG = round1(per100.proteinG * scale);
    const carbsG = round1(per100.carbsG * scale);
    const fatG = round1(per100.fatG * scale);

    const day = byDay.get(entry.date) ?? {
      date: entry.date,
      kcal: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      entriesCount: 0,
    };
    day.kcal += kcal;
    day.proteinG = round1(day.proteinG + proteinG);
    day.carbsG = round1(day.carbsG + carbsG);
    day.fatG = round1(day.fatG + fatG);
    day.entriesCount += 1;
    byDay.set(entry.date, day);

    return {
      id: entry.id,
      date: entry.date,
      meal: entry.meal,
      name: entry.name,
      brand: entry.brand,
      amountG: entry.amountG,
      kcal,
      proteinG,
      carbsG,
      fatG,
    };
  });

  const dailyTotals = Array.from(byDay.values()).sort((a, b) => b.date.localeCompare(a.date));
  const loggedDays = dailyTotals.length;
  const averagesPerLoggedDay =
    loggedDays > 0
      ? {
          kcal: Math.round(dailyTotals.reduce((s, d) => s + d.kcal, 0) / loggedDays),
          proteinG: round1(dailyTotals.reduce((s, d) => s + d.proteinG, 0) / loggedDays),
          carbsG: round1(dailyTotals.reduce((s, d) => s + d.carbsG, 0) / loggedDays),
          fatG: round1(dailyTotals.reduce((s, d) => s + d.fatG, 0) / loggedDays),
        }
      : null;

  const rawTargets = profile?.nutrition?.targets;
  const targets = rawTargets ? readMacroNumbers(rawTargets) : null;

  return {
    targets,
    loggedDaysCount: loggedDays,
    averagesPerLoggedDay,
    dailyTotals,
    entries,
  };
}

export function summarizeHydration(waterLogs: AgentWaterLog[], profile?: AgentProfile | null) {
  const byDay = new Map<string, { date: string; totalMl: number; entriesCount: number }>();

  for (const w of waterLogs) {
    const day = byDay.get(w.date) ?? { date: w.date, totalMl: 0, entriesCount: 0 };
    day.totalMl += w.ml;
    day.entriesCount += 1;
    byDay.set(w.date, day);
  }

  const dailyTotals = Array.from(byDay.values()).sort((a, b) => b.date.localeCompare(a.date));
  const loggedDays = dailyTotals.length;

  return {
    targetMl: profile?.hydration?.targetMl ?? null,
    loggedDaysCount: loggedDays,
    averageMlPerLoggedDay:
      loggedDays > 0
        ? Math.round(dailyTotals.reduce((s, d) => s + d.totalMl, 0) / loggedDays)
        : null,
    dailyTotals,
    entries: waterLogs.map((w) => ({
      id: w.id,
      date: w.date,
      ml: w.ml,
      loggedAt: new Date(w.loggedAt).toISOString(),
    })),
  };
}

export function buildOverview(snapshot: AgentSnapshot) {
  const profile = snapshot.profile ?? null;
  const unit: 'kg' | 'lb' = profile?.units === 'lb' ? 'lb' : 'kg';
  const workouts = snapshot.workouts ?? [];
  const customExercises = snapshot.custom_exercises ?? [];
  const now = Date.now();
  const dayMs = 86_400_000;

  const workoutsLast7Days = workouts.filter((w) => now - w.startedAt <= 7 * dayMs).length;
  const workoutsLast30Days = workouts.filter((w) => now - w.startedAt <= 30 * dayMs).length;
  const latestWorkout = [...workouts].sort((a, b) => b.startedAt - a.startedAt)[0];

  const topLifts = summarizeExercises(workouts, customExercises, unit)
    .slice(0, 8)
    .map((ex) => ({
      exerciseId: ex.exerciseId,
      exerciseName: ex.exerciseName,
      bestE1rmKg: ex.bestE1rmKg,
      bestE1rmDisplay: ex.bestE1rmDisplay,
      unit,
      sessionsCount: ex.sessionsCount,
      lastTrained: ex.lastTrained,
    }));

  const nutrition = summarizeNutrition(snapshot.food_logs ?? [], profile);
  const hydration = summarizeHydration(snapshot.water_logs ?? [], profile);

  return {
    generatedAt: snapshot.generatedAt,
    athlete: profile
      ? {
          name: profile.name ?? null,
          units: unit,
          sex: profile.sex ?? null,
          age: profile.age ?? null,
          bodyweightKg: profile.bodyweightKg ?? null,
          bodyweightDisplay:
            typeof profile.bodyweightKg === 'number'
              ? kgToDisplay(profile.bodyweightKg, unit)
              : null,
          heightCm: profile.heightCm ?? null,
          manualPrsCount: Object.keys(profile.prs ?? {}).length,
        }
      : null,
    training: {
      workoutsIncluded: workouts.length,
      workoutsLast7Days,
      workoutsLast30Days,
      lastWorkoutDate: latestWorkout ? isoDateFromMs(latestWorkout.startedAt) : null,
      lastWorkoutTitle: latestWorkout?.title ?? null,
      topLifts,
    },
    nutrition: {
      targets: nutrition.targets,
      loggedDaysCount: nutrition.loggedDaysCount,
      averagesPerLoggedDay: nutrition.averagesPerLoggedDay,
      latestDay: nutrition.dailyTotals[0] ?? null,
    },
    hydration: {
      targetMl: hydration.targetMl,
      loggedDaysCount: hydration.loggedDaysCount,
      averageMlPerLoggedDay: hydration.averageMlPerLoggedDay,
      latestDay: hydration.dailyTotals[0] ?? null,
    },
    counts: {
      programs: (snapshot.programs ?? []).length,
      plans: (snapshot.plans ?? []).length,
      customExercises: customExercises.length,
      savedFoods: (snapshot.foods ?? []).length,
    },
  };
}

// ---------------------------------------------------------------------------
// Input Validation & Record Builders (for Write Tools)
// ---------------------------------------------------------------------------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDateArg(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string' || !DATE_RE.test(value)) {
    throw new AgentBadRequestError(`${field} must be YYYY-MM-DD`);
  }
  return value;
}

function parseLimitArg(value: unknown, fallback: number, max = 1000): number {
  if (value === undefined || value === null || value === '') return fallback;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 1) {
    throw new AgentBadRequestError('limit must be a positive integer');
  }
  return Math.min(Math.floor(n), max);
}

function parseSectionsParam(raw: string | null): AgentSection[] | undefined {
  if (!raw) return undefined;
  const requested = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!requested.length) return undefined;
  const valid = new Set<string>(ALL_SECTIONS);
  for (const s of requested) {
    if (!valid.has(s)) {
      throw new AgentBadRequestError(
        `Unknown section "${s}". Valid sections: ${ALL_SECTIONS.join(', ')}`,
      );
    }
  }
  return requested as AgentSection[];
}

function requireNonEmptyString(value: unknown, field: string, maxLen = 200): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new AgentBadRequestError(`${field} is required and must be a non-empty string`);
  }
  return value.trim().slice(0, maxLen);
}

function optionalString(value: unknown, maxLen = 500): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

function parseNonNegativeNumber(value: unknown, field: string, fallback?: number): number {
  if (value === undefined || value === null || value === '') {
    if (fallback !== undefined) return fallback;
    throw new AgentBadRequestError(`${field} is required`);
  }
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) {
    throw new AgentBadRequestError(`${field} must be a non-negative number`);
  }
  return n;
}

function parsePositiveNumber(value: unknown, field: string, fallback?: number): number {
  const n = parseNonNegativeNumber(value, field, fallback);
  if (n <= 0) throw new AgentBadRequestError(`${field} must be greater than 0`);
  return n;
}

function parseMeal(value: unknown): 'breakfast' | 'lunch' | 'dinner' | 'snacks' {
  if (value === undefined || value === null || value === '') return 'snacks';
  if (typeof value !== 'string') {
    throw new AgentBadRequestError('meal must be one of breakfast, lunch, dinner, snacks');
  }
  const normalized = value.trim().toLowerCase() === 'snack' ? 'snacks' : value.trim().toLowerCase();
  if (!VALID_MEALS.has(normalized)) {
    throw new AgentBadRequestError('meal must be one of breakfast, lunch, dinner, snacks');
  }
  return normalized as 'breakfast' | 'lunch' | 'dinner' | 'snacks';
}

function buildFoodPer100AndAmount(args: Record<string, unknown>): {
  per100: { kcal: number; proteinG: number; carbsG: number; fatG: number };
  amountG: number;
  servingG: number;
  totals: { kcal: number; proteinG: number; carbsG: number; fatG: number };
} {
  const rawPer100 = args.per100;
  if (rawPer100 && typeof rawPer100 === 'object') {
    const p = rawPer100 as Record<string, unknown>;
    const amountG = round1(parsePositiveNumber(args.amount_g ?? args.amountG, 'amount_g', 100));
    const servingG = round1(
      parsePositiveNumber(args.serving_g ?? args.servingG, 'serving_g', amountG),
    );
    const per100 = {
      kcal: round1(parseNonNegativeNumber(p.kcal, 'per100.kcal')),
      proteinG: round1(parseNonNegativeNumber(p.proteinG ?? p.protein_g ?? p.protein, 'per100.proteinG', 0)),
      carbsG: round1(parseNonNegativeNumber(p.carbsG ?? p.carbs_g ?? p.carbs, 'per100.carbsG', 0)),
      fatG: round1(parseNonNegativeNumber(p.fatG ?? p.fat_g ?? p.fat, 'per100.fatG', 0)),
    };
    const scale = amountG / 100;
    return {
      per100,
      amountG,
      servingG,
      totals: {
        kcal: Math.round(per100.kcal * scale),
        proteinG: round1(per100.proteinG * scale),
        carbsG: round1(per100.carbsG * scale),
        fatG: round1(per100.fatG * scale),
      },
    };
  }

  // Total-portion mode (ideal for logging meals from photos or descriptions)
  const kcal = parseNonNegativeNumber(args.kcal ?? args.calories, 'kcal');
  const proteinG = parseNonNegativeNumber(args.protein_g ?? args.proteinG ?? args.protein, 'protein_g', 0);
  const carbsG = parseNonNegativeNumber(args.carbs_g ?? args.carbsG ?? args.carbs, 'carbs_g', 0);
  const fatG = parseNonNegativeNumber(args.fat_g ?? args.fatG ?? args.fat, 'fat_g', 0);
  const amountG = round1(parsePositiveNumber(args.amount_g ?? args.amountG, 'amount_g', 100));
  const servingG = round1(
    parsePositiveNumber(args.serving_g ?? args.servingG, 'serving_g', amountG),
  );
  const factor = 100 / amountG;
  return {
    per100: {
      kcal: round1(kcal * factor),
      proteinG: round1(proteinG * factor),
      carbsG: round1(carbsG * factor),
      fatG: round1(fatG * factor),
    },
    amountG,
    servingG,
    totals: {
      kcal: Math.round(kcal),
      proteinG: round1(proteinG),
      carbsG: round1(carbsG),
      fatG: round1(fatG),
    },
  };
}

function parseWeightKg(obj: Record<string, unknown>, required: boolean): number | undefined {
  const kgVal = obj.weight_kg ?? obj.weightKg;
  const lbVal = obj.weight_lb ?? obj.weightLb ?? obj.weight_lbs;
  if (kgVal !== undefined && kgVal !== null && kgVal !== '') {
    return round1(parseNonNegativeNumber(kgVal, 'weight_kg'));
  }
  if (lbVal !== undefined && lbVal !== null && lbVal !== '') {
    return round1(parseNonNegativeNumber(lbVal, 'weight_lb') * LB_TO_KG);
  }
  if (required) {
    throw new AgentBadRequestError('Each set requires weight_kg or weight_lb');
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// MCP Definitions (Tools & Resources)
// ---------------------------------------------------------------------------

const MCP_SUPPORTED_VERSIONS = new Set(['2025-03-26', '2024-11-05']);
const MCP_DEFAULT_VERSION = '2025-03-26';

export const MCP_TOOLS = [
  // ---- Read Tools ----
  {
    name: 'get_overview',
    description:
      'Get a concise overview of the athlete: profile stats, recent training frequency, top estimated 1RM lifts, nutrition averages vs targets, and hydration summary. Call this first for general coaching questions.',
    inputSchema: {
      type: 'object',
      properties: {
        date_from: { type: 'string', description: 'Optional lower bound YYYY-MM-DD for recent logs.' },
        date_to: { type: 'string', description: 'Optional upper bound YYYY-MM-DD for recent logs.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_profile',
    description:
      'Read the athlete profile including preferred units (kg/lb), bodyweight, height, age, sex, manual 1RM PRs, nutrition macro targets, and hydration settings.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'list_workouts',
    description:
      'List recent strength training sessions with resolved exercise names, sets, weights (in both kg and the athlete display unit), reps, RPE, estimated 1RM, and session volume.',
    inputSchema: {
      type: 'object',
      properties: {
        date_from: { type: 'string', description: 'Optional start date (YYYY-MM-DD).' },
        date_to: { type: 'string', description: 'Optional end date (YYYY-MM-DD).' },
        exercise_query: {
          type: 'string',
          description: 'Optional substring filter by exercise name or id (e.g. "squat", "bench").',
        },
        limit: {
          type: 'integer',
          description: 'Maximum number of workouts to return (1-500, default 30).',
          minimum: 1,
          maximum: 500,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_exercise_history',
    description:
      'Inspect lift progression, best estimated 1RM, heaviest set, and recent session history for all lifts or a specific exercise matching a query.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Optional exercise name or slug substring (e.g. "bench press", "deadlift").',
        },
        date_from: { type: 'string', description: 'Optional start date (YYYY-MM-DD).' },
        date_to: { type: 'string', description: 'Optional end date (YYYY-MM-DD).' },
        limit: {
          type: 'integer',
          description: 'Maximum workouts to scan (1-500, default 200).',
          minimum: 1,
          maximum: 500,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_nutrition_summary',
    description:
      'Read logged food journal entries plus daily calorie/protein/carb/fat totals and averages across logged days.',
    inputSchema: {
      type: 'object',
      properties: {
        date_from: { type: 'string', description: 'Optional start date (YYYY-MM-DD).' },
        date_to: { type: 'string', description: 'Optional end date (YYYY-MM-DD).' },
        limit: {
          type: 'integer',
          description: 'Maximum food entries to return (1-1000, default 200).',
          minimum: 1,
          maximum: 1000,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_hydration_logs',
    description:
      'Read water intake logs plus daily ml totals and average daily hydration across logged days.',
    inputSchema: {
      type: 'object',
      properties: {
        date_from: { type: 'string', description: 'Optional start date (YYYY-MM-DD).' },
        date_to: { type: 'string', description: 'Optional end date (YYYY-MM-DD).' },
        limit: {
          type: 'integer',
          description: 'Maximum water entries to return (1-1000, default 200).',
          minimum: 1,
          maximum: 1000,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_programs_and_plans',
    description:
      'Read the athlete multi-week training programs, pre-built workout planner blueprints, and custom exercises.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'export_all_data',
    description:
      'Read the complete raw JSON snapshot of all synced STRIDE data (profile, workouts, programs, plans, custom exercises, food logs, saved foods, water logs).',
    inputSchema: {
      type: 'object',
      properties: {
        date_from: { type: 'string', description: 'Optional start date (YYYY-MM-DD).' },
        date_to: { type: 'string', description: 'Optional end date (YYYY-MM-DD).' },
        limit: {
          type: 'integer',
          description: 'Per-collection limit for time-series logs (1-1000, default 200).',
          minimum: 1,
          maximum: 1000,
        },
      },
      additionalProperties: false,
    },
  },
  // ---- Non-Destructive Write Tools ----
  {
    name: 'log_food',
    description:
      'Log a food or meal into the STRIDE Fuel journal (syncs live to the user app). Ideal for logging meals from photos, descriptions, or nutrition labels. Pass total macros for the eaten portion (kcal, protein_g, carbs_g, fat_g + optional amount_g) OR per100 macros + amount_g. Always pass the user local date (YYYY-MM-DD) when known.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string', description: 'Descriptive name of the food or meal (e.g. "Grilled Chicken Burrito Bowl").' },
        meal: {
          type: 'string',
          enum: ['breakfast', 'lunch', 'dinner', 'snacks'],
          description: 'Meal bucket (defaults to "snacks").',
        },
        date: { type: 'string', description: 'Local journal date YYYY-MM-DD (defaults to today UTC).' },
        kcal: { type: 'number', description: 'Total calories for the logged portion (omit if using per100).' },
        protein_g: { type: 'number', description: 'Total protein in grams for the logged portion.' },
        carbs_g: { type: 'number', description: 'Total carbohydrates in grams for the logged portion.' },
        fat_g: { type: 'number', description: 'Total fat in grams for the logged portion.' },
        amount_g: { type: 'number', description: 'Estimated weight of the portion in grams (defaults to 100).' },
        serving_g: { type: 'number', description: 'Optional labelled serving size in grams (defaults to amount_g).' },
        per100: {
          type: 'object',
          description: 'Alternative to total macros: nutrition values per 100g.',
          properties: {
            kcal: { type: 'number' },
            proteinG: { type: 'number' },
            carbsG: { type: 'number' },
            fatG: { type: 'number' },
          },
        },
        brand: { type: 'string', description: 'Optional brand or restaurant name.' },
        barcode: { type: 'string', description: 'Optional UPC/EAN barcode.' },
        save_to_my_foods: {
          type: 'boolean',
          description: 'If true, also saves this item to reusable "My Foods".',
        },
        id: { type: 'string', description: 'Optional existing food log id to update.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'save_food',
    description:
      'Save a reusable food to the user "My Foods" library in STRIDE for quick future re-logging.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string', description: 'Food name.' },
        brand: { type: 'string', description: 'Optional brand name.' },
        barcode: { type: 'string', description: 'Optional barcode.' },
        kcal: { type: 'number', description: 'Calories per serving (omit if using per100).' },
        protein_g: { type: 'number', description: 'Protein (g) per serving.' },
        carbs_g: { type: 'number', description: 'Carbs (g) per serving.' },
        fat_g: { type: 'number', description: 'Fat (g) per serving.' },
        serving_g: { type: 'number', description: 'Serving size in grams (defaults to 100).' },
        per100: {
          type: 'object',
          description: 'Alternative to per-serving values: macros per 100g.',
          properties: {
            kcal: { type: 'number' },
            proteinG: { type: 'number' },
            carbsG: { type: 'number' },
            fatG: { type: 'number' },
          },
        },
        id: { type: 'string', description: 'Optional existing saved food id to update.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'log_water',
    description:
      'Log a water intake entry in STRIDE Hydration tracker (syncs live to the user app). Provide ml or oz.',
    inputSchema: {
      type: 'object',
      properties: {
        ml: { type: 'number', description: 'Water amount in milliliters (e.g. 500).' },
        oz: { type: 'number', description: 'Alternative: water amount in US fluid ounces (e.g. 16).' },
        date: { type: 'string', description: 'Local journal date YYYY-MM-DD (defaults to today UTC).' },
        id: { type: 'string', description: 'Optional existing water log id to update.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'log_workout',
    description:
      'Log a completed strength training workout in STRIDE (appears in Activity Log, Progress, and Strength Standards).',
    inputSchema: {
      type: 'object',
      required: ['title', 'entries'],
      properties: {
        title: { type: 'string', description: 'Session title (e.g. "Upper Body A").' },
        date: { type: 'string', description: 'Workout date YYYY-MM-DD (defaults to today UTC).' },
        started_at: { type: 'string', description: 'Optional ISO-8601 start timestamp.' },
        duration_min: { type: 'number', description: 'Session duration in minutes (defaults to 45).' },
        entries: {
          type: 'array',
          description: 'Exercises performed in order.',
          items: {
            type: 'object',
            required: ['exercise', 'sets'],
            properties: {
              exercise: {
                type: 'string',
                description: 'Exercise name or slug id (e.g. "Bench Press" or "bench-press").',
              },
              notes: { type: 'string' },
              sets: {
                type: 'array',
                items: {
                  type: 'object',
                  required: ['reps'],
                  properties: {
                    weight_kg: { type: 'number', description: 'Load in kg (or provide weight_lb).' },
                    weight_lb: { type: 'number', description: 'Load in lb (converted to kg).' },
                    reps: { type: 'integer', minimum: 1 },
                    rpe: { type: 'number', minimum: 1, maximum: 10 },
                    completed: { type: 'boolean', description: 'Defaults to true.' },
                    notes: { type: 'string' },
                  },
                },
              },
            },
          },
        },
        id: { type: 'string', description: 'Optional existing workout id to update.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'save_workout_plan',
    description:
      'Create or update a reusable workout blueprint in STRIDE Workout Planner so the user can launch it with one tap.',
    inputSchema: {
      type: 'object',
      required: ['name', 'exercises'],
      properties: {
        name: { type: 'string', description: 'Plan name (e.g. "Push Hypertrophy").' },
        exercises: {
          type: 'array',
          items: {
            type: 'object',
            required: ['exercise', 'sets'],
            properties: {
              exercise: { type: 'string', description: 'Exercise name or slug id (e.g. "Incline Dumbbell Press").' },
              sets: { type: 'integer', minimum: 1, maximum: 20 },
              reps: { type: 'integer', minimum: 1 },
              weight_kg: { type: 'number', description: 'Optional target load in kg.' },
              weight_lb: { type: 'number', description: 'Optional target load in lb.' },
            },
          },
        },
        id: { type: 'string', description: 'Optional existing plan id to update.' },
      },
      additionalProperties: false,
    },
  },
] as const;

export const MCP_RESOURCES = [
  {
    uri: 'stride://overview',
    name: 'Athlete Overview',
    description: 'High-level summary of profile, recent training, top lifts, nutrition, and hydration.',
    mimeType: 'application/json',
  },
  {
    uri: 'stride://profile',
    name: 'Athlete Profile',
    description: 'Body stats, unit preference, manual PRs, and macro/hydration targets.',
    mimeType: 'application/json',
  },
  {
    uri: 'stride://workouts/recent',
    name: 'Recent Workouts',
    description: 'Last 30 training sessions with resolved exercise names and estimated 1RMs.',
    mimeType: 'application/json',
  },
  {
    uri: 'stride://nutrition/recent',
    name: 'Recent Nutrition',
    description: 'Recent food logs and daily calorie/macro summaries.',
    mimeType: 'application/json',
  },
  {
    uri: 'stride://export',
    name: 'Full Data Export',
    description: 'Complete raw snapshot of synced STRIDE data.',
    mimeType: 'application/json',
  },
] as const;

// ---------------------------------------------------------------------------
// Tool Execution (shared by MCP tools/call, MCP resources/read, and REST)
// ---------------------------------------------------------------------------

async function executeTool(
  name: string,
  args: Record<string, unknown>,
  token: string,
  fetchData: DataFetcher,
  writeData?: DataWriter,
): Promise<unknown> {
  const dateFrom = parseDateArg(args.date_from, 'date_from');
  const dateTo = parseDateArg(args.date_to, 'date_to');

  const requireWriter = (): DataWriter => {
    if (!writeData) {
      throw new AgentBadRequestError('Write operations are not enabled on this server instance.');
    }
    return writeData;
  };

  switch (name) {
    // ---- Read Tools ----
    case 'get_overview': {
      const snap = await fetchData(token, { dateFrom, dateTo, limit: 200 });
      return buildOverview(snap);
    }
    case 'get_profile': {
      const snap = await fetchData(token, { sections: ['profile'] });
      return { generatedAt: snap.generatedAt, profile: snap.profile ?? null };
    }
    case 'list_workouts': {
      const limit = parseLimitArg(args.limit, 30, 500);
      const exerciseQuery = typeof args.exercise_query === 'string' ? args.exercise_query : undefined;
      const snap = await fetchData(token, {
        sections: ['profile', 'workouts', 'custom_exercises'],
        dateFrom,
        dateTo,
        limit,
      });
      const unit: 'kg' | 'lb' = snap.profile?.units === 'lb' ? 'lb' : 'kg';
      const workouts = enrichWorkouts(
        snap.workouts ?? [],
        snap.custom_exercises ?? [],
        unit,
        exerciseQuery,
      );
      return {
        generatedAt: snap.generatedAt,
        unit,
        count: workouts.length,
        workouts,
      };
    }
    case 'get_exercise_history': {
      const limit = parseLimitArg(args.limit, 200, 500);
      const query = typeof args.query === 'string' ? args.query : undefined;
      const snap = await fetchData(token, {
        sections: ['profile', 'workouts', 'custom_exercises'],
        dateFrom,
        dateTo,
        limit,
      });
      const unit: 'kg' | 'lb' = snap.profile?.units === 'lb' ? 'lb' : 'kg';
      const exercises = summarizeExercises(
        snap.workouts ?? [],
        snap.custom_exercises ?? [],
        unit,
        query,
      );
      return {
        generatedAt: snap.generatedAt,
        unit,
        count: exercises.length,
        exercises,
      };
    }
    case 'get_nutrition_summary': {
      const limit = parseLimitArg(args.limit, 200, 1000);
      const snap = await fetchData(token, {
        sections: ['profile', 'food_logs'],
        dateFrom,
        dateTo,
        limit,
      });
      return {
        generatedAt: snap.generatedAt,
        ...summarizeNutrition(snap.food_logs ?? [], snap.profile),
      };
    }
    case 'get_hydration_logs': {
      const limit = parseLimitArg(args.limit, 200, 1000);
      const snap = await fetchData(token, {
        sections: ['profile', 'water_logs'],
        dateFrom,
        dateTo,
        limit,
      });
      return {
        generatedAt: snap.generatedAt,
        ...summarizeHydration(snap.water_logs ?? [], snap.profile),
      };
    }
    case 'list_programs_and_plans': {
      const snap = await fetchData(token, {
        sections: ['programs', 'plans', 'custom_exercises'],
      });
      return {
        generatedAt: snap.generatedAt,
        programs: snap.programs ?? [],
        plans: snap.plans ?? [],
        customExercises: snap.custom_exercises ?? [],
      };
    }
    case 'export_all_data': {
      const limit = parseLimitArg(args.limit, 200, 1000);
      return await fetchData(token, { dateFrom, dateTo, limit });
    }

    // ---- Non-Destructive Write Tools ----
    case 'log_food': {
      const writer = requireWriter();
      const foodName = requireNonEmptyString(args.name, 'name', 160);
      const meal = parseMeal(args.meal);
      const date = parseDateArg(args.date, 'date') ?? todayIsoDate();
      const brand = optionalString(args.brand, 120);
      const barcode = optionalString(args.barcode, 64);
      const { per100, amountG, servingG, totals } = buildFoodPer100AndAmount(args);
      const id = optionalString(args.id, 128) ?? generateId('food');
      const now = Date.now();

      const record: Record<string, unknown> = {
        id,
        date,
        meal,
        name: foodName,
        per100,
        amountG,
        servingG,
        loggedAt: now,
        updatedAt: now,
      };
      if (brand) record.brand = brand;
      if (barcode) record.barcode = barcode;

      const written = await writer(token, 'food_logs', record);

      let savedFoodId: string | undefined;
      if (args.save_to_my_foods === true) {
        const sfId = generateId('sf');
        const sfRecord: Record<string, unknown> = {
          id: sfId,
          name: foodName,
          per100,
          servingG,
          custom: true,
          lastUsedAt: now,
          updatedAt: now,
        };
        if (brand) sfRecord.brand = brand;
        if (barcode) sfRecord.barcode = barcode;
        await writer(token, 'foods', sfRecord);
        savedFoodId = sfId;
      }

      return {
        saved: true,
        entity: 'food_logs',
        id: written.id,
        date,
        meal,
        name: foodName,
        amountG,
        servingG,
        totals,
        savedFoodId,
      };
    }

    case 'save_food': {
      const writer = requireWriter();
      const foodName = requireNonEmptyString(args.name, 'name', 160);
      const brand = optionalString(args.brand, 120);
      const barcode = optionalString(args.barcode, 64);
      const amountForPer100 = args.serving_g ?? args.servingG ?? args.amount_g ?? args.amountG ?? 100;
      const { per100, servingG } = buildFoodPer100AndAmount({
        ...args,
        amount_g: amountForPer100,
        serving_g: amountForPer100,
      });
      const id = optionalString(args.id, 128) ?? generateId('sf');
      const now = Date.now();

      const record: Record<string, unknown> = {
        id,
        name: foodName,
        per100,
        servingG,
        custom: true,
        lastUsedAt: now,
        updatedAt: now,
      };
      if (brand) record.brand = brand;
      if (barcode) record.barcode = barcode;

      const written = await writer(token, 'foods', record);
      return {
        saved: true,
        entity: 'foods',
        id: written.id,
        name: foodName,
        servingG,
        per100,
      };
    }

    case 'log_water': {
      const writer = requireWriter();
      let ml: number;
      if (args.ml !== undefined && args.ml !== null && args.ml !== '') {
        ml = Math.round(parsePositiveNumber(args.ml, 'ml'));
      } else if (args.oz !== undefined && args.oz !== null && args.oz !== '') {
        ml = Math.round(parsePositiveNumber(args.oz, 'oz') * OZ_TO_ML);
      } else {
        throw new AgentBadRequestError('Provide ml or oz for water intake');
      }
      if (ml > 20_000) {
        throw new AgentBadRequestError('ml seems too large for a single water log (max 20000 ml)');
      }
      const date = parseDateArg(args.date, 'date') ?? todayIsoDate();
      const id = optionalString(args.id, 128) ?? generateId('water');
      const now = Date.now();

      const written = await writer(token, 'water_logs', {
        id,
        date,
        ml,
        loggedAt: now,
        updatedAt: now,
      });

      return {
        saved: true,
        entity: 'water_logs',
        id: written.id,
        date,
        ml,
      };
    }

    case 'log_workout': {
      const writer = requireWriter();
      const title = requireNonEmptyString(args.title, 'title', 160);
      if (!Array.isArray(args.entries) || args.entries.length === 0) {
        throw new AgentBadRequestError('entries must be a non-empty array');
      }
      const date = parseDateArg(args.date, 'date');
      let startedAt = Date.now();
      if (typeof args.started_at === 'string' && args.started_at.trim()) {
        const parsed = Date.parse(args.started_at);
        if (Number.isNaN(parsed)) {
          throw new AgentBadRequestError('started_at must be a valid ISO-8601 timestamp');
        }
        startedAt = parsed;
      } else if (date) {
        startedAt = Date.parse(`${date}T12:00:00Z`);
      }
      const durationMin = parsePositiveNumber(args.duration_min ?? args.durationMin, 'duration_min', 45);
      const finishedAt = startedAt + Math.round(durationMin * 60_000);

      const entries: AgentWorkoutEntry[] = args.entries.map((rawEntry, idx) => {
        if (!rawEntry || typeof rawEntry !== 'object') {
          throw new AgentBadRequestError(`entries[${idx}] must be an object`);
        }
        const e = rawEntry as Record<string, unknown>;
        const exRaw = requireNonEmptyString(e.exercise ?? e.exerciseId, `entries[${idx}].exercise`, 120);
        const exerciseId = slugifyExercise(exRaw);
        if (!exerciseId) {
          throw new AgentBadRequestError(`entries[${idx}].exercise is invalid`);
        }
        if (!Array.isArray(e.sets) || e.sets.length === 0) {
          throw new AgentBadRequestError(`entries[${idx}].sets must be a non-empty array`);
        }
        const sets: AgentLoggedSet[] = e.sets.map((rawSet, sIdx) => {
          if (!rawSet || typeof rawSet !== 'object') {
            throw new AgentBadRequestError(`entries[${idx}].sets[${sIdx}] must be an object`);
          }
          const s = rawSet as Record<string, unknown>;
          const weightKg = parseWeightKg(s, true)!;
          const reps = Math.round(parsePositiveNumber(s.reps, `entries[${idx}].sets[${sIdx}].reps`));
          const rpeRaw = s.rpe;
          let rpe: number | undefined;
          if (rpeRaw !== undefined && rpeRaw !== null && rpeRaw !== '') {
            rpe = parsePositiveNumber(rpeRaw, `entries[${idx}].sets[${sIdx}].rpe`);
            if (rpe > 10) throw new AgentBadRequestError('rpe must be between 1 and 10');
          }
          const setObj: AgentLoggedSet = {
            id: generateId('set'),
            weightKg,
            reps,
            completed: s.completed === undefined ? true : Boolean(s.completed),
          };
          if (rpe !== undefined) setObj.rpe = rpe;
          const notes = optionalString(s.notes, 240);
          if (notes) setObj.notes = notes;
          return setObj;
        });

        const entryObj: AgentWorkoutEntry = {
          id: generateId('we'),
          exerciseId,
          sets,
        };
        const notes = optionalString(e.notes, 400);
        if (notes) entryObj.notes = notes;
        return entryObj;
      });

      const id = optionalString(args.id, 128) ?? generateId('wo');
      const now = Date.now();
      const written = await writer(token, 'workouts', {
        id,
        title,
        startedAt,
        finishedAt,
        entries,
        updatedAt: now,
      });

      const totalSets = entries.reduce((sum, e) => sum + e.sets.length, 0);
      return {
        saved: true,
        entity: 'workouts',
        id: written.id,
        title,
        date: isoDateFromMs(startedAt),
        durationMin,
        exercisesCount: entries.length,
        totalSets,
      };
    }

    case 'save_workout_plan': {
      const writer = requireWriter();
      const planName = requireNonEmptyString(args.name, 'name', 160);
      if (!Array.isArray(args.exercises) || args.exercises.length === 0) {
        throw new AgentBadRequestError('exercises must be a non-empty array');
      }

      const exercises = args.exercises.map((rawEx, idx) => {
        if (!rawEx || typeof rawEx !== 'object') {
          throw new AgentBadRequestError(`exercises[${idx}] must be an object`);
        }
        const ex = rawEx as Record<string, unknown>;
        const exRaw = requireNonEmptyString(ex.exercise ?? ex.exerciseId, `exercises[${idx}].exercise`, 120);
        const exerciseId = slugifyExercise(exRaw);
        if (!exerciseId) {
          throw new AgentBadRequestError(`exercises[${idx}].exercise is invalid`);
        }
        const sets = Math.min(20, Math.round(parsePositiveNumber(ex.sets, `exercises[${idx}].sets`)));
        const reps =
          ex.reps !== undefined && ex.reps !== null && ex.reps !== ''
            ? Math.round(parsePositiveNumber(ex.reps, `exercises[${idx}].reps`))
            : undefined;
        const weightKg = parseWeightKg(ex, false);

        const slot: Record<string, unknown> = {
          id: generateId('pe'),
          exerciseId,
          sets,
        };
        if (reps !== undefined) slot.reps = reps;
        if (weightKg !== undefined) slot.weightKg = weightKg;
        return slot;
      });

      const id = optionalString(args.id, 128) ?? generateId('plan');
      const now = Date.now();
      const written = await writer(token, 'plans', {
        id,
        name: planName,
        exercises,
        createdAt: now,
        updatedAt: now,
      });

      return {
        saved: true,
        entity: 'plans',
        id: written.id,
        name: planName,
        exercisesCount: exercises.length,
      };
    }

    default:
      throw new AgentBadRequestError(`Unknown tool: ${name}`);
  }
}

async function readResource(uri: string, token: string, fetchData: DataFetcher): Promise<unknown> {
  switch (uri) {
    case 'stride://overview':
      return executeTool('get_overview', {}, token, fetchData);
    case 'stride://profile':
      return executeTool('get_profile', {}, token, fetchData);
    case 'stride://workouts/recent':
      return executeTool('list_workouts', { limit: 30 }, token, fetchData);
    case 'stride://nutrition/recent':
      return executeTool('get_nutrition_summary', { limit: 200 }, token, fetchData);
    case 'stride://export':
      return executeTool('export_all_data', { limit: 200 }, token, fetchData);
    default:
      throw new AgentBadRequestError(`Unknown resource URI: ${uri}`);
  }
}

// ---------------------------------------------------------------------------
// OpenAPI 3.1 Spec (for ChatGPT Custom GPT Actions & generic REST agents)
// ---------------------------------------------------------------------------

export function buildOpenApiSpec(baseUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'STRIDE Fitness & Nutrition Agent API',
      version: '1.1.0',
      description:
        'AI Agent API for STRIDE: read workouts, strength progression, programs, plans, food journal, and hydration logs; and create/update food logs, saved foods, water logs, workouts, and workout plans (non-destructive — no deletes).',
    },
    servers: [{ url: baseUrl }],
    security: [{ bearerAuth: [] }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Personal STRIDE agent token (starts with stride_).',
        },
      },
    },
    paths: {
      '/overview': {
        get: {
          operationId: 'getOverview',
          summary: 'High-level athlete overview (profile, recent training, top PRs, nutrition & hydration averages)',
          parameters: [
            { name: 'date_from', in: 'query', schema: { type: 'string', format: 'date' } },
            { name: 'date_to', in: 'query', schema: { type: 'string', format: 'date' } },
          ],
          responses: { '200': { description: 'Athlete overview JSON' } },
        },
      },
      '/profile': {
        get: {
          operationId: 'getProfile',
          summary: 'Athlete profile, unit preference, manual PRs, and macro/hydration targets',
          responses: { '200': { description: 'Athlete profile JSON' } },
        },
      },
      '/workouts': {
        get: {
          operationId: 'listWorkouts',
          summary: 'Recent workouts with resolved exercise names, sets, weights, RPE, and estimated 1RMs',
          parameters: [
            { name: 'date_from', in: 'query', schema: { type: 'string', format: 'date' } },
            { name: 'date_to', in: 'query', schema: { type: 'string', format: 'date' } },
            { name: 'exercise', in: 'query', schema: { type: 'string' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 500 } },
          ],
          responses: { '200': { description: 'Workouts list JSON' } },
        },
        post: {
          operationId: 'logWorkout',
          summary: 'Log a completed strength training workout',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['title', 'entries'],
                  properties: {
                    title: { type: 'string' },
                    date: { type: 'string', format: 'date' },
                    duration_min: { type: 'number' },
                    entries: { type: 'array', items: { type: 'object' } },
                  },
                },
              },
            },
          },
          responses: { '201': { description: 'Saved workout confirmation' } },
        },
      },
      '/exercises': {
        get: {
          operationId: 'getExerciseHistory',
          summary: 'Lift progression, best estimated 1RM, and recent session history per exercise',
          parameters: [
            { name: 'query', in: 'query', schema: { type: 'string' } },
            { name: 'date_from', in: 'query', schema: { type: 'string', format: 'date' } },
            { name: 'date_to', in: 'query', schema: { type: 'string', format: 'date' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 500 } },
          ],
          responses: { '200': { description: 'Exercise history JSON' } },
        },
      },
      '/nutrition': {
        get: {
          operationId: 'getNutritionSummary',
          summary: 'Food journal entries, daily macro totals, and averages per logged day',
          parameters: [
            { name: 'date_from', in: 'query', schema: { type: 'string', format: 'date' } },
            { name: 'date_to', in: 'query', schema: { type: 'string', format: 'date' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 1000 } },
          ],
          responses: { '200': { description: 'Nutrition summary JSON' } },
        },
        post: {
          operationId: 'logFood',
          summary: 'Log a food or meal to the Fuel journal (accepts total portion macros or per100)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name'],
                  properties: {
                    name: { type: 'string' },
                    meal: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snacks'] },
                    date: { type: 'string', format: 'date' },
                    kcal: { type: 'number' },
                    protein_g: { type: 'number' },
                    carbs_g: { type: 'number' },
                    fat_g: { type: 'number' },
                    amount_g: { type: 'number' },
                    serving_g: { type: 'number' },
                    brand: { type: 'string' },
                    save_to_my_foods: { type: 'boolean' },
                  },
                },
              },
            },
          },
          responses: { '201': { description: 'Saved food log confirmation' } },
        },
      },
      '/foods': {
        post: {
          operationId: 'saveFood',
          summary: 'Save a reusable food to "My Foods"',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name'],
                  properties: {
                    name: { type: 'string' },
                    kcal: { type: 'number' },
                    protein_g: { type: 'number' },
                    carbs_g: { type: 'number' },
                    fat_g: { type: 'number' },
                    serving_g: { type: 'number' },
                    brand: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: { '201': { description: 'Saved food confirmation' } },
        },
      },
      '/hydration': {
        get: {
          operationId: 'getHydrationLogs',
          summary: 'Water intake logs, daily totals, and average daily hydration',
          parameters: [
            { name: 'date_from', in: 'query', schema: { type: 'string', format: 'date' } },
            { name: 'date_to', in: 'query', schema: { type: 'string', format: 'date' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 1000 } },
          ],
          responses: { '200': { description: 'Hydration summary JSON' } },
        },
        post: {
          operationId: 'logWater',
          summary: 'Log a water intake event (pass ml or oz)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    ml: { type: 'number' },
                    oz: { type: 'number' },
                    date: { type: 'string', format: 'date' },
                  },
                },
              },
            },
          },
          responses: { '201': { description: 'Saved water log confirmation' } },
        },
      },
      '/plans': {
        post: {
          operationId: 'saveWorkoutPlan',
          summary: 'Create or update a reusable workout plan in the Workout Planner',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name', 'exercises'],
                  properties: {
                    name: { type: 'string' },
                    exercises: { type: 'array', items: { type: 'object' } },
                  },
                },
              },
            },
          },
          responses: { '201': { description: 'Saved plan confirmation' } },
        },
      },
      '/programs': {
        get: {
          operationId: 'listProgramsAndPlans',
          summary: 'Saved multi-week programs, pre-built workout plans, and custom exercises',
          responses: { '200': { description: 'Programs, plans, and custom exercises JSON' } },
        },
      },
      '/export': {
        get: {
          operationId: 'exportAllData',
          summary: 'Complete raw JSON snapshot of synced STRIDE data',
          parameters: [
            {
              name: 'sections',
              in: 'query',
              description: 'Comma-separated subset of sections',
              schema: { type: 'string' },
            },
            { name: 'date_from', in: 'query', schema: { type: 'string', format: 'date' } },
            { name: 'date_to', in: 'query', schema: { type: 'string', format: 'date' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 1000 } },
          ],
          responses: { '200': { description: 'Raw STRIDE data snapshot' } },
        },
      },
    },
  };
}

// ---------------------------------------------------------------------------
// HTTP Helpers & Router
// ---------------------------------------------------------------------------

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-api-key, content-type, accept, mcp-protocol-version, mcp-session-id',
  'Access-Control-Max-Age': '86400',
};

function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function jsonRpcError(id: unknown, code: number, message: string, httpStatus = 200): Response {
  return jsonResponse(
    {
      jsonrpc: '2.0',
      id: id ?? null,
      error: { code, message },
    },
    httpStatus,
  );
}

export function normalizeSubpath(pathname: string): string {
  const cleaned = pathname
    .replace(/^\/functions\/v1\/[^/]+/, '')
    .replace(/^\/agent-api(?=\/|$)/, '')
    .replace(/\/+$/, '');
  return cleaned || '/';
}

export function extractBearerToken(req: Request): string | null {
  const auth = req.headers.get('authorization');
  if (auth) {
    const match = auth.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]?.trim()) return match[1].trim();
  }
  const apiKey = req.headers.get('x-api-key');
  if (apiKey?.trim()) return apiKey.trim();
  return null;
}

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

async function handleMcpPost(
  req: Request,
  token: string,
  fetchData: DataFetcher,
  writeData?: DataWriter,
): Promise<Response> {
  let payload: JsonRpcRequest;
  try {
    payload = (await req.json()) as JsonRpcRequest;
  } catch {
    return jsonRpcError(null, -32700, 'Parse error: invalid JSON body', 400);
  }

  if (!payload || typeof payload !== 'object' || payload.jsonrpc !== '2.0' || !payload.method) {
    return jsonRpcError(payload?.id ?? null, -32600, 'Invalid JSON-RPC 2.0 request', 400);
  }

  const { id, method, params = {} } = payload;

  try {
    switch (method) {
      case 'initialize': {
        // Validate token right away so misconfigured/revoked tokens fail immediately.
        await fetchData(token, { sections: ['profile'], limit: 1 });
        const clientVersion =
          typeof params.protocolVersion === 'string' && MCP_SUPPORTED_VERSIONS.has(params.protocolVersion)
            ? params.protocolVersion
            : MCP_DEFAULT_VERSION;
        return jsonResponse({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: clientVersion,
            capabilities: {
              tools: { listChanged: false },
              resources: { subscribe: false, listChanged: false },
            },
            serverInfo: {
              name: 'stride-fitness-agent',
              version: '1.1.0',
            },
            instructions:
              'Access to the user’s STRIDE strength training and nutrition data (read + non-destructive write for food, water, workouts, and plans — no deletes). Call get_overview first for general coaching questions; use log_food (total meal macros or per100) and log_water to log meals/photos/drinks directly into the app, and log_workout or save_workout_plan for training.',
          },
        });
      }

      case 'notifications/initialized':
      case 'notifications/cancelled':
        return new Response(null, { status: 202, headers: CORS_HEADERS });

      case 'ping':
        return jsonResponse({ jsonrpc: '2.0', id, result: {} });

      case 'tools/list':
        return jsonResponse({
          jsonrpc: '2.0',
          id,
          result: { tools: MCP_TOOLS },
        });

      case 'tools/call': {
        const toolName = typeof params.name === 'string' ? params.name : '';
        const toolArgs =
          params.arguments && typeof params.arguments === 'object'
            ? (params.arguments as Record<string, unknown>)
            : {};
        if (!toolName) {
          return jsonRpcError(id, -32602, 'Missing required params.name');
        }
        const data = await executeTool(toolName, toolArgs, token, fetchData, writeData);
        return jsonResponse({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
            isError: false,
          },
        });
      }

      case 'resources/list':
        return jsonResponse({
          jsonrpc: '2.0',
          id,
          result: { resources: MCP_RESOURCES },
        });

      case 'resources/read': {
        const uri = typeof params.uri === 'string' ? params.uri : '';
        if (!uri) return jsonRpcError(id, -32602, 'Missing required params.uri');
        const data = await readResource(uri, token, fetchData);
        return jsonResponse({
          jsonrpc: '2.0',
          id,
          result: {
            contents: [
              {
                uri,
                mimeType: 'application/json',
                text: JSON.stringify(data, null, 2),
              },
            ],
          },
        });
      }

      default:
        return jsonRpcError(id, -32601, `Method not found: ${method}`);
    }
  } catch (err) {
    if (err instanceof AgentAuthError) {
      return jsonResponse({ error: err.message }, 401, {
        'WWW-Authenticate': 'Bearer realm="stride-agent"',
      });
    }
    if (err instanceof AgentBadRequestError) {
      return jsonRpcError(id, -32602, err.message);
    }
    const msg = err instanceof Error ? err.message : 'Internal server error';
    return jsonRpcError(id, -32603, msg, 500);
  }
}

async function parseJsonBody(req: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new AgentBadRequestError('Invalid JSON request body');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AgentBadRequestError('Request body must be a JSON object');
  }
  return body as Record<string, unknown>;
}

export async function handleAgentRequest(
  req: Request,
  fetchData: DataFetcher,
  options?: string | AgentHandlerOptions,
): Promise<Response> {
  const opts: AgentHandlerOptions =
    typeof options === 'string' ? { publicBaseUrl: options } : (options ?? {});

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(req.url);
  const subpath = normalizeSubpath(url.pathname);
  const derivedBase = `${url.origin}${url.pathname.slice(0, url.pathname.length - (subpath === '/' ? 0 : subpath.length)).replace(/\/+$/, '')}`;
  const baseUrl = opts.publicBaseUrl ? opts.publicBaseUrl.replace(/\/+$/, '') : derivedBase;

  // Public discovery & OpenAPI spec (no user data exposed).
  if (req.method === 'GET' && (subpath === '/' || subpath === '/health')) {
    return jsonResponse({
      service: 'stride-agent-api',
      version: '1.1.0',
      readOnly: false,
      permissions: {
        read: ['profile', 'workouts', 'exercises', 'nutrition', 'hydration', 'programs', 'plans', 'export'],
        write: ['nutrition (food_logs)', 'foods', 'hydration (water_logs)', 'workouts', 'plans'],
        delete: false,
      },
      mcpEndpoint: `${baseUrl}/mcp`,
      openApiSpec: `${baseUrl}/openapi.json`,
      restEndpoints: {
        GET: ['/overview', '/profile', '/workouts', '/exercises', '/nutrition', '/hydration', '/programs', '/export'],
        POST: ['/nutrition', '/foods', '/hydration', '/workouts', '/plans'],
      },
    });
  }

  if (req.method === 'GET' && subpath === '/openapi.json') {
    return jsonResponse(buildOpenApiSpec(baseUrl));
  }

  // Stateless Streamable HTTP MCP does not open unsolicited GET SSE streams.
  if (req.method === 'GET' && subpath === '/mcp') {
    return jsonResponse(
      { error: 'Method Not Allowed. Send MCP JSON-RPC 2.0 requests via POST /mcp.' },
      405,
      { Allow: 'POST, OPTIONS' },
    );
  }

  // All remaining routes require a personal STRIDE agent token.
  const token = extractBearerToken(req);
  if (!token) {
    return jsonResponse(
      { error: 'Missing Authorization: Bearer <stride_token> header' },
      401,
      { 'WWW-Authenticate': 'Bearer realm="stride-agent"' },
    );
  }

  if (req.method === 'POST' && (subpath === '/mcp' || subpath === '/')) {
    return handleMcpPost(req, token, fetchData, opts.writeData);
  }

  // Authenticated REST endpoints (GET for reads, POST for non-destructive writes)
  try {
    if (req.method === 'POST') {
      const body = await parseJsonBody(req);
      switch (subpath) {
        case '/nutrition':
          return jsonResponse(
            await executeTool('log_food', body, token, fetchData, opts.writeData),
            201,
          );
        case '/foods':
          return jsonResponse(
            await executeTool('save_food', body, token, fetchData, opts.writeData),
            201,
          );
        case '/hydration':
          return jsonResponse(
            await executeTool('log_water', body, token, fetchData, opts.writeData),
            201,
          );
        case '/workouts':
          return jsonResponse(
            await executeTool('log_workout', body, token, fetchData, opts.writeData),
            201,
          );
        case '/plans':
          return jsonResponse(
            await executeTool('save_workout_plan', body, token, fetchData, opts.writeData),
            201,
          );
        default:
          return jsonResponse({ error: `POST not supported on ${subpath}` }, 405, {
            Allow: 'GET, OPTIONS',
          });
      }
    }

    if (req.method !== 'GET') {
      return jsonResponse(
        { error: 'Non-destructive API: DELETE/PUT/PATCH are not permitted.' },
        405,
        { Allow: 'GET, POST, OPTIONS' },
      );
    }

    const qp = url.searchParams;
    switch (subpath) {
      case '/overview':
        return jsonResponse(
          await executeTool(
            'get_overview',
            { date_from: qp.get('date_from') ?? undefined, date_to: qp.get('date_to') ?? undefined },
            token,
            fetchData,
          ),
        );
      case '/profile':
        return jsonResponse(await executeTool('get_profile', {}, token, fetchData));
      case '/workouts':
        return jsonResponse(
          await executeTool(
            'list_workouts',
            {
              date_from: qp.get('date_from') ?? undefined,
              date_to: qp.get('date_to') ?? undefined,
              exercise_query: qp.get('exercise') ?? qp.get('exercise_query') ?? undefined,
              limit: qp.get('limit') ?? undefined,
            },
            token,
            fetchData,
          ),
        );
      case '/exercises':
        return jsonResponse(
          await executeTool(
            'get_exercise_history',
            {
              query: qp.get('query') ?? undefined,
              date_from: qp.get('date_from') ?? undefined,
              date_to: qp.get('date_to') ?? undefined,
              limit: qp.get('limit') ?? undefined,
            },
            token,
            fetchData,
          ),
        );
      case '/nutrition':
        return jsonResponse(
          await executeTool(
            'get_nutrition_summary',
            {
              date_from: qp.get('date_from') ?? undefined,
              date_to: qp.get('date_to') ?? undefined,
              limit: qp.get('limit') ?? undefined,
            },
            token,
            fetchData,
          ),
        );
      case '/hydration':
        return jsonResponse(
          await executeTool(
            'get_hydration_logs',
            {
              date_from: qp.get('date_from') ?? undefined,
              date_to: qp.get('date_to') ?? undefined,
              limit: qp.get('limit') ?? undefined,
            },
            token,
            fetchData,
          ),
        );
      case '/programs':
        return jsonResponse(await executeTool('list_programs_and_plans', {}, token, fetchData));
      case '/export': {
        const sections = parseSectionsParam(qp.get('sections'));
        const dateFrom = parseDateArg(qp.get('date_from') ?? undefined, 'date_from');
        const dateTo = parseDateArg(qp.get('date_to') ?? undefined, 'date_to');
        const limit = parseLimitArg(qp.get('limit') ?? undefined, 200, 1000);
        return jsonResponse(await fetchData(token, { sections, dateFrom, dateTo, limit }));
      }
      default:
        return jsonResponse({ error: `Not found: ${subpath}` }, 404);
    }
  } catch (err) {
    if (err instanceof AgentAuthError) {
      return jsonResponse({ error: err.message }, 401, {
        'WWW-Authenticate': 'Bearer realm="stride-agent"',
      });
    }
    if (err instanceof AgentBadRequestError) {
      return jsonResponse({ error: err.message }, 400);
    }
    const msg = err instanceof Error ? err.message : 'Internal server error';
    return jsonResponse({ error: msg }, 500);
  }
}
