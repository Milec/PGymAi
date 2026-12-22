/**
 * Supabase Edge Function entrypoint for STRIDE AI Agent Access.
 *
 * Calls the read-only `public.agent_read_data` Postgres RPC using the built-in
 * `SUPABASE_URL` and `SUPABASE_ANON_KEY` environment variables — no service
 * role key is required, so the function itself cannot write user data.
 *
 * Deploy with:
 *   supabase functions deploy agent-api --no-verify-jwt
 * (or rely on supabase/config.toml which sets verify_jwt = false).
 */
import {
  AgentAuthError,
  handleAgentRequest,
  type AgentSnapshot,
  type ReadQuery,
} from './protocol.ts';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

async function fetchViaRpc(token: string, query: ReadQuery): Promise<AgentSnapshot> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !anonKey) {
    throw new Error('Supabase runtime environment variables are missing.');
  }

  const rpcUrl = `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/rpc/agent_read_data`;
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      p_token: token,
      p_sections: query.sections ?? null,
      p_since: query.since ?? null,
      p_date_from: query.dateFrom ?? null,
      p_date_to: query.dateTo ?? null,
      p_limit: query.limit ?? 200,
    }),
  });

  if (!res.ok) {
    let message = `RPC failed (${res.status})`;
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
    throw new Error(message);
  }

  return (await res.json()) as AgentSnapshot;
}

Deno.serve((req: Request) => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const publicBaseUrl = supabaseUrl
    ? `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/agent-api`
    : undefined;
  return handleAgentRequest(req, fetchViaRpc, publicBaseUrl);
});
