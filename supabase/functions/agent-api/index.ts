/**
 * Supabase Edge Function entrypoint for STRIDE AI Agent Access.
 *
 * Calls `public.agent_read_data` and `public.agent_write_record` Postgres RPCs
 * using the built-in `SUPABASE_URL` and `SUPABASE_ANON_KEY` environment
 * variables — no service role key is required, so Postgres enforces token auth,
 * user isolation, allowlisted write tables, and no-delete guarantees.
 *
 * Deploy with:
 *   supabase functions deploy agent-api --no-verify-jwt
 * (or rely on supabase/config.toml which sets verify_jwt = false).
 */
import {
  AgentAuthError,
  AgentBadRequestError,
  handleAgentRequest,
  type AgentSnapshot,
  type ReadQuery,
  type WritableEntity,
  type WriteResult,
} from './protocol.ts';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

async function callRpc<T>(fnName: string, body: Record<string, unknown>): Promise<T> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !anonKey) {
    throw new Error('Supabase runtime environment variables are missing.');
  }

  const rpcUrl = `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/rpc/${fnName}`;
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let message = `RPC ${fnName} failed (${res.status})`;
    let code = '';
    try {
      const errBody = (await res.json()) as { message?: string; code?: string };
      if (errBody.message) message = errBody.message;
      if (errBody.code) code = errBody.code;
    } catch {
      // Ignore non-JSON error bodies
    }
    if (code === '28000' || /invalid or revoked agent token/i.test(message)) {
      throw new AgentAuthError('Invalid or revoked agent token');
    }
    if (code === '22023') {
      throw new AgentBadRequestError(message);
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

function fetchViaRpc(token: string, query: ReadQuery): Promise<AgentSnapshot> {
  return callRpc<AgentSnapshot>('agent_read_data', {
    p_token: token,
    p_sections: query.sections ?? null,
    p_since: query.since ?? null,
    p_date_from: query.dateFrom ?? null,
    p_date_to: query.dateTo ?? null,
    p_limit: query.limit ?? 200,
  });
}

function writeViaRpc(
  token: string,
  entity: WritableEntity,
  record: Record<string, unknown>,
): Promise<WriteResult> {
  return callRpc<WriteResult>('agent_write_record', {
    p_token: token,
    p_entity: entity,
    p_record: record,
  });
}

Deno.serve((req: Request) => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const publicBaseUrl = supabaseUrl
    ? `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/agent-api`
    : undefined;
  return handleAgentRequest(req, fetchViaRpc, { publicBaseUrl, writeData: writeViaRpc });
});
