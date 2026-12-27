import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { REGIONAL_PRIORITY_TOPICS } from '@/data/regionalPriorityTopics';
import { RegionalTopicsExplorer } from './RegionalTopicsExplorer';

afterEach(cleanup);

const gridTopic = REGIONAL_PRIORITY_TOPICS[0];
const story = (id: string, sourceId: string, title: string) =>
  ({ id, sourceId, title, summary: '', region: '', link: `https://example.org/${id}` }) as never;

describe('related stories on a topic card', () => {
  it('links only whole-word keyword matches from the desks the card names', () => {
    render(
      <RegionalTopicsExplorer
        topics={[gridTopic]}
        newsItems={[
          story('ok', gridTopic.regionalSourceIds[0], 'State utility regulators weigh grid costs'),
          story('foreign-desk', 'middle-east-monitor', 'Solar boom strains the grid abroad'),
          story('substring', gridTopic.regionalSourceIds[0], 'A powerful season of reckonings'),
        ]}
      />,
    );
    expect(screen.queryByRole('link', { name: /utility regulators/ })).not.toBeNull();
    expect(screen.queryByRole('link', { name: /Solar boom/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /powerful season/ })).toBeNull();
  });
});
