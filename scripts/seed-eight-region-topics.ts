#!/usr/bin/env node
/**
 * Idempotent seeder for the 24 8-Region Priority Topic data_poll ballots.
 * Run with: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/seed-eight-region-topics.ts
 */

import { createClient } from '@supabase/supabase-js';
import { REGIONAL_PRIORITY_TOPICS } from '../src/data/regionalPriorityTopics';

const SUPABASE_URL = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function seedRegionalTopics() {
  let inserted = 0;
  let skipped = 0;

  for (const topic of REGIONAL_PRIORITY_TOPICS) {
    const { data: existing } = await db
      .from('civic_proposals')
      .select('id')
      .or(`id.eq.${topic.id},title.eq.${JSON.stringify(topic.title)}`)
      .eq('kind', 'data_poll')
      .maybeSingle();

    if (existing) {
      skipped += 1;
      continue;
    }

    const { error: propErr } = await db.from('civic_proposals').insert({
      id: topic.id,
      title: topic.title,
      description: topic.description,
      category: topic.category,
      kind: 'data_poll',
      status: 'active',
      proposer_id: null,
    });
    if (propErr) {
      throw new Error(`Failed inserting ${topic.slug}: ${propErr.message}`);
    }

    const optionRows = topic.options.map((o) => ({
      id: o.id,
      proposal_id: topic.id,
      option_key: o.optionKey,
      option_text: o.optionText,
      sort_order: o.sortOrder,
      vote_count: 0,
    }));

    const { error: optErr } = await db.from('civic_proposal_options').insert(optionRows);
    if (optErr) {
      throw new Error(`Failed inserting options for ${topic.slug}: ${optErr.message}`);
    }
    inserted += 1;
  }

  console.log(`8-region topics seed finished: inserted=${inserted}, skipped=${skipped}`);
}

seedRegionalTopics().catch((err) => {
  console.error(err);
  process.exit(1);
});
