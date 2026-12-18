import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { aggregateBillActivity } from './activity';
import { ActivitySparkBars, LevelBreakdownBars } from '@/components/civic/ActivityChartSvg';

describe('legislative activity aggregation & SSR SVG charts', () => {
  it('buckets trailing 12 months, ignores dirty future dates, and counts 4 levels', () => {
    const now = new Date('2026-12-18T00:00:00Z');
    const summary = aggregateBillActivity(
      [
        { introduced_date: '2026-12-02', jurisdictions: { level: 'federal' } },
        { introduced_date: '2026-12-10', jurisdictions: { level: 'state' } },
        { introduced_date: '2026-11-15', jurisdictions: { level: 'county' } },
        { introduced_date: '2026-11-20', jurisdictions: { level: 'municipal' } },
        { introduced_date: '2028-06-01', jurisdictions: { level: 'local' } }, // future date excluded from monthly bar
      ],
      now,
    );

    expect(summary.total).toBe(5);
    expect(summary.monthly).toHaveLength(12);
    expect(summary.monthly.at(-1)).toEqual({ key: '2026-12', label: 'Dec', count: 2 });
    expect(summary.monthly.at(-2)).toEqual({ key: '2026-11', label: 'Nov', count: 2 });
    expect(summary.byLevel).toEqual([
      { level: 'federal', label: 'Federal', count: 1 },
      { level: 'state', label: 'State', count: 1 },
      { level: 'county', label: 'County', count: 1 },
      { level: 'municipal', label: 'City', count: 2 },
    ]);
  });

  it('renders accessible zero-dep SVG charts', () => {
    const now = new Date('2026-12-18T00:00:00Z');
    const summary = aggregateBillActivity(
      [{ introduced_date: '2026-12-01', jurisdictions: { level: 'federal' } }],
      now,
    );
    const { getByRole, container } = render(
      <div>
        <ActivitySparkBars buckets={summary.monthly} />
        <LevelBreakdownBars levels={summary.byLevel} />
      </div>,
    );
    expect(getByRole('img', { name: /Bills introduced by month/ })).toBeTruthy();
    expect(getByRole('img', { name: /Coverage by government level/ })).toBeTruthy();
    expect(container.querySelectorAll('svg')).toHaveLength(2);
  });
});
