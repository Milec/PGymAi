import { describe, expect, it, vi } from 'vitest';
import {
  AgentAuthError,
  handleAgentRequest,
  normalizeSubpath,
  type AgentSnapshot,
  type DataFetcher,
  type DataWriter,
  type WritableEntity,
} from '../../supabase/functions/agent-api/protocol';

const VALID_TOKEN = 'stride_test_valid_token_1234567890';

const SAMPLE_SNAPSHOT: AgentSnapshot = {
  schemaVersion: 1,
  readOnly: true,
  generatedAt: '2026-12-22T12:00:00Z',
  profile: {
    id: 'me',
    name: 'Alex',
    sex: 'male',
    bodyweightKg: 80,
    heightCm: 180,
    age: 30,
    units: 'lb',
    prs: { 'back-squat': 160 },
    nutrition: {
      targets: { kcal: 2600, proteinG: 180, carbsG: 280, fatG: 80 },
    },
    hydration: { targetMl: 3000, auto: true },
  },
  workouts: [
    {
      id: 'w1',
      title: 'Upper A',
      startedAt: Date.now() - 2 * 86_400_000,
      finishedAt: Date.now() - 2 * 86_400_000 + 3_600_000,
      entries: [
        {
          id: 'e1',
          exerciseId: 'bench-press',
          sets: [
            { id: 's1', weightKg: 100, reps: 5, rpe: 8, completed: true },
            { id: 's2', weightKg: 100, reps: 5, rpe: 8.5, completed: true },
          ],
        },
        {
          id: 'e2',
          exerciseId: 'custom-1',
          sets: [{ id: 's3', weightKg: 40, reps: 10, completed: true }],
        },
      ],
    },
    {
      id: 'w2',
      title: 'Lower A',
      startedAt: Date.now() - 5 * 86_400_000,
      finishedAt: Date.now() - 5 * 86_400_000 + 3_000_000,
      entries: [
        {
          id: 'e3',
          exerciseId: 'back-squat',
          sets: [{ id: 's4', weightKg: 140, reps: 5, rpe: 8, completed: true }],
        },
      ],
    },
  ],
  custom_exercises: [{ id: 'custom-1', name: 'Cable Lateral Raise', custom: true }],
  programs: [{ id: 'p1', name: 'Novice LP', units: 'kg', active: true }],
  plans: [{ id: 'pl1', name: 'Quick Push', exercises: [{ id: 'pe1', exerciseId: 'bench-press', sets: 3, reps: 8 }] }],
  food_logs: [
    {
      id: 'f1',
      date: '2026-12-21',
      meal: 'breakfast',
      name: 'Greek Yogurt',
      per100: { kcal: 100, proteinG: 10, carbsG: 4, fatG: 5 },
      amountG: 200,
      loggedAt: Date.now() - 86_400_000,
    },
    {
      id: 'f2',
      date: '2026-12-20',
      meal: 'lunch',
      name: 'Chicken Breast',
      per100: { kcal: 165, proteinG: 31, carbsG: 0, fatG: 3.6 },
      amountG: 200,
      loggedAt: Date.now() - 2 * 86_400_000,
    },
  ],
  foods: [],
  water_logs: [
    { id: 'wl1', date: '2026-12-21', ml: 500, loggedAt: Date.now() - 86_400_000 },
    { id: 'wl2', date: '2026-12-21', ml: 1000, loggedAt: Date.now() - 80_000_000 },
  ],
};

function makeFetcher(): DataFetcher {
  return vi.fn(async (token: string) => {
    if (token !== VALID_TOKEN) throw new AgentAuthError('Invalid or revoked agent token');
    return SAMPLE_SNAPSHOT;
  });
}

function makeWriter() {
  const writes: Array<{ entity: WritableEntity; record: Record<string, unknown> }> = [];
  const writer: DataWriter = vi.fn(async (token, entity, record) => {
    if (token !== VALID_TOKEN) throw new AgentAuthError('Invalid or revoked agent token');
    writes.push({ entity, record });
    return {
      ok: true,
      entity,
      id: String(record.id),
      updatedAt: Date.now(),
      record,
    };
  });
  return { writer, writes };
}

describe('agent-api protocol', () => {
  it('normalizes Supabase hosted and local subpaths', () => {
    expect(normalizeSubpath('/functions/v1/agent-api/mcp')).toBe('/mcp');
    expect(normalizeSubpath('/agent-api/workouts/')).toBe('/workouts');
    expect(normalizeSubpath('/functions/v1/agent-api')).toBe('/');
    expect(normalizeSubpath('/overview')).toBe('/overview');
  });

  it('serves discovery metadata and OpenAPI spec without authentication', async () => {
    const fetcher = makeFetcher();
    const health = await handleAgentRequest(
      new Request('https://demo.supabase.co/functions/v1/agent-api/health'),
      fetcher,
    );
    expect(health.status).toBe(200);
    const hJson = (await health.json()) as {
      readOnly: boolean;
      permissions: { delete: boolean; write: string[] };
      mcpEndpoint: string;
    };
    expect(hJson.readOnly).toBe(false);
    expect(hJson.permissions.delete).toBe(false);
    expect(hJson.mcpEndpoint).toBe('https://demo.supabase.co/functions/v1/agent-api/mcp');

    const spec = await handleAgentRequest(
      new Request('https://demo.supabase.co/functions/v1/agent-api/openapi.json'),
      fetcher,
    );
    expect(spec.status).toBe(200);
    const sJson = (await spec.json()) as {
      openapi: string;
      paths: Record<string, { post?: unknown }>;
    };
    expect(sJson.openapi).toBe('3.1.0');
    expect(sJson.paths['/nutrition'].post).toBeDefined();
    expect(sJson.paths['/workouts'].post).toBeDefined();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('rejects missing or invalid tokens with 401 and blocks DELETE methods', async () => {
    const fetcher = makeFetcher();
    const { writer } = makeWriter();

    const missing = await handleAgentRequest(
      new Request('https://demo.supabase.co/functions/v1/agent-api/overview'),
      fetcher,
      { writeData: writer },
    );
    expect(missing.status).toBe(401);

    const invalid = await handleAgentRequest(
      new Request('https://demo.supabase.co/functions/v1/agent-api/nutrition', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer stride_wrong_token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: 'Apple', kcal: 95 }),
      }),
      fetcher,
      { writeData: writer },
    );
    expect(invalid.status).toBe(401);

    const del = await handleAgentRequest(
      new Request('https://demo.supabase.co/functions/v1/agent-api/workouts', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${VALID_TOKEN}` },
      }),
      fetcher,
      { writeData: writer },
    );
    expect(del.status).toBe(405);
  });

  it('handles MCP read tools and resources with canonical MacroSet fields', async () => {
    const fetcher = makeFetcher();
    const mcpUrl = 'https://demo.supabase.co/functions/v1/agent-api/mcp';
    const headers = {
      Authorization: `Bearer ${VALID_TOKEN}`,
      'Content-Type': 'application/json',
    };

    const initRes = await handleAgentRequest(
      new Request(mcpUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: { protocolVersion: '2025-03-26' },
        }),
      }),
      fetcher,
    );
    expect(initRes.status).toBe(200);

    const listRes = await handleAgentRequest(
      new Request(mcpUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
      }),
      fetcher,
    );
    const listJson = (await listRes.json()) as { result: { tools: Array<{ name: string }> } };
    const names = listJson.result.tools.map((t) => t.name);
    expect(names).toContain('list_workouts');
    expect(names).toContain('log_food');
    expect(names).toContain('log_water');
    expect(names).toContain('log_workout');
    expect(names).toContain('save_workout_plan');

    const readRes = await handleAgentRequest(
      new Request(mcpUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 4,
          method: 'resources/read',
          params: { uri: 'stride://overview' },
        }),
      }),
      fetcher,
    );
    const readJson = (await readRes.json()) as {
      result: { contents: Array<{ uri: string; text: string }> };
    };
    const overview = JSON.parse(readJson.result.contents[0].text) as {
      athlete: { name: string };
      hydration: { averageMlPerLoggedDay: number };
      nutrition: {
        loggedDaysCount: number;
        averagesPerLoggedDay: { kcal: number; proteinG: number };
      };
    };
    expect(overview.athlete.name).toBe('Alex');
    expect(overview.hydration.averageMlPerLoggedDay).toBe(1500);
    expect(overview.nutrition.loggedDaysCount).toBe(2);
    // Day 1: 200 kcal / 20g protein, Day 2: 330 kcal / 62g protein -> avg 265 kcal / 41g protein
    expect(overview.nutrition.averagesPerLoggedDay.kcal).toBe(265);
    expect(overview.nutrition.averagesPerLoggedDay.proteinG).toBe(41);
  });

  it('logs food from total meal macros (photo workflow) via MCP and converts accurately to STRIDE per100', async () => {
    const fetcher = makeFetcher();
    const { writer, writes } = makeWriter();
    const mcpUrl = 'https://demo.supabase.co/functions/v1/agent-api/mcp';

    const res = await handleAgentRequest(
      new Request(mcpUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${VALID_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 10,
          method: 'tools/call',
          params: {
            name: 'log_food',
            arguments: {
              name: 'Grilled Salmon Bowl',
              meal: 'lunch',
              date: '2026-12-22',
              kcal: 640,
              protein_g: 46,
              carbs_g: 58,
              fat_g: 22,
              amount_g: 400,
              save_to_my_foods: true,
            },
          },
        }),
      }),
      fetcher,
      { writeData: writer },
    );

    expect(res.status).toBe(200);
    expect(writes).toHaveLength(2);
    expect(writes[0].entity).toBe('food_logs');
    expect(writes[0].record.meal).toBe('lunch');
    expect(writes[0].record.date).toBe('2026-12-22');
    expect(writes[0].record.amountG).toBe(400);
    expect(writes[0].record.servingG).toBe(400);
    expect(writes[0].record.per100).toEqual({
      kcal: 160,
      proteinG: 11.5,
      carbsG: 14.5,
      fatG: 5.5,
    });
    expect(writes[1].entity).toBe('foods');
    expect(writes[1].record.custom).toBe(true);
  });

  it('supports REST POST /hydration (oz->ml), POST /workouts (lb->kg), and POST /plans', async () => {
    const fetcher = makeFetcher();
    const { writer, writes } = makeWriter();
    const headers = {
      Authorization: `Bearer ${VALID_TOKEN}`,
      'Content-Type': 'application/json',
    };

    const waterRes = await handleAgentRequest(
      new Request('https://demo.supabase.co/functions/v1/agent-api/hydration', {
        method: 'POST',
        headers,
        body: JSON.stringify({ oz: 16, date: '2026-12-22' }),
      }),
      fetcher,
      { writeData: writer },
    );
    expect(waterRes.status).toBe(201);
    const waterJson = (await waterRes.json()) as { ml: number };
    expect(waterJson.ml).toBe(473);

    const woRes = await handleAgentRequest(
      new Request('https://demo.supabase.co/functions/v1/agent-api/workouts', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: 'Quick Upper',
          date: '2026-12-22',
          duration_min: 50,
          entries: [
            {
              exercise: 'Bench Press',
              sets: [{ weight_lb: 225, reps: 5, rpe: 8 }],
            },
          ],
        }),
      }),
      fetcher,
      { writeData: writer },
    );
    expect(woRes.status).toBe(201);
    const savedWo = writes[1].record as {
      finishedAt: number;
      startedAt: number;
      entries: Array<{ exerciseId: string; sets: Array<{ weightKg: number; completed: boolean }> }>;
    };
    expect(savedWo.finishedAt - savedWo.startedAt).toBe(50 * 60_000);
    expect(savedWo.entries[0].exerciseId).toBe('bench-press');
    expect(savedWo.entries[0].sets[0].weightKg).toBe(102.1);
    expect(savedWo.entries[0].sets[0].completed).toBe(true);

    const planRes = await handleAgentRequest(
      new Request('https://demo.supabase.co/functions/v1/agent-api/plans', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: 'Push Hypertrophy',
          exercises: [{ exercise: 'Incline Dumbbell Press', sets: 4, reps: 10, weight_kg: 30 }],
        }),
      }),
      fetcher,
      { writeData: writer },
    );
    expect(planRes.status).toBe(201);
    expect(writes[2].entity).toBe('plans');
  });

  it('serves REST read endpoints with X-API-Key and validates query params', async () => {
    const fetcher = makeFetcher();
    const exRes = await handleAgentRequest(
      new Request('https://demo.supabase.co/functions/v1/agent-api/exercises?query=bench', {
        headers: { 'X-API-Key': VALID_TOKEN },
      }),
      fetcher,
    );
    expect(exRes.status).toBe(200);
    const exJson = (await exRes.json()) as {
      exercises: Array<{ exerciseId: string; bestE1rmKg: number }>;
    };
    expect(exJson.exercises).toHaveLength(1);
    expect(exJson.exercises[0].exerciseId).toBe('bench-press');
    // 100 * (1 + 5/30) = 116.7
    expect(exJson.exercises[0].bestE1rmKg).toBe(116.7);

    const badDate = await handleAgentRequest(
      new Request('https://demo.supabase.co/functions/v1/agent-api/nutrition?date_from=not-a-date', {
        headers: { Authorization: `Bearer ${VALID_TOKEN}` },
      }),
      fetcher,
    );
    expect(badDate.status).toBe(400);

    const badSection = await handleAgentRequest(
      new Request('https://demo.supabase.co/functions/v1/agent-api/export?sections=invalid_table', {
        headers: { Authorization: `Bearer ${VALID_TOKEN}` },
      }),
      fetcher,
    );
    expect(badSection.status).toBe(400);
  });
});
