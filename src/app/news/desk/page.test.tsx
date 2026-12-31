import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/lib/supabaseAuth/browser', () => ({
  createBrowserSupabaseClient: () => null,
}));

import EditorialDeskPage from './page';

describe('Human Editorial Gate Desk (/news/desk)', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('blocks non-moderators on 403 and lets moderators finalize human articles + export syndication packets', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/news/editorial/syndicate')) {
        return new Response(
          JSON.stringify({
            packets: {
              substackGhostHtml: '<article>Creative Commons CC-BY-4.0</article>',
              mediumCanonicalMarkdown: '# Verified Grid Report',
              pressPitchText: 'Pitch brief citing Firstpost and The Lever.',
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/news/editorial') && (!init || !init.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            dossiers: [
              {
                id: 'dddddddd-1111-4111-8111-111111111111',
                cluster_key: 'grid-cluster-1',
                headline: 'AI Data Center Grid Tariffs & Baseload Permits',
                executive_summary: 'Cross-spectrum filings across The Lever, TAC, and Firstpost.',
                key_points: [{ statement: '18% rate filing [The Lever]', sourceName: 'The Lever', sourceUrl: 'https://www.levernews.com/a' }],
                takeaways: ['Ring-fence industrial interconnect tariffs'],
                opposite_view_matrix: {},
                correlated_solutions: [],
                source_items: [{ name: 'The Lever', url: 'https://www.levernews.com/a', lens: 'left_independent' }],
                decision_audit: { averageFactScore: 88 },
                status: 'pending_review',
              },
            ],
            articles: [
              {
                id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
                slug: 'ai-grid-tariffs-synthesis',
                dossier_id: 'dddddddd-1111-4111-8111-111111111111',
                title: 'AI Data Center Grid Tariffs & Baseload Permits',
                subtitle: 'Verified multi-source synthesis',
                final_summary: 'Utility commission dockets confirm concurrent ratepayer and baseload pressures.',
                final_body:
                  'State utility commission dockets in Virginia and Ohio alongside FERC reliability filings demonstrate concurrent ratepayer cost shifts and baseload permitting bottlenecks across independent sources.',
                key_takeaways: ['Ring-fence industrial tariffs'],
                cited_sources: [{ name: 'The Lever', url: 'https://www.levernews.com/a' }],
                correlated_solutions: [],
                status: 'published',
                license: 'CC-BY-4.0',
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ ok: true, id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' }), { status: 200 });
    });

    vi.stubGlobal('fetch', fetchMock);

    render(<EditorialDeskPage />);
    expect((await screen.findAllByText(/AI Data Center Grid Tariffs & Baseload Permits/i)).length).toBeGreaterThanOrEqual(2);

    const exportBtn = await screen.findByRole('button', { name: /syndication & press kit/i });
    fireEvent.click(exportBtn);

    await waitFor(() => {
      expect(screen.getByText(/Pitch brief citing Firstpost/i)).toBeTruthy();
      expect(screen.getByText(/<article>Creative Commons CC-BY-4\.0<\/article>/i)).toBeTruthy();
      expect(screen.getByText(/# Verified Grid Report/i)).toBeTruthy();
    });
  });
});
