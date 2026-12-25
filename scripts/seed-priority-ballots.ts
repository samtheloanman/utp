#!/usr/bin/env node
/**
 * Seed 15 Priority Topic data_poll ballots with custom options (including all 4 flagship key-issue ballots).
 * Run with: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/seed-priority-ballots.ts
 */

import { createClient } from '@supabase/supabase-js';
import { SEEDED_PRIORITY_BALLOTS } from '../src/data/priorityBallots';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

interface SeedBallotOptionInput {
  id?: string;
  option_key: string;
  option_text: string;
  sort_order: number;
}

interface SeedBallotInput {
  id?: string;
  title: string;
  description: string;
  category: string;
  opens_at?: string;
  created_at?: string;
  options: readonly SeedBallotOptionInput[];
}

const FLAGSHIP_BALLOTS: readonly SeedBallotInput[] = SEEDED_PRIORITY_BALLOTS.map((b) => ({
  id: b.id,
  title: b.title,
  description: b.description,
  category: b.category,
  opens_at: '2026-01-01T00:00:00.000Z',
  created_at: b.created_at,
  options: b.options.map((o) => ({
    id: o.id,
    option_key: o.option_key,
    option_text: o.option_text,
    sort_order: o.sort_order,
  })),
}));

const BALLOTS: readonly SeedBallotInput[] = [
  ...FLAGSHIP_BALLOTS,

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
    // Check if already exists by deterministic id or matching title (.limit(1) avoids PGRST116 on 0 or >1 rows)
    const existingByTitle = await supabase
      .from('civic_proposals')
      .select('id')
      .eq('title', ballot.title)
      .eq('kind', 'data_poll')
      .limit(1);

    const existingById = ballot.id
      ? await supabase
          .from('civic_proposals')
          .select('id')
          .eq('id', ballot.id)
          .limit(1)
      : { data: null };

    if ((existingByTitle.data && existingByTitle.data.length > 0) || (existingById.data && existingById.data.length > 0)) {
      console.log(`  ✓ Already exists: ${ballot.title.slice(0, 60)}...`);
      continue;
    }

    const { data: proposal, error: propError } = await supabase
      .from('civic_proposals')
      .insert({
        ...(ballot.id ? { id: ballot.id } : {}),
        title: ballot.title,
        description: ballot.description,
        category: ballot.category,
        kind: 'data_poll',
        status: 'active',
        proposer_id: null, // System-seeded
        ...(ballot.opens_at ? { opens_at: ballot.opens_at } : {}),
        ...(ballot.created_at ? { created_at: ballot.created_at } : {}),
      })
      .select('id')
      .single();

    if (propError) {
      console.error(`  ✗ Failed to create ballot: ${ballot.title.slice(0, 60)}...`, propError);
      continue;
    }

    const options = ballot.options.map((o) => ({
      ...(o.id ? { id: o.id } : {}),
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