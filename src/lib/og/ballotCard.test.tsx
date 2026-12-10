import React from 'react';
import { describe, it, expect } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import {
  BallotCard,
  BALLOT_OG_REVALIDATE,
  BALLOT_OG_SIZE,
  clampText,
  isPublicBallotStatus,
} from './ballotCard';

describe('ballotCard helpers', () => {
  it('exposes Satori OG size and 300s revalidate', () => {
    expect(BALLOT_OG_SIZE).toEqual({ width: 1200, height: 630 });
    expect(BALLOT_OG_REVALIDATE).toBe(300);
  });

  it('excludes draft, pending, archived, and empty statuses', () => {
    expect(isPublicBallotStatus('draft')).toBe(false);
    expect(isPublicBallotStatus('pending')).toBe(false);
    expect(isPublicBallotStatus('archived')).toBe(false);
    expect(isPublicBallotStatus('DRAFT')).toBe(false);
    expect(isPublicBallotStatus('')).toBe(false);
    expect(isPublicBallotStatus(null)).toBe(false);
    expect(isPublicBallotStatus(undefined)).toBe(false);
    expect(isPublicBallotStatus('active')).toBe(true);
    expect(isPublicBallotStatus('closed')).toBe(true);
  });

  it('clamps and normalizes whitespace', () => {
    expect(clampText('  Hello   world  ', 20)).toBe('Hello world');
    expect(clampText('A very long ballot title that exceeds the limit', 15)).toBe(
      'A very long ba…',
    );
  });
});

describe('BallotCard component', () => {
  it('renders clamped title, top 4 options, and overflow indicator', () => {
    const longTitle = 'Should nations establish an independent international AI safety treaty '.repeat(3);
    render(
      <BallotCard
        title={longTitle}
        category="AI Governance"
        totalVotes={1234}
        options={[
          { label: 'Option 1', votes: 500, percent: 41 },
          { label: 'Option 2', votes: 300, percent: 24 },
          { label: 'Option 3', votes: 200, percent: 16 },
          { label: 'Option 4', votes: 150, percent: 12 },
          { label: 'Option 5', votes: 84, percent: 7 },
        ]}
      />,
    );

    expect(screen.getByText('AI Governance')).toBeInTheDocument();
    expect(screen.getByText('1,234 votes recorded')).toBeInTheDocument();
    expect(screen.getByText('Option 1')).toBeInTheDocument();
    expect(screen.getByText('Option 4')).toBeInTheDocument();
    expect(screen.queryByText('Option 5')).not.toBeInTheDocument();
    expect(screen.getByText('+1 more option on UTP')).toBeInTheDocument();
  });

  it('renders empty state when no options are provided', () => {
    render(<BallotCard title="Empty ballot" totalVotes={0} options={[]} />);
    expect(screen.getByText('Cast your vote to shape the tally.')).toBeInTheDocument();
    expect(screen.getByText('0 votes recorded')).toBeInTheDocument();
  });

  it('renders a valid PNG via next/og Satori ImageResponse (populated + empty + NaN-safe)', async () => {
    const { ImageResponse } = await import('next/og');

    const populated = new ImageResponse(
      <BallotCard
        title="Should nations establish an independent international AI safety treaty?"
        category="AI Governance"
        totalVotes={1234}
        options={[
          { label: 'Yes — binding treaty', votes: 700, percent: 57 },
          { label: 'No — national regulation', votes: 400, percent: 32 },
          { label: 'Undecided', votes: 134, percent: Number.NaN },
        ]}
      />,
      BALLOT_OG_SIZE,
    );
    const populatedBuf = new Uint8Array(await populated.arrayBuffer());
    expect(populatedBuf.byteLength).toBeGreaterThan(1000);
    // PNG magic bytes: 89 50 4E 47
    expect(Array.from(populatedBuf.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);

    const empty = new ImageResponse(
      <BallotCard title="Empty ballot" totalVotes={Number.NaN} options={[]} />,
      BALLOT_OG_SIZE,
    );
    const emptyBuf = new Uint8Array(await empty.arrayBuffer());
    expect(emptyBuf.byteLength).toBeGreaterThan(1000);
    expect(Array.from(emptyBuf.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });
});
