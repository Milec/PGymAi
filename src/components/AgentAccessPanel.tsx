import { useEffect, useState } from 'react';
import { Chip, HudButton, HudInput, HudPanel, Modal, Tag } from '@/components/hud';
import { IconCheck, IconCopy, IconKey, IconTrash } from '@/components/icons';
import {
  buildAgentEndpoints,
  buildMcpConfigSnippet,
  buildRestCurlSnippet,
  buildRpcCurlSnippet,
  createAgentToken,
  deleteAgentToken,
  friendlyAgentTokenError,
  listAgentTokens,
  revokeAgentToken,
  type AgentTokenSummary,
} from '@/lib/agentTokens';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase';
import { relativeDay } from '@/lib/time';
import { useAuthStore } from '@/store/useAuthStore';

type ConnectTab = 'mcp' | 'rest' | 'rpc';

function CopyButton({
  text,
  label = 'Copy',
  className = '',
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback when Clipboard API is unavailable (e.g. non-HTTPS context).
      const el = document.createElement('textarea');
      el.value = text;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <HudButton
      type="button"
      variant="ghost"
      sheen={false}
      className={`!min-h-[34px] !px-2.5 !text-[10px] ${className}`}
      onClick={() => void onCopy()}
    >
      {copied ? <IconCheck size={14} className="text-[var(--up)]" /> : <IconCopy size={14} />}
      <span>{copied ? 'Copied' : label}</span>
    </HudButton>
  );
}

export function AgentAccessPanel() {
  const configured = useAuthStore((s) => s.configured);
  const user = useAuthStore((s) => s.user);

  // Only show when cloud sync is configured and the user has an active account session.
  if (!configured || !user) return null;

  return <AgentAccessPanelBody key={user.id} userId={user.id} />;
}

function AgentAccessPanelBody({ userId }: { userId: string }) {
  const [tokens, setTokens] = useState<AgentTokenSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState('');

  // Modal state: either freshly created token (shows rawToken once) or general guide.
  const [modalOpen, setModalOpen] = useState(false);
  const [createdToken, setCreatedToken] = useState<{ name: string; rawToken: string } | null>(null);
  const [tab, setTab] = useState<ConnectTab>('mcp');

  useEffect(() => {
    let active = true;
    listAgentTokens(userId)
      .then((rows) => {
        if (active) setTokens(rows);
      })
      .catch((err: unknown) => {
        if (active) setError(friendlyAgentTokenError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const endpoints =
    supabaseUrl && supabaseAnonKey ? buildAgentEndpoints(supabaseUrl, supabaseAnonKey) : null;

  const activeTokens = tokens.filter((t) => !t.revokedAt);
  const revokedTokens = tokens.filter((t) => !!t.revokedAt);

  const handleCreate = async () => {
    setBusy(true);
    setError(null);
    try {
      const { token, rawToken } = await createAgentToken(userId, label);
      setTokens((prev) => [token, ...prev]);
      setLabel('');
      setCreatedToken({ name: token.name, rawToken });
      setTab('mcp');
      setModalOpen(true);
    } catch (err) {
      setError(friendlyAgentTokenError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (t: AgentTokenSummary) => {
    if (!confirm(`Revoke "${t.name}" (${t.tokenPrefix}…)? Any AI agent using it will immediately lose access.`)) {
      return;
    }
    setError(null);
    try {
      await revokeAgentToken(userId, t.id);
      const now = Date.now();
      setTokens((prev) => prev.map((row) => (row.id === t.id ? { ...row, revokedAt: now } : row)));
    } catch (err) {
      setError(friendlyAgentTokenError(err));
    }
  };

  const handleDelete = async (t: AgentTokenSummary) => {
    setError(null);
    try {
      await deleteAgentToken(userId, t.id);
      setTokens((prev) => prev.filter((row) => row.id !== t.id));
    } catch (err) {
      setError(friendlyAgentTokenError(err));
    }
  };

  const openGuide = () => {
    setCreatedToken(null);
    setTab('mcp');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setCreatedToken(null);
  };

  const displayToken = createdToken?.rawToken ?? '<YOUR_STRIDE_TOKEN>';

  return (
    <HudPanel className="mb-4 p-5" label="AI AGENT ACCESS" bracketColor="var(--cyan)">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <IconKey size={16} className="text-[var(--cyan)]" />
          <Tag color="var(--up)">Read &amp; Log (No Delete)</Tag>
          <Tag color="var(--violet)">MCP + REST + SQL RPC</Tag>
        </div>
        {endpoints && (
          <HudButton
            type="button"
            variant="ghost"
            sheen={false}
            className="!min-h-[34px] !px-3 !text-[10px]"
            onClick={openGuide}
          >
            Connection Guide
          </HudButton>
        )}
      </div>

      <p className="mb-4 text-[12.5px] leading-relaxed text-[var(--ink-dim)]">
        Generate a personal token so AI agents (Claude, ChatGPT, Cursor, Antigravity, or custom
        scripts) can read your synced training &amp; nutrition data — and{' '}
        <strong className="text-[var(--ink)]">log meals, water, workouts, and plans</strong>{' '}
        directly into STRIDE (for example from a photo of your food). Agents can{' '}
        <strong className="text-[var(--ink)]">never delete data</strong> or change your profile, and
        you can revoke any token instantly.
      </p>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <HudInput
          aria-label="Agent token name"
          placeholder="Token name (e.g. Claude, Fitness Coach, Cursor)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !busy && void handleCreate()}
          maxLength={60}
        />
        <HudButton
          type="button"
          className="shrink-0 sm:w-auto"
          onClick={() => void handleCreate()}
          disabled={busy}
        >
          {busy ? 'Generating…' : 'Generate Token'}
        </HudButton>
      </div>

      {error && (
        <div className="chamfer mb-4 border border-[var(--down)] bg-[rgba(255,90,114,0.08)] p-2.5 text-[11.5px] text-[var(--down)]">
          {error}
        </div>
      )}

      {loading && !tokens.length ? (
        <p className="mono text-[11px] text-[var(--ink-faint)]">Loading tokens…</p>
      ) : activeTokens.length === 0 ? (
        <div className="chamfer border border-[var(--line)] bg-[rgba(5,9,20,0.4)] p-3 text-[11.5px] text-[var(--ink-faint)]">
          No active AI agent tokens yet. Create one above to connect an agent to your synced account.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {activeTokens.map((t) => (
            <div
              key={t.id}
              className="chamfer flex flex-wrap items-center justify-between gap-2 border border-[var(--line)] bg-[rgba(5,9,20,0.45)] px-3 py-2.5"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-medium text-[var(--ink)]">{t.name}</span>
                  <span className="mono text-[11px] text-[var(--cyan)]">{t.tokenPrefix}…</span>
                </div>
                <div className="mono mt-0.5 text-[10px] text-[var(--ink-faint)]">
                  Created {relativeDay(t.createdAt)} ·{' '}
                  {t.lastUsedAt ? `Last read ${relativeDay(t.lastUsedAt)}` : 'Never used'}
                </div>
              </div>
              <HudButton
                type="button"
                variant="danger"
                sheen={false}
                className="!min-h-[34px] !px-3 !text-[10px]"
                onClick={() => void handleRevoke(t)}
              >
                Revoke
              </HudButton>
            </div>
          ))}
        </div>
      )}

      {revokedTokens.length > 0 && (
        <div className="mt-4 border-t border-[var(--line)] pt-3">
          <div className="font-head mb-2 text-[9px] tracking-[0.2em] text-[var(--ink-faint)]">
            REVOKED TOKENS ({revokedTokens.length})
          </div>
          <div className="flex flex-col gap-1.5">
            {revokedTokens.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-2 rounded-[3px] border border-[var(--line)]/60 px-3 py-1.5 opacity-70"
              >
                <div className="min-w-0">
                  <span className="text-[12px] text-[var(--ink-dim)] line-through">{t.name}</span>{' '}
                  <span className="mono text-[10px] text-[var(--ink-faint)]">{t.tokenPrefix}…</span>
                  {t.revokedAt && (
                    <span className="mono ml-2 text-[10px] text-[var(--ink-faint)]">
                      Revoked {relativeDay(t.revokedAt)}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete(t)}
                  className="flex h-7 w-7 items-center justify-center rounded-[3px] text-[var(--ink-faint)] hover:text-[var(--down)]"
                  aria-label={`Remove revoked token ${t.name}`}
                  title="Remove from list"
                >
                  <IconTrash size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={createdToken ? `Token Created — ${createdToken.name}` : 'Connect Your AI Agent'}
        wide
      >
        <div className="flex flex-col gap-4">
          {createdToken && (
            <div className="chamfer border border-[var(--amber)] bg-[rgba(255,180,60,0.08)] p-3.5">
              <div className="font-head mb-1 text-[10px] tracking-[0.16em] text-[var(--amber)]">
                COPY THIS TOKEN NOW — SHOWN ONCE ONLY
              </div>
              <p className="mb-2.5 text-[11.5px] leading-relaxed text-[var(--ink-dim)]">
                STRIDE stores only a one-way SHA-256 hash. Once you close this window, you won&apos;t
                be able to view the raw token again (you can always generate a new one).
              </p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <code className="mono block flex-1 overflow-x-auto rounded-[3px] border border-[var(--line-strong)] bg-[rgba(5,9,20,0.85)] px-3 py-2 text-[11.5px] text-[var(--cyan)]">
                  {createdToken.rawToken}
                </code>
                <CopyButton text={createdToken.rawToken} label="Copy Token" className="shrink-0" />
              </div>
            </div>
          )}

          {endpoints && (
            <>
              <div className="flex flex-wrap gap-2">
                <Chip active={tab === 'mcp'} onClick={() => setTab('mcp')}>
                  Remote MCP
                </Chip>
                <Chip active={tab === 'rest'} onClick={() => setTab('rest')} color="var(--violet)">
                  REST API
                </Chip>
                <Chip active={tab === 'rpc'} onClick={() => setTab('rpc')} color="var(--amber)">
                  SQL RPC (No Deploy)
                </Chip>
              </div>

              {tab === 'mcp' && (
                <div className="flex flex-col gap-3">
                  <p className="text-[12px] leading-relaxed text-[var(--ink-dim)]">
                    Connect MCP-compatible agents (Claude, Cursor, Windsurf, Antigravity, ChatGPT)
                    over Streamable HTTP. Read tools:{' '}
                    <span className="mono text-[var(--ink)]">get_overview</span>,{' '}
                    <span className="mono text-[var(--ink)]">list_workouts</span>,{' '}
                    <span className="mono text-[var(--ink)]">get_exercise_history</span>,{' '}
                    <span className="mono text-[var(--ink)]">get_nutrition_summary</span>,{' '}
                    <span className="mono text-[var(--ink)]">get_hydration_logs</span>,{' '}
                    <span className="mono text-[var(--ink)]">list_programs_and_plans</span>. Write
                    tools (no deletes): <span className="mono text-[var(--cyan)]">log_food</span>,{' '}
                    <span className="mono text-[var(--cyan)]">save_food</span>,{' '}
                    <span className="mono text-[var(--cyan)]">log_water</span>,{' '}
                    <span className="mono text-[var(--cyan)]">log_workout</span>,{' '}
                    <span className="mono text-[var(--cyan)]">save_workout_plan</span>.
                  </p>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-head text-[10px] tracking-[0.18em] text-[var(--ink-faint)]">
                        MCP ENDPOINT URL
                      </span>
                      <CopyButton text={endpoints.mcpUrl} label="Copy URL" />
                    </div>
                    <code className="mono block overflow-x-auto rounded-[3px] border border-[var(--line)] bg-[rgba(5,9,20,0.75)] px-3 py-2 text-[11px] text-[var(--ink)]">
                      {endpoints.mcpUrl}
                    </code>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-head text-[10px] tracking-[0.18em] text-[var(--ink-faint)]">
                        MCP CLIENT CONFIG JSON
                      </span>
                      <CopyButton
                        text={buildMcpConfigSnippet(endpoints.mcpUrl, displayToken)}
                        label="Copy JSON"
                      />
                    </div>
                    <pre className="mono overflow-x-auto rounded-[3px] border border-[var(--line)] bg-[rgba(5,9,20,0.75)] p-3 text-[11px] leading-relaxed text-[var(--ink)]">
                      {buildMcpConfigSnippet(endpoints.mcpUrl, displayToken)}
                    </pre>
                  </div>

                  <p className="text-[11px] text-[var(--ink-faint)]">
                    Requires deploying the included{' '}
                    <span className="mono text-[var(--cyan)]">supabase/functions/agent-api</span>{' '}
                    Edge Function once. If you haven&apos;t deployed it yet, use the{' '}
                    <strong className="text-[var(--ink-dim)]">SQL RPC</strong> tab.
                  </p>
                </div>
              )}

              {tab === 'rest' && (
                <div className="flex flex-col gap-3">
                  <p className="text-[12px] leading-relaxed text-[var(--ink-dim)]">
                    Clean Bearer-authenticated JSON endpoints for Custom GPT Actions, scripts, or
                    any HTTP-capable agent.{' '}
                    <strong className="text-[var(--ink)]">GET</strong>:{' '}
                    <span className="mono text-[var(--ink)]">/overview</span>,{' '}
                    <span className="mono text-[var(--ink)]">/profile</span>,{' '}
                    <span className="mono text-[var(--ink)]">/workouts</span>,{' '}
                    <span className="mono text-[var(--ink)]">/exercises</span>,{' '}
                    <span className="mono text-[var(--ink)]">/nutrition</span>,{' '}
                    <span className="mono text-[var(--ink)]">/hydration</span>,{' '}
                    <span className="mono text-[var(--ink)]">/programs</span>,{' '}
                    <span className="mono text-[var(--ink)]">/export</span>.{' '}
                    <strong className="text-[var(--cyan)]">POST</strong>:{' '}
                    <span className="mono text-[var(--cyan)]">/nutrition</span>,{' '}
                    <span className="mono text-[var(--cyan)]">/foods</span>,{' '}
                    <span className="mono text-[var(--cyan)]">/hydration</span>,{' '}
                    <span className="mono text-[var(--cyan)]">/workouts</span>,{' '}
                    <span className="mono text-[var(--cyan)]">/plans</span>.
                  </p>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-head text-[10px] tracking-[0.18em] text-[var(--ink-faint)]">
                        OPENAPI 3.1 SPEC (CUSTOM GPTS)
                      </span>
                      <CopyButton text={endpoints.openApiUrl} label="Copy URL" />
                    </div>
                    <code className="mono block overflow-x-auto rounded-[3px] border border-[var(--line)] bg-[rgba(5,9,20,0.75)] px-3 py-2 text-[11px] text-[var(--ink)]">
                      {endpoints.openApiUrl}
                    </code>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-head text-[10px] tracking-[0.18em] text-[var(--ink-faint)]">
                        EXAMPLE REQUEST
                      </span>
                      <CopyButton
                        text={buildRestCurlSnippet(endpoints.restBaseUrl, displayToken)}
                        label="Copy curl"
                      />
                    </div>
                    <pre className="mono overflow-x-auto rounded-[3px] border border-[var(--line)] bg-[rgba(5,9,20,0.75)] p-3 text-[11px] leading-relaxed text-[var(--ink)]">
                      {buildRestCurlSnippet(endpoints.restBaseUrl, displayToken)}
                    </pre>
                  </div>
                </div>
              )}

              {tab === 'rpc' && (
                <div className="flex flex-col gap-3">
                  <p className="text-[12px] leading-relaxed text-[var(--ink-dim)]">
                    Works immediately after running{' '}
                    <span className="mono text-[var(--cyan)]">supabase/schema.sql</span> — no Edge
                    Function deployment needed. Optional JSON body filters:{' '}
                    <span className="mono text-[var(--ink)]">p_sections</span>,{' '}
                    <span className="mono text-[var(--ink)]">p_date_from</span>,{' '}
                    <span className="mono text-[var(--ink)]">p_date_to</span>,{' '}
                    <span className="mono text-[var(--ink)]">p_limit</span>.
                  </p>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-head text-[10px] tracking-[0.18em] text-[var(--ink-faint)]">
                        DIRECT SUPABASE RPC REQUEST
                      </span>
                      <CopyButton
                        text={buildRpcCurlSnippet(endpoints.rpcUrl, endpoints.anonKey, displayToken)}
                        label="Copy curl"
                      />
                    </div>
                    <pre className="mono overflow-x-auto rounded-[3px] border border-[var(--line)] bg-[rgba(5,9,20,0.75)] p-3 text-[11px] leading-relaxed text-[var(--ink)]">
                      {buildRpcCurlSnippet(endpoints.rpcUrl, endpoints.anonKey, displayToken)}
                    </pre>
                  </div>
                </div>
              )}
            </>
          )}

          <div className="flex justify-end pt-1">
            <HudButton type="button" onClick={closeModal}>
              Done
            </HudButton>
          </div>
        </div>
      </Modal>
    </HudPanel>
  );
}
