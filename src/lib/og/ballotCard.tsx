import React from 'react';

export const BALLOT_OG_SIZE = { width: 1200, height: 630 } as const;
export const BALLOT_OG_REVALIDATE = 300;

export const EXCLUDED_BALLOT_STATUSES = ['draft', 'pending', 'archived'] as const;

export function isPublicBallotStatus(status: string | null | undefined): boolean {
  if (!status) return false;
  const normalized = status.trim().toLowerCase();
  if (!normalized) return false;
  return !(EXCLUDED_BALLOT_STATUSES as readonly string[]).includes(normalized);
}

export function clampText(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  if (maxChars <= 1) return '…';
  return `${clean.slice(0, maxChars - 1).trimEnd()}…`;
}

export interface BallotCardOption {
  label: string;
  votes: number;
  percent: number;
}

export interface BallotCardProps {
  title: string;
  category?: string | null;
  totalVotes: number;
  options: BallotCardOption[];
  statusLabel?: string;
}

const MAX_OPTIONS_SHOWN = 4;

/**
 * Pure, Satori-safe Open Graph card for a UtP ballot.
 * - Inline `display: 'flex'` only (no Tailwind, CSS grid, or backdrop-filter)
 * - No external fetches (inline SVG mark + system/local fonts only)
 * - Clamped text to prevent overflow
 */
export function BallotCard({
  title,
  category,
  totalVotes,
  options,
  statusLabel = 'Off-chain sentiment',
}: BallotCardProps) {
  const visibleOptions = options.slice(0, MAX_OPTIONS_SHOWN);
  const hiddenCount = Math.max(0, options.length - MAX_OPTIONS_SHOWN);
  const safeTitle = clampText(title || 'Uniting the People Ballot', 96);
  const safeCategory = category ? clampText(category, 32) : 'Civic Ballot';
  const safeTotalVotes = Number.isFinite(totalVotes) ? Math.max(0, Math.round(totalVotes)) : 0;
  const formattedTotal = new Intl.NumberFormat('en-US').format(safeTotalVotes);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        width: '1200px',
        height: '630px',
        padding: '48px 56px',
        backgroundColor: '#F4F8F9',
        color: '#082A33',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center' }}>
          <svg
            width="40"
            height="40"
            viewBox="0 0 40 40"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            style={{ marginRight: '14px' }}
          >
            <rect width="40" height="40" rx="10" fill="#0E7C96" />
            <circle cx="20" cy="20" r="10" stroke="#6FD9EC" strokeWidth="3" />
            <circle cx="20" cy="20" r="4" fill="#FFFFFF" />
          </svg>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '20px', fontWeight: 800, color: '#082A33', letterSpacing: '-0.02em' }}>
              Uniting the People
            </span>
            <span style={{ fontSize: '14px', fontWeight: 500, color: '#5E7A82' }}>
              {statusLabel}
            </span>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '8px 18px',
            borderRadius: '999px',
            backgroundColor: '#E2F3F7',
            color: '#0E7C96',
            fontSize: '16px',
            fontWeight: 700,
          }}
        >
          {safeCategory}
        </div>
      </div>

      {/* Main Question */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          marginTop: '24px',
          marginBottom: '24px',
        }}
      >
        <div
          style={{
            display: 'flex',
            fontSize: '42px',
            fontWeight: 800,
            lineHeight: 1.15,
            letterSpacing: '-0.025em',
            color: '#082A33',
          }}
        >
          {safeTitle}
        </div>
      </div>

      {/* Results Card */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: '#FFFFFF',
          border: '1px solid #E1EAEC',
          borderRadius: '18px',
          padding: '24px 28px',
          width: '100%',
        }}
      >
        {visibleOptions.length === 0 ? (
          <div style={{ display: 'flex', fontSize: '20px', color: '#5E7A82' }}>
            Cast your vote to shape the tally.
          </div>
        ) : (
          visibleOptions.map((opt, idx) => {
            const rawPct = Number.isFinite(opt.percent) ? opt.percent : 0;
            const pct = Math.max(0, Math.min(100, Math.round(rawPct)));
            return (
              <div
                key={`${opt.label}-${idx}`}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  marginBottom: idx === visibleOptions.length - 1 ? '0px' : '14px',
                  width: '100%',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '6px',
                    width: '100%',
                  }}
                >
                  <span style={{ fontSize: '20px', fontWeight: 600, color: '#082A33' }}>
                    {clampText(opt.label, 58)}
                  </span>
                  <span style={{ fontSize: '20px', fontWeight: 700, color: '#0E7C96' }}>
                    {pct}%
                  </span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    width: '100%',
                    height: '12px',
                    backgroundColor: '#E8F1F3',
                    borderRadius: '999px',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      width: `${pct}%`,
                      height: '12px',
                      backgroundColor: idx === 0 ? '#17A6C8' : '#93A8AE',
                      borderRadius: '999px',
                    }}
                  />
                </div>
              </div>
            );
          })
        )}

        {hiddenCount > 0 && (
          <div style={{ display: 'flex', marginTop: '10px', fontSize: '15px', color: '#5E7A82' }}>
            +{hiddenCount} more {hiddenCount === 1 ? 'option' : 'options'} on UTP
          </div>
        )}
      </div>

      {/* Footer */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: '20px',
          width: '100%',
        }}
      >
        <span style={{ fontSize: '18px', fontWeight: 600, color: '#2A4750' }}>
          {formattedTotal} {safeTotalVotes === 1 ? 'vote' : 'votes'} recorded
        </span>
        <span style={{ fontSize: '18px', fontWeight: 700, color: '#0E7C96' }}>
          unitingthepeople.org
        </span>
      </div>
    </div>
  );
}
