import { describe, expect, it } from 'vitest';
import headlines from './fixtures/headlines-2026-12-30.json';
import { assignEvents, groupEvents, type StoredStory } from './events';

/** Real headlines from 2026-12-30, labelled by hand with the event each one covers. */
const stories = headlines.map((h, i) => ({ ...h, id: String(i) }));
type Labelled = (typeof stories)[number];

function pairs(groups: Labelled[][]): Array<[Labelled, Labelled]> {
  return groups.flatMap((g) => g.flatMap((a, i) => g.slice(i + 1).map((b): [Labelled, Labelled] => [a, b])));
}

describe('groupEvents on real headlines', () => {
  const found = pairs(groupEvents(stories));
  const sameEvent = ([a, b]: [Labelled, Labelled]) => a.event !== null && a.event === b.event;

  it('never groups stories about different events', () => {
    expect(found.filter((p) => !sameEvent(p)).map(([a, b]) => `${a.title} <> ${b.title}`)).toEqual([]);
  });

  // Missing a link only shows fewer sources; a wrong link would show false ones.
  it('finds more than half of the pairs that do cover the same event', () => {
    const labels = [...new Set(stories.flatMap((s) => s.event ?? []))];
    const real = pairs(labels.map((label) => stories.filter((s) => s.event === label)));
    expect(found.filter(sameEvent).length / real.length).toBeGreaterThan(0.55);
  });

  it('keeps Ukrainian power cuts away from US electricity stories, even in the same hour', () => {
    const publishedAt = '2026-12-30T12:00:00.000Z';
    const us = [
      { title: 'Power Grid Strained by Data Centers as Outages Loom', excerpt: 'Widespread power outages could hit the US grid this winter.' },
      { title: 'Widespread Power Outages Hit Texas Grid', excerpt: 'Texas emergency crews restore power after widespread outages.' },
    ].map((s, i) => ({ ...s, id: `us-${i}`, publishedAt }));
    const ukraine = stories.filter((s) => s.event === 'ukraine-outages').map((s) => ({ ...s, publishedAt }));
    const rest = stories.filter((s) => s.event !== 'ukraine-outages');
    for (const group of groupEvents<{ id: string; title: string; excerpt: string; publishedAt: string }>([...us, ...ukraine, ...rest])) {
      const ids = new Set(group.map((s) => s.id));
      if (us.some((s) => ids.has(s.id))) expect(ukraine.filter((s) => ids.has(s.id))).toEqual([]);
    }
  });
});

describe('assignEvents', () => {
  const now = Date.parse('2026-12-31T00:00:00.000Z');
  const story = (id: string, hoursAgo: number, eventId: string | null = null, title = 'Ferry sinks near Lagos harbour'): StoredStory => ({
    id,
    title,
    excerpt: 'Rescuers searched the harbour overnight.',
    publishedAt: new Date(now - hoursAgo * 3_600_000).toISOString(),
    eventId,
  });
  const other = story('x', 1, null, 'Zurich museum reopens');
  const eventOf = (rows: ReturnType<typeof assignEvents>) => Object.fromEntries(rows.map((r) => [r.id, r.event_id]));

  it('names a new event after its oldest story and leaves a lone story without one', () => {
    expect(eventOf(assignEvents([story('b', 1), story('a', 5), other], now))).toEqual({ a: 'a', b: 'a', x: null });
  });

  it('keeps the event id when an older story arrives late', () => {
    expect(eventOf(assignEvents([story('late', 9), story('a', 5, 'a'), story('b', 1, 'a')], now))).toEqual({ late: 'a', a: 'a', b: 'a' });
  });

  it('still links to a story over 72 hours old, without changing that one', () => {
    expect(eventOf(assignEvents([story('old', 80, 'old'), story('new', 60)], now))).toEqual({ new: 'old' });
  });

  it('starts a new event when reusing the id would stretch it past 72 hours', () => {
    const rows = assignEvents([story('a', 100, 'a', 'Zurich museum reopens'), story('b', 60, 'a'), story('c', 2)], now);
    expect(eventOf(rows)).toEqual({ b: 'b', c: 'b' });
  });

  it('does not group stories more than 72 hours apart', () => {
    expect(eventOf(assignEvents([story('old', 100), story('new', 2)], now))).toEqual({ new: null });
  });
});
