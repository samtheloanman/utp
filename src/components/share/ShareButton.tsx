'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Share2 } from 'lucide-react';

export interface ShareButtonProps {
  issueId: string;
  title: string;
  className?: string;
  label?: string;
  baseUrl?: string;
}

const DEFAULT_ORIGIN = 'https://unitingthepeople.org';

/**
 * Builds the canonical issue share URL without leaking query or OAuth parameters.
 */
export function buildCanonicalIssueUrl(issueId: string, baseUrl?: string): string {
  const origin = (
    baseUrl ??
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : DEFAULT_ORIGIN)
  ).replace(/\/+$/, '');
  return `${origin}/issue/${encodeURIComponent(issueId)}`;
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  return (err as { name?: unknown }).name === 'AbortError';
}

export function ShareButton({
  issueId,
  title,
  className = 'btn btn-ghost btn-sm',
  label = 'Share',
  baseUrl,
}: ShareButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const markCopied = () => {
    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    const url = buildCanonicalIssueUrl(issueId, baseUrl);

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
        return;
      } catch (err) {
        if (isAbortError(err)) {
          // User dismissed the native share sheet: do not overwrite clipboard.
          return;
        }
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        markCopied();
      } catch {
        // Clipboard unavailable or denied; fail silently without crashing UI.
      }
    }
  };

  return (
    <button
      type="button"
      className={className}
      onClick={handleShare}
      aria-label={copied ? 'Link copied' : `${label}: ${title}`}
    >
      {copied ? <Check size={14} aria-hidden="true" /> : <Share2 size={14} aria-hidden="true" />}
      <span aria-live="polite">{copied ? 'Copied' : label}</span>
    </button>
  );
}
