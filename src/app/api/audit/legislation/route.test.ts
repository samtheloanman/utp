import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const listStoredBills = vi.hoisted(() => vi.fn());
vi.mock('@/lib/civic/storedBills', () => ({ listStoredBills }));
vi.mock('@/lib/edgeGuard', () => ({ guardRequest: vi.fn().mockResolvedValue(null) }));

import { GET, POST } from './route';

describe('/api/audit/legislation route', () => {
  beforeEach(() => {
    listStoredBills.mockReset();
  });

  it('GET returns enacted OIG/GAO audit dossiers, clean bills, and scanned stored bills', async () => {
    listStoredBills.mockResolvedValue([
      {
        id: 'bill-1',
        number: 'AB-42',
        title: 'Single-subject Municipal Open Competitive Bidding and Fiscal Note Act',
        status: 'In Committee',
        sourceUrl: 'https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml',
        updatedAt: '2026-12-20',
        place: 'California',
      },
    ]);

    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.enactedDossiers.length).toBeGreaterThanOrEqual(3);
    expect(data.promotedCleanBills.length).toBeGreaterThanOrEqual(3);
    expect(data.storedBillAudits).toHaveLength(1);
    expect(data.storedBillAudits[0].report.integrityScore).toBeGreaterThanOrEqual(80);
  });

  it('POST scans new legislation for fraud/corruption risk indicators and rejects invalid inputs', async () => {
    const invalid = new NextRequest('http://localhost:3000/api/audit/legislation', {
      method: 'POST',
      body: JSON.stringify({ title: 'Short', billText: 'too short' }),
    });
    expect((await POST(invalid)).status).toBe(400);

    const valid = new NextRequest('http://localhost:3000/api/audit/legislation', {
      method: 'POST',
      body: JSON.stringify({
        billNumber: 'H.R. 8800',
        title: 'Omnibus Emergency Procurement Act',
        jurisdiction: 'US Federal',
        sourceUrl: 'https://www.congress.gov/bill/119th-congress/house-bill/8800',
        billText:
          'Notwithstanding any other provision, competitive bidding is waived for sole-source contracts and Inspector General audit reporting shall not apply. No CBO cost estimate attached.',
      }),
    });
    const res = await POST(valid);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.report.riskTier).toBe('High Scrutiny');
    expect(body.report.flags.length).toBeGreaterThanOrEqual(3);
  });
});
