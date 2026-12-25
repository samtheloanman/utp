-- Hosted cited debates & 5-band calibrated spectrum polls.
--
-- Privacy & security invariants (aligned with unified_vote_ledger & site_feedback):
--   * Zero raw IP addresses or raw cookie tokens stored anywhere.
--   * Direct table access is revoked from PUBLIC, anon, and authenticated;
--     all reads and writes flow through SECURITY DEFINER RPCs with pinned search_path.
--   * Per-voter deduplication & vote-change replacement uses a keyed HMAC-SHA256
--     commitment derived from private.ledger_settings.vote_hmac_key and
--     coalesce(auth.uid()::text, server_issued_voter_token).

CREATE SCHEMA IF NOT EXISTS private;
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

INSERT INTO private.ledger_settings (id, vote_hmac_key)
VALUES (1, encode(extensions.gen_random_bytes(32), 'hex'))
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION private.civic_voter_commitment(
    p_scope text,
    p_voter_token text
) RETURNS bytea
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_token text := btrim(coalesce(p_voter_token, ''));
    v_actor text;
    v_key text;
BEGIN
    IF v_uid IS NOT NULL THEN
        v_actor := 'uid:' || v_uid::text;
    ELSIF char_length(v_token) >= 8 AND char_length(v_token) <= 128 THEN
        v_actor := 'tok:' || v_token;
    ELSE
        RAISE EXCEPTION 'valid voter token required' USING ERRCODE = '22023';
    END IF;

    SELECT vote_hmac_key INTO v_key FROM private.ledger_settings WHERE id = 1;
    IF v_key IS NULL THEN
        RAISE EXCEPTION 'ledger hmac key missing' USING ERRCODE = '55000';
    END IF;

    RETURN extensions.hmac(
        convert_to(p_scope || ':' || v_actor, 'UTF8'),
        convert_to(v_key, 'UTF8'),
        'sha256'
    );
END;
$$;

REVOKE ALL ON FUNCTION private.civic_voter_commitment(text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.extract_https_domain(p_url text) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path = pg_catalog AS $$
DECLARE
    v_clean text := btrim(coalesce(p_url, ''));
    v_host text;
BEGIN
    IF v_clean NOT LIKE 'https://%' OR char_length(v_clean) > 2048 THEN
        RAISE EXCEPTION 'citation URL must start with https://' USING ERRCODE = '22023';
    END IF;
    v_host := lower(split_part(substr(v_clean, 9), '/', 1));
    v_host := split_part(v_host, ':', 1);
    IF v_host LIKE 'www.%' THEN
        v_host := substr(v_host, 5);
    END IF;
    IF char_length(v_host) < 3 OR position('.' IN v_host) = 0 THEN
        RAISE EXCEPTION 'citation URL must contain a valid https:// hostname' USING ERRCODE = '22023';
    END IF;
    RETURN v_host;
END;
$$;

REVOKE ALL ON FUNCTION private.extract_https_domain(text) FROM PUBLIC, anon, authenticated;

-- 1. Hosted Debates tables ----------------------------------------------------

CREATE TABLE IF NOT EXISTS public.hosted_debates (
    id text PRIMARY KEY CHECK (char_length(id) BETWEEN 3 AND 100),
    title text NOT NULL CHECK (char_length(title) BETWEEN 8 AND 160),
    resolution text NOT NULL CHECK (char_length(resolution) BETWEEN 15 AND 400),
    category text NOT NULL CHECK (category IN ('AI Legislation', 'Bitcoin & PQE', 'Legislative Audit', 'Cost of Living', 'Global Governance')),
    format text NOT NULL CHECK (format IN ('Oxford 3-Round', 'Rapid Policy Clash', 'Citizen Cross-Exam')),
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'scheduled', 'concluded')),
    pre_for integer NOT NULL DEFAULT 0 CHECK (pre_for >= 0),
    pre_against integer NOT NULL DEFAULT 0 CHECK (pre_against >= 0),
    pre_unsure integer NOT NULL DEFAULT 0 CHECK (pre_unsure >= 0),
    post_for integer NOT NULL DEFAULT 0 CHECK (post_for >= 0),
    post_against integer NOT NULL DEFAULT 0 CHECK (post_against >= 0),
    post_unsure integer NOT NULL DEFAULT 0 CHECK (post_unsure >= 0),
    is_seeded boolean NOT NULL DEFAULT false,
    created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS hosted_debates_created_idx ON public.hosted_debates (created_at DESC);
CREATE INDEX IF NOT EXISTS hosted_debates_user_created_idx ON public.hosted_debates (created_by, created_at DESC);

CREATE TABLE IF NOT EXISTS public.hosted_debate_arguments (
    id text PRIMARY KEY CHECK (char_length(id) BETWEEN 3 AND 120),
    debate_id text NOT NULL REFERENCES public.hosted_debates(id) ON DELETE CASCADE,
    side text NOT NULL CHECK (side IN ('for', 'against', 'synthesis')),
    round_label text NOT NULL CHECK (char_length(round_label) BETWEEN 2 AND 80),
    speaker text NOT NULL CHECK (char_length(speaker) BETWEEN 2 AND 80),
    role text NOT NULL CHECK (char_length(role) BETWEEN 2 AND 80),
    claim text NOT NULL CHECK (char_length(claim) BETWEEN 15 AND 1000),
    source_url text NOT NULL CHECK (source_url LIKE 'https://%' AND char_length(source_url) <= 2048),
    source_domain text NOT NULL CHECK (char_length(source_domain) BETWEEN 3 AND 255),
    source_name text NOT NULL CHECK (char_length(source_name) BETWEEN 2 AND 160),
    source_bias text NOT NULL DEFAULT 'unrated' CHECK (char_length(source_bias) BETWEEN 2 AND 40),
    source_factuality text NOT NULL DEFAULT 'unrated' CHECK (char_length(source_factuality) BETWEEN 2 AND 40),
    is_primary_record boolean NOT NULL DEFAULT false,
    sort_order integer NOT NULL DEFAULT 0,
    created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS hosted_debate_args_debate_idx
    ON public.hosted_debate_arguments (debate_id, sort_order ASC, created_at ASC);
CREATE INDEX IF NOT EXISTS hosted_debate_args_user_created_idx
    ON public.hosted_debate_arguments (created_by, created_at DESC);

CREATE TABLE IF NOT EXISTS public.hosted_debate_stances (
    debate_id text NOT NULL REFERENCES public.hosted_debates(id) ON DELETE CASCADE,
    phase text NOT NULL CHECK (phase IN ('pre', 'post')),
    voter_commitment bytea NOT NULL CHECK (octet_length(voter_commitment) = 32),
    choice text NOT NULL CHECK (choice IN ('for', 'against', 'unsure')),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (debate_id, phase, voter_commitment)
);

-- 2. Spectrum Polls tables ----------------------------------------------------

CREATE TABLE IF NOT EXISTS public.spectrum_polls (
    id text PRIMARY KEY CHECK (char_length(id) BETWEEN 3 AND 100),
    topic text NOT NULL CHECK (char_length(topic) BETWEEN 2 AND 120),
    question text NOT NULL CHECK (char_length(question) BETWEEN 10 AND 400),
    context text NOT NULL CHECK (char_length(context) BETWEEN 10 AND 800),
    sort_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.spectrum_poll_options (
    id text PRIMARY KEY CHECK (char_length(id) BETWEEN 3 AND 100),
    poll_id text NOT NULL REFERENCES public.spectrum_polls(id) ON DELETE CASCADE,
    label text NOT NULL CHECK (char_length(label) BETWEEN 3 AND 300),
    sort_order integer NOT NULL DEFAULT 0,
    count_left integer NOT NULL DEFAULT 0 CHECK (count_left >= 0),
    count_center_left integer NOT NULL DEFAULT 0 CHECK (count_center_left >= 0),
    count_center integer NOT NULL DEFAULT 0 CHECK (count_center >= 0),
    count_center_right integer NOT NULL DEFAULT 0 CHECK (count_center_right >= 0),
    count_right integer NOT NULL DEFAULT 0 CHECK (count_right >= 0)
);

CREATE INDEX IF NOT EXISTS spectrum_poll_options_poll_idx
    ON public.spectrum_poll_options (poll_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS public.spectrum_poll_votes (
    poll_id text NOT NULL REFERENCES public.spectrum_polls(id) ON DELETE CASCADE,
    voter_commitment bytea NOT NULL CHECK (octet_length(voter_commitment) = 32),
    option_id text NOT NULL REFERENCES public.spectrum_poll_options(id) ON DELETE CASCADE,
    band text NOT NULL CHECK (band IN ('left', 'center-left', 'center', 'center-right', 'right')),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (poll_id, voter_commitment)
);

CREATE INDEX IF NOT EXISTS spectrum_poll_votes_option_idx
    ON public.spectrum_poll_votes (option_id);

-- Enable RLS and revoke direct table access from API roles.
ALTER TABLE public.hosted_debates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hosted_debate_arguments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hosted_debate_stances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spectrum_polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spectrum_poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spectrum_poll_votes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.hosted_debates FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.hosted_debate_arguments FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.hosted_debate_stances FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.spectrum_polls FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.spectrum_poll_options FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.spectrum_poll_votes FROM PUBLIC, anon, authenticated;

-- 3. Seed flagship debates & spectrum polls ----------------------------------

INSERT INTO public.hosted_debates (
    id, title, resolution, category, format, status,
    pre_for, pre_against, pre_unsure, post_for, post_against, post_unsure,
    is_seeded, created_at
) VALUES
    (
        'ai-legislation-architecture',
        'AI Legislation Architecture: Capability/Use-Case Audits vs. Compute Licensing',
        'Resolved: Statutory AI regulation should pair mandatory third-party audits on consequential high-risk deployments with an explicit safe harbor for open-weight research.',
        'AI Legislation',
        'Oxford 3-Round',
        'open',
        54, 31, 27, 72, 29, 11,
        true,
        '2026-12-20T12:00:00.000Z'
    ),
    (
        'bitcoin-pqe-l2-transition',
        'Bitcoin Quantum & Hash-Power Transition: L2 Hybrid PQE Rollups vs. L1 Soft-Fork First',
        'Resolved: Bitcoin should immediately scale hybrid post-quantum (FIPS 204/205) verification and ZK batch anchoring on Layer 2 while preparing a non-coercive L1 P2QRH commit-reveal vault upgrade.',
        'Bitcoin & PQE',
        'Oxford 3-Round',
        'open',
        49, 28, 33, 68, 26, 16,
        true,
        '2026-12-21T15:00:00.000Z'
    ),
    (
        'single-subject-anti-corruption-act',
        'Ending Omnibus Riders & No-Bid Waivers: Mandatory Single-Subject & Public IG Audit Rule',
        'Resolved: Every appropriations or regulatory bill exceeding $10M must obey a single-subject rule, 72-hour public machine-readable diff window, beneficial-ownership disclosure, and automatic Inspector General audit.',
        'Legislative Audit',
        'Citizen Cross-Exam',
        'open',
        78, 12, 15, 88, 11, 6,
        true,
        '2026-12-22T09:30:00.000Z'
    )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.hosted_debate_arguments (
    id, debate_id, side, round_label, speaker, role, claim, source_url,
    source_domain, source_name, source_bias, source_factuality, is_primary_record, sort_order, created_at
) VALUES
    (
        'arg-ai-1', 'ai-legislation-architecture', 'for', 'Opening · For',
        'Civic AI Governance Fellow', 'Public-Interest Standards Lead',
        'Consequential-decision liability (credit, healthcare, policing, employment) combined with NIST AI RMF / ISO 42001 conformity protects citizens directly where harm occurs without outlawing university and open-source model weights.',
        'https://www.nist.gov/itl/ai-risk-management-framework',
        'nist.gov', 'NIST Public Record', 'center', 'very-high', true, 1, '2026-12-20T12:05:00.000Z'
    ),
    (
        'arg-ai-2', 'ai-legislation-architecture', 'against', 'Opening · Against',
        'Frontier Biosecurity Counsel', 'Catastrophic Risk Analyst',
        'Downstream use-case rules cannot contain irreversible CBRN or autonomous cyber-offense proliferation once raw frontier weights above 10^25 FLOPs are irreversibly published online.',
        'https://eur-lex.europa.eu/eli/reg/2024/1689/oj',
        'eur-lex.europa.eu', 'Official EU Statute Record', 'center', 'very-high', true, 2, '2026-12-20T12:12:00.000Z'
    ),
    (
        'arg-ai-3', 'ai-legislation-architecture', 'synthesis', 'Synthesis · Bridging Amendment',
        'Council of Europe Rule-of-Law Rapporteur', 'Comparative Law Synthesis',
        'Gate irreversible open-weight release only on narrow, accredited CBRN/cyber uplift red-team clearance while keeping general R&D exempt from licensing fees and guaranteeing citizens contestability under CETS No. 225.',
        'https://www.coe.int/en/web/artificial-intelligence/the-framework-convention-on-artificial-intelligence',
        'coe.int', 'Council of Europe Treaty Record', 'center', 'very-high', true, 3, '2026-12-20T12:25:00.000Z'
    ),
    (
        'arg-btc-1', 'bitcoin-pqe-l2-transition', 'for', 'Opening · For',
        'Post-Quantum Protocol Architect', 'Applied Lattice & Hash Cryptography',
        'NIST FIPS 204 (ML-DSA, 2.42 KB) and FIPS 205 (SLH-DSA, 7.85 KB) signatures are 37x–120x larger than Schnorr; verifying them on L2 and settling succinct ZK validity anchors on Bitcoin avoids choking L1 block space while protecting users today.',
        'https://csrc.nist.gov/pubs/fips/204/final',
        'csrc.nist.gov', 'NIST FIPS Statutory Standard', 'center', 'very-high', true, 1, '2026-12-21T15:08:00.000Z'
    ),
    (
        'arg-btc-2', 'bitcoin-pqe-l2-transition', 'against', 'Opening · Against',
        'L1 Consensus Conservatism Researcher', 'Bitcoin Core / UTXO Security',
        'Over 4 million BTC sit in Shor-exposed P2PK, reused P2PKH, and Taproot P2TR outputs on Layer 1; L2 scaling alone cannot rescue dormant L1 UTXOs without an L1 hash-based witness output type.',
        'https://csrc.nist.gov/pubs/fips/205/final',
        'csrc.nist.gov', 'NIST FIPS Statutory Standard', 'center', 'very-high', true, 2, '2026-12-21T15:16:00.000Z'
    ),
    (
        'arg-aud-1', 'single-subject-anti-corruption-act', 'for', 'Opening · For',
        'Former Inspector General Counsel', 'Public Procurement Oversight',
        'GAO and OIG post-enactment reviews repeatedly trace multi-billion-dollar relief and procurement fraud to waived upfront verification, sole-source emergency carve-outs, and omnibus riders passed with under 24 hours of review.',
        'https://www.gao.gov/fraud-and-improper-payments',
        'gao.gov', 'U.S. Government Accountability Office', 'center', 'very-high', true, 1, '2026-12-22T09:35:00.000Z'
    ),
    (
        'arg-aud-2', 'single-subject-anti-corruption-act', 'against', 'Opening · Against',
        'Legislative Procedure Scholar', 'Congressional Bargaining Analyst',
        'Strict single-subject rules in divided legislatures can gridlock must-pass disaster relief or continuing resolutions unless paired with narrow, supermajority-triggered emergency exceptions.',
        'https://www.congress.gov/help/learn-about-the-legislative-process',
        'congress.gov', 'Official Congressional Record', 'center', 'very-high', true, 2, '2026-12-22T09:45:00.000Z'
    )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.spectrum_polls (id, topic, question, context, sort_order) VALUES
    (
        'poll-ai-legislation-model',
        'AI Legislation',
        'What should national & international AI legislation prioritize first?',
        'Compares downstream high-risk deployment liability + open-weight research safe harbors against pre-release compute licensing or hands-off deregulation.',
        1
    ),
    (
        'poll-bitcoin-pqe-priority',
        'Bitcoin & Quantum Resilience',
        'How should the Bitcoin ecosystem execute its Post-Quantum Encryption (PQE) & L2 verification transition?',
        'Evaluates L2 hybrid FIPS 204/205 + ZK batch anchoring paired with opt-in L1 hash-committed vaults versus waiting for an acute CRQC threat.',
        2
    ),
    (
        'poll-legislative-anti-corruption',
        'Legislative Anti-Corruption',
        'Which structural safeguard would do the most to stop legislative fraud and pork-barrel corruption?',
        'Measures cross-partisan common ground on procedural transparency before tax dollars leave the Treasury.',
        3
    ),
    (
        'poll-global-cost-of-living',
        'Global Cost of Living',
        'What is the highest-impact policy lever to lower housing and essential living costs?',
        'Tests where left, independent, and right voters converge on supply permitting reform vs. price caps.',
        4
    )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.spectrum_poll_options (
    id, poll_id, label, sort_order,
    count_left, count_center_left, count_center, count_center_right, count_right
) VALUES
    ('ai-opt-usecase-open', 'poll-ai-legislation-model', 'Audit consequential high-risk deployments + cryptographic provenance + open-weight R&D safe harbor', 1, 68, 82, 94, 79, 64),
    ('ai-opt-compute-license', 'poll-ai-legislation-model', 'Strict pre-deployment government licensing above fixed training-compute thresholds', 2, 52, 41, 24, 16, 11),
    ('ai-opt-existing-law-only', 'poll-ai-legislation-model', 'No new AI statutes; rely strictly on existing tort, antitrust, and fraud courts', 3, 9, 14, 26, 48, 61),
    ('btc-opt-hybrid-l2-vault', 'poll-bitcoin-pqe-priority', 'Deploy Hybrid ECC + NIST FIPS 204/205 on L2 with ZK batch anchors now & prepare opt-in L1 P2QRH vaults', 1, 46, 58, 88, 84, 77),
    ('btc-opt-l1-hard-deadline', 'poll-bitcoin-pqe-priority', 'Enforce a mandatory L1 flag-day freeze on unmigrated Shor-exposed P2PK outputs by 2030', 2, 31, 29, 22, 18, 14),
    ('btc-opt-ossify-wait', 'poll-bitcoin-pqe-priority', 'Keep L1 completely ossified until fault-tolerant quantum hardware exceeds 2,000 logical qubits', 3, 11, 14, 19, 28, 36),
    ('aud-opt-single-subject-ig', 'poll-legislative-anti-corruption', 'Enforce single-subject bills, 72-hour machine-readable public diffs, beneficial-owner disclosure & automatic IG audits', 1, 91, 96, 108, 99, 95),
    ('aud-opt-post-audit-only', 'poll-legislative-anti-corruption', 'Keep omnibus bargaining flexibility and rely on post-enactment Inspector General prosecutions', 2, 18, 24, 15, 16, 12),
    ('col-opt-supply-infra', 'poll-global-cost-of-living', 'By-right multifamily housing & energy permitting speedups paired with anti-monopoly grocery/healthcare transparency', 1, 64, 86, 92, 81, 69),
    ('col-opt-rent-price-caps', 'poll-global-cost-of-living', 'Immediate national rent stabilization caps and essential-goods margin ceilings', 2, 79, 42, 24, 12, 9)
ON CONFLICT (id) DO NOTHING;

-- 3b. Seed flagship key-issue Priority Topic ballots (civic_proposals kind = 'data_poll')
--     Option tallies start at 0 so verify_ballot_chain() and verify_tallies() hold
--     invariantly against vote_events from genesis through every cast_vote() call.

INSERT INTO public.civic_proposals (
    id, kind, proposer_id, title, description, category, status, opens_at, created_at
)
SELECT
    v.id, v.kind, v.proposer_id, v.title, v.description, v.category, v.status, v.opens_at, v.created_at
FROM (
    VALUES
        (
            'a1000000-0000-4000-8000-000000000001'::uuid,
            'data_poll',
            NULL::uuid,
            'How should statutory AI legislation balance consequential-risk accountability, cross-jurisdiction alignment, and open-weight innovation?',
            'Compares downstream high-risk deployment audits, cryptographic provenance, and open-weight research safe harbors (NIST AI RMF / CETS 225 synthesis) against pre-training compute licensing (EU AI Act Art. 51+), state sectoral liability (CO SB 24-205), or existing tort courts.',
            'Technology',
            'active',
            '2026-01-01T00:00:00.000Z'::timestamptz,
            '2026-12-25T12:00:00.000Z'::timestamptz
        ),
        (
            'b2000000-0000-4000-8000-000000000002'::uuid,
            'data_poll',
            NULL::uuid,
            'How should Bitcoin execute its Layer-2 Post-Quantum Encryption (PQE) transition and verify transactions under hash-power constraints?',
            'NIST FIPS 204 (ML-DSA, 2.42 KB) and FIPS 205 (SLH-DSA, 7.85 KB) signatures are 37x–120x larger than Schnorr while post-halving block subsidies decline. Evaluates hybrid L2 PQ verification + ZK batch anchoring vs. L1 hash-based soft-fork vaults and decentralized Stratum V2 templates.',
            'Technology',
            'active',
            '2026-01-01T00:00:00.000Z'::timestamptz,
            '2026-12-25T11:55:00.000Z'::timestamptz
        ),
        (
            'c3000000-0000-4000-8000-000000000003'::uuid,
            'data_poll',
            NULL::uuid,
            'Require single-subject bills, 72-hour public diffs, and automatic Inspector General audits to stop legislative fraud and omnibus riders?',
            'Inspector General and GAO post-enactment audits trace billions in procurement and relief fraud to waived competitive bidding, midnight omnibus riders, and opaque shell-company contractors. Tests binding ex-ante legislative integrity rules before public funds are disbursed.',
            'Governance',
            'active',
            '2026-01-01T00:00:00.000Z'::timestamptz,
            '2026-12-25T11:50:00.000Z'::timestamptz
        ),
        (
            'd4000000-0000-4000-8000-000000000004'::uuid,
            'data_poll',
            NULL::uuid,
            'Which People-First legislative package would most effectively lower housing, energy, and essential living costs?',
            'Evaluates structural permitting and anti-monopoly transparency reforms against national price stabilization caps, public-private workforce builders, and broad supply-chain tax relief.',
            'Economy',
            'active',
            '2026-01-01T00:00:00.000Z'::timestamptz,
            '2026-12-25T11:45:00.000Z'::timestamptz
        )
) AS v(id, kind, proposer_id, title, description, category, status, opens_at, created_at)
WHERE NOT EXISTS (
    SELECT 1
      FROM public.civic_proposals p
     WHERE p.kind = 'data_poll'
       AND (p.id = v.id OR lower(btrim(p.title)) = lower(btrim(v.title)))
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (
    id, proposal_id, option_key, option_text, vote_count, sort_order, created_at
)
SELECT
    o.id, o.proposal_id, o.option_key, o.option_text, o.vote_count, o.sort_order, o.created_at
FROM (
    VALUES
        (
            'a1000000-0000-4000-8000-000000000101'::uuid,
            'a1000000-0000-4000-8000-000000000001'::uuid,
            'usecase_audits',
            'Mandatory third-party audits on consequential high-risk deployments, C2PA provenance, and explicit open-weight R&D safe harbor',
            0, 0, '2026-12-25T12:00:00.000Z'::timestamptz
        ),
        (
            'a1000000-0000-4000-8000-000000000102'::uuid,
            'a1000000-0000-4000-8000-000000000001'::uuid,
            'compute_licensing',
            'Ex-ante government compute licensing and pre-release safety sign-off above frontier FLOP thresholds',
            0, 1, '2026-12-25T12:00:00.000Z'::timestamptz
        ),
        (
            'a1000000-0000-4000-8000-000000000103'::uuid,
            'a1000000-0000-4000-8000-000000000001'::uuid,
            'rights_treaty',
            'Binding international human-rights treaty (Council of Europe CETS 225 model) with domestic sectoral enforcement',
            0, 2, '2026-12-25T12:00:00.000Z'::timestamptz
        ),
        (
            'a1000000-0000-4000-8000-000000000104'::uuid,
            'a1000000-0000-4000-8000-000000000001'::uuid,
            'existing_tort_law',
            'No new AI-specific statutes; enforce existing fraud, civil-rights, product-liability, and antitrust law',
            0, 3, '2026-12-25T12:00:00.000Z'::timestamptz
        ),
        (
            'b2000000-0000-4000-8000-000000000201'::uuid,
            'b2000000-0000-4000-8000-000000000002'::uuid,
            'hybrid_zk_anchor',
            'Scale Hybrid secp256k1 + FIPS 204 (ML-DSA) on Bitcoin L2 with succinct ZK batch anchors now while preparing opt-in L1 P2QRH vaults',
            0, 0, '2026-12-25T11:55:00.000Z'::timestamptz
        ),
        (
            'b2000000-0000-4000-8000-000000000202'::uuid,
            'b2000000-0000-4000-8000-000000000002'::uuid,
            'stark_stratum',
            'Deploy transparent hash-based ZK-STARK validity rollups paired with Stratum V2 miner-built templates for low-subsidy resilience',
            0, 1, '2026-12-25T11:55:00.000Z'::timestamptz
        ),
        (
            'b2000000-0000-4000-8000-000000000203'::uuid,
            'b2000000-0000-4000-8000-000000000002'::uuid,
            'hash_vault_fork',
            'Prioritize a conservative Bitcoin L1 SLH-DSA (FIPS 205) commit-reveal soft-fork before expanding Layer-2 settlement',
            0, 2, '2026-12-25T11:55:00.000Z'::timestamptz
        ),
        (
            'b2000000-0000-4000-8000-000000000204'::uuid,
            'b2000000-0000-4000-8000-000000000002'::uuid,
            'ossify_consensus',
            'Keep L1 and merge-mined L2 consensus unchanged until fault-tolerant quantum computers exceed 2,000 logical qubits',
            0, 3, '2026-12-25T11:55:00.000Z'::timestamptz
        ),
        (
            'c3000000-0000-4000-8000-000000000301'::uuid,
            'c3000000-0000-4000-8000-000000000003'::uuid,
            'single_subject_ig',
            'Mandate single-subject bills, 72-hour machine-readable diffs, beneficial-owner disclosure, and automatic IG audits above $10M',
            0, 0, '2026-12-25T11:50:00.000Z'::timestamptz
        ),
        (
            'c3000000-0000-4000-8000-000000000302'::uuid,
            'c3000000-0000-4000-8000-000000000003'::uuid,
            'cap_nobid_waivers',
            'Cap emergency sole-source waivers at 30 days with statutory clawbacks and real-time public contract ledgers',
            0, 1, '2026-12-25T11:50:00.000Z'::timestamptz
        ),
        (
            'c3000000-0000-4000-8000-000000000303'::uuid,
            'c3000000-0000-4000-8000-000000000003'::uuid,
            'supermajority_rule',
            'Allow omnibus packages only under a 2/3 supermajority emergency vote with mandatory CBO/fiscal scoring and 5-year sunset',
            0, 2, '2026-12-25T11:50:00.000Z'::timestamptz
        ),
        (
            'c3000000-0000-4000-8000-000000000304'::uuid,
            'c3000000-0000-4000-8000-000000000003'::uuid,
            'post_audit_only',
            'Preserve legislative omnibus bargaining flexibility and rely on post-enactment Inspector General and DOJ prosecutions',
            0, 3, '2026-12-25T11:50:00.000Z'::timestamptz
        ),
        (
            'd4000000-0000-4000-8000-000000000401'::uuid,
            'd4000000-0000-4000-8000-000000000004'::uuid,
            'supply_permitting',
            'By-right housing & clean-energy permitting reform paired with anti-monopoly grocery and healthcare price transparency',
            0, 0, '2026-12-25T11:45:00.000Z'::timestamptz
        ),
        (
            'd4000000-0000-4000-8000-000000000402'::uuid,
            'd4000000-0000-4000-8000-000000000004'::uuid,
            'rent_vouchers',
            'National rent stabilization caps (CPI + 3%) paired with targeted low-income utility and housing vouchers',
            0, 1, '2026-12-25T11:45:00.000Z'::timestamptz
        ),
        (
            'd4000000-0000-4000-8000-000000000403'::uuid,
            'd4000000-0000-4000-8000-000000000004'::uuid,
            'public_builders',
            'Public-private revolving loan funds for non-profit workforce housing and municipal grid upgrades',
            0, 2, '2026-12-25T11:45:00.000Z'::timestamptz
        ),
        (
            'd4000000-0000-4000-8000-000000000404'::uuid,
            'd4000000-0000-4000-8000-000000000004'::uuid,
            'tax_tariff_relief',
            'Eliminate zoning/tariff barriers and payroll taxes on essential supply chains without price controls',
            0, 3, '2026-12-25T11:45:00.000Z'::timestamptz
        )
) AS o(id, proposal_id, option_key, option_text, vote_count, sort_order, created_at)
WHERE EXISTS (
    SELECT 1 FROM public.civic_proposals p WHERE p.id = o.proposal_id
)
ON CONFLICT DO NOTHING;

-- 4. Hosted Debates RPCs ------------------------------------------------------

CREATE OR REPLACE FUNCTION private.serialize_hosted_debate(p_debate_id text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT jsonb_build_object(
        'id', d.id,
        'title', d.title,
        'resolution', d.resolution,
        'category', d.category,
        'format', d.format,
        'status', d.status,
        'preTally', jsonb_build_object('for', d.pre_for, 'against', d.pre_against, 'unsure', d.pre_unsure),
        'postTally', jsonb_build_object('for', d.post_for, 'against', d.post_against, 'unsure', d.post_unsure),
        'createdAt', d.created_at,
        'isSeeded', d.is_seeded,
        'arguments', coalesce((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', a.id,
                    'side', a.side,
                    'roundLabel', a.round_label,
                    'speaker', a.speaker,
                    'role', a.role,
                    'claim', a.claim,
                    'sourceUrl', a.source_url,
                    'createdAt', a.created_at,
                    'citation', jsonb_build_object(
                        'domain', a.source_domain,
                        'sourceName', a.source_name,
                        'bias', a.source_bias,
                        'factuality', a.source_factuality,
                        'isPrimaryRecord', a.is_primary_record
                    )
                ) ORDER BY a.sort_order ASC, a.created_at ASC
            )
            FROM public.hosted_debate_arguments a
            WHERE a.debate_id = d.id
        ), '[]'::jsonb)
    )
    FROM public.hosted_debates d
    WHERE d.id = p_debate_id;
$$;

REVOKE ALL ON FUNCTION private.serialize_hosted_debate(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_hosted_debates() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT coalesce(jsonb_agg(private.serialize_hosted_debate(q.id)), '[]'::jsonb)
      FROM (
          SELECT d.id
            FROM public.hosted_debates d
           ORDER BY d.is_seeded ASC, d.created_at DESC
           LIMIT 60
      ) q;
$$;

CREATE OR REPLACE FUNCTION public.create_hosted_debate(
    p_title text,
    p_resolution text,
    p_category text,
    p_format text,
    p_opening_for text,
    p_opening_for_url text,
    p_opening_against text,
    p_opening_against_url text,
    p_for_source_name text DEFAULT NULL,
    p_for_bias text DEFAULT 'unrated',
    p_for_factuality text DEFAULT 'unrated',
    p_for_is_primary boolean DEFAULT false,
    p_against_source_name text DEFAULT NULL,
    p_against_bias text DEFAULT 'unrated',
    p_against_factuality text DEFAULT 'unrated',
    p_against_is_primary boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_title text := btrim(coalesce(p_title, ''));
    v_res text := btrim(coalesce(p_resolution, ''));
    v_for text := btrim(coalesce(p_opening_for, ''));
    v_against text := btrim(coalesce(p_opening_against, ''));
    v_for_url text := btrim(coalesce(p_opening_for_url, ''));
    v_against_url text := btrim(coalesce(p_opening_against_url, ''));
    v_for_domain text;
    v_against_domain text;
    v_slug text;
    v_id text;
BEGIN
    IF char_length(v_title) < 8 OR char_length(v_title) > 160 THEN
        RAISE EXCEPTION 'Debate title must be between 8 and 160 characters' USING ERRCODE = '22023';
    END IF;
    IF char_length(v_res) < 15 OR char_length(v_res) > 400 THEN
        RAISE EXCEPTION 'Resolution statement must be between 15 and 400 characters' USING ERRCODE = '22023';
    END IF;
    IF p_category IS NULL OR p_category NOT IN ('AI Legislation', 'Bitcoin & PQE', 'Legislative Audit', 'Cost of Living', 'Global Governance') THEN
        RAISE EXCEPTION 'Invalid debate category' USING ERRCODE = '22023';
    END IF;
    IF p_format IS NULL OR p_format NOT IN ('Oxford 3-Round', 'Rapid Policy Clash', 'Citizen Cross-Exam') THEN
        RAISE EXCEPTION 'Invalid debate format' USING ERRCODE = '22023';
    END IF;
    IF char_length(v_for) < 15 OR char_length(v_for) > 1000 OR char_length(v_against) < 15 OR char_length(v_against) > 1000 THEN
        RAISE EXCEPTION 'Both Opening For and Opening Against claims require 15-1000 characters' USING ERRCODE = '22023';
    END IF;

    v_for_domain := private.extract_https_domain(v_for_url);
    v_against_domain := private.extract_https_domain(v_against_url);

    IF v_uid IS NOT NULL THEN
        PERFORM pg_advisory_xact_lock(hashtextextended('utp-debate-host:' || v_uid::text, 0));
        IF (SELECT count(*) FROM public.hosted_debates d
             WHERE d.created_by = v_uid AND d.created_at > now() - interval '1 hour') >= 5 THEN
            RAISE EXCEPTION 'hourly hosted debate limit reached' USING ERRCODE = '54000';
        END IF;
    ELSE
        PERFORM pg_advisory_xact_lock(hashtextextended('utp-debate-host:anon', 0));
        IF (SELECT count(*) FROM public.hosted_debates d
             WHERE d.created_by IS NULL AND NOT d.is_seeded AND d.created_at > now() - interval '1 hour') >= 20 THEN
            RAISE EXCEPTION 'hourly hosted debate limit reached' USING ERRCODE = '54000';
        END IF;
    END IF;

    v_slug := regexp_replace(lower(v_title), '[^a-z0-9]+', '-', 'g');
    v_slug := trim(BOTH '-' FROM left(v_slug, 42));
    IF v_slug = '' THEN v_slug := 'debate'; END IF;
    v_id := v_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

    INSERT INTO public.hosted_debates (id, title, resolution, category, format, status, is_seeded, created_by)
    VALUES (v_id, v_title, v_res, p_category, p_format, 'open', false, v_uid);

    INSERT INTO public.hosted_debate_arguments (
        id, debate_id, side, round_label, speaker, role, claim, source_url,
        source_domain, source_name, source_bias, source_factuality, is_primary_record, sort_order, created_by
    ) VALUES
        (
            v_id || '-arg-1', v_id, 'for', 'Opening · For',
            'Debate Host (Affirmative)', 'Opening Thesis', v_for, v_for_url,
            v_for_domain, coalesce(nullif(btrim(p_for_source_name), ''), v_for_domain),
            coalesce(nullif(btrim(p_for_bias), ''), 'unrated'),
            coalesce(nullif(btrim(p_for_factuality), ''), 'unrated'),
            coalesce(p_for_is_primary, false), 1, v_uid
        ),
        (
            v_id || '-arg-2', v_id, 'against', 'Opening · Against',
            'Debate Host (Opposition)', 'Counter-Thesis', v_against, v_against_url,
            v_against_domain, coalesce(nullif(btrim(p_against_source_name), ''), v_against_domain),
            coalesce(nullif(btrim(p_against_bias), ''), 'unrated'),
            coalesce(nullif(btrim(p_against_factuality), ''), 'unrated'),
            coalesce(p_against_is_primary, false), 2, v_uid
        );

    RETURN private.serialize_hosted_debate(v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.add_hosted_debate_argument(
    p_debate_id text,
    p_side text,
    p_speaker text,
    p_claim text,
    p_source_url text,
    p_source_name text DEFAULT NULL,
    p_source_bias text DEFAULT 'unrated',
    p_source_factuality text DEFAULT 'unrated',
    p_is_primary_record boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_debate_id text := btrim(coalesce(p_debate_id, ''));
    v_speaker text := btrim(coalesce(p_speaker, ''));
    v_claim text := btrim(coalesce(p_claim, ''));
    v_url text := btrim(coalesce(p_source_url, ''));
    v_domain text;
    v_count integer;
    v_round text;
    v_arg_id text;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.hosted_debates WHERE id = v_debate_id) THEN
        RAISE EXCEPTION 'Hosted debate not found' USING ERRCODE = 'P0002';
    END IF;
    IF p_side IS NULL OR p_side NOT IN ('for', 'against', 'synthesis') THEN
        RAISE EXCEPTION 'Side must be for, against, or synthesis' USING ERRCODE = '22023';
    END IF;
    IF char_length(v_claim) < 15 OR char_length(v_claim) > 1000 THEN
        RAISE EXCEPTION 'Cited argument claim must be between 15 and 1000 characters' USING ERRCODE = '22023';
    END IF;
    IF char_length(v_speaker) < 2 OR char_length(v_speaker) > 80 THEN
        v_speaker := 'Civic Participant';
    END IF;

    v_domain := private.extract_https_domain(v_url);

    PERFORM pg_advisory_xact_lock(hashtextextended('utp-debate-arg:' || v_debate_id, 0));
    SELECT count(*) INTO v_count FROM public.hosted_debate_arguments WHERE debate_id = v_debate_id;
    IF v_count >= 50 THEN
        RAISE EXCEPTION 'Debate argument limit reached' USING ERRCODE = '54000';
    END IF;

    v_round := CASE p_side
        WHEN 'for' THEN 'Rebuttal · For'
        WHEN 'against' THEN 'Rebuttal · Against'
        ELSE 'Synthesis'
    END;
    v_arg_id := left(v_debate_id, 80) || '-arg-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

    INSERT INTO public.hosted_debate_arguments (
        id, debate_id, side, round_label, speaker, role, claim, source_url,
        source_domain, source_name, source_bias, source_factuality, is_primary_record, sort_order, created_by
    ) VALUES (
        v_arg_id, v_debate_id, p_side, v_round, v_speaker, 'Cited Contribution', v_claim, v_url,
        v_domain, coalesce(nullif(btrim(p_source_name), ''), v_domain),
        coalesce(nullif(btrim(p_source_bias), ''), 'unrated'),
        coalesce(nullif(btrim(p_source_factuality), ''), 'unrated'),
        coalesce(p_is_primary_record, false), v_count + 1, v_uid
    );

    RETURN private.serialize_hosted_debate(v_debate_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.record_hosted_debate_stance(
    p_debate_id text,
    p_phase text,
    p_choice text,
    p_voter_token text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_debate_id text := btrim(coalesce(p_debate_id, ''));
    v_commitment bytea;
    v_prev_choice text;
BEGIN
    IF p_phase IS NULL OR p_phase NOT IN ('pre', 'post') THEN
        RAISE EXCEPTION 'phase must be pre or post' USING ERRCODE = '22023';
    END IF;
    IF p_choice IS NULL OR p_choice NOT IN ('for', 'against', 'unsure') THEN
        RAISE EXCEPTION 'choice must be for, against, or unsure' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.hosted_debates WHERE id = v_debate_id) THEN
        RAISE EXCEPTION 'Hosted debate not found' USING ERRCODE = 'P0002';
    END IF;

    v_commitment := private.civic_voter_commitment('debate-stance:' || v_debate_id || ':' || p_phase, p_voter_token);

    PERFORM pg_advisory_xact_lock(hashtextextended('utp-stance:' || v_debate_id || ':' || encode(v_commitment, 'hex'), 0));

    SELECT choice INTO v_prev_choice
      FROM public.hosted_debate_stances
     WHERE debate_id = v_debate_id AND phase = p_phase AND voter_commitment = v_commitment;

    IF v_prev_choice IS DISTINCT FROM p_choice THEN
        IF p_phase = 'pre' THEN
            UPDATE public.hosted_debates
               SET pre_for = GREATEST(0, pre_for - CASE WHEN v_prev_choice = 'for' THEN 1 ELSE 0 END) + CASE WHEN p_choice = 'for' THEN 1 ELSE 0 END,
                   pre_against = GREATEST(0, pre_against - CASE WHEN v_prev_choice = 'against' THEN 1 ELSE 0 END) + CASE WHEN p_choice = 'against' THEN 1 ELSE 0 END,
                   pre_unsure = GREATEST(0, pre_unsure - CASE WHEN v_prev_choice = 'unsure' THEN 1 ELSE 0 END) + CASE WHEN p_choice = 'unsure' THEN 1 ELSE 0 END
             WHERE id = v_debate_id;
        ELSE
            UPDATE public.hosted_debates
               SET post_for = GREATEST(0, post_for - CASE WHEN v_prev_choice = 'for' THEN 1 ELSE 0 END) + CASE WHEN p_choice = 'for' THEN 1 ELSE 0 END,
                   post_against = GREATEST(0, post_against - CASE WHEN v_prev_choice = 'against' THEN 1 ELSE 0 END) + CASE WHEN p_choice = 'against' THEN 1 ELSE 0 END,
                   post_unsure = GREATEST(0, post_unsure - CASE WHEN v_prev_choice = 'unsure' THEN 1 ELSE 0 END) + CASE WHEN p_choice = 'unsure' THEN 1 ELSE 0 END
             WHERE id = v_debate_id;
        END IF;

        INSERT INTO public.hosted_debate_stances (debate_id, phase, voter_commitment, choice, updated_at)
        VALUES (v_debate_id, p_phase, v_commitment, p_choice, now())
        ON CONFLICT (debate_id, phase, voter_commitment)
        DO UPDATE SET choice = EXCLUDED.choice, updated_at = now();
    END IF;

    RETURN private.serialize_hosted_debate(v_debate_id);
END;
$$;

-- 5. Spectrum Polls RPCs ------------------------------------------------------

CREATE OR REPLACE FUNCTION private.serialize_spectrum_poll(p_poll_id text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT jsonb_build_object(
        'id', p.id,
        'topic', p.topic,
        'question', p.question,
        'context', p.context,
        'options', coalesce((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', o.id,
                    'label', o.label,
                    'byBand', jsonb_build_object(
                        'left', o.count_left,
                        'center-left', o.count_center_left,
                        'center', o.count_center,
                        'center-right', o.count_center_right,
                        'right', o.count_right
                    )
                ) ORDER BY o.sort_order ASC
            )
            FROM public.spectrum_poll_options o
            WHERE o.poll_id = p.id
        ), '[]'::jsonb)
    )
    FROM public.spectrum_polls p
    WHERE p.id = p_poll_id;
$$;

REVOKE ALL ON FUNCTION private.serialize_spectrum_poll(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_spectrum_polls() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT coalesce(jsonb_agg(private.serialize_spectrum_poll(p.id) ORDER BY p.sort_order ASC), '[]'::jsonb)
      FROM public.spectrum_polls p;
$$;

CREATE OR REPLACE FUNCTION public.cast_spectrum_poll_vote(
    p_poll_id text,
    p_option_id text,
    p_band text,
    p_voter_token text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_poll_id text := btrim(coalesce(p_poll_id, ''));
    v_option_id text := btrim(coalesce(p_option_id, ''));
    v_commitment bytea;
    v_prev_option_id text;
    v_prev_band text;
BEGIN
    IF p_band IS NULL OR p_band NOT IN ('left', 'center-left', 'center', 'center-right', 'right') THEN
        RAISE EXCEPTION 'Invalid spectrum band' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.spectrum_poll_options WHERE id = v_option_id AND poll_id = v_poll_id
    ) THEN
        RAISE EXCEPTION 'Unknown spectrum poll or option' USING ERRCODE = 'P0002';
    END IF;

    v_commitment := private.civic_voter_commitment('spectrum-poll:' || v_poll_id, p_voter_token);

    PERFORM pg_advisory_xact_lock(hashtextextended('utp-spectrum:' || v_poll_id || ':' || encode(v_commitment, 'hex'), 0));

    SELECT option_id, band INTO v_prev_option_id, v_prev_band
      FROM public.spectrum_poll_votes
     WHERE poll_id = v_poll_id AND voter_commitment = v_commitment;

    IF v_prev_option_id IS DISTINCT FROM v_option_id OR v_prev_band IS DISTINCT FROM p_band THEN
        IF v_prev_option_id IS NOT NULL THEN
            UPDATE public.spectrum_poll_options
               SET count_left = GREATEST(0, count_left - CASE WHEN v_prev_band = 'left' THEN 1 ELSE 0 END),
                   count_center_left = GREATEST(0, count_center_left - CASE WHEN v_prev_band = 'center-left' THEN 1 ELSE 0 END),
                   count_center = GREATEST(0, count_center - CASE WHEN v_prev_band = 'center' THEN 1 ELSE 0 END),
                   count_center_right = GREATEST(0, count_center_right - CASE WHEN v_prev_band = 'center-right' THEN 1 ELSE 0 END),
                   count_right = GREATEST(0, count_right - CASE WHEN v_prev_band = 'right' THEN 1 ELSE 0 END)
             WHERE id = v_prev_option_id AND poll_id = v_poll_id;
        END IF;

        UPDATE public.spectrum_poll_options
           SET count_left = count_left + CASE WHEN p_band = 'left' THEN 1 ELSE 0 END,
               count_center_left = count_center_left + CASE WHEN p_band = 'center-left' THEN 1 ELSE 0 END,
               count_center = count_center + CASE WHEN p_band = 'center' THEN 1 ELSE 0 END,
               count_center_right = count_center_right + CASE WHEN p_band = 'center-right' THEN 1 ELSE 0 END,
               count_right = count_right + CASE WHEN p_band = 'right' THEN 1 ELSE 0 END
         WHERE id = v_option_id AND poll_id = v_poll_id;

        INSERT INTO public.spectrum_poll_votes (poll_id, voter_commitment, option_id, band, updated_at)
        VALUES (v_poll_id, v_commitment, v_option_id, p_band, now())
        ON CONFLICT (poll_id, voter_commitment)
        DO UPDATE SET option_id = EXCLUDED.option_id, band = EXCLUDED.band, updated_at = now();
    END IF;

    RETURN private.serialize_spectrum_poll(v_poll_id);
END;
$$;

-- Grants for public & authenticated RPC access
REVOKE ALL ON FUNCTION public.list_hosted_debates() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_hosted_debate(text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.add_hosted_debate_argument(text, text, text, text, text, text, text, text, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_hosted_debate_stance(text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_spectrum_polls() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cast_spectrum_poll_vote(text, text, text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.list_hosted_debates() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_hosted_debate(text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_hosted_debate_argument(text, text, text, text, text, text, text, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_hosted_debate_stance(text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_spectrum_polls() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cast_spectrum_poll_vote(text, text, text, text) TO anon, authenticated;
