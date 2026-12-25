import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

test('home page renders seeded key-issue Priority Ballots, opens /issue/[uuid] BallotDetail, and records a deduplicated Left-Right Spectrum Meter vote', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Vote on what shapes your world' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Priority Topics' })).toBeVisible();
  await expect(page.getByText('No priority topics yet')).toHaveCount(0);

  const btcBallotLink = page.getByRole('link', {
    name: /How should Bitcoin execute its Layer-2 Post-Quantum Encryption \(PQE\) transition/i,
  });
  await expect(btcBallotLink).toBeVisible();

  await expect(
    page.getByRole('heading', { name: 'Key Civic Pillars & Research Modules' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', {
      name: 'Community Left–Right Spectrum Meter & Bridging Consensus',
    }),
  ).toBeVisible();

  const centerRightRadio = page.getByRole('radio', { name: /Center-Right/i });
  await centerRightRadio.click();
  await expect(centerRightRadio).toHaveAttribute('aria-checked', 'true');

  await page
    .getByRole('button', { name: /Audit consequential high-risk deployments/i })
    .first()
    .click();

  await expect(page.getByText(/Perspective recorded/i)).toBeVisible();

  // Open seeded key-issue priority ballot detail page (/issue/[uuid])
  await btcBallotLink.click();
  await expect(page).toHaveURL(/\/issue\/b2000000-0000-4000-8000-000000000002$/);
  await expect(
    page.getByRole('button', {
      name: /Scale Hybrid secp256k1 \+ FIPS 204 \(ML-DSA\) on Bitcoin L2/i,
    }),
  ).toBeVisible();

  // Read-only embed view for seeded priority ballot also resolves cleanly offline without hitting placeholder.supabase.co
  const embedRes = await page.goto('/embed/ballot/b2000000-0000-4000-8000-000000000002');
  expect(embedRes?.status()).toBe(200);
  await expect(
    page.getByRole('heading', {
      name: /How should Bitcoin execute its Layer-2 Post-Quantum Encryption \(PQE\) transition/i,
    }),
  ).toBeVisible();
  await expect(page.getByText('Ballot unavailable')).toHaveCount(0);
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
  await expect(
    page.getByRole('heading', {
      name: '4. Multi-Phase Execution Roadmap: Bitcoin L2, PQE Transition & Hash-Power Verification',
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', {
      name: 'Phase 3 · Low-Subsidy Hash-Power Resilience, Transparent STARKs & Stratum V2',
    }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('Hosted Debates Floor hosts a cited debate and records neutral-default persuasion stance', async ({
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

  const againstBtns = page.getByRole('button', { name: /^Against \(\d+%\)$/i });
  await againstBtns.nth(1).click();
  await expect(page.getByText(/Post-debate off-chain stance recorded \(AGAINST\)/i)).toBeVisible();
  await expect(againstBtns.nth(1)).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('Legislative Audit page scans omnibus fraud vectors, promotes clean bills, and prefills /propose description', async ({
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

  await page.getByRole('link', { name: /Sponsor on Community Ballot/i }).first().click();
  await expect(page).toHaveURL(/\/propose\?/);
  await expect(page.getByLabel('Why it matters')).toHaveValue(/72 hours before a vote/i);

  // Verify stored-bill query-param prefill into /audit (including >240-char municipal titles & billId forwarding)
  const longStoredTitle =
    'Emergency Sole-Source Transit Procurement Ordinance amending the Municipal Administrative Code across all city departments and authorities to authorize emergency technology acquisitions and waive competitive bidding requirements for sole-source awards';
  const storedBillId = '3f2b6c1e-8a4d-4c2b-9e1f-0a1b2c3d4e5f';
  const auditQs = new URLSearchParams({
    billId: storedBillId,
    billNumber: 'Ord. 240812',
    title: longStoredTitle,
    jurisdiction: 'San Francisco',
    sourceUrl: 'https://sfgov.legistar.com/LegislationDetail.aspx?ID=123',
    billText:
      'Notwithstanding any other provision of law, competitive bidding requirements are waived for sole-source transit contracts.',
  });
  await page.goto(`/audit?${auditQs.toString()}`);
  await expect(page.getByLabel('Bill Number')).toHaveValue('Ord. 240812');
  await expect(page.getByText('No-Bid / Sole-Source Procurement Waiver')).toBeVisible();
  await expect(page.getByText('S.B. 104')).toHaveCount(0);

  await page.getByRole('link', { name: 'Flag for Community Audit Ballot' }).click();
  await expect(page).toHaveURL(new RegExp(`/propose\\?.*billId=${storedBillId}`));
  await expect(page.getByRole('heading', { name: 'Propose an action' })).toBeVisible();
  const prefilledTitle = await page.getByLabel('Title', { exact: true }).inputValue();
  expect(prefilledTitle.length).toBeGreaterThanOrEqual(5);
  expect(prefilledTitle.length).toBeLessThanOrEqual(200);
  expect(errors).toEqual([]);
});

test('Interactive Civic Deck navigates slides via buttons, keyboard arrows, and keyboard overview cards', async ({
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
  const slide7Card = page.getByRole('button', { name: /07 · Pillar 7/i });
  await slide7Card.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Slide 7 of 8')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Static utp-visual-explainer.html renders canonical civic glass-teal tokens in browser with zero errors', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  const fileUrl = pathToFileURL(path.resolve(process.cwd(), 'utp-visual-explainer.html')).toString();
  await page.goto(fileUrl);

  await expect(
    page.getByRole('heading', {
      name: /Evidence-First Democracy & Quantum-Ready Bitcoin L2 Governance/i,
    }),
  ).toBeVisible();
  await expect(page.getByText('0xda0839a871c0D882669a689ad847562f9Bc0cfE4')).toBeVisible();

  const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  // #F4F8F9 -> rgb(244, 248, 249)
  expect(bodyBg).toBe('rgb(244, 248, 249)');
  expect(errors).toEqual([]);
});
