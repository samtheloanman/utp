import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/lib/news/editorialStore', () => ({
  getPublishedEditorialArticleBySlug: vi.fn(async (slug: string) => {
    if (slug !== 'ai-grid-ratepayer-synthesis') return null;
    return {
      id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      slug: 'ai-grid-ratepayer-synthesis',
      title: 'How AI Data Center Power Contracts Affect Household Utility Rates',
      subtitle: 'Human-verified cross-spectrum civic report',
      finalSummary:
        'Verified state utility filings and FERC reliability auctions confirm concurrent transmission cost shifts and baseload permitting delays.',
      finalBody:
        'State utility commission dockets in Virginia and Ohio alongside FERC reliability filings confirm both household ratepayer surcharges and baseload permitting bottlenecks.\n\nIndependent reporting across labor, conservative, and global desks converges on dedicated industrial tariff classes.',
      keyTakeaways: ['Dedicated industrial tariff classes protect household ratepayers.'],
      citedSources: [
        { name: 'The Lever', url: 'https://www.levernews.com/a', lens: 'left_independent' },
        { name: 'Firstpost', url: 'https://www.youtube.com/watch?v=gridCompute99', lens: 'multipolar_global' },
      ],
      correlatedSolutions: [
        {
          title: 'Ring-Fence Hyperscale Transmission Upgrades',
          mechanism: 'Require dedicated industrial tariff schedules and self-funded interconnects.',
        },
      ],
      status: 'published',
      license: 'CC-BY-4.0',
      publishedAt: '2026-12-26T18:00:00.000Z',
      approvedAt: '2026-12-26T18:00:00.000Z',
      humanEditorId: '11111111-1111-4111-8111-111111111111',
    };
  }),
}));

import PublishedArticlePage from './page';

describe('Public Human-Finalized Article Page (/news/articles/[slug])', () => {
  it('renders human-approved article prose, multi-side citations, correlated solutions, and CC-BY-4.0 republication notice', async () => {
    const jsx = await PublishedArticlePage({
      params: Promise.resolve({ slug: 'ai-grid-ratepayer-synthesis' }),
    });
    render(jsx);

    expect(
      screen.getByRole('heading', { name: /How AI Data Center Power Contracts Affect Household Utility Rates/i }),
    ).toBeTruthy();
    expect(screen.getAllByText(/CC-BY-4.0/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Firstpost/i)).toBeTruthy();
    expect(screen.getByText(/Ring-Fence Hyperscale Transmission Upgrades/i)).toBeTruthy();
  });

  it('escapes JSON-LD script tags and refuses unsafe citation href schemes', async () => {
    const store = await import('@/lib/news/editorialStore');
    vi.mocked(store.getPublishedEditorialArticleBySlug).mockResolvedValueOnce({
      id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      slug: 'xss-check',
      title: 'Title </script><script>alert(1)</script>',
      subtitle: null,
      finalSummary: 'Summary',
      finalBody: 'Body paragraph.',
      keyTakeaways: [],
      citedSources: [
        { name: 'Evil Link', url: 'javascript:alert(1)' },
        { name: 'Proto Relative', url: '//evil.example/x' },
        { name: 'Safe Source', url: 'https://example.org/report' },
      ],
      correlatedSolutions: [],
      status: 'published',
      license: 'CC-BY-4.0',
      publishedAt: '2026-12-26T18:00:00.000Z',
      approvedAt: '2026-12-26T18:00:00.000Z',
      humanEditorId: '11111111-1111-4111-8111-111111111111',
    });

    const jsx = await PublishedArticlePage({ params: Promise.resolve({ slug: 'xss-check' }) });
    const { container } = render(jsx);

    const ldJson = container.querySelector('script[type="application/ld+json"]')?.innerHTML ?? '';
    expect(ldJson).not.toContain('</script>');
    expect(ldJson).toContain('\\u003c/script\\u003e');

    expect(screen.queryByRole('link', { name: /Evil Link/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /Proto Relative/i })).toBeNull();
    expect(screen.getByRole('link', { name: /Safe Source/i }).getAttribute('href')).toBe('https://example.org/report');
  });
});
