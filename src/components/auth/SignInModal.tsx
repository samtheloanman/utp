'use client';

import { useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabaseAuth/client';
import { safeRedirectPath } from '@/lib/supabaseAuth/redirect';

/**
 * Sign-in dialog shown when a signed-out visitor votes. After Google sign-in the
 * visitor returns to the same page (same-site path only) and the saved vote is cast.
 */
export function SignInModal({
  open,
  onClose,
  title = 'Sign in to cast your vote',
  note = 'Your choice is saved. It is recorded as soon as you sign in.',
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  note?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    buttonRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const returnPath = safeRedirectPath(window.location.pathname + window.location.search);

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      const callbackUrl = new URL('/auth/callback', window.location.origin);
      callbackUrl.searchParams.set('redirect', returnPath);
      const { error: authError } = await createClient().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: callbackUrl.toString() },
      });
      if (authError) {
        setError(authError.message);
        setLoading(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start sign-in');
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="signin-modal-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="signin-modal-title">{title}</h2>
        <p>{note}</p>
        {error && <div role="alert" className="vote-error">{error}</div>}
        <button ref={buttonRef} type="button" className="btn btn-primary" disabled={loading} onClick={handleGoogle} style={{ width: '100%', justifyContent: 'center' }}>
          {loading ? 'Redirecting…' : 'Continue with Google'}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onClose} style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}>
          Not now
        </button>
      </div>
    </div>
  );
}
