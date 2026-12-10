import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const B = '11111111-1111-4111-8111-111111111111';
const O = '22222222-2222-4222-8222-222222222222';

let session: { user: { id: string } } | null = null;
vi.mock('@/lib/supabaseAuth/browser', () => ({
  createBrowserSupabaseClient: () => ({
    auth: {
      getSession: async () => ({ data: { session } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: () => ({ select: () => ({ eq: async () => ({ data: [] }) }) }),
  }),
}));

import { useBallotVoting } from './useBallotVoting';
import { savePendingVote } from './pendingVote';

function mockVote(status: number) {
  const fetchMock = vi.fn(async () => ({ ok: status === 200, status, json: async () => ({}) }));
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

describe('useBallotVoting', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    session = null;
  });

  it('casts the saved vote once the visitor returns signed in', async () => {
    session = { user: { id: 'u1' } };
    savePendingVote({ ballotId: B, optionId: O, cohort: 'in_country' });
    const fetchMock = mockVote(200);
    const onRecorded = vi.fn();

    const { result } = renderHook(() => useBallotVoting(onRecorded));

    await waitFor(() => expect(result.current.userVotes[B]).toEqual({ optionId: O, cohort: 'in_country' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse((fetchMock.mock.calls[0] as unknown as [string, { body: string }])[1].body)).toEqual({
      ballotId: B, optionId: O, cohort: 'in_country',
    });
    expect(onRecorded).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem('utp:pendingVote')).toBeNull();
  });

  it('does not cast a saved vote while signed out', async () => {
    savePendingVote({ ballotId: B, optionId: O, cohort: 'global' });
    const fetchMock = mockVote(200);
    renderHook(() => useBallotVoting(() => {}));
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem('utp:pendingVote')).not.toBeNull();
  });

  it('leaves the saved vote for the next page when this one unmounts first', async () => {
    session = { user: { id: 'u1' } };
    savePendingVote({ ballotId: B, optionId: O, cohort: 'global' });
    const fetchMock = mockVote(200);
    const { unmount } = renderHook(() => useBallotVoting(() => {}));
    unmount();
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem('utp:pendingVote')).not.toBeNull();
  });
});
