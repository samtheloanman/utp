import { expect, test } from '@playwright/test';

test('the page is no wider than a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 840 });
  await page.goto('/how-it-works');
  await expect(page.getByRole('navigation', { name: 'Primary navigation' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(412);
});

test('the minds arena fits a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 840 });
  await page.goto('/minds');
  await expect(page.getByRole('searchbox').first()).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(412);
});
