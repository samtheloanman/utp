import React from 'react';
import { describe, it, expect } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import DebatesPage from './page';
import { CURATED_TALKS } from './data';

describe('DebatesPage', () => {
  it('renders curated expert talks grouped by topic and labeled by side', () => {
    render(<DebatesPage />);

    expect(screen.getByRole('heading', { name: 'Hear the strongest case on each side' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'AI Governance' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Cost of Living' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Global Conflicts' })).toBeInTheDocument();

    for (const talk of CURATED_TALKS) {
      expect(screen.getByText(talk.title)).toBeInTheDocument();
      expect(screen.getByText(talk.sideLabel)).toBeInTheDocument();
    }

    const externalLinks = screen.getAllByRole('link', { name: /Search public talks/i });
    expect(externalLinks.length).toBe(CURATED_TALKS.length);
    for (const link of externalLinks) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  });
});
