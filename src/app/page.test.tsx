import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => ({ get: vi.fn() }),
}));
vi.mock('next/link', () => ({ default: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock('@/components/ui/HeroCanvas', () => ({ HeroCanvas: () => null }));
vi.mock('gsap', () => ({ default: { context: () => ({ revert: () => {} }), fromTo: vi.fn(), from: vi.fn(), to: vi.fn() } }));
vi.mock('@/lib/supabaseAuth/browser', () => ({
  createBrowserSupabaseClient: () => ({
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  }),
}));

const mockBallots = [
  {
    id: 'ballot-1',
    title: 'Test Ballot 1',
    description: 'Test description',
    category: 'Technology',
    options: [
      { id: 'opt-1', option_key: 'a', option_text: 'Option A', vote_count: 10, cohort_counts: { global: 8, in_country: 1, displaced_diaspora: 1 } },
      { id: 'opt-2', option_key: 'b', option_text: 'Option B', vote_count: 5, cohort_counts: { global: 3, in_country: 1, displaced_diaspora: 1 } },
    ],
    cohort_totals: { global: 15, in_country: 2, displaced_diaspora: 2 },
    created_at: new Date().toISOString(),
    closes_at: null,
  },
  {
    id: 'ballot-2',
    title: 'Test Ballot 2',
    description: 'Another test',
    category: 'Economy',
    options: [
      { id: 'opt-3', option_key: 'a', option_text: 'Option A', vote_count: 20, cohort_counts: { global: 15, in_country: 3, displaced_diaspora: 2 } },
      { id: 'opt-4', option_key: 'b', option_text: 'Option B', vote_count: 10, cohort_counts: { global: 8, in_country: 1, displaced_diaspora: 1 } },
    ],
    cohort_totals: { global: 30, in_country: 4, displaced_diaspora: 3 },
    created_at: new Date().toISOString(),
    closes_at: new Date(Date.now() + 86400000).toISOString(),
  },
];

beforeEach(() => {
  vi.resetModules();
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ ballots: mockBallots, total: mockBallots.length }),
  });
});

import FeedView from './page';

describe('home feed with priority ballots', () => {
  it('renders without crashing', () => {
    render(<FeedView />);
    expect(document.body.textContent).toContain('Loading priority topics…');
  });

  it('does not present sample content as live or verified', () => {
    render(<FeedView />);
    const t = document.body.textContent || '';
    expect(t).not.toMatch(/verified|Live|live issues|Updated continuously/);
  });
});