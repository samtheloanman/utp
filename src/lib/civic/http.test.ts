import { describe, expect, it } from 'vitest';
import { CIVIC_USER_AGENT, civicHeaders, clampDateToToday, mapWithConcurrency } from './http';

describe('civic http helpers', () => {
  it('adds User-Agent and Accept headers and merges extras', () => {
    expect(civicHeaders({ 'X-Api-Key': 'k' })).toEqual({
      'User-Agent': CIVIC_USER_AGENT,
      Accept: 'application/json',
      'X-Api-Key': 'k',
    });
    // Akamai WAF on webapi.legistar.com blocks User-Agent headers containing URLs (HTTP 403).
    expect(CIVIC_USER_AGENT).not.toMatch(/https?:\/\//i);
  });

  it('clamps future dates (> today) and invalid dates to null', () => {
    const now = new Date('2026-12-18T12:00:00Z');
    expect(clampDateToToday('2026-12-18T00:00:00', now)).toBe('2026-12-18');
    expect(clampDateToToday('2025-04-01', now)).toBe('2025-04-01');
    expect(clampDateToToday('2027-01-01T00:00:00', now)).toBeNull();
    expect(clampDateToToday('2030-05-15', now)).toBeNull();
    expect(clampDateToToday('1899-12-31', now)).toBeNull();
    expect(clampDateToToday('not-a-date', now)).toBeNull();
    expect(clampDateToToday(null, now)).toBeNull();
  });

  it('bounds concurrent in-flight tasks and preserves result order', async () => {
    let active = 0;
    let maxActive = 0;
    const items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const out = await mapWithConcurrency(
      items,
      3,
      async (n) => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, 5));
        active--;
        return n * 10;
      },
      0,
    );
    expect(maxActive).toBeLessThanOrEqual(3);
    expect(maxActive).toBeGreaterThan(1);
    expect(out).toEqual(items.map((n) => n * 10));
  });

  it('returns empty array for empty input', async () => {
    expect(await mapWithConcurrency([], 4, async () => 1)).toEqual([]);
  });
});
