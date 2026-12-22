import { describe, expect, it, vi } from 'vitest';
import {
  AgentAuthError,
  handleAgentRequest,
  normalizeSubpath,
  type AgentSnapshot,
  type DataFetcher,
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
      targets: { kcal: 2600, protein: 180, carbs: 280, fat: 80 },
    },
    hydration: { targetMl: 3000, mode: 'auto' },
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
      per100: { kcal: 100, protein: 10, carbs: 4, fat: 5 },
      amountG: 200,
      loggedAt: Date.now() - 86_400_000,
    },
    {
      id: 'f2',
      date: '2026-12-20',
      meal: 'lunch',
      name: 'Chicken Breast',
      per100: { kcal: 165, protein: 31, carbs: 0, fat: 3.6 },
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
    const hJson = (await health.json()) as { readOnly: boolean; mcpEndpoint: string };
    expect(hJson.readOnly).toBe(true);
    expect(hJson.mcpEndpoint).toBe('https://demo.supabase.co/functions/v1/agent-api/mcp');

    const spec = await handleAgentRequest(
      new Request('https://demo.supabase.co/functions/v1/agent-api/openapi.json'),
      fetcher,
    );
    expect(spec.status).toBe(200);
    const sJson = (await spec.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(sJson.openapi).toBe('3.1.0');
    expect(sJson.paths['/workouts']).toBeDefined();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('rejects missing or invalid tokens with 401 and blocks write HTTP methods', async () => {
    const fetcher = makeFetcher();
    const missing = await handleAgentRequest(
      new Request('https://demo.supabase.co/functions/v1/agent-api/overview'),
      fetcher,
    );
    expect(missing.status).toBe(401);

    const invalid = await handleAgentRequest(
      new Request('https://demo.supabase.co/functions/v1/agent-api/overview', {
        headers: { Authorization: 'Bearer stride_wrong_token' },
      }),
      fetcher,
    );
    expect(invalid.status).toBe(401);

    const del = await handleAgentRequest(
      new Request('https://demo.supabase.co/functions/v1/agent-api/workouts', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${VALID_TOKEN}` },
      }),
      fetcher,
    );
    expect(del.status).toBe(405);
  });

  it('handles MCP initialize, tools/list, tools/call, and resources/read', async () => {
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
    const initJson = (await initRes.json()) as {
      result: { protocolVersion: string; serverInfo: { name: string } };
    };
    expect(initJson.result.protocolVersion).toBe('2025-03-26');
    expect(initJson.result.serverInfo.name).toBe('stride-fitness-agent');

    const listRes = await handleAgentRequest(
      new Request(mcpUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
      }),
      fetcher,
    );
    const listJson = (await listRes.json()) as { result: { tools: Array<{ name: string }> } };
    expect(listJson.result.tools.map((t) => t.name)).toContain('list_workouts');

    const callRes = await handleAgentRequest(
      new Request(mcpUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'list_workouts', arguments: { exercise_query: 'cable' } },
        }),
      }),
      fetcher,
    );
    const callJson = (await callRes.json()) as {
      result: { content: Array<{ text: string }> };
    };
    const parsed = JSON.parse(callJson.result.content[0].text) as {
      unit: string;
      count: number;
      workouts: Array<{ entries: Array<{ exerciseName: string }> }>;
    };
    expect(parsed.unit).toBe('lb');
    expect(parsed.count).toBe(1);
    expect(parsed.workouts[0].entries[0].exerciseName).toBe('Cable Lateral Raise');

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
    expect(readJson.result.contents[0].uri).toBe('stride://overview');
    const overview = JSON.parse(readJson.result.contents[0].text) as {
      athlete: { name: string };
      hydration: { averageMlPerLoggedDay: number };
      nutrition: { loggedDaysCount: number; averagesPerLoggedDay: { kcal: number } };
    };
    expect(overview.athlete.name).toBe('Alex');
    expect(overview.hydration.averageMlPerLoggedDay).toBe(1500);
    expect(overview.nutrition.loggedDaysCount).toBe(2);
    // Day 1: 200 kcal, Day 2: 330 kcal -> avg 265 kcal
    expect(overview.nutrition.averagesPerLoggedDay.kcal).toBe(265);
  });

  it('serves REST endpoints with X-API-Key and validates query params', async () => {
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
