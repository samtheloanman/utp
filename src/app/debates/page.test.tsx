import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import DebatesPage from './page';
import { CURATED_TALKS } from './data';

describe('DebatesPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders curated expert talks grouped by topic and labeled by side', () => {
    render(<DebatesPage />);

    expect(screen.getByRole('heading', { name: 'Hear the strongest case on each side' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'AI Governance' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Cost of Living' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Global Conflicts' })).toBeInTheDocument();

    for (const talk of CURATED_TALKS) {
      expect(screen.getByText(talk.title)).toBeInTheDocument();
      expect(screen.getByText(talk.sideLabel)).toBeInTheDocument();
    }

    const externalLinks = screen.getAllByRole('link', { name: /Search public talks/i });
    expect(externalLinks.length).toBe(CURATED_TALKS.length);
    for (const link of externalLinks) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  });

  it('renders post-debate stance buttons neutrally before voting and surfaces server stance errors', async () => {
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return {
          ok: false,
          status: 429,
          json: async () => ({ error: 'Too many stance updates. Try again later.' }),
        };
      }
      return { ok: false, status: 503, json: async () => ({}) };
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<DebatesPage />);

    const forButtons = screen.getAllByRole('button', { name: /^For \(\d+%\)$/i });
    // Neither Pre-debate For nor Post-debate For should pre-highlight as btn-primary before the citizen votes
    for (const btn of forButtons) {
      expect(btn.className).toContain('btn-ghost');
      expect(btn.className).not.toContain('btn-primary');
    }

    fireEvent.click(forButtons[1]);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many stance updates. Try again later.',
    );
  });
});
