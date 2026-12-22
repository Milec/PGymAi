import { describe, expect, it } from 'vitest';
import {
  buildAgentEndpoints,
  buildMcpConfigSnippet,
  buildRestCurlSnippet,
  buildRpcCurlSnippet,
  friendlyAgentTokenError,
  generateRawToken,
  hashToken,
  tokenPrefix,
} from './agentTokens';

describe('agentTokens helpers', () => {
  it('generates unique URL-safe stride_ tokens with high entropy', () => {
    const a = generateRawToken();
    const b = generateRawToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^stride_[A-Za-z0-9_-]{43}$/);
    expect(tokenPrefix(a)).toBe(a.slice(0, 15));
  });

  it('hashes tokens with lowercase hex SHA-256 matching Postgres', async () => {
    // Standard FIPS 180-4 SHA-256 vector for "abc"
    const expected = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
    expect(await hashToken('abc')).toBe(expected);
    // Trims surrounding whitespace to match Postgres trim(p_token)
    expect(await hashToken('  abc\n')).toBe(expected);
  });

  it('builds clean endpoint URLs regardless of trailing slashes', () => {
    const ep = buildAgentEndpoints('https://demo.supabase.co///', 'anon-key-123');
    expect(ep.mcpUrl).toBe('https://demo.supabase.co/functions/v1/agent-api/mcp');
    expect(ep.restBaseUrl).toBe('https://demo.supabase.co/functions/v1/agent-api');
    expect(ep.openApiUrl).toBe('https://demo.supabase.co/functions/v1/agent-api/openapi.json');
    expect(ep.rpcUrl).toBe('https://demo.supabase.co/rest/v1/rpc/agent_read_data');
    expect(ep.anonKey).toBe('anon-key-123');
  });

  it('builds valid MCP JSON, REST curl, and SQL RPC curl snippets', () => {
    const ep = buildAgentEndpoints('https://demo.supabase.co', 'pub_key');
    const mcpJson = JSON.parse(buildMcpConfigSnippet(ep.mcpUrl, 'stride_secret')) as {
      mcpServers: { stride: { url: string; headers: { Authorization: string } } };
    };
    expect(mcpJson.mcpServers.stride.url).toBe(ep.mcpUrl);
    expect(mcpJson.mcpServers.stride.headers.Authorization).toBe('Bearer stride_secret');

    const restCurl = buildRestCurlSnippet(ep.restBaseUrl, 'stride_secret');
    expect(restCurl).toContain('Authorization: Bearer stride_secret');
    expect(restCurl).toContain('/functions/v1/agent-api/overview');

    const rpcCurl = buildRpcCurlSnippet(ep.rpcUrl, ep.anonKey, 'stride_secret');
    expect(rpcCurl).toContain('apikey: pub_key');
    expect(rpcCurl).toContain('"p_token":"stride_secret"');
    expect(rpcCurl).toContain('/rest/v1/rpc/agent_read_data');
  });

  it('translates missing agent_tokens table errors into a helpful hint', () => {
    expect(
      friendlyAgentTokenError(new Error('Could not find the table public.agent_tokens in the schema cache')),
    ).toContain('supabase/schema.sql');
    expect(friendlyAgentTokenError(new Error('Network offline'))).toBe('Network offline');
  });
});
