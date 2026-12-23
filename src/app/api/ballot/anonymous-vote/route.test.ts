import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resetAnonymousRateLimitForTests } from '@/lib/votes/anonymousOpinion';

const guardRequest = vi.fn();
vi.mock('@/lib/edgeGuard', () => ({ guardRequest }));

const requireUser = vi.fn();
vi.mock('@/lib/supabaseAuth/requireUser', () => ({ requireUser }));

const userRpc = vi.fn();
vi.mock('@/lib/supabaseAuth/userClient', () => ({
  createUserScopedClient: vi.fn(() => ({ rpc: userRpc })),
}));

interface SaltRow {
  ballot_key: string;
  salt_hex: string | null;
  destroyed_at: string | null;
}

interface VoteRow {
  ballot_key: string;
  voter_hash: string;
  choice: string;
}

let saltsStore: Map<string, SaltRow>;
let votesStore: VoteRow[];
let insertedPayloads: Array<Record<string, unknown>>;
let queriedTables: string[];

function createMockDb() {
  return {
    from(table: string) {
      queriedTables.push(table);
      if (table === 'anonymous_opinion_salts') {
        return {
          select() {
            return {
              eq(_col: string, key: string) {
                return {
                  async maybeSingle() {
                    return { data: saltsStore.get(key) ?? null, error: null };
                  },
                };
              },
            };
          },
          upsert(row: SaltRow, opts?: { ignoreDuplicates?: boolean }) {
            if (!saltsStore.has(row.ballot_key) || !opts?.ignoreDuplicates) {
              saltsStore.set(row.ballot_key, { ...row });
            }
            return Promise.resolve({ error: null });
          },
        };
      }
      if (table === 'anonymous_opinion_votes') {
        return {
          async insert(payload: Record<string, unknown>) {
            insertedPayloads.push(payload);
            const ballotKey = String(payload.ballot_key);
            const voterHash = String(payload.voter_hash);
            const choice = String(payload.choice);
            const salt = saltsStore.get(ballotKey);
            if (!salt || salt.destroyed_at !== null) {
              return { error: { code: 'P0001', message: 'anonymous opinion ballot is closed' } };
            }
            const dup = votesStore.some((v) => v.ballot_key === ballotKey && v.voter_hash === voterHash);
            if (dup) {
              return { error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
            }
            votesStore.push({ ballot_key: ballotKey, voter_hash: voterHash, choice });
            return { error: null };
          },
        };
      }
      throw new Error(`Unexpected table queried: ${table}`);
    },
    async rpc(fn: string, args?: Record<string, unknown>) {
      if (fn === 'anonymous_opinion_tallies') {
        const keys = (args?.p_ballot_keys as string[] | undefined) ?? [];
        const counts = new Map<string, number>();
        for (const v of votesStore) {
          if (keys.length === 0 || keys.includes(v.ballot_key)) {
            const k = `${v.ballot_key}\u0000${v.choice}`;
            counts.set(k, (counts.get(k) ?? 0) + 1);
          }
        }
        const rows = Array.from(counts.entries()).map(([k, vote_count]) => {
          const [ballot_key, choice] = k.split('\u0000');
          return { ballot_key, choice, vote_count };
        });
        return { data: rows, error: null };
      }
      if (fn === 'destroy_anonymous_ballot_salt') {
        const key = String(args?.p_ballot_key);
        const destroyed_at = new Date().toISOString();
        saltsStore.set(key, { ballot_key: key, salt_hex: null, destroyed_at });
        return {
          data: { ballot_key: key, closed: true, salt_destroyed: true, destroyed_at },
          error: null,
        };
      }
      throw new Error(`Unexpected RPC called: ${fn}`);
    },
  };
}

const createClient = vi.fn(() => createMockDb());
vi.mock('@supabase/supabase-js', () => ({ createClient }));

async function loadRoute() {
  vi.resetModules();
  return import('./route');
}

function postReq(body: unknown, headers: Record<string, string> = {}) {
  return new Request('http://localhost/api/ballot/anonymous-vote', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': '203.0.113.10',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('/api/ballot/anonymous-vote', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    resetAnonymousRateLimitForTests();
    saltsStore = new Map();
    votesStore = [];
    insertedPayloads = [];
    queriedTables = [];
    guardRequest.mockReset().mockResolvedValue(null);
    requireUser.mockReset();
    userRpc.mockReset();
    createClient.mockClear();

    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
    vi.stubEnv('ANONYMOUS_VOTE_PEPPER', 'pepper-secret-0123456789abcdef');
    vi.stubEnv('CRON_SECRET', 'cron-secret-value');
  });

  it('rejects bots and firewall rate-limited callers before touching the DB', async () => {
    guardRequest.mockResolvedValue(Response.json({ message: 'Access denied' }, { status: 403 }));
    const { POST } = await loadRoute();
    const res = await POST(postReq({ ballotKey: 'housing-1', choice: 'yes' }) as never);
    expect(res.status).toBe(403);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('rejects missing or unparseable IP with 400 and no DB call', async () => {
    const { POST } = await loadRoute();
    const req = new Request('http://localhost/api/ballot/anonymous-vote', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ballotKey: 'housing-1', choice: 'yes' }),
    });
    const res = await POST(req as never);
    expect(res.status).toBe(400);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('rejects invalid JSON, empty fields, and unknown fields with 400', async () => {
    const { POST } = await loadRoute();
    for (const bad of [
      '{not-json',
      { ballotKey: '', choice: 'yes' },
      { ballotKey: 'housing-1', choice: '' },
      { ballotKey: 'housing-1', choice: 'yes', rawIp: '1.2.3.4' },
    ]) {
      const res = await POST(postReq(bad) as never);
      expect(res.status).toBe(400);
    }
    expect(insertedPayloads).toHaveLength(0);
  });

  it('records vote with keyed hash only (no raw IP stored), refuses repeat from same IP with 409, and allows same IP on another ballot with different hash', async () => {
    const { POST, GET } = await loadRoute();
    const rawIp = '203.0.113.55';

    const first = await POST(postReq({ ballotKey: 'ballot-a', choice: 'yes' }, { 'x-forwarded-for': rawIp }) as never);
    expect(first.status).toBe(201);
    const firstJson = await first.json();
    expect(firstJson).toEqual({
      ballotKey: 'ballot-a',
      choice: 'yes',
      counts: { yes: 1 },
      total: 1,
      label: 'Anonymous opinion (non-binding, unrewarded)',
    });

    // Assert DB insert payload contains ONLY ballot_key, voter_hash, choice and never raw IP.
    expect(insertedPayloads).toHaveLength(1);
    expect(Object.keys(insertedPayloads[0]).sort()).toEqual(['ballot_key', 'choice', 'voter_hash']);
    expect(JSON.stringify(insertedPayloads[0])).not.toContain(rawIp);
    expect(queriedTables).not.toContain('vote_events');
    expect(queriedTables).not.toContain('civic_proposal_options');

    // Repeat from same IP on same ballot -> 409 Conflict.
    const repeat = await POST(postReq({ ballotKey: 'ballot-a', choice: 'no' }, { 'x-forwarded-for': rawIp }) as never);
    expect(repeat.status).toBe(409);
    expect(await repeat.json()).toEqual({
      error: 'Already voted on this opinion ballot from this network',
    });

    // Same IP on a DIFFERENT ballot -> distinct per-ballot salt -> distinct voter_hash -> 201!
    const otherBallot = await POST(
      postReq({ ballotKey: 'ballot-b', choice: 'no' }, { 'x-forwarded-for': rawIp }) as never,
    );
    expect(otherBallot.status).toBe(201);
    expect(votesStore[0].voter_hash).not.toBe(votesStore[1].voter_hash);

    // GET single and batch tallies return separate anonymous counts.
    const getSingle = await GET(new Request('http://localhost/api/ballot/anonymous-vote?ballotKey=ballot-a') as never);
    expect(getSingle.status).toBe(200);
    expect(await getSingle.json()).toEqual({
      ballotKey: 'ballot-a',
      counts: { yes: 1 },
      total: 1,
      label: 'Anonymous opinion (non-binding, unrewarded)',
    });

    const getBatch = await GET(
      new Request('http://localhost/api/ballot/anonymous-vote?ballotKeys=ballot-a,ballot-b,ballot-c') as never,
    );
    expect(getBatch.status).toBe(200);
    const batchJson = await getBatch.json();
    expect(batchJson.tallies['ballot-a'].total).toBe(1);
    expect(batchJson.tallies['ballot-b'].counts).toEqual({ no: 1 });
    expect(batchJson.tallies['ballot-c'].total).toBe(0);
  });

  it('destroys per-ballot salt on close (DELETE) and rejects subsequent anonymous votes with 410 while keeping tallies', async () => {
    const { POST, DELETE, GET } = await loadRoute();

    const cast = await POST(postReq({ ballotKey: 'ballot-close-test', choice: 'for' }) as never);
    expect(cast.status).toBe(201);
    expect(saltsStore.get('ballot-close-test')?.salt_hex).toMatch(/^[0-9a-f]{64}$/);

    // Unauthenticated close is refused.
    requireUser.mockResolvedValue({ error: Response.json({ message: 'Unauthorized' }, { status: 401 }) });
    const unauth = await DELETE(
      new Request('http://localhost/api/ballot/anonymous-vote', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ballotKey: 'ballot-close-test' }),
      }) as never,
    );
    expect(unauth.status).toBe(401);

    // Authorized close via CRON_SECRET wipes salt.
    const closed = await DELETE(
      new Request('http://localhost/api/ballot/anonymous-vote', {
        method: 'DELETE',
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer cron-secret-value',
        },
        body: JSON.stringify({ ballotKey: 'ballot-close-test' }),
      }) as never,
    );
    expect(closed.status).toBe(200);
    const closedJson = await closed.json();
    expect(closedJson.saltDestroyed).toBe(true);
    expect(saltsStore.get('ballot-close-test')?.salt_hex).toBeNull();
    expect(saltsStore.get('ballot-close-test')?.destroyed_at).not.toBeNull();

    // Subsequent vote from a fresh IP is rejected with 410 Gone.
    const afterClose = await POST(
      postReq({ ballotKey: 'ballot-close-test', choice: 'against' }, { 'x-forwarded-for': '198.51.100.99' }) as never,
    );
    expect(afterClose.status).toBe(410);

    // Aggregate tallies remain intact.
    const tallyRes = await GET(
      new Request('http://localhost/api/ballot/anonymous-vote?ballotKey=ballot-close-test') as never,
    );
    expect((await tallyRes.json()).counts).toEqual({ for: 1 });
  });

  it('enforces local sliding-window rate limit before DB write', async () => {
    const { POST } = await loadRoute();
    const ip = '198.51.100.200';
    for (let i = 0; i < 10; i++) {
      const res = await POST(postReq({ ballotKey: `rate-${i}`, choice: 'yes' }, { 'x-forwarded-for': ip }) as never);
      expect(res.status).toBe(201);
    }
    const callsBefore = createClient.mock.calls.length;
    const limited = await POST(postReq({ ballotKey: 'rate-11', choice: 'yes' }, { 'x-forwarded-for': ip }) as never);
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBeTruthy();
    expect(createClient.mock.calls.length).toBe(callsBefore);
  });

  it('never leaks raw IP or per-ballot salt in error logs when DB insert fails', async () => {
    const { POST } = await loadRoute();
    const rawIp = '203.0.113.199';
    const ballotKey = 'log-privacy-ballot';
    const saltHex = 'a'.repeat(64);
    saltsStore.set(ballotKey, { ballot_key: ballotKey, salt_hex: saltHex, destroyed_at: null });

    createClient.mockImplementationOnce(() => ({
      from(table: string) {
        if (table === 'anonymous_opinion_salts') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: saltsStore.get(ballotKey), error: null }),
              }),
            }),
          };
        }
        return {
          insert: async () => ({ error: { code: 'XX000', message: 'internal failure' } }),
        };
      },
      rpc: vi.fn(),
    }) as never);

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await POST(postReq({ ballotKey, choice: 'yes' }, { 'x-forwarded-for': rawIp }) as never);
    expect(res.status).toBe(500);
    const serializedLogs = JSON.stringify(errSpy.mock.calls);
    expect(serializedLogs).not.toContain(rawIp);
    expect(serializedLogs).not.toContain(saltHex);
    expect(await res.text()).not.toContain(rawIp);
    errSpy.mockRestore();
  });
});
