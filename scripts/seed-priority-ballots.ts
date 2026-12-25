#!/usr/bin/env node
/**
 * Seed 14 Priority Topic data_poll ballots with custom options.
 * Run with: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/seed-priority-ballots.ts
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const BALLOTS = [
  // Flagship Key Issues: AI Legislation Architecture, Bitcoin L2 & PQE, Legislative Anti-Corruption (3)
  {
    title: 'How should statutory AI legislation balance consequential-risk accountability, cross-jurisdiction alignment, and open-weight innovation?',
    description: 'Compares downstream high-risk deployment audits, cryptographic provenance, and open-weight research safe harbors (NIST AI RMF / CETS 225 synthesis) against pre-training compute licensing (EU AI Act Art. 51+), state sectoral liability (CO SB 24-205), or existing tort courts.',
    category: 'Technology',
    options: [
      { option_key: 'usecase_audits', option_text: 'Mandatory third-party audits on consequential high-risk deployments, C2PA provenance, and explicit open-weight R&D safe harbor', sort_order: 0 },
      { option_key: 'compute_licensing', option_text: 'Ex-ante government compute licensing and pre-release safety sign-off above frontier FLOP thresholds', sort_order: 1 },
      { option_key: 'rights_treaty', option_text: 'Binding international human-rights treaty (Council of Europe CETS 225 model) with domestic sectoral enforcement', sort_order: 2 },
      { option_key: 'existing_tort_law', option_text: 'No new AI-specific statutes; enforce existing fraud, civil-rights, product-liability, and antitrust law', sort_order: 3 },
    ],
  },
  {
    title: 'How should Bitcoin execute its Layer-2 Post-Quantum Encryption (PQE) transition and verify transactions under hash-power constraints?',
    description: 'NIST FIPS 204 (ML-DSA, 2.42 KB) and FIPS 205 (SLH-DSA, 7.85 KB) signatures are 37x–120x larger than Schnorr while post-halving block subsidies decline. Evaluates hybrid L2 PQ verification + ZK batch anchoring vs. L1 hash-based soft-fork vaults and decentralized Stratum V2 templates.',
    category: 'Technology',
    options: [
      { option_key: 'hybrid_zk_anchor', option_text: 'Scale Hybrid secp256k1 + FIPS 204 (ML-DSA) on Bitcoin L2 with succinct ZK batch anchors now while preparing opt-in L1 P2QRH vaults', sort_order: 0 },
      { option_key: 'stark_stratum', option_text: 'Deploy transparent hash-based ZK-STARK validity rollups paired with Stratum V2 miner-built templates for low-subsidy resilience', sort_order: 1 },
      { option_key: 'hash_vault_fork', option_text: 'Prioritize a conservative Bitcoin L1 SLH-DSA (FIPS 205) commit-reveal soft-fork before expanding Layer-2 settlement', sort_order: 2 },
      { option_key: 'ossify_consensus', option_text: 'Keep L1 and merge-mined L2 consensus unchanged until fault-tolerant quantum computers exceed 2,000 logical qubits', sort_order: 3 },
    ],
  },
  {
    title: 'Require single-subject bills, 72-hour public diffs, and automatic Inspector General audits to stop legislative fraud and omnibus riders?',
    description: 'Inspector General and GAO post-enactment audits trace billions in procurement and relief fraud to waived competitive bidding, midnight omnibus riders, and opaque shell-company contractors. Tests binding ex-ante legislative integrity rules before public funds are disbursed.',
    category: 'Governance',
    options: [
      { option_key: 'single_subject_ig', option_text: 'Mandate single-subject bills, 72-hour machine-readable diffs, beneficial-owner disclosure, and automatic IG audits above $10M', sort_order: 0 },
      { option_key: 'cap_nobid_waivers', option_text: 'Cap emergency sole-source waivers at 30 days with statutory clawbacks and real-time public contract ledgers', sort_order: 1 },
      { option_key: 'supermajority_rule', option_text: 'Allow omnibus packages only under a 2/3 supermajority emergency vote with mandatory CBO/fiscal scoring and 5-year sunset', sort_order: 2 },
      { option_key: 'post_audit_only', option_text: 'Preserve legislative omnibus bargaining flexibility and rely on post-enactment Inspector General and DOJ prosecutions', sort_order: 3 },
    ],
  },

  // AI (2)
  {
    title: 'Create an international AI safety body with binding authority over frontier models?',
    description: 'Proposals range from an "IAEA for AI" with inspection powers to a voluntary coordination forum. The debate centers on binding authority versus national sovereignty over technology policy.',
    category: 'Technology',
    options: [
      { option_key: 'iaea_model', option_text: 'IAEA-style body with inspection powers over compute clusters and model weights', sort_order: 0 },
      { option_key: 'voluntary_forum', option_text: 'Voluntary coordination forum with shared evaluations but no enforcement', sort_order: 1 },
      { option_key: 'national_sovereignty', option_text: 'No international body; each nation regulates AI within its borders', sort_order: 2 },
      { option_key: 'industry_self_reg', option_text: 'Industry-led self-regulation with third-party audits', sort_order: 3 },
    ],
  },
  {
    title: 'Require licensing for training frontier AI models above 10^26 FLOP?',
    description: 'Compute thresholds are proposed as a proxy for capability. A licensing regime would gate training runs above a compute budget, with safety evaluations as a prerequisite.',
    category: 'Technology',
    options: [
      { option_key: 'mandatory_license', option_text: 'Mandatory license with pre-training safety evaluation and compute reporting', sort_order: 0 },
      { option_key: 'notification_only', option_text: 'Notification regime: register large runs but no pre-approval required', sort_order: 1 },
      { option_key: 'no_regulation', option_text: 'No compute-based regulation; rely on post-deployment liability', sort_order: 2 },
      { option_key: 'international_treaty', option_text: 'International treaty setting compute thresholds and verification', sort_order: 3 },
    ],
  },

  // Cost of Living (2)
  {
    title: 'Adopt national rent stabilization limiting annual increases to CPI + 3%?',
    description: 'Rent stabilization caps annual rent increases. Proponents say it prevents displacement; opponents argue it reduces supply and maintenance investment.',
    category: 'Economy',
    options: [
      { option_key: 'cpi_plus_3', option_text: 'Cap at CPI + 3% with vacancy decontrol', sort_order: 0 },
      { option_key: 'cpi_plus_5', option_text: 'Cap at CPI + 5% without vacancy decontrol', sort_order: 1 },
      { option_key: 'means_tested', option_text: 'Means-tested stabilization only for low-income tenants', sort_order: 2 },
      { option_key: 'no_cap', option_text: 'No rent caps; address supply via zoning reform and construction subsidies', sort_order: 3 },
    ],
  },
  {
    title: 'Implement federal grocery price gouging ban during declared emergencies?',
    description: 'Price gouging laws prohibit excessive price increases during emergencies. A federal ban would standardize enforcement across states for essential goods.',
    category: 'Economy',
    options: [
      { option_key: 'federal_ban', option_text: 'Federal ban with 10% threshold above pre-emergency price', sort_order: 0 },
      { option_key: 'state_opt_in', option_text: 'Federal framework with state opt-in and local enforcement', sort_order: 1 },
      { option_key: 'transparency_only', option_text: 'Mandatory price transparency reporting, no price caps', sort_order: 2 },
      { option_key: 'market_based', option_text: 'No price controls; address via supply chain resilience and competition policy', sort_order: 3 },
    ],
  },

  // Corruption (2)
  {
    title: 'Extend lobbyist cooling-off period to 4 years for senior officials?',
    description: 'Current law imposes 1-2 year cooling-off periods. A 4-year ban would cover the full presidential term cycle and reduce revolving-door influence.',
    category: 'Governance',
    options: [
      { option_key: 'four_year', option_text: '4-year cooling-off for all Senate-confirmed and Senior Executive Service positions', sort_order: 0 },
      { option_key: 'two_year', option_text: 'Keep current 2-year ban but expand covered positions', sort_order: 1 },
      { option_key: 'lifetime_ban', option_text: 'Lifetime lobbying ban for Cabinet members and Congress', sort_order: 2 },
      { option_key: 'transparency_focus', option_text: 'No cooling-off; instead require real-time disclosure of all lobbying contacts', sort_order: 3 },
    ],
  },
  {
    title: 'Require annual asset disclosure for all federal judges and spouses?',
    description: 'Federal judges currently file less detailed financial reports than executive branch officials. Full asset disclosure would increase accountability for the judiciary.',
    category: 'Governance',
    options: [
      { option_key: 'full_disclosure', option_text: 'Full annual asset disclosure for judges, spouses, and dependent children', sort_order: 0 },
      { option_key: 'executive_parity', option_text: 'Same disclosure standard as Cabinet officials (OGE Form 278e)', sort_order: 1 },
      { option_key: 'blind_trusts', option_text: 'Mandate blind trusts for judicial investments, no public disclosure', sort_order: 2 },
      { option_key: 'status_quo', option_text: 'Keep current Judicial Conference reporting requirements', sort_order: 3 },
    ],
  },

  // Wars & Peace (3)
  {
    title: 'Support immediate ceasefire in Gaza with hostage release and humanitarian access?',
    description: 'The Israel-Hamas war has caused massive civilian casualties. A ceasefire proposal would halt fighting, secure hostage release, and allow unrestricted humanitarian aid.',
    category: 'Wars & Peace',
    options: [
      { option_key: 'immediate_ceasefire', option_text: 'Immediate permanent ceasefire, all hostages released, full humanitarian access', sort_order: 0 },
      { option_key: 'phased_ceasefire', option_text: 'Phased ceasefire: humanitarian pauses leading to permanent truce', sort_order: 1 },
      { option_key: 'conditional_ceasefire', option_text: 'Ceasefire conditional on Hamas disarmament and governance transition', sort_order: 2 },
      { option_key: 'no_ceasefire', option_text: 'No ceasefire until Hamas is militarily defeated', sort_order: 3 },
    ],
  },
  {
    title: 'Commit to long-term security guarantees for Ukraine including NATO pathway?',
    description: 'Ukraine seeks binding security guarantees. Options range from bilateral agreements to a clear NATO membership pathway with Article 5 coverage.',
    category: 'Wars & Peace',
    options: [
      { option_key: 'nato_pathway', option_text: 'Clear NATO membership pathway with timeline and Article 5 guarantee', sort_order: 0 },
      { option_key: 'bilateral_guarantees', option_text: 'Bilateral security treaties with major powers (US, UK, EU) without NATO', sort_order: 1 },
      { option_key: 'multilateral_treaty', option_text: 'New multilateral European security treaty including Ukraine and Russia', sort_order: 2 },
      { option_key: 'territorial_settlement', option_text: 'Negotiated settlement accepting current territorial lines with security assurances', sort_order: 3 },
    ],
  },
  {
    title: 'Authorize UN-backed humanitarian corridor and protection force for Sudan?',
    description: 'Sudan\'s civil war has created the world\'s largest displacement crisis. A UN-backed corridor would allow aid delivery and civilian protection.',
    category: 'Wars & Peace',
    options: [
      { option_key: 'un_protection_force', option_text: 'UN Chapter VII protection force securing humanitarian corridors', sort_order: 0 },
      { option_key: 'au_led_mission', option_text: 'African Union-led mission with UN Security Council authorization', sort_order: 1 },
      { option_key: 'diplomatic_pressure', option_text: 'Intensified diplomatic pressure on warring parties for negotiated access', sort_order: 2 },
      { option_key: 'aid_airdrop_only', option_text: 'Air-drop aid only; no ground force authorization', sort_order: 3 },
    ],
  },

  // Displaced People (2)
  {
    title: 'Recognize climate-displaced persons as a protected category under international law?',
    description: 'Climate change is displacing millions but they lack legal protection under the 1951 Refugee Convention. A new category would grant rights and pathways.',
    category: 'Rights',
    options: [
      { option_key: 'new_convention', option_text: 'New UN convention defining climate-displaced persons with full refugee rights', sort_order: 0 },
      { option_key: 'expand_refugee_def', option_text: 'Amend 1951 Convention to include climate persecution', sort_order: 1 },
      { option_key: 'regional_frameworks', option_text: 'Regional frameworks (e.g., Pacific, Sahel) with bilateral resettlement quotas', sort_order: 2 },
      { option_key: 'no_new_category', option_text: 'No new category; address via migration policy and adaptation funding', sort_order: 3 },
    ],
  },
  {
    title: 'Reform asylum processing to decide claims within 180 days with legal counsel?',
    description: 'Asylum backlogs exceed 2 million cases. A 180-day deadline with guaranteed counsel would reduce wait times and improve due process.',
    category: 'Rights',
    options: [
      { option_key: '180_day_counsel', option_text: '180-day adjudication deadline with government-funded legal counsel', sort_order: 0 },
      { option_key: '180_day_no_counsel', option_text: '180-day deadline but no guaranteed counsel', sort_order: 1 },
      { option_key: 'case_management', option_text: 'Invest in case management and judges; no statutory deadline', sort_order: 2 },
      { option_key: 'expedited_removal', option_text: 'Expedited removal for meritless claims; resources to credible claims', sort_order: 3 },
    ],
  },
];

async function seed() {
  console.log(`Seeding ${BALLOTS.length} priority ballots...`);

  for (const ballot of BALLOTS) {
    // Check if already exists by title
    const { data: existing } = await supabase
      .from('civic_proposals')
      .select('id')
      .eq('title', ballot.title)
      .eq('kind', 'data_poll')
      .single();

    if (existing) {
      console.log(`  ✓ Already exists: ${ballot.title.slice(0, 60)}...`);
      continue;
    }

    const { data: proposal, error: propError } = await supabase
      .from('civic_proposals')
      .insert({
        title: ballot.title,
        description: ballot.description,
        category: ballot.category,
        kind: 'data_poll',
        status: 'active',
        proposer_id: null, // System-seeded
      })
      .select('id')
      .single();

    if (propError) {
      console.error(`  ✗ Failed to create ballot: ${ballot.title.slice(0, 60)}...`, propError);
      continue;
    }

    const options = ballot.options.map((o) => ({
      proposal_id: proposal.id,
      option_key: o.option_key,
      option_text: o.option_text,
      sort_order: o.sort_order,
      vote_count: 0,
    }));

    const { error: optError } = await supabase
      .from('civic_proposal_options')
      .insert(options);

    if (optError) {
      console.error(`  ✗ Failed to create options for: ${ballot.title.slice(0, 60)}...`, optError);
      continue;
    }

    console.log(`  ✓ Created: ${ballot.title.slice(0, 60)}... (${ballot.options.length} options)`);
  }

  console.log('Seeding complete.');
}

seed().catch(console.error);