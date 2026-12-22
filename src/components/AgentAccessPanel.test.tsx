import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AgentAccessPanel } from './AgentAccessPanel';
import { useAuthStore } from '@/store/useAuthStore';
import * as agentTokens from '@/lib/agentTokens';

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabaseUrl: 'https://demo.supabase.co',
  supabaseAnonKey: 'anon-test-key',
  supabase: {},
}));

describe('AgentAccessPanel', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({
      configured: true,
      ready: true,
      user: { id: 'user-1', email: 'pilot@stride.test' },
      syncState: 'synced',
      lastSyncedAt: Date.now(),
      errorMsg: null,
    });
  });

  it('renders nothing when signed out', () => {
    useAuthStore.setState({ user: null });
    const { container } = render(<AgentAccessPanel />);
    expect(container.firstChild).toBeNull();
  });

  it('lists existing tokens, generates a new one-time token, and revokes tokens', async () => {
    vi.spyOn(agentTokens, 'listAgentTokens').mockResolvedValue([
      {
        id: 'tok-1',
        name: 'Claude Desktop',
        tokenPrefix: 'stride_exist123',
        createdAt: Date.now() - 86_400_000,
        lastUsedAt: null,
        revokedAt: null,
      },
    ]);
    vi.spyOn(agentTokens, 'createAgentToken').mockResolvedValue({
      token: {
        id: 'tok-2',
        name: 'Cursor',
        tokenPrefix: 'stride_new98765',
        createdAt: Date.now(),
        lastUsedAt: null,
        revokedAt: null,
      },
      rawToken: 'stride_new98765_full_secret_value_for_one_time_display',
    });
    const revokeSpy = vi.spyOn(agentTokens, 'revokeAgentToken').mockResolvedValue();
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(<AgentAccessPanel />);

    expect(await screen.findByText('Claude Desktop')).toBeInTheDocument();
    expect(screen.getByText('stride_exist123…')).toBeInTheDocument();

    // Generate a new token
    fireEvent.change(screen.getByLabelText('Agent token name'), { target: { value: 'Cursor' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Token' }));

    expect(
      await screen.findByText('stride_new98765_full_secret_value_for_one_time_display'),
    ).toBeInTheDocument();
    expect(screen.getByText('COPY THIS TOKEN NOW — SHOWN ONCE ONLY')).toBeInTheDocument();

    // Switch to SQL RPC tab inside the modal
    fireEvent.click(screen.getByRole('button', { name: 'SQL RPC (No Deploy)' }));
    expect(screen.getByText(/DIRECT SUPABASE RPC REQUEST/i)).toBeInTheDocument();

    // Close modal
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => {
      expect(
        screen.queryByText('stride_new98765_full_secret_value_for_one_time_display'),
      ).not.toBeInTheDocument();
    });

    // Revoke the first token
    const revokeButtons = screen.getAllByRole('button', { name: 'Revoke' });
    fireEvent.click(revokeButtons[0]);
    await waitFor(() => {
      expect(revokeSpy).toHaveBeenCalledWith('user-1', 'tok-2');
    });
  });
});
