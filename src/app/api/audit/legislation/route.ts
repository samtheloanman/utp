import { NextRequest, NextResponse } from 'next/server';
import { guardRequest } from '@/lib/edgeGuard';
import { supabase } from '@/lib/supabase';
import { listStoredBills } from '@/lib/civic/storedBills';
import { hasLiveSupabaseEnv } from '@/lib/civic/voterSession';
import {
  getEnactedAuditDossiers,
  getPromotedCleanLegislation,
  scanLegislationIntegrity,
  type StoredBillAuditEntry,
} from '@/lib/civic/legislativeAudit';

async function loadOfficialSummaries(billIds: readonly string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (billIds.length === 0 || !hasLiveSupabaseEnv() || typeof supabase?.from !== 'function') {
    return map;
  }
  try {
    const { data } = await supabase
      .from('bills')
      .select('id, summary_official')
      .in('id', [...billIds]);
    for (const row of (data ?? []) as Array<{ id: string; summary_official?: string | null }>) {
      if (row.summary_official && row.summary_official.trim().length > 0) {
        map.set(row.id, row.summary_official.trim());
      }
    }
  } catch {
    /* Non-fatal: fall back to indexed action metadata */
  }
  return map;
}

async function scanRecentStoredBills(): Promise<StoredBillAuditEntry[]> {
  try {
    const bills = await listStoredBills(10);
    const summaries = await loadOfficialSummaries(bills.map((b) => b.id));
    const results: StoredBillAuditEntry[] = [];
    for (const bill of bills) {
      const officialSummary = summaries.get(bill.id);
      const syntheticText = [
        bill.title,
        officialSummary ?? '',
        bill.status ? `Status: ${bill.status}.` : '',
        bill.lastActionText ? `Latest confirmed action: ${bill.lastActionText}.` : '',
        officialSummary
          ? ''
          : 'Metadata-only scan: full statutory text not yet indexed.',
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
