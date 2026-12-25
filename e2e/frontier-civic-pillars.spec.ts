import { expect, test } from '@playwright/test';

test('home page renders Frontier Launchpad and records a Left-Right Spectrum Meter vote', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Key Civic Pillars & Research Modules' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', {
      name: 'Community Left–Right Spectrum Meter & Bridging Consensus',
    }),
  ).toBeVisible();

  await page.getByRole('button', { name: /Center-Right/i }).click();
  await page
    .getByRole('button', { name: /Audit consequential high-risk deployments/i })
    .first()
    .click();

  await expect(page.getByText(/Perspective recorded/i)).toBeVisible();
  expect(errors).toEqual([]);
});

test('AI Legislation Matrix filters cross-jurisdiction relationships and shows Citizen Blueprint', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  const res = await page.goto('/learn/ai');
  expect(res?.status()).toBe(200);
  await expect(
    page.getByRole('heading', {
      name: 'Existing AI Laws, Frameworks & Cross-Jurisdiction Crosswalk',
    }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Diverges / Conflicts' }).click();
  await expect(
    page.getByText('Ex-Ante Horizontal Licensing vs. Ex-Post Sectoral Liability'),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'What People-First AI Legislation Should Look Like' }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('Bitcoin L2 & PQE AutoResearch page diagnoses UTXO Shor risk and ranks protocols', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  const res = await page.goto('/learn/bitcoin');
  expect(res?.status()).toBe(200);
  await expect(page.getByText('0x0437E78E9217DA39C4e8c1a36fDCE45A746a948F')).toBeVisible();
  await expect(
    page.getByText('Chain 31 Testnet Deployed · Chain 30 Mainnet Gated'),
  ).toBeVisible();

  await page.getByLabel('Select UTXO script format').selectOption('p2pk');
  await expect(page.getByText('CRITICAL', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Hosted Debates Floor hosts a cited debate and records persuasion stance', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  const res = await page.goto('/debates');
  expect(res?.status()).toBe(200);

  await page.getByRole('button', { name: '+ Host a New Debate' }).click();
  await page.getByLabel('Debate Title').fill('Mandatory Single-Subject Rule for Federal Spending');
  await page
    .getByLabel('Formal Resolution')
    .fill('Resolved: Congress must publish machine-readable diffs 72 hours before floor votes.');
  await page
    .getByLabel('Opening Thesis (For)')
    .fill('Seventy-two hour machine-readable diffs stop unvetted midnight earmark riders.');
  await page
    .getByLabel('Primary Source URL (https://)')
    .first()
    .fill('https://www.gao.gov/fraud-and-improper-payments');
  await page
    .getByLabel('Opening Counter-Thesis (Against)')
    .fill('Emergency disaster appropriations occasionally require accelerated floor scheduling.');
  await page
    .getByLabel('Primary Source URL (https://)')
    .nth(1)
    .fill('https://www.congress.gov/help/learn-about-the-legislative-process');

  await page.getByRole('button', { name: 'Publish Hosted Debate' }).click();
  await expect(
    page.getByText('Hosted debate published with cited opening theses.'),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('Legislative Audit page scans omnibus fraud vectors, reviews past OIG audits, and promotes clean bills', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  const res = await page.goto('/audit');
  expect(res?.status()).toBe(200);

  await page.getByRole('button', { name: 'Load Omnibus No-Bid Sample' }).click();
  await page.getByRole('button', { name: 'Run Integrity Audit' }).click();
  await expect(page.getByText('High Scrutiny')).toBeVisible();

  await page.getByRole('tab', { name: /Past Enacted Audits/i }).click();
  await expect(
    page.getByText('Emergency Relief & Small Business Loan Self-Certification Provisions'),
  ).toBeVisible();

  await page.getByRole('tab', { name: /Promote Clean Legislation/i }).click();
  await page.getByRole('button', { name: /Endorse Clean Bill/i }).first().click();
  await expect(page.getByRole('button', { name: /Endorsed/i }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('Interactive Civic Deck navigates slides via buttons and keyboard arrows', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  const res = await page.goto('/deck');
  expect(res?.status()).toBe(200);
  await expect(page.getByText('Slide 1 of 8')).toBeVisible();

  await page.getByRole('button', { name: 'Next slide' }).click();
  await expect(page.getByText('Slide 2 of 8')).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Slide 3 of 8')).toBeVisible();

  await page.getByRole('button', { name: 'All Slides' }).click();
  await expect(
    page.getByRole('heading', { name: 'Community Left–Right Spectrum Meter & Bridging Consensus' }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
