import React from 'react';
import type { Metadata } from 'next';
import { DeckClient } from '@/components/civic/DeckClient';

export const metadata: Metadata = {
  title: 'Architecture & Strategy Deck | Uniting the People',
  description:
    'Interactive civic glass-teal presentation covering global AI legislation, Bitcoin Layer-2 post-quantum resilience, hosted cited debates, legislative fraud auditing, and spectrum-calibrated polling.',
};

export default function DeckPage() {
  return <DeckClient />;
}
