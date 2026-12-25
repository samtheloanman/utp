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

  it('GET audits stored bills even when titles exceed 240 chars or summaryOfficial exceeds 20,000 chars', async () => {
    const longTitle =
      'Ordinance amending the Administrative Code across multiple municipal departments to authorize capital contracts and ' +
      'waive competitive bidding requirements for sole-source technology awards without Inspector General audit reporting across all city boards and commissions';
    expect(longTitle.length).toBeGreaterThan(240);

    listStoredBills.mockResolvedValue([
      {
        id: 'bill-long-1',
        number: 'Ord. 240900',
        title: longTitle,
        status: 'Introduced',
        sourceUrl: 'HTTPS://sfgov.legistar.com/LegislationDetail.aspx?ID=900',
        updatedAt: '2026-12-20',
        place: 'San Francisco',
        summaryOfficial: `${'Detailed procurement clause section. '.repeat(650)}Sole-source waiver clause.`,
      },
    ]);

    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.storedBillAudits).toHaveLength(1);
    const flagIds = data.storedBillAudits[0].report.flags.map((f: { id: string }) => f.id);
    expect(flagIds).toContain('no-bid-procurement-waiver');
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
