import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const BALLOT_ID = 'c8010000-0000-4000-8000-000000000001';

const MOCK_BALLOTS = {
  ballots: [
    {
      id: BALLOT_ID,
      title: 'USA: How should regulators allocate electric grid upgrade costs driven by hyperscale AI data centers?',
      description: 'FERC interconnection dockets and state utility commission filings record multi-gigawatt load growth.',
      category: 'Economy',
      options: [
        {
          id: 'opt-1',
          option_key: 'ring_fence',
          option_text: 'Mandate ring-fenced industrial tariff classes so large loads self-fund transmission upgrades',
          vote_count: 14,
          cohort_counts: { global: 14, in_country: 10, displaced_diaspora: 4 },
        },
        {
          id: 'opt-2',
          option_key: 'fast_track',
          option_text: 'Fast-track nuclear, geothermal, and gas baseload permitting alongside co-located generation',
          vote_count: 9,
          cohort_counts: { global: 9, in_country: 7, displaced_diaspora: 2 },
        },
      ],
      cohort_totals: { global: 23, in_country: 17, displaced_diaspora: 6 },
      created_at: '2026-12-28T00:00:00.000Z',
      closes_at: null,
    },
    {
      id: 'c8010000-0000-4000-8000-000000000005',
      title: 'China: Which diplomatic and maritime mechanism best reduces military escalation risk in the Taiwan Strait?',
      description: 'Maritime crisis hotlines and multilateral navigation protocols.',
      category: 'Wars & Peace',
      options: [
        {
          id: 'opt-3',
          option_key: 'hotline',
          option_text: 'Binding maritime incident hotlines and third-party risk reduction observers',
          vote_count: 11,
          cohort_counts: { global: 11, in_country: 5, displaced_diaspora: 6 },
        },
        {
          id: 'opt-4',
          option_key: 'deterrence',
          option_text: 'Expand regional freedom-of-navigation patrols and semiconductor export guardrails',
          vote_count: 7,
          cohort_counts: { global: 7, in_country: 3, displaced_diaspora: 4 },
        },
      ],
      cohort_totals: { global: 18, in_country: 8, displaced_diaspora: 10 },
      created_at: '2026-12-28T00:00:00.000Z',
      closes_at: null,
    },
  ],
  total: 2,
};

const MOCK_STORIES = {
  stories: [
    {
      id: '99999999-9999-4999-8999-999999999991',
      eventId: 'ev-grid-tariffs',
      url: 'https://www.levernews.com/ai-grid-rate-docket',
      title: 'FERC Dockets Record Multi-Gigawatt AI Data Center Tariff Disputes',
      sourceId: 'the-lever',
      sourceName: 'The Lever',
      lens: 'left_independent',
      lensGroup: 'left',
      topicSlug: 'usa-grid-datacenter-tariffs',
      publishedAt: '2026-12-29T14:00:00.000Z',
      updatedAt: '2026-12-29T15:00:00.000Z',
      rawExcerpt: 'Residential ratepayers face $2.1B in transmission upgrade costs across regional utility dockets.',
      thumbnailUrl: null,
      commentCount: 5,
      totalSources: 3,
      countsByLens: { left: 1, center: 1, right: 1, independent: 0 },
      isBlindspot: false,
      outletsByLens: { left: [], center: [], right: [], independent: [] },
      rawExcerptsByLens: { left: [], center: [], right: [], independent: [] },
    },
    {
      id: '99999999-9999-4999-8999-999999999992',
      eventId: 'ev-grid-tariffs',
      url: 'https://www.theamericanconservative.com/grid-baseload-ai-demand',
      title: 'Permitting Bottlenecks Strain Regional Electric Grids Under New AI Demand',
      sourceId: 'american-conservative',
      sourceName: 'The American Conservative',
      lens: 'right_independent',
      lensGroup: 'right',
      topicSlug: 'usa-grid-datacenter-tariffs',
      publishedAt: '2026-12-29T13:30:00.000Z',
      updatedAt: '2026-12-29T14:30:00.000Z',
      rawExcerpt: 'FERC reliability filings indicate 14 GW of baseload capacity retired ahead of new permits.',
      thumbnailUrl: null,
      commentCount: 2,
      totalSources: 3,
      countsByLens: { left: 1, center: 1, right: 1, independent: 0 },
      isBlindspot: false,
      outletsByLens: { left: [], center: [], right: [], independent: [] },
      rawExcerptsByLens: { left: [], center: [], right: [], independent: [] },
    },
    {
      id: '99999999-9999-4999-8999-999999999993',
      eventId: 'ev-grid-tariffs',
      url: 'https://www.propublica.org/utility-grid-dockets',
      title: 'State Utility Commissions Audit Transmission Cost Allocation Formulas',
      sourceId: 'propublica',
      sourceName: 'ProPublica',
      lens: 'center_investigative',
      topicSlug: 'usa-grid-datacenter-tariffs',
      publishedAt: '2026-12-29T13:00:00.000Z',
      updatedAt: '2026-12-29T14:00:00.000Z',
      rawExcerpt: 'Public utility commission transcripts detail competing tariff proposals across six states.',
      thumbnailUrl: null,
      commentCount: 1,
      totalSources: 3,
      countsByLens: { left: 1, center: 1, right: 1, independent: 0 },
      isBlindspot: false,
      outletsByLens: { left: [], center: [], right: [], independent: [] },
      rawExcerptsByLens: { left: [], center: [], right: [], independent: [] },
    },
  ],
  nextCursor: null,
};

const MOCK_HOT_TOPICS = {
  topics: [
    {
      id: BALLOT_ID,
      slug: 'usa-grid-datacenter-tariffs',
      title: 'USA: AI Data Center Electric Grid Tariffs',
      category: 'Economy',
      voteCount: 23,
      commentCount: 5,
    },
    {
      id: 'c8010000-0000-4000-8000-000000000005',
      slug: 'china-taiwan-strait-maritime-stability',
      title: 'China: Taiwan Strait Maritime Crisis Hotlines',
      category: 'Wars & Peace',
      voteCount: 18,
      commentCount: 2,
    },
  ],
};

async function installWaveB2Mocks(page: Page) {
  await page.route('**/_vercel/*/script.js', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
  );
  await page.route('**/api/ballot/list*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_BALLOTS) }),
  );
  await page.route('**/api/stories*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_STORIES) }),
  );
  await page.route('**/api/topics/hot*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_HOT_TOPICS) }),
  );
  await page.route('**/api/propose*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ proposals: [] }) }),
  );
  await page.route('**/api/issue/comments*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        comments: [
          {
            id: 'c-101',
            parent_id: null,
            body: 'FERC Docket EL24-80 confirms ring-fenced industrial tariffs are already under review.',
            created_at: '2026-12-29T16:00:00.000Z',
            author_name: 'GridAnalyst',
            reply_count: 1,
          },
        ],
        nextCursor: null,
      }),
    }),
  );
  await page.route('**/api/ballot/anonymous-vote*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ total: 0, counts: {}, hasVoted: false }),
    }),
  );
}

async function saveOptionalScreenshot(page: Page, filename: string) {
  const outDir = process.env.WAVE_B2_SCREENSHOT_DIR;
  if (!outDir) return;
  fs.mkdirSync(outDir, { recursive: true });
  await page.screenshot({ path: path.join(outDir, filename), fullPage: false });
}

for (const width of [412, 768, 1280, 1440]) {
  test(`Wave B2 Polymarket /, Apple News /news, and Ground News 3-col detail fit ${width}px without overflow or console errors`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await installWaveB2Mocks(page);

    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        // Ignore browser media codec warning in headless Chromium without H.264 proprietary codecs
        if (!/Failed to load resource.*404/i.test(text)) {
          errors.push(text);
        }
      }
    });

    // 1. Polymarket Home `/`
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Priority Topics' })).toBeVisible();
    await expect(page.getByText('Breaking News')).toBeVisible();
    await expect(page.getByText('Hot topics')).toBeVisible();
    await expect(page.getByRole('link', { name: /Explore all/i })).toBeVisible();

    const homeOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(homeOverflow).toBeLessThanOrEqual(1);

    if (width >= 1280) {
      const moreSummary = page.locator('.topbar-more summary');
      await expect(moreSummary).toBeVisible();
      await moreSummary.click();
      const mindsLink = page.locator('.topbar-more-menu').getByRole('link', { name: '2,000 Minds' });
      await expect(mindsLink).toBeVisible();
      await mindsLink.click({ trial: true });
      await moreSummary.click();
    }

    if (width === 412) {
      const bottomNav = page.getByRole('navigation', { name: 'Mobile primary navigation' });
      await expect(bottomNav).toBeVisible();
      const navBox = await bottomNav.boundingBox();
      const fbBtn = page.getByRole('button', { name: /feedback/i });
      if ((await fbBtn.count()) > 0 && navBox) {
        const fbBox = await fbBtn.boundingBox();
        if (fbBox) expect(fbBox.y + fbBox.height).toBeLessThanOrEqual(navBox.y + 1);
      }
    }

    await saveOptionalScreenshot(page, `home-${width}px.png`);

    // 2. Apple News Magazine Grid `/news`
    await page.goto('/news');
    await expect(page.getByText('UtP News')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Top Stories' })).toBeVisible();
    const newsOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(newsOverflow).toBeLessThanOrEqual(1);
    await saveOptionalScreenshot(page, `news-${width}px.png`);

    // 3. Ground News 3-Column Detail `/issue/[id]`
    await page.goto(`/issue/${BALLOT_ID}`);
    await expect(page.getByRole('heading', { name: /USA: How should regulators allocate electric grid/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Coverage Details' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Bias Distribution' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Compare Sides/i })).toBeVisible();

    // Click Compare Sides and verify multi-perspective raw outlet excerpts appear
    await page.getByRole('button', { name: /Compare Sides/i }).click();
    await expect(page.getByText(/Residential ratepayers face \$2\.1B/i)).toBeVisible();

    // Ensure no fake trust badges or Following rail exist
    await expect(page.getByText('Following', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Factuality', { exact: true })).toHaveCount(0);

    const detailOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(detailOverflow).toBeLessThanOrEqual(1);
    await page.evaluate(() => window.scrollTo(0, 0));
    await saveOptionalScreenshot(page, `ground-detail-${width}px.png`);

    expect(errors).toEqual([]);
  });
}
