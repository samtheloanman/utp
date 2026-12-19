import type { ActivityBucket, LevelCount } from '@/lib/civic/activity';

interface ActivitySparkBarsProps {
  buckets: readonly ActivityBucket[];
  title?: string;
}

/**
 * Zero-dependency SSR SVG bar chart of monthly legislative introductions.
 * Uses DESIGN.md glass-teal tokens and ships 0 KB of client JS.
 */
export function ActivitySparkBars({
  buckets,
  title = 'Bills introduced by month (last 12 months)',
}: ActivitySparkBarsProps) {
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const width = 420;
  const height = 112;
  const padX = 8;
  const padTop = 14;
  const padBottom = 22;
  const chartH = height - padTop - padBottom;
  const step = buckets.length > 0 ? (width - padX * 2) / buckets.length : 1;
  const barW = Math.max(8, Math.floor(step * 0.62));

  return (
    <figure style={{ margin: 0 }}>
      <figcaption
        style={{
          fontSize: '0.78rem',
          fontWeight: 600,
          color: 'var(--muted, #5E7A82)',
          marginBottom: '0.4rem',
        }}
      >
        {title}
      </figcaption>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={height}
        role="img"
        aria-label={title}
        style={{ display: 'block', overflow: 'visible' }}
      >
        <line
          x1={padX}
          y1={padTop + chartH}
          x2={width - padX}
          y2={padTop + chartH}
          stroke="var(--border, #E1EAEC)"
          strokeWidth={1}
        />
        {buckets.map((b, i) => {
          const x = padX + i * step + (step - barW) / 2;
          const h = b.count > 0 ? Math.max(3, Math.round((b.count / max) * chartH)) : 2;
          const y = padTop + chartH - h;
          const fill = b.count > 0 ? 'var(--primary, #17A6C8)' : 'var(--border, #E1EAEC)';
          return (
            <g key={b.key}>
              <rect x={x} y={y} width={barW} height={h} rx={3} fill={fill}>
                <title>{`${b.key}: ${b.count}`}</title>
              </rect>
              {b.count > 0 && (
                <text
                  x={x + barW / 2}
                  y={Math.max(10, y - 3)}
                  textAnchor="middle"
                  fontSize={9}
                  fill="var(--ink-soft, #2A4750)"
                >
                  {b.count}
                </text>
              )}
              <text
                x={x + barW / 2}
                y={height - 5}
                textAnchor="middle"
                fontSize={9.5}
                fill="var(--muted, #5E7A82)"
              >
                {b.label}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

interface LevelBreakdownBarsProps {
  levels: readonly LevelCount[];
  title?: string;
}

/**
 * Zero-dependency SSR SVG horizontal distribution across 4 government levels.
 * Ships 0 KB of client JS and uses DESIGN.md glass-teal tokens.
 */
export function LevelBreakdownBars({
  levels,
  title = 'Coverage by government level',
}: LevelBreakdownBarsProps) {
  const max = Math.max(1, ...levels.map((l) => l.count));
  const width = 360;
  const rowH = 26;
  const height = Math.max(1, levels.length) * rowH + 6;
  const labelW = 74;
  const countW = 40;
  const barMaxW = width - labelW - countW - 8;

  return (
    <figure style={{ margin: 0 }}>
      <figcaption
        style={{
          fontSize: '0.78rem',
          fontWeight: 600,
          color: 'var(--muted, #5E7A82)',
          marginBottom: '0.4rem',
        }}
      >
        {title}
      </figcaption>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={height}
        role="img"
        aria-label={title}
        style={{ display: 'block' }}
      >
        {levels.map((item, idx) => {
          const y = idx * rowH + 4;
          const barW = item.count > 0 ? Math.max(6, Math.round((item.count / max) * barMaxW)) : 0;
          return (
            <g key={item.level}>
              <text
                x={0}
                y={y + 13}
                fontSize={11.5}
                fontWeight={600}
                fill="var(--ink-soft, #2A4750)"
              >
                {item.label}
              </text>
              <rect
                x={labelW}
                y={y + 3}
                width={barMaxW}
                height={12}
                rx={6}
                fill="var(--primary-soft, #E2F3F7)"
              />
              {barW > 0 && (
                <rect
                  x={labelW}
                  y={y + 3}
                  width={barW}
                  height={12}
                  rx={6}
                  fill="var(--primary-deep, #0E7C96)"
                >
                  <title>{`${item.label}: ${item.count}`}</title>
                </rect>
              )}
              <text
                x={width - 2}
                y={y + 13}
                textAnchor="end"
                fontSize={11}
                fontWeight={600}
                fill="var(--ink, #082A33)"
              >
                {item.count}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
