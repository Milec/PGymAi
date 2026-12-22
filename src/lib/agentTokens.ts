import { supabase } from '@/lib/supabase';

export interface AgentTokenSummary {
  id: string;
  name: string;
  tokenPrefix: string;
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
}

export interface AgentEndpoints {
  mcpUrl: string;
  restBaseUrl: string;
  openApiUrl: string;
  rpcUrl: string;
  anonKey: string;
}

interface AgentTokenRow {
  id: string;
  name: string;
  token_prefix: string;
  created_at: number | string;
  last_used_at: number | string | null;
  revoked_at: number | string | null;
}

const TOKEN_PREFIX = 'stride_';
const TOKEN_BYTES = 32;

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Generate a cryptographically random personal access token (`stride_<base64url>`). */
export function generateRawToken(): string {
  const bytes = new Uint8Array(TOKEN_BYTES);
  crypto.getRandomValues(bytes);
  return `${TOKEN_PREFIX}${toBase64Url(bytes)}`;
}

/**
 * Lowercase hex SHA-256 of the trimmed token. Matches Postgres:
 * `encode(sha256(convert_to(trim(p_token), 'UTF8')), 'hex')`.
 */
export async function hashToken(rawToken: string): Promise<string> {
  const encoded = new TextEncoder().encode(rawToken.trim());
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Short non-secret prefix stored for display in the token management list. */
export function tokenPrefix(rawToken: string): string {
  return rawToken.slice(0, 15);
}

/** Build the Remote MCP, REST API, OpenAPI, and SQL RPC URLs for a Supabase project. */
export function buildAgentEndpoints(supabaseUrl: string, anonKey: string): AgentEndpoints {
  const base = supabaseUrl.replace(/\/+$/, '');
  const restBaseUrl = `${base}/functions/v1/agent-api`;
  return {
    mcpUrl: `${restBaseUrl}/mcp`,
    restBaseUrl,
    openApiUrl: `${restBaseUrl}/openapi.json`,
    rpcUrl: `${base}/rest/v1/rpc/agent_read_data`,
    anonKey,
  };
}

/** Ready-to-paste MCP client configuration (Claude, Cursor, Windsurf, Antigravity, etc.). */
export function buildMcpConfigSnippet(mcpUrl: string, token = '<YOUR_STRIDE_TOKEN>'): string {
  return JSON.stringify(
    {
      mcpServers: {
        stride: {
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    },
    null,
    2,
  );
}

/** Ready-to-run curl command for the clean Bearer REST API (requires `agent-api` Edge Function). */
export function buildRestCurlSnippet(restBaseUrl: string, token = '<YOUR_STRIDE_TOKEN>'): string {
  return [
    `# Read athlete overview`,
    `curl -H "Authorization: Bearer ${token}" \\`,
    `  "${restBaseUrl}/overview"`,
    ``,
    `# Log a meal (e.g. estimated from a photo)`,
    `curl -X POST "${restBaseUrl}/nutrition" \\`,
    `  -H "Authorization: Bearer ${token}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{"name":"Chicken Burrito Bowl","meal":"lunch","kcal":720,"protein_g":48,"carbs_g":68,"fat_g":26,"amount_g":450}'`,
  ].join('\n');
}

/** Ready-to-run curl command for the pure-SQL RPC (works immediately with just `schema.sql`). */
export function buildRpcCurlSnippet(
  rpcUrl: string,
  anonKey: string,
  token = '<YOUR_STRIDE_TOKEN>',
): string {
  return [
    `curl -X POST "${rpcUrl}" \\`,
    `  -H "apikey: ${anonKey}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{"p_token":"${token}","p_limit":50}'`,
  ].join('\n');
}

function mapRow(row: AgentTokenRow): AgentTokenSummary {
  return {
    id: row.id,
    name: row.name,
    tokenPrefix: row.token_prefix,
    createdAt: Number(row.created_at),
    lastUsedAt: row.last_used_at === null ? null : Number(row.last_used_at),
    revokedAt: row.revoked_at === null ? null : Number(row.revoked_at),
  };
}

/** Translate missing-table Postgres errors into an actionable setup hint. */
export function friendlyAgentTokenError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/relation .*agent_tokens.* does not exist|not find the table|schema cache/i.test(msg)) {
    return 'Agent access table missing — re-run supabase/schema.sql in your Supabase SQL Editor.';
  }
  return msg;
}

export async function listAgentTokens(userId: string): Promise<AgentTokenSummary[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('agent_tokens')
    .select('id, name, token_prefix, created_at, last_used_at, revoked_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return ((data ?? []) as AgentTokenRow[]).map(mapRow);
}

export async function createAgentToken(
  userId: string,
  label: string,
): Promise<{ token: AgentTokenSummary; rawToken: string }> {
  if (!supabase) throw new Error('Cloud sync is not configured.');
  const name = label.trim() || 'AI Agent';
  const rawToken = generateRawToken();
  const tokenHash = await hashToken(rawToken);
  const createdAt = Date.now();

  const { data, error } = await supabase
    .from('agent_tokens')
    .insert({
      user_id: userId,
      name,
      token_prefix: tokenPrefix(rawToken),
      token_hash: tokenHash,
      created_at: createdAt,
    })
    .select('id, name, token_prefix, created_at, last_used_at, revoked_at')
    .single();

  if (error) throw new Error(error.message);
  return { token: mapRow(data as AgentTokenRow), rawToken };
}

export async function revokeAgentToken(userId: string, tokenId: string): Promise<void> {
  if (!supabase) throw new Error('Cloud sync is not configured.');
  const { error } = await supabase
    .from('agent_tokens')
    .update({ revoked_at: Date.now() })
    .eq('user_id', userId)
    .eq('id', tokenId);

  if (error) throw new Error(error.message);
}

export async function deleteAgentToken(userId: string, tokenId: string): Promise<void> {
  if (!supabase) throw new Error('Cloud sync is not configured.');
  const { error } = await supabase
    .from('agent_tokens')
    .delete()
    .eq('user_id', userId)
    .eq('id', tokenId);

  if (error) throw new Error(error.message);
}
