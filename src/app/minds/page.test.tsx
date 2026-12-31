import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import MindsPage from './page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => ({ get: () => null }),
}));
vi.mock('next/link', () => ({
  default: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));
vi.mock('@/lib/supabaseAuth/browser', () => ({
  createBrowserSupabaseClient: () => ({
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  }),
}));

afterEach(cleanup);

describe('/minds 2,000-Minds Arena & 1-Minute Biography Shorts', () => {
  it('renders the 1-minute 9:16 Biography Shorts theatre, mandatory disclosure, and 2,000-Minds directory filters', async () => {
    render(await MindsPage({}));

    expect(screen.getByText(/2,000 Historical & Contemporary Minds/i)).toBeTruthy();
    expect(screen.getAllByText(/AI Simulation Grounded in Published Works/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Nikola Tesla/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Mahatma Gandhi/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Nelson Mandela/i).length).toBeGreaterThan(0);

    const shortVideos = Array.from(document.querySelectorAll('video')).map((v) => v.getAttribute('src'));
    expect(shortVideos).toContain('/videos/shorts/nikola-tesla-60s.mp4');
    expect(shortVideos).toContain('/videos/shorts/mahatma-gandhi-60s.mp4');
    expect(shortVideos).toContain('/videos/shorts/nelson-mandela-60s.mp4');
  });

  it('filters across Historical 1,000 and Contemporary 1,000 minds and runs a cited multi-mind debate', async () => {
    global.fetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === '/api/minds/debate' && init?.method === 'POST') {
        const body = JSON.parse(String(init.body));
        const { simulateCitedDebate } = await import('@/lib/minds/debateEngine');
        return {
          ok: true,
          status: 200,
          json: async () => ({ debate: simulateCitedDebate(body) }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    }) as unknown as typeof fetch;

    render(await MindsPage({}));

    fireEvent.click(screen.getByRole('button', { name: /Contemporary 1,000/i }));
    const searchInput = screen.getByPlaceholderText(/Search 2,000 minds/i);
    fireEvent.change(searchInput, { target: { value: 'Terence Tao' } });
    expect(screen.getAllByText(/Terence Tao/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Generate Cited Exchange/i }));
    await waitFor(() => {
      expect(screen.getByText(/Round 1 · Published Work on Record/i)).toBeTruthy();
      expect(screen.getByText(/Correlated Common Ground/i)).toBeTruthy();
    });

    fireEvent.change(searchInput, { target: { value: 'zzzz-no-match-mind' } });
    expect(screen.getByRole('status').textContent).toContain('No minds match');
    expect(document.querySelector('.minds-roster-grid')).toBeNull();
  });
});

describe('/minds search', () => {
  it('says so when no mind matches', async () => {
    render(await MindsPage({}));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzzqqq' } });
    await waitFor(() => expect(screen.getByText(/No minds match/)).toBeTruthy());
  });
});
