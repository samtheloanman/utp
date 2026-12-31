import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { StoryDto } from '@/lib/stories/types';
import { StoryDetailClient, extractYouTubeEmbed } from '@/components/news/StoryDetailClient';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('@/lib/supabaseAuth/client', () => ({
  createClient: () => ({ auth: { signInWithOAuth: vi.fn() } }),
}));
vi.mock('@/lib/supabaseAuth/browser', () => ({
  createBrowserSupabaseClient: () => ({
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  }),
}));

const MULTI_SOURCE_STORY: StoryDto = {
  id: '99999999-9999-4999-8999-999999999999',
  eventId: 'ev-grid-tariffs',
  url: 'https://www.levernews.com/ai-grid-rate-docket',
  title: 'FERC Dockets Record Multi-Gigawatt AI Data Center Tariff Disputes',
  sourceId: 'the-lever',
  sourceName: 'The Lever',
  lens: 'left_independent',
  topicSlug: 'usa-grid-datacenter-tariffs',
  publishedAt: '2026-12-29T14:00:00.000Z',
  updatedAt: '2026-12-29T15:00:00.000Z',
  rawExcerpt: 'Residential ratepayers face $2.1B in transmission upgrade costs across regional dockets.',
  thumbnailUrl: null,
  commentCount: 3,
  totalSources: 10,
  countsByLens: { left: 7, center: 2, right: 1, independent: 0 },
  isBlindspot: false,
  outletsByLens: {
    left: Array.from({ length: 7 }, (_, i) => ({
      name: `Left Desk ${i + 1}`,
      domain: `left${i + 1}.example.org`,
      lens: 'left_independent' as const,
      ownerType: 'subscriber_independent' as const,
      url: `https://left${i + 1}.example.org/report`,
    })),
    center: [
      {
        name: 'Center Wire One',
        domain: 'center1.example.org',
        lens: 'center_investigative',
        ownerType: 'nonprofit_independent',
        url: 'https://center1.example.org/r',
      },
      {
        name: 'Center Wire Two',
        domain: 'center2.example.org',
        lens: 'heterodox_independent',
        ownerType: 'subscriber_independent',
        url: 'https://center2.example.org/r',
      },
    ],
    right: [
      {
        name: 'American Conservative',
        domain: 'theamericanconservative.com',
        lens: 'right_independent',
        ownerType: 'nonprofit_independent',
        url: 'https://www.theamericanconservative.com/grid',
      },
    ],
    independent: [],
  },
  rawExcerptsByLens: {
    left: [
      {
        outlet: 'The Lever',
        excerpt: 'Residential ratepayers face $2.1B in transmission upgrade costs across regional dockets.',
        url: 'https://www.levernews.com/ai-grid-rate-docket',
      },
    ],
    center: [
      {
        outlet: 'Center Wire One',
        excerpt: 'Regional grid operators requested accelerated tariff schedules for 100MW+ loads.',
        url: 'https://center1.example.org/r',
      },
    ],
    right: [
      {
        outlet: 'The American Conservative',
        excerpt: 'Permitting delays on nuclear and gas baseload capacity compound industrial demand.',
        url: 'https://www.theamericanconservative.com/grid',
      },
    ],
    independent: [],
  },
};

const SINGLE_SOURCE_STORY: StoryDto = {
  ...MULTI_SOURCE_STORY,
  id: '88888888-8888-4888-8888-888888888888',
  eventId: null,
  title: 'Municipal Water Authority Files Single-Docket Procurement Audit',
  totalSources: 1,
  countsByLens: { left: 1, center: 0, right: 0, independent: 0 },
  outletsByLens: {
    left: [
      {
        name: 'The Lever',
        domain: 'levernews.com',
        lens: 'left_independent',
        ownerType: 'subscriber_independent',
        url: 'https://www.levernews.com/water',
      },
    ],
    center: [],
    right: [],
    independent: [],
  },
  rawExcerptsByLens: {
    left: [
      {
        outlet: 'The Lever',
        excerpt: 'Single municipal procurement audit docket filed on Tuesday.',
        url: 'https://www.levernews.com/water',
      },
    ],
    center: [],
    right: [],
    independent: [],
  },
};

describe('StoryDetailClient — Ground News 3-column coverage shell', () => {
  beforeEach(() => {
    global.fetch = vi.fn(async (url: string) => {
      if (url.includes('/api/issue/comments')) {
        return { ok: true, status: 200, json: async () => ({ comments: [], nextCursor: null }) };
      }
      return { ok: true, status: 200, json: async () => ({ ballots: [] }) };
    }) as unknown as typeof fetch;
  });

  afterEach(cleanup);

  it('renders 3-column Ground layout, side-by-side raw excerpts, coverage details, +N outlet overflow, and honest feedback trigger without fake scores or Following rail', () => {
    const feedbackEvents: CustomEvent[] = [];
    const onFeedback = (e: Event) => feedbackEvents.push(e as CustomEvent);
    window.addEventListener('utp:open-feedback', onFeedback);

    render(<StoryDetailClient story={MULTI_SOURCE_STORY} />);

    // Left rail navigation present; Following intentionally omitted (Ponytail YAGNI)
    expect(screen.getByText('Briefing')).toBeTruthy();
    expect(screen.getByText('Blindspot')).toBeTruthy();
    expect(screen.queryByText('Following')).toBeNull();

    // H1 + lens tabs + Compare Sides
    expect(
      screen.getByRole('heading', {
        name: 'FERC Dockets Record Multi-Gigawatt AI Data Center Tariff Disputes',
      }),
    ).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Left \(7\)/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Center \(2\)/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Right \(1\)/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Compare Sides/i }));
    expect(screen.getByText(/Residential ratepayers face \$2\.1B/i)).toBeTruthy();
    expect(screen.getByText(/Regional grid operators requested accelerated/i)).toBeTruthy();
    expect(screen.getByText(/Permitting delays on nuclear and gas/i)).toBeTruthy();

    // Right rail: Coverage Details + Owner/Funding from NEWS_SOURCES + Bias Distribution + +2 overflow
    expect(screen.getByRole('heading', { name: 'Coverage Details' })).toBeTruthy();
    expect(screen.getByText(/Subscriber-Funded/i)).toBeTruthy();
    expect(screen.getByText('+2')).toBeTruthy();

    // Zero fake trust scores, zero template "shared facts", zero paywall chrome
    const bodyText = document.body.textContent ?? '';
    expect(bodyText).not.toMatch(/Factuality|Fact Rigor|shared facts|VERIFIED SOURCE FRAME|Unlock Full/i);

    // "Does this summary seem wrong?" triggers existing FeedbackWidget event
    fireEvent.click(screen.getByRole('button', { name: 'Does this summary seem wrong?' }));
    expect(feedbackEvents).toHaveLength(1);
    expect(feedbackEvents[0].detail).toMatchObject({ category: 'bug' });

    window.removeEventListener('utp:open-feedback', onFeedback);
  });

  it('degrades gracefully when a story has only 1 matched source', () => {
    render(<StoryDetailClient story={SINGLE_SOURCE_STORY} />);

    expect(screen.getByText('Single-source report (1 outlet)')).toBeTruthy();
    expect(screen.getByText('Needs 3+ sources')).toBeTruthy();

    // 0-count lens tabs are disabled
    expect((screen.getByRole('tab', { name: /Center \(0\)/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('tab', { name: /Right \(0\)/i }) as HTMLButtonElement).disabled).toBe(true);

    // Compare Sides explains single-perspective state cleanly
    fireEvent.click(screen.getByRole('button', { name: /Compare Sides/i }));
    expect(screen.getByText(/Only 1 perspective \(Left\) has reported on this event so far/i)).toBeTruthy();
  });

  it('validates exact YouTube hostnames and rejects substring spoof domains', () => {
    expect(extractYouTubeEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1',
    );
    expect(extractYouTubeEmbed('https://youtu.be/dQw4w9WgXcQ')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1',
    );
    expect(extractYouTubeEmbed('https://evil-youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(extractYouTubeEmbed('https://youtube.com.attacker.org/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(extractYouTubeEmbed('javascript:youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
  });
});
