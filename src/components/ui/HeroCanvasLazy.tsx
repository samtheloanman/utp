'use client';

import React from 'react';
import dynamic from 'next/dynamic';

const DynamicHeroCanvas = dynamic(() => import('./HeroCanvas').then((m) => m.HeroCanvas), {
  ssr: false,
  loading: () => null,
});

class HeroCanvasErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

/** Loads the decorative three.js hero only in the browser and isolates WebGL/asset errors from the ballot UI. */
export function HeroCanvasLazy() {
  return (
    <HeroCanvasErrorBoundary>
      <DynamicHeroCanvas />
    </HeroCanvasErrorBoundary>
  );
}
