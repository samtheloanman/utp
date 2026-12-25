import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';

const { maybeSingleMock, fromMock } = vi.hoisted(() => {
  const maybeSingle = vi.fn();
  const chain = {
    select: vi.fn(),
    eq: vi.fn(),
    not: vi.fn(),
    maybeSingle,
  };
  chain.select.mockReturnValue(chain);
  chain.eq.mockReturnValue(chain);
  chain.not.mockReturnValue(chain);
  const from = vi.fn().mockReturnValue(chain);
  return { maybeSingleMock: maybeSingle, fromMock: from };
});

vi.mock('@/lib/supabase', () => ({
  supabase: { from: fromMock },
}));

import EmbedBallotPage, { revalidate } from './page';

describe('EmbedBallotPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('revalidates every 300 seconds', () => {
    expect(revalidate).toBe(300);
  });

  it('renders unavailable state for invalid UUID without hitting Supabase', async () => {
    const ui = await EmbedBallotPage({ params: Promise.resolve({ id: 'not-a-uuid' }) });
    render(ui);

    expect(fromMock).not.toHaveBeenCalled();
    expect(screen.getByText('Ballot unavailable')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Vote on UTP' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('blocks draft/pending/archived ballots even if returned', async () => {
    maybeSingleMock.mockResolvedValueOnce({
      data: {
        id: '11111111-1111-1111-1111-111111111111',
        title: 'Secret draft',
        category: 'Economy',
        status: 'draft',
        civic_proposal_options: [],
      },
      error: null,
    });

    const ui = await EmbedBallotPage({
      params: Promise.resolve({ id: '11111111-1111-1111-1111-111111111111' }),
    });
    render(ui);

    expect(screen.getByText('Ballot unavailable')).toBeInTheDocument();
    expect(screen.queryByText('Secret draft')).not.toBeInTheDocument();
  });

  it('renders read-only results and Vote on UTP link for a public ballot', async () => {
    const id = '22222222-2222-2222-2222-222222222222';
    maybeSingleMock.mockResolvedValueOnce({
      data: {
        id,
        title: 'Should AI frontier models require independent safety audits?',
        category: 'AI',
        status: 'active',
        civic_proposal_options: [
          { id: 'opt-1', option_text: 'Yes, mandatory audits', vote_count: 75 },
          { id: 'opt-2', option_text: 'Voluntary standards only', vote_count: 25 },
        ],
      },
      error: null,
    });

    const ui = await EmbedBallotPage({ params: Promise.resolve({ id }) });
    const { container } = render(ui);

    expect(
      screen.getByText('Should AI frontier models require independent safety audits?'),
    ).toBeInTheDocument();
    expect(screen.getByText('Yes, mandatory audits')).toBeInTheDocument();
    expect(screen.getByText('75% · 75')).toBeInTheDocument();
    expect(screen.getByText('100 votes')).toBeInTheDocument();

    const link = screen.getByRole('link', { name: 'Vote on UTP' });
    expect(link).toHaveAttribute('href', `/issue/${id}`);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    const frame = container.querySelector('[data-embed-height="380"]');
    expect(frame).toBeInTheDocument();
  });

  it('falls back to seeded key-issue priority ballots when live Supabase env is absent and Supabase fails', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');
    maybeSingleMock.mockResolvedValueOnce({
      data: null,
      error: { message: 'TypeError: fetch failed' },
    });

    try {
      const seededBtcId = 'b2000000-0000-4000-8000-000000000002';
      const ui = await EmbedBallotPage({ params: Promise.resolve({ id: seededBtcId }) });
      render(ui);

      expect(
        screen.getByText(/How should Bitcoin execute its Layer-2 Post-Quantum Encryption/i),
      ).toBeInTheDocument();
      expect(screen.queryByText('Ballot unavailable')).not.toBeInTheDocument();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
