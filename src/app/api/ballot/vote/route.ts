import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { createUserScopedClient } from '@/lib/supabaseAuth/userClient';

const VALID_COHORTS = ['global', 'in_country', 'displaced_diaspora'] as const;
type Cohort = typeof VALID_COHORTS[number];

function isValidCohort(c: unknown): c is Cohort {
  return typeof c === 'string' && VALID_COHORTS.includes(c as Cohort);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ message: 'Invalid JSON' }, { status: 400 });
  }

  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;

  const ballotId = typeof b.ballotId === 'string' ? b.ballotId.trim() : '';
  if (!UUID_RE.test(ballotId)) {
    return NextResponse.json({ message: 'ballotId must be a valid UUID' }, { status: 400 });
  }

  const optionId = typeof b.optionId === 'string' ? b.optionId.trim() : '';
  if (!UUID_RE.test(optionId)) {
    return NextResponse.json({ message: 'optionId must be a valid UUID' }, { status: 400 });
  }

  const cohort = isValidCohort(b.cohort) ? b.cohort : 'global';

  try {
    const supabase = createUserScopedClient(auth.accessToken);
    const { data, error } = await supabase.rpc('cast_vote', {
      p_ballot_id: ballotId,
      p_option_id: optionId,
      p_cohort: cohort,
    });

    if (error) {
      const code = (error as { code?: string }).code;
      if (code === 'P0002') return NextResponse.json({ message: 'Unknown ballot or option' }, { status: 404 });
      if (code === 'P0001') return NextResponse.json({ message: 'Ballot is not open for voting' }, { status: 409 });
      if (code === '22023') return NextResponse.json({ message: 'Invalid cohort value' }, { status: 400 });
      if (code === '55000') {
        console.error('vote ledger not configured', { code });
        return NextResponse.json({ message: 'Voting is temporarily unavailable' }, { status: 503 });
      }
      console.error('cast_vote failed', { code, message: error.message });
      return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
    }

    return NextResponse.json({ message: 'Vote recorded', receipt: data });
  } catch (e) {
    console.error('ballot vote handler failed', e);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}