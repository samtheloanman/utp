import { NextRequest, NextResponse } from 'next/server';
import { guardRequest } from '@/lib/edgeGuard';
import { listStoredBills } from '@/lib/civic/storedBills';
import {
  getEnactedAuditDossiers,
  getPromotedCleanLegislation,
  scanLegislationIntegrity,
  type StoredBillAuditEntry,
} from '@/lib/civic/legislativeAudit';

async function scanRecentStoredBills(): Promise<StoredBillAuditEntry[]> {
  try {
    const bills = await listStoredBills(10);
    const results: StoredBillAuditEntry[] = [];
    for (const bill of bills) {
      const syntheticText = [
        bill.title,
        bill.status ? `Status: ${bill.status}.` : '',
        bill.lastActionText ? `Latest confirmed action: ${bill.lastActionText}.` : '',
        'Official legislative record indexed for citizen transparency review.',
      ]
        .filter(Boolean)
        .join(' ');
      const scanned = scanLegislationIntegrity({
        billNumber: bill.number || undefined,
        title: bill.title,
        jurisdiction: bill.place || 'Stored Jurisdiction',
        sourceUrl: bill.sourceUrl?.startsWith('https://') ? bill.sourceUrl : undefined,
        billText: syntheticText,
      });
      if (scanned.ok) {
        results.push({
          billId: bill.id,
          place: bill.place || 'Jurisdiction',
          status: bill.status || 'Indexed',
          report: scanned.report,
        });
      }
    }
    return results;
  } catch (err) {
    console.warn('stored bills audit fallback to empty list', String(err));
    return [];
  }
}

export async function GET() {
  const storedBillAudits = await scanRecentStoredBills();
  return NextResponse.json({
    enactedDossiers: getEnactedAuditDossiers(),
    promotedCleanBills: getPromotedCleanLegislation(),
    storedBillAudits,
  });
}

export async function POST(req: NextRequest) {
  const blocked = await guardRequest(req, 'propose');
  if (blocked) return blocked;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const result = scanLegislationIntegrity(body);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ report: result.report });
}
