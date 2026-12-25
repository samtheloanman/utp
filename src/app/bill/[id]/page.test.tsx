import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';

const BILL_ID = '3f2b6c1e-8a4d-4c2b-9e1f-0a1b2c3d4e5f';

vi.mock('@/components/issue/VotePanel', () => ({
  VotePanel: () => <div data-testid="vote-panel" />,
}));

vi.mock('@/lib/civic/storedBills', () => ({
  getStoredBill: vi.fn(async () => ({
    id: BILL_ID,
    number: 'S.B. 942',
    title: 'California AI Transparency Act',
    status: 'Chaptered',
    sourceUrl: 'https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202320240SB942',
    updatedAt: '2026-12-20T00:00:00Z',
    place: 'California',
    level: 'state',
    summaryOfficial: 'Requires generative AI providers to offer free AI detection tools and latent provenance disclosures.',
  })),
  getTally: vi.fn(async () => ({ for: 4, against: 1, unsure: 0, total: 5 })),
  getBillActions: vi.fn(async () => [
    {
      id: 'act-1',
      billId: BILL_ID,
      actionDate: '2026-09-19',
      actionText: 'Approved by the Governor',
      actionType: 'executive',
      chamber: 'Assembly',
    },
  ]),
  getNextScheduledAction: vi.fn(() => null),
  tallyPercent: vi.fn(() => ({ for: 80, against: 20, unsure: 0 })),
}));

import BillPage from './page';

describe('/bill/[id] stored bill detail page', () => {
  it('prefills /audit link with billNumber, title, jurisdiction, sourceUrl, and billText', async () => {
    const ui = await BillPage({ params: Promise.resolve({ id: BILL_ID }) });
    render(ui);

    const auditLink = screen.getByRole('link', {
      name: /Audit bill text for fraud & rider risks/i,
    });
    const href = auditLink.getAttribute('href') ?? '';
    expect(href.startsWith('/audit?')).toBe(true);

    const params = new URLSearchParams(href.slice('/audit?'.length));
    expect(params.get('billNumber')).toBe('S.B. 942');
    expect(params.get('title')).toBe('California AI Transparency Act');
    expect(params.get('jurisdiction')).toBe('California');
    expect(params.get('sourceUrl')).toBe(
      'https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202320240SB942',
    );
    expect(params.get('billText')).toContain('Requires generative AI providers');
    expect(params.get('billText')).toContain('Approved by the Governor');
  });
});
