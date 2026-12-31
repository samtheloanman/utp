import { expect, test } from '@playwright/test';

const MOCK_BALLOTS = {
  ballots: [
    {
      id: 'c8010000-0000-4000-8000-000000000001',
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
      created_at: '2026-12-26T00:00:00.000Z',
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
      ],
      cohort_totals: { global: 11, in_country: 5, displaced_diaspora: 6 },
      created_at: '2026-12-26T00:00:00.000Z',
      closes_at: null,
    },
  ],
  total: 2,
};

test('mobile home uses dedicated drawer + bottom tab bar, zero horizontal overflow, and loads topic images', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/ballot/list*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_BALLOTS),
    }),
  );

  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Priority Topics' })).toBeVisible();

  // Desktop nav strip must be hidden on mobile; mobile menu button + bottom tab bar must be visible
  await expect(page.locator('.topbar-actions')).toBeHidden();
  const menuBtn = page.getByRole('button', { name: 'Open navigation menu' });
  await expect(menuBtn).toBeVisible();

  const bottomNav = page.getByRole('navigation', { name: 'Mobile primary navigation' });
  await expect(bottomNav).toBeVisible();
  await expect(bottomNav.getByRole('link')).toHaveCount(5);

  // Zero horizontal page overflow on 390px viewport
  const overflowPx = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflowPx).toBeLessThanOrEqual(1);

  // Feedback widget must sit cleanly above the bottom tab bar with zero overlap
  const bottomNavBox = await bottomNav.boundingBox();
  const feedbackBtn = page.getByRole('button', { name: /feedback/i });
  if ((await feedbackBtn.count()) > 0 && bottomNavBox) {
    const fbBox = await feedbackBtn.boundingBox();
    expect(fbBox).not.toBeNull();
    if (fbBox) {
      expect(fbBox.y + fbBox.height).toBeLessThanOrEqual(bottomNavBox.y + 1);
    }
  }

  // Every Priority Topic card renders a loaded local editorial photo
  const topicImgs = page.locator('.icard img.media-img');
  await expect(topicImgs).toHaveCount(2);
  for (let i = 0; i < 2; i += 1) {
    const img = topicImgs.nth(i);
    await img.scrollIntoViewIfNeeded();
    await expect(img).toBeVisible();
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth), { timeout: 5000 })
      .toBeGreaterThan(0);
  }

  // Open mobile drawer and verify full-viewport portaled layout + link clickability
  await menuBtn.click();
  const drawer = page.getByRole('dialog', { name: 'Site navigation menu' });
  await expect(drawer).toBeVisible();
  const drawerBox = await drawer.boundingBox();
  expect(drawerBox).not.toBeNull();
  if (drawerBox) {
    expect(drawerBox.height).toBeGreaterThanOrEqual(840);
  }
  const legislatureLink = drawer.getByRole('link', { name: 'Legislature' });
  await expect(legislatureLink).toBeVisible();
  await legislatureLink.click({ trial: true });
  await expect(drawer.getByRole('link', { name: 'Verify' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();

  expect(pageErrors).toEqual([]);
});
