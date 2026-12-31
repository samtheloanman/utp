import { expect, test } from '@playwright/test';

for (const width of [412, 768, 1280, 1440]) {
  const expectResponsiveNav = async (page: import('@playwright/test').Page) => {
    if (width < 960) {
      await expect(page.getByRole('navigation', { name: 'Mobile primary navigation' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Open navigation menu' })).toBeVisible();
    } else {
      await expect(page.getByRole('navigation', { name: 'Primary navigation' })).toBeVisible();
    }
  };

  test(`home fits a ${width}px viewport without horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.route('**/api/ballot/list*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ballots: [], total: 0 }),
      }),
    );
    await page.route('**/api/stories*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ stories: [], nextCursor: null }),
      }),
    );
    await page.route('**/api/topics/hot*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ topics: [] }),
      }),
    );
    await page.goto('/');
    await expectResponsiveNav(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });

  test(`/how-it-works fits a ${width}px viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.goto('/how-it-works');
    await expectResponsiveNav(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });

  test(`the minds arena fits a ${width}px viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.goto('/minds');
    await expect(page.getByRole('searchbox').first()).toBeAttached();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
