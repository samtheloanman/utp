import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import DeckPage from './page';

describe('/deck interactive presentation & brand token invariants', () => {
  it('navigates across all 8 frontier civic slides via buttons and keyboard arrows', () => {
    render(<DeckPage />);

    expect(screen.getByText(/Slide 1 of 8/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Uniting the People/i })).toBeInTheDocument();

    const nextBtn = screen.getByRole('button', { name: /Next slide/i });
    fireEvent.click(nextBtn);
    expect(screen.getByText(/Slide 2 of 8/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText(/Slide 3 of 8/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByText(/Slide 2 of 8/i)).toBeInTheDocument();

    // All Slides overview supports keyboard selection
    fireEvent.click(screen.getByRole('button', { name: /All Slides/i }));
    const slide7Card = screen.getByRole('button', {
      name: /07 · Pillar 7/i,
    });
    fireEvent.keyDown(slide7Card, { key: 'Enter' });
    expect(screen.getByText(/Slide 7 of 8/i)).toBeInTheDocument();
  });

  it('eliminates retired dark uBTC and purple tokens from utp-visual-explainer.html', () => {
    const htmlPath = path.resolve(process.cwd(), 'utp-visual-explainer.html');
    const html = fs.readFileSync(htmlPath, 'utf8');
    expect(html).not.toMatch(/#8b5cf6/i);
    expect(html).not.toMatch(/#0A0A0F/i);
    expect(html).not.toMatch(/uBTC/i);
    expect(html).toContain('#082A33');
    expect(html).toContain('#17A6C8');
  });
});
