import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, cleanup } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => ({ get: vi.fn() }),
}));
vi.mock('next/link', () => ({ default: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock('@/components/ui/HeroCanvas', () => ({ HeroCanvas: () => null }));
vi.mock('@/lib/supabaseAuth/client', () => ({ createClient: () => ({ auth: { signInWithOAuth: vi.fn() } }) }));
vi.mock('gsap', () => ({
  default: {
    context: (cb?: () => void) => {
      cb?.();
      return { revert: () => {} };
    },
    fromTo: vi.fn(),
    from: vi.fn(),
    to: vi.fn(),
  },
}));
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

import gsap from 'gsap';
import FeedView from './page';

describe('home feed with priority ballots', () => {
  it('renders without crashing and waits for ballots before animating .intro-elem', async () => {
    const fromToSpy = vi.mocked(gsap.fromTo);
    fromToSpy.mockClear();
    render(<FeedView />);
    expect(document.body.textContent).toContain('Loading priority topics…');
    expect(fromToSpy).not.toHaveBeenCalled();
    expect(await screen.findByRole('heading', { name: 'Test Ballot 1' })).toBeTruthy();
    await waitFor(() => expect(fromToSpy).toHaveBeenCalled());
  });

  it('does not present sample content as live or verified', () => {
    render(<FeedView />);
    const t = document.body.textContent || '';
    expect(t).not.toMatch(/verified|Live|live issues|Updated continuously/);
  });

  it('renders Polymarket hero rail, category strip, and caps initial grid at 20 cards with Load more', async () => {
    const manyBallots = Array.from({ length: 25 }, (_, i) => ({
      ...mockBallots[0],
      id: `ballot-many-${i + 1}`,
      title: i < 3 ? `USA: Grid Tariff Ballot ${i + 1}` : `Global Topic Ballot ${i + 1}`,
      created_at: new Date(Date.now() - i * 60_000).toISOString(),
    }));
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ballots: manyBallots, total: manyBallots.length }),
    }) as unknown as typeof fetch;

    render(<FeedView />);
    await screen.findByRole('heading', { name: 'USA: Grid Tariff Ballot 1' });

    // Polymarket hero rail & feature pills
    expect(screen.getByText(/Breaking News/i)).toBeTruthy();
    expect(screen.getByText(/Hot topics/i)).toBeTruthy();
    expect(screen.getByText('Explore all')).toBeTruthy();
    expect(screen.getByText('Bias Comparison')).toBeTruthy();

    // Initial render capped at 20 ballot cards
    expect(document.querySelectorAll('.pm-market-card')).toHaveLength(20);
    const loadMoreBtn = screen.getByRole('button', { name: /Load more topics \(5 remaining\)/i });
    fireEvent.click(loadMoreBtn);
    expect(document.querySelectorAll('.pm-market-card')).toHaveLength(25);

    // Region chip filter narrows grid to USA ballots
    fireEvent.click(screen.getByRole('button', { name: 'USA' }));
    expect(document.querySelectorAll('.pm-market-card')).toHaveLength(3);
  });

  it('applies ?q= URL search parameter pushed from global site search', async () => {
    window.history.pushState({}, '', '/?q=Another%20test');
    render(<FeedView />);
    await screen.findByRole('heading', { name: 'Test Ballot 2' });
    expect(document.querySelectorAll('.pm-market-card')).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'Test Ballot 1' })).toBeNull();
    window.history.pushState({}, '', '/');
  });
});
describe('voting on a priority ballot', () => {
  afterEach(cleanup);

  function mockApi(voteStatus: number, ballots = mockBallots) {
    const fetchMock = vi.fn(async (url: string) =>
      url === '/api/ballot/vote'
        ? { ok: voteStatus === 200, status: voteStatus, json: async () => ({}) }
        : { ok: true, status: 200, json: async () => ({ ballots }) },
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    return fetchMock;
  }

  const firstOption = async () =>
    (await screen.findAllByRole('button', { name: /Option A/ }))[0];

  it('shows the share of the option that is actually leading', async () => {
    const options = [
      { ...mockBallots[0].options[0], vote_count: 1 },
      { ...mockBallots[0].options[1], vote_count: 3 },
    ];
    mockApi(200, [{ ...mockBallots[0], options }]);
    render(<FeedView />);
    await firstOption();
    expect(document.querySelector('.icard-pct .big')?.textContent).toBe('75%');
  });

  it('reloads tallies and marks the choice after a recorded vote', async () => {
    const fetchMock = mockApi(200);
    render(<FeedView />);
    const button = await firstOption();
    fireEvent.click(button);
    await waitFor(() => expect(button.className).toContain('selected'));
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([u]) => u === '/api/ballot/list?limit=50')).toHaveLength(2),
    );
  });

  it('asks a signed-out voter to sign in and keeps the choice for after', async () => {
    window.sessionStorage.clear();
    mockApi(401);
    render(<FeedView />);
    const button = await firstOption();
    fireEvent.click(button);
    expect((await screen.findByRole('dialog')).textContent).toContain('Sign in to cast your vote');
    expect(button.className).not.toContain('selected');
    expect(JSON.parse(window.sessionStorage.getItem('utp:pendingVote') || '{}')).toMatchObject({
      ballotId: 'ballot-1', optionId: 'opt-1', cohort: 'global',
    });
  });

  it('does not mark the choice when the vote fails', async () => {
    mockApi(500);
    render(<FeedView />);
    const button = await firstOption();
    fireEvent.click(button);
    expect((await screen.findByRole('alert')).textContent).toContain('Your vote was not recorded. Try again.');
    expect(button.className).not.toContain('selected');
  });
});
