import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LeftRightMeter } from './LeftRightMeter';

describe('LeftRightMeter component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders 5 ideological spectrum bands, switches raw vs balanced tallies, and casts a calibrated vote', async () => {
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        const payload = JSON.parse(String(init.body));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            voteMode: 'off-chain-sentiment-spectrum-calibrated',
            poll: {
              id: payload.pollId,
              topic: 'AI Legislation',
              question: 'What should national & international AI legislation prioritize first?',
              context: 'Updated after vote',
              totalVoices: 689,
              bandTotals: { left: 129, 'center-left': 137, center: 145, 'center-right': 143, right: 135 },
              bandDistributionPct: { left: 19, 'center-left': 20, center: 21, 'center-right': 21, right: 19 },
              balanceIndex: 99,
              isSkewed: false,
              underSampledBands: [],
              bridgingOptionId: 'ai-opt-usecase-open',
              options: [
                {
                  id: 'ai-opt-usecase-open',
                  label:
                    'Audit consequential high-risk deployments + cryptographic provenance + open-weight R&D safe harbor',
                  rawVotes: 388,
                  rawPct: 56,
                  balancedPct: 57,
                  bandSharePct: { left: 53, 'center-left': 60, center: 65, 'center-right': 55, right: 47 },
                  bridgingScore: 52,
                  isBridgingConsensus: true,
                },
              ],
            },
          }),
        };
      }
      return { ok: false, status: 503, json: async () => ({}) };
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<LeftRightMeter />);

    expect(screen.getByText(/Off-chain sentiment · Spectrum-calibrated/i)).toBeInTheDocument();
    const centerRightRadio = screen.getByRole('radio', { name: /Center-Right/i });
    expect(centerRightRadio).toBeInTheDocument();
    expect(centerRightRadio).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(centerRightRadio);
    expect(centerRightRadio).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Raw Tally/i }));

    const voteButtons = screen.getAllByRole('button', {
      name: /Audit consequential high-risk deployments/i,
    });
    fireEvent.click(voteButtons[0]);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/polls/spectrum',
        expect.objectContaining({ method: 'POST' }),
      );
    });
    expect(await screen.findByText(/Perspective recorded/i)).toBeInTheDocument();
  });
});
