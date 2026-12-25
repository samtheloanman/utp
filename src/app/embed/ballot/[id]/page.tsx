import React from 'react';
import { findSeededPriorityBallot } from '@/data/priorityBallots';
import { hasLiveSupabaseEnv, isPlaceholderSupabaseClient } from '@/lib/civic/voterSession';
import { supabase } from '@/lib/supabase';
import { isPublicBallotStatus } from '@/lib/og/ballotCard';
import styles from './embed.module.css';

export const revalidate = 300;
const DEFAULT_EMBED_HEIGHT = 380;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface EmbedOption {
  id: string;
  option_text: string;
  vote_count: number;
}

interface EmbedBallot {
  id: string;
  title: string;
  category: string | null;
  status: string;
  civic_proposal_options: EmbedOption[];
}

function toSeededEmbedBallot(id: string): EmbedBallot | null {
  const seeded = findSeededPriorityBallot(id);
  if (!seeded || !isPublicBallotStatus(seeded.status)) return null;
  return {
    id: seeded.id,
    title: seeded.title,
    category: seeded.category,
    status: seeded.status,
    civic_proposal_options: seeded.options.map((o) => ({
      id: o.id,
      option_text: o.option_text,
      vote_count: o.vote_count,
    })),
  };
}

async function fetchPublicBallot(id: string): Promise<EmbedBallot | null> {
  if (!UUID_RE.test(id)) return null;
  if (isPlaceholderSupabaseClient(supabase)) {
    return toSeededEmbedBallot(id);
  }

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
            id,
            option_text,
            vote_count
          )
        `,
      )
      .eq('kind', 'data_poll')
      .eq('id', id)
      .not('status', 'in', '("draft","pending","archived")')
      .maybeSingle();

    if (error) {
      return !hasLiveSupabaseEnv() ? toSeededEmbedBallot(id) : null;
    }
    if (!data) return null;
    const ballot = data as unknown as EmbedBallot;
    if (!isPublicBallotStatus(ballot.status)) return null;
    return ballot;
  } catch {
    return !hasLiveSupabaseEnv() ? toSeededEmbedBallot(id) : null;
  }
}

export default async function EmbedBallotPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ballot = await fetchPublicBallot(id);

  if (!ballot) {
    return (
      <div className={styles.frame} data-embed-height={DEFAULT_EMBED_HEIGHT}>
        <div className={styles.card}>
          <div className={styles.header}>
            <span className={styles.eyebrow}>Uniting the People</span>
          </div>
          <h1 className={styles.title}>Ballot unavailable</h1>
          <p className={styles.empty}>
            This ballot is not publicly available or could not be found.
          </p>
          <div className={styles.footer}>
            <span className={styles.meta}>Read-only embed</span>
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className={styles.cta}
            >
              Vote on UTP
            </a>
          </div>
        </div>
      </div>
    );
  }

  const options = [...(ballot.civic_proposal_options || [])].sort(
    (a, b) => b.vote_count - a.vote_count,
  );
  const totalVotes = options.reduce((sum, opt) => sum + (opt.vote_count || 0), 0);
  const formattedTotal = new Intl.NumberFormat('en-US').format(totalVotes);
  const voteUrl = `/issue/${encodeURIComponent(ballot.id)}`;

  return (
    <div className={styles.frame} data-embed-height={DEFAULT_EMBED_HEIGHT}>
      <article className={styles.card} aria-label={ballot.title}>
        <header className={styles.header}>
          <span className={styles.eyebrow}>{ballot.category || 'Civic Ballot'}</span>
          <span className={styles.sentimentTag}>Off-chain sentiment · Read-only</span>
        </header>

        <h1 className={styles.title}>{ballot.title}</h1>

        {options.length === 0 ? (
          <p className={styles.empty}>No options available yet.</p>
        ) : (
          <ul className={styles.options}>
            {options.map((opt) => {
              const pct = totalVotes > 0 ? Math.round((opt.vote_count / totalVotes) * 100) : 0;
              return (
                <li key={opt.id} className={styles.option}>
                  <div className={styles.optionRow}>
                    <span className={styles.optionLabel}>{opt.option_text}</span>
                    <span className={`${styles.optionStat} mono`}>
                      {pct}% · {new Intl.NumberFormat('en-US').format(opt.vote_count)}
                    </span>
                  </div>
                  <div className={styles.track} aria-hidden="true">
                    <div className={styles.fill} style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <footer className={styles.footer}>
          <span className={`${styles.meta} mono`}>
            {formattedTotal} {totalVotes === 1 ? 'vote' : 'votes'}
          </span>
          <a
            href={voteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.cta}
          >
            Vote on UTP
          </a>
        </footer>
      </article>
    </div>
  );
}
