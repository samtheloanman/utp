import React from 'react';
import { describe, it, expect } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import LearnIndexPage from './page';
import LearnAiPage from './ai/page';
import LearnCostOfLivingPage from './cost-of-living/page';
import LearnWarsPage from './wars/page';

describe('Learn pages', () => {
  it('renders the /learn index with links to all 3 explainers', () => {
    render(<LearnIndexPage />);
    expect(screen.getByText('Understand the issue before you vote')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /AI Governance & Frontier Safety/i })).toHaveAttribute(
      'href',
      '/learn/ai',
    );
    expect(screen.getByRole('link', { name: /Cost of Living & Affordability/i })).toHaveAttribute(
      'href',
      '/learn/cost-of-living',
    );
    expect(screen.getByRole('link', { name: /Global Conflicts & Escalation/i })).toHaveAttribute(
      'href',
      '/learn/wars',
    );
  });

  it('renders the AI explainer with evidence, trade-offs, and off-chain sentiment CTA', () => {
    render(<LearnAiPage />);
    expect(screen.getByRole('heading', { name: 'AI Governance & Frontier Safety' })).toBeInTheDocument();
    expect(screen.getByText('1 · Evidence')).toBeInTheDocument();
    expect(screen.getByText('2 · Policy Trade-offs')).toBeInTheDocument();
    expect(screen.getByText('3 · Community Sentiment')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Vote on AI ballots' })).toHaveAttribute('href', '/');
  });

  it('renders the Cost of Living explainer', () => {
    render(<LearnCostOfLivingPage />);
    expect(screen.getByRole('heading', { name: 'Cost of Living & Affordability' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Vote on Cost of Living ballots' })).toHaveAttribute('href', '/');
  });

  it('renders the Global Conflicts explainer', () => {
    render(<LearnWarsPage />);
    expect(screen.getByRole('heading', { name: 'Global Conflicts & Escalation' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Vote on Peace & Security ballots' })).toHaveAttribute('href', '/');
  });
});
