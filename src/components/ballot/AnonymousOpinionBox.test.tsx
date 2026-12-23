import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { AnonymousOpinionBox, VoteSurfaceBadge } from './AnonymousOpinionBox';

describe('VoteSurfaceBadge & AnonymousOpinionBox', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders clear Opinion (Non-Binding) vs Binding (On-Chain) badges', () => {
    const { rerender } = render(<VoteSurfaceBadge surface="opinion" />);
    expect(screen.getByText('Opinion (Non-Binding)')).toBeTruthy();

    rerender(<VoteSurfaceBadge surface="binding" />);
    expect(screen.getByText('Binding (On-Chain)')).toBeTruthy();
  });

  it('loads separate anonymous counts, casts an anonymous vote, and displays spec limits', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ballotKey: 'housing-2026',
            counts: { for: 2, against: 1 },
            total: 3,
            label: 'Anonymous opinion (non-binding, unrewarded)',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ballotKey: 'housing-2026',
            choice: 'for',
            counts: { for: 3, against: 1 },
            total: 4,
            label: 'Anonymous opinion (non-binding, unrewarded)',
          }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    render(<AnonymousOpinionBox ballotKey="housing-2026" />);

    expect(screen.getByText('Opinion (Non-Binding)')).toBeTruthy();
    expect(screen.getByText(/Counted separately, never binding or rewarded/i)).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText(/3 anonymous opinions/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /For/i }));

    await waitFor(() => {
      expect(screen.getByText(/4 anonymous opinions/i)).toBeTruthy();
    });
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/ballot/anonymous-vote',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ ballotKey: 'housing-2026', choice: 'for' }),
      }),
    );
  });

  it('shows repeat-vote refusal when API returns 409', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ballotKey: 'b-1', counts: {}, total: 0 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Already voted on this opinion ballot from this network' }), {
          status: 409,
          headers: { 'content-type': 'application/json' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    render(<AnonymousOpinionBox ballotKey="b-1" />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: /Against/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(
        'Already voted on this opinion ballot from this network',
      );
    });
  });
});
