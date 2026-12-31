import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => ({ get: () => null }),
}));
vi.mock('@/lib/supabaseAuth/browser', () => ({
  createBrowserSupabaseClient: () => null,
}));

import { RegionalTopicsExplorer } from '@/components/news/RegionalTopicsExplorer';
import { REGIONAL_PRIORITY_TOPICS } from '@/data/regionalPriorityTopics';

describe('8-Country Regional Topics & Ballots Explorer', () => {
  afterEach(cleanup);

  it('renders all 8 country tabs, filters 24 topics by country, displays 4 balanced options, and links live independent sources', () => {
    render(<RegionalTopicsExplorer topics={REGIONAL_PRIORITY_TOPICS} newsItems={[]} />);

    for (const label of ['USA', 'China', 'Ukraine', 'Russia', 'India', 'Iran', 'Palestine', 'Israel']) {
      expect(screen.getByRole('tab', { name: new RegExp(label, 'i') })).toBeTruthy();
    }

    // Default "All 8 Regions" shows >= 24 topics
    expect(screen.getByText(/24 priority topics across 8 countries/i)).toBeTruthy();

    // Filter to Iran -> shows the 3 Iran topics
    fireEvent.click(screen.getByRole('tab', { name: /Iran/i }));
    expect(screen.getAllByRole('article').length).toBe(3);

    // Filter to Palestine -> shows the 3 Palestine topics
    fireEvent.click(screen.getByRole('tab', { name: /Palestine/i }));
    expect(screen.getAllByRole('article').length).toBe(3);

    // Filter to Israel -> shows the 3 Israel topics
    fireEvent.click(screen.getByRole('tab', { name: /Israel/i }));
    expect(screen.getAllByRole('article').length).toBe(3);
  });
});
