import React from 'react';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';

const dreiSpies = vi.hoisted(() => ({
  environmentCalled: false,
  contactShadowFrames: undefined as number | undefined,
  nullRefsMode: true,
}));

vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children }: { children: React.ReactNode }) => <div data-testid="r3f-canvas">{children}</div>,
}));

vi.mock('@react-three/drei', () => ({
  Environment: () => {
    dreiSpies.environmentCalled = true;
    throw new Error('Could not load potsdamer_platz_1k.hdr: responded with 503');
  },
  Float: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Text: React.forwardRef(function MockText(
    { children }: { children: React.ReactNode },
    ref: React.ForwardedRef<unknown>,
  ) {
    if (!dreiSpies.nullRefsMode && typeof ref === 'object' && ref !== null) {
      ref.current = { position: { z: 0 } };
    }
    return <div>{children}</div>;
  }),
  ContactShadows: (props: { frames?: number }) => {
    dreiSpies.contactShadowFrames = props.frames;
    return <div data-testid="contact-shadows" />;
  },
}));

vi.mock('gsap', () => ({
  default: {
    registerPlugin: vi.fn(),
    timeline: () => ({
      to: vi.fn().mockReturnThis(),
      call: vi.fn().mockReturnThis(),
      kill: vi.fn(),
    }),
  },
}));

vi.mock('gsap/ScrollTrigger', () => ({
  ScrollTrigger: {},
}));

vi.mock('next/dynamic', () => ({
  default: () => {
    return function ThrowingDynamicCanvas() {
      throw new Error('Simulated WebGL / HDR 503 failure');
    };
  },
}));

import { HeroCanvas } from './HeroCanvas';
import { HeroCanvasLazy } from './HeroCanvasLazy';

describe('HeroCanvas resilience', () => {
  afterEach(() => {
    cleanup();
    dreiSpies.environmentCalled = false;
    dreiSpies.contactShadowFrames = undefined;
    dreiSpies.nullRefsMode = true;
  });

  it('does not mount external drei Environment HDR preset and tolerates null refs while Text suspends', () => {
    expect(() => render(<HeroCanvas />)).not.toThrow();
    expect(dreiSpies.environmentCalled).toBe(false);
    expect(dreiSpies.contactShadowFrames).toBe(1);
  });

  it('isolates dynamic canvas crashes inside HeroCanvasLazy error boundary without unmounting sibling UI', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { getByText } = render(
        <div>
          <HeroCanvasLazy />
          <p>Priority ballots remain interactive</p>
        </div>,
      );
      expect(getByText('Priority ballots remain interactive')).toBeTruthy();
    } finally {
      errSpy.mockRestore();
    }
  });
});
