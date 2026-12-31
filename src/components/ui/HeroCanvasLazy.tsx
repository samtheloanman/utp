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
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error): void {
    console.warn('HeroCanvas degraded gracefully', error.message);
  }

  override render(): React.ReactNode {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

/** Loads the decorative three.js hero only in the browser and isolates WebGL/asset failures from the page. */
export function HeroCanvasLazy() {
  return (
    <HeroCanvasErrorBoundary>
      <DynamicHeroCanvas />
    </HeroCanvasErrorBoundary>
  );
}
