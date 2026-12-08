'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createBrowserSupabaseClient } from '@/lib/supabaseAuth/browser';
import { savePendingVote, takePendingVote, type Cohort } from '@/lib/pendingVote';

export interface UserVote {
  optionId: string;
  cohort: string;
}

type VoteResult = 'ok' | 'unauthorized' | 'error';

const GENERIC_ERROR = 'Your vote was not recorded. Try again.';

async function postVote(ballotId: string, optionId: string, cohort: string): Promise<VoteResult> {
  try {
    const res = await fetch('/api/ballot/vote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ballotId, optionId, cohort }),
    });
    if (res.ok) return 'ok';
    return res.status === 401 ? 'unauthorized' : 'error';
  } catch (e) {
    console.error('Vote request failed', e);
    return 'error';
  }
}

/**
 * Shared ballot voting state for the home feed and the ballot page. A signed-out
 * vote is saved, the sign-in dialog opens, and the vote is cast once the visitor
 * comes back signed in.
 */
export function useBallotVoting(onRecorded: () => void | Promise<void>) {
  const [userVotes, setUserVotes] = useState<Record<string, UserVote>>({});
  const [voteError, setVoteError] = useState('');
  const [signInOpen, setSignInOpen] = useState(false);
  const onRecordedRef = useRef(onRecorded);
  onRecordedRef.current = onRecorded;

  const record = useCallback(async (ballotId: string, optionId: string, cohort: string) => {
    setUserVotes((prev) => ({ ...prev, [ballotId]: { optionId, cohort } }));
    await onRecordedRef.current();
  }, []);

  const vote = useCallback(async (ballotId: string, optionId: string, cohort: string) => {
    setVoteError('');
    const result = await postVote(ballotId, optionId, cohort);
    if (result === 'ok') {
      await record(ballotId, optionId, cohort);
    } else if (result === 'unauthorized') {
      savePendingVote({ ballotId, optionId, cohort: cohort as Cohort });
      setSignInOpen(true);
    } else {
      setVoteError(GENERIC_ERROR);
    }
  }, [record]);

  useEffect(() => {
    let active = true;
    const supabase = createBrowserSupabaseClient();
    if (!supabase?.auth) return;

    const onSignedIn = async (userId: string) => {
      if (typeof supabase.from === 'function') {
        const { data: links } = await supabase
          .from('vote_voter_links')
          .select('ballot_id, current_option_id, current_cohort')
          .eq('user_id', userId);
        if (active && links) {
          const map: Record<string, UserVote> = {};
          for (const l of links) map[l.ballot_id] = { optionId: l.current_option_id, cohort: l.current_cohort };
          setUserVotes(map);
        }
      }
      // Only take the saved vote while this page is still mounted; taking it removes
      // it, so a page being left must leave it for the next page to cast.
      if (!active) return;
      const pending = takePendingVote();
      if (!pending) return;
      setSignInOpen(false);
      const result = await postVote(pending.ballotId, pending.optionId, pending.cohort);
      if (!active) return;
      if (result === 'ok') await record(pending.ballotId, pending.optionId, pending.cohort);
      else setVoteError(GENERIC_ERROR);
    };

    Promise.resolve(supabase.auth.getSession?.())
      .then((res) => {
        const user = res?.data?.session?.user;
        if (active && user) void onSignedIn(user.id);
      })
      .catch(() => {});

    const listener = supabase.auth.onAuthStateChange?.((event, session) => {
      if (!active) return;
      if (!session) setUserVotes({});
      else if (event === 'SIGNED_IN') void onSignedIn(session.user.id);
    });

    return () => {
      active = false;
      listener?.data?.subscription?.unsubscribe?.();
    };
  }, [record]);

  return { userVotes, voteError, vote, signInOpen, closeSignIn: () => setSignInOpen(false) };
}
