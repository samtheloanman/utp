import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({
  getSession: vi.fn(),
  signOut: vi.fn(),
  linkWallet: vi.fn(),
  rows: vi.fn(),
  profile: vi.fn(),
  updateUsername: vi.fn(),
  votes: vi.fn(),
  ballotsIn: vi.fn(),
  optionsIn: vi.fn(),
  proposals: vi.fn(),
  account: { address: undefined as string | undefined, isConnected: false },
}));

vi.mock('wagmi', () => ({
  useAccount: () => m.account,
  useConnect: () => ({ connect: vi.fn(), connectors: [{ id: 'injected' }], isPending: false }),
  useSignMessage: () => ({ signMessageAsync: vi.fn() }),
}));

vi.mock('@/lib/supabaseAuth/client', () => ({
  createClient: () => ({
    auth: { getSession: m.getSession, signOut: m.signOut },
    from: (table: string) => {
      if (table === 'wallet_links') {
        return { select: () => ({ eq: m.rows }) };
      }
      if (table === 'user_profiles') {
        return {
          select: () => ({ eq: () => ({ maybeSingle: m.profile }) }),
          update: (payload: unknown) => ({
            eq: (col: string, val: string) => ({
              select: () => m.updateUsername(payload, col, val),
            }),
          }),
        };
      }
      if (table === 'vote_voter_links') {
        return { select: () => ({ eq: () => ({ order: m.votes }) }) };
      }
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            in: m.ballotsIn,
            eq: () => ({ order: m.proposals }),
          }),
        };
      }
      if (table === 'civic_proposal_options') {
        return { select: () => ({ in: m.optionsIn }) };
      }
      return { select: () => ({ eq: m.rows }) };
    },
  }),
}));

vi.mock('@/lib/wallet/linkFlow', () => ({ linkWallet: m.linkWallet }));

import AccountPage from './page';

const ADDR = '0x1111111111111111111111111111111111111111';
const USER_ID = 'user-123';

describe('account page', () => {
  beforeEach(() => {
    m.getSession.mockReset();
    m.signOut.mockReset().mockResolvedValue({ error: null });
    m.linkWallet.mockReset();
    m.rows.mockReset().mockResolvedValue({ data: [] });
    m.profile.mockReset().mockResolvedValue({ data: null });
    m.updateUsername.mockReset().mockResolvedValue({ data: [{ username: 'new_handle' }], error: null });
    m.votes.mockReset().mockResolvedValue({ data: [] });
    m.ballotsIn.mockReset().mockResolvedValue({ data: [] });
    m.optionsIn.mockReset().mockResolvedValue({ data: [] });
    m.proposals.mockReset().mockResolvedValue({ data: [] });
    m.account = { address: undefined, isConnected: false };
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('asks a signed-out visitor to sign in', async () => {
    m.getSession.mockResolvedValue({ data: { session: null } });
    const { findByText } = render(<AccountPage />);
    expect(((await findByText('Sign in')) as HTMLAnchorElement).getAttribute('href')).toBe('/login?redirect=/account');
  });

  it('links the connected wallet and then lists it', async () => {
    m.getSession.mockResolvedValue({ data: { session: { access_token: 't', user: { id: USER_ID } } } });
    m.account = { address: ADDR, isConnected: true };
    m.linkWallet.mockResolvedValue({ ok: true });
    const { findByText, getByText } = render(<AccountPage />);
    await findByText('No wallet linked yet.');
    m.rows.mockResolvedValue({ data: [{ address: ADDR, chain_id: 31 }] });
    fireEvent.click(getByText('Link this wallet'));
    await findByText('Wallet linked to your account.');
    expect(m.linkWallet).toHaveBeenCalledWith(expect.objectContaining({ address: ADDR, chainId: 31 }));
    await waitFor(() => expect(getByText(/chain 31/)).toBeTruthy());
  });

  it('shows why linking failed', async () => {
    m.getSession.mockResolvedValue({ data: { session: { access_token: 't', user: { id: USER_ID } } } });
    m.account = { address: ADDR, isConnected: true };
    m.linkWallet.mockResolvedValue({ ok: false, message: 'This wallet is already linked to another account.' });
    const { findByText, findByRole } = render(<AccountPage />);
    fireEvent.click(await findByText('Link this wallet'));
    expect((await findByRole('alert')).textContent).toBe('This wallet is already linked to another account.');
  });

  it('uses NEXT_PUBLIC_CHAIN_ID when configured to a valid positive integer', async () => {
    vi.stubEnv('NEXT_PUBLIC_CHAIN_ID', '99931');
    m.getSession.mockResolvedValue({ data: { session: { access_token: 't', user: { id: USER_ID } } } });
    m.account = { address: ADDR, isConnected: true };
    m.linkWallet.mockResolvedValue({ ok: true });
    const { findByText } = render(<AccountPage />);
    fireEvent.click(await findByText('Link this wallet'));
    await findByText('Wallet linked to your account.');
    expect(m.linkWallet).toHaveBeenCalledWith(expect.objectContaining({ address: ADDR, chainId: 99931 }));
  });

  it('falls back to chain 31 when NEXT_PUBLIC_CHAIN_ID is invalid', async () => {
    for (const invalid of ['testnet', '   ', '0', '-5', '31.5']) {
      vi.stubEnv('NEXT_PUBLIC_CHAIN_ID', invalid);
      m.linkWallet.mockReset().mockResolvedValue({ ok: true });
      m.getSession.mockResolvedValue({ data: { session: { access_token: 't', user: { id: USER_ID } } } });
      m.account = { address: ADDR, isConnected: true };
      const { findByText, unmount } = render(<AccountPage />);
      fireEvent.click(await findByText('Link this wallet'));
      await findByText('Wallet linked to your account.');
      expect(m.linkWallet).toHaveBeenCalledWith(expect.objectContaining({ address: ADDR, chainId: 31 }));
      unmount();
    }
  });

  it('renders identity level badge, vote receipts, and proposed issues', async () => {
    m.getSession.mockResolvedValue({
      data: { session: { access_token: 't', user: { id: USER_ID, email: 'citizen@utp.org' } } },
    });
    m.profile.mockResolvedValue({ data: { username: 'civic_voter', identity_level: 3 } });
    m.votes.mockResolvedValue({
      data: [
        {
          ballot_id: 'ballot-1',
          current_option_id: 'opt-1',
          current_cohort: 'global',
          last_event_seq: 42,
          voter_commitment: '\\xabcdef1234567890',
          updated_at: '2026-12-08T00:00:00Z',
        },
      ],
    });
    m.ballotsIn.mockResolvedValue({ data: [{ id: 'ballot-1', title: 'AI Safety Audit Mandate' }] });
    m.optionsIn.mockResolvedValue({ data: [{ id: 'opt-1', option_text: 'Support' }] });
    m.proposals.mockResolvedValue({
      data: [
        { id: 'prop-1', title: 'Open Municipal Budgets', category: 'Economy', status: 'draft', created_at: '2026-12-08T00:00:00Z' },
      ],
    });

    const { findByText, findByTestId } = render(<AccountPage />);
    expect((await findByTestId('identity-level-badge')).textContent).toBe('Level 3 · Verified Pass');
    expect(await findByText('@civic_voter')).toBeTruthy();
    expect(await findByText('AI Safety Audit Mandate')).toBeTruthy();
    expect(await findByText('Choice: Support')).toBeTruthy();
    expect(await findByText(/Receipt #42/)).toBeTruthy();
    expect(await findByText('Open Municipal Budgets')).toBeTruthy();
    expect(await findByText('draft')).toBeTruthy();
  });

  it('validates and saves username updates', async () => {
    m.getSession.mockResolvedValue({
      data: { session: { access_token: 't', user: { id: USER_ID } } },
    });
    const { findByLabelText, findByText, findByRole } = render(<AccountPage />);
    const input = await findByLabelText('Username');

    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.click(await findByText('Save username'));
    expect((await findByRole('alert')).textContent).toContain('3–32 characters');
    expect(m.updateUsername).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'new_handle' } });
    fireEvent.click(await findByText('Save username'));
    expect(await findByText('Username saved.')).toBeTruthy();
    expect(m.updateUsername).toHaveBeenCalledWith({ username: 'new_handle' }, 'id', USER_ID);
  });

  it('signs out and returns to the signed-out prompt', async () => {
    m.getSession.mockResolvedValue({
      data: { session: { access_token: 't', user: { id: USER_ID } } },
    });
    const { findByText } = render(<AccountPage />);
    fireEvent.click(await findByText('Sign out'));
    await waitFor(() => expect(m.signOut).toHaveBeenCalledTimes(1));
    expect(await findByText('Sign in')).toBeTruthy();
  });

  it('shows friendly error on duplicate username and missing profile row', async () => {
    m.getSession.mockResolvedValue({
      data: { session: { access_token: 't', user: { id: USER_ID } } },
    });
    const { findByLabelText, findByText, findByRole } = render(<AccountPage />);
    const input = await findByLabelText('Username');

    m.updateUsername.mockResolvedValueOnce({ data: null, error: { code: '23505', message: 'duplicate key' } });
    fireEvent.change(input, { target: { value: 'taken_name' } });
    fireEvent.click(await findByText('Save username'));
    expect((await findByRole('alert')).textContent).toBe('That username is already taken.');

    m.updateUsername.mockResolvedValueOnce({ data: [], error: null });
    fireEvent.change(input, { target: { value: 'fresh_name' } });
    fireEvent.click(await findByText('Save username'));
    expect((await findByRole('alert')).textContent).toBe(
      'Profile record not found. Please sign out and sign in again.',
    );
  });

  it('upgrades identity level badge to Level 2 immediately after wallet link when profile level is 1', async () => {
    m.getSession.mockResolvedValue({
      data: { session: { access_token: 't', user: { id: USER_ID } } },
    });
    m.profile.mockResolvedValue({ data: { username: 'voter1', identity_level: 1 } });
    m.account = { address: ADDR, isConnected: true };
    m.linkWallet.mockResolvedValue({ ok: true });

    const { findByTestId, findByText, getByText } = render(<AccountPage />);
    expect((await findByTestId('identity-level-badge')).textContent).toBe('Level 1 · Signed In');

    m.rows.mockResolvedValue({ data: [{ address: ADDR, chain_id: 31 }] });
    fireEvent.click(getByText('Link this wallet'));
    await findByText('Wallet linked to your account.');
    await waitFor(() =>
      expect(getByText('Level 2 · Wallet Linked')).toBeTruthy(),
    );
  });

  it('shows error alerts instead of empty states when vote or proposal queries fail', async () => {
    m.getSession.mockResolvedValue({
      data: { session: { access_token: 't', user: { id: USER_ID } } },
    });
    m.votes.mockResolvedValue({ data: null, error: { message: 'db down' } });
    m.proposals.mockResolvedValue({ data: null, error: { message: 'db down' } });

    const { findByText, queryByText } = render(<AccountPage />);
    expect(await findByText('Could not load your vote history. Please refresh and try again.')).toBeTruthy();
    expect(await findByText('Could not load your proposed issues. Please refresh and try again.')).toBeTruthy();
    expect(queryByText(/haven't cast any votes yet/i)).toBeNull();
    expect(queryByText(/haven't proposed any issues yet/i)).toBeNull();
  });
});
