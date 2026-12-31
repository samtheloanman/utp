import React from 'react';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    onClick,
    className,
  }: {
    children: React.ReactNode;
    href: string;
    onClick?: () => void;
    className?: string;
  }) => (
    <a href={href} onClick={onClick} className={className}>
      {children}
    </a>
  ),
}));
vi.mock('@/lib/supabaseAuth/browser', () => ({
  createBrowserSupabaseClient: () => null,
}));

import { BallotCard, Media, TopBar, type Ballot } from './Shared';

const sampleBallot: Ballot = {
  id: 'edd5b4b7-4a6b-4f00-9298-8488cf07e587',
  title: 'Require licensing for frontier AI?',
  description: 'Safety threshold test',
  category: 'Wars & Peace',
  options: [
    { id: 'opt-1', option_key: 'yes', option_text: 'Yes', vote_count: 4 },
    { id: 'opt-2', option_key: 'no', option_text: 'No', vote_count: 2 },
  ],
  cohort_totals: { global: 6 },
  created_at: '2026-12-20T00:00:00.000Z',
  closes_at: null,
};

describe('Media, BallotCard topic photography & mobile TopBar drawer', () => {
  afterEach(cleanup);

  it('renders a local editorial topic image on BallotCard and never hits nonexistent unsplash ballot-* URLs', () => {
    const { container } = render(
      <BallotCard ballot={sampleBallot} userVote={null} onVote={vi.fn()} />,
    );
    const img = container.querySelector('img.media-img') as HTMLImageElement | null;
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toMatch(/^\/images\/topics\/.+\.jpg$/);
    expect(img?.getAttribute('src')).not.toContain('images.unsplash.com/ballot-');
  });

  it('still renders valid Unsplash photo-* IDs in Media', () => {
    const { container } = render(
      <Media id="photo-1529107386315-e1a2ed48a620" cat="Governance" />,
    );
    const img = container.querySelector('img.media-img') as HTMLImageElement | null;
    expect(img).not.toBeNull();
    expect(img?.src).toContain('images.unsplash.com/photo-1529107386315-e1a2ed48a620');
  });

  it('rejects protocol-relative // URLs in isResolvableMediaId', async () => {
    const { isResolvableMediaId } = await import('./Shared');
    expect(isResolvableMediaId('//evil.example/tracker.png')).toBe(false);
    expect(isResolvableMediaId('/images/topics/topic-ai-grid.jpg')).toBe(true);
    expect(isResolvableMediaId('https://example.com/a.jpg')).toBe(true);
    expect(isResolvableMediaId('photo-1529107386315-e1a2ed48a620')).toBe(true);
  });

  it('opens and closes the dedicated mobile navigation drawer', () => {
    render(<TopBar />);
    const openBtn = screen.getByRole('button', { name: 'Open navigation menu' });
    fireEvent.click(openBtn);

    const dialog = screen.getByRole('dialog', { name: 'Site navigation menu' });
    expect(dialog).toBeInTheDocument();
    expect(dialog.closest('header')).toBeNull();
    expect(screen.getByText('Civic Tools')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Site navigation menu' })).toBeNull();
  });
});
