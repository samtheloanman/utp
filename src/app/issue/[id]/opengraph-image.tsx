import React from 'react';
import { ImageResponse } from 'next/og';
import { findSeededPriorityBallot } from '@/data/priorityBallots';
import { hasLiveSupabaseEnv, isPlaceholderSupabaseClient } from '@/lib/civic/voterSession';
import { supabase } from '@/lib/supabase';
import { ISSUES } from '@/lib/data';
import {
  BallotCard,
  BALLOT_OG_SIZE,
  isPublicBallotStatus,
  type BallotCardOption,
} from '@/lib/og/ballotCard';

export const size = BALLOT_OG_SIZE;
export const contentType = 'image/png';
export const revalidate = 300;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function IssueOpenGraphImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let title = 'Uniting the People';
  let category: string | null = 'Civic Ballot';
  let totalVotes = 0;
  let options: BallotCardOption[] = [];
  let statusLabel = 'Off-chain sentiment';

  if (UUID_RE.test(id)) {
    let ballot: {
      title: string;
      category: string | null;
      status: string;
      civic_proposal_options: ReadonlyArray<{ option_text: string; vote_count: number }>;
    } | null = null;

    if (!isPlaceholderSupabaseClient(supabase)) {
      try {
        const { data, error } = await supabase
          .from('civic_proposals')
          .select(
            `
            id,
            title,
            category,
            status,
            civic_proposal_options (
              option_text,
              vote_count
            )
          `,
          )
          .eq('id', id)
          .maybeSingle();
        if (!error && data) {
          ballot = data as unknown as typeof ballot;
        }
      } catch {
        ballot = null;
      }
    }

    if (!ballot && !hasLiveSupabaseEnv()) {
      const seeded = findSeededPriorityBallot(id);
      if (seeded) {
        ballot = {
          title: seeded.title,
          category: seeded.category,
          status: seeded.status,
          civic_proposal_options: seeded.options,
        };
      }
    }

    if (ballot && isPublicBallotStatus(ballot.status)) {
      title = ballot.title;
      category = ballot.category;
      const rawOptions = ballot.civic_proposal_options ?? [];
      totalVotes = rawOptions.reduce((sum, o) => sum + (o.vote_count ?? 0), 0);
      options = rawOptions
        .slice()
        .sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0))
        .map((o) => {
          const votes = o.vote_count ?? 0;
          const percent = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
          return { label: o.option_text, votes, percent };
        });
    }
  } else {
    const sample = ISSUES.find((item) => item.id === id);
    if (sample) {
      title = sample.question;
      category = sample.category;
      totalVotes = sample.voices;
      statusLabel = sample.isSample ? 'Sample civic issue' : 'Off-chain sentiment';
      options = [
        { label: 'For', votes: Math.round((sample.voices * sample.for) / 100), percent: sample.for },
        {
          label: 'Against',
          votes: Math.round((sample.voices * sample.against) / 100),
          percent: sample.against,
        },
        {
          label: 'Unsure',
          votes: Math.round((sample.voices * sample.unsure) / 100),
          percent: sample.unsure,
        },
      ];
    }
  }

  return new ImageResponse(
    (
      <BallotCard
        title={title}
        category={category}
        totalVotes={totalVotes}
        options={options}
        statusLabel={statusLabel}
      />
    ),
    { ...size },
  );
}
