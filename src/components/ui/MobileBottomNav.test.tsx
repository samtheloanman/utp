import React from 'react';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

let mockPathname = '/';

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}));
vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
    className?: string;
    'aria-current'?: 'page' | undefined;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import { MobileBottomNav } from './MobileBottomNav';

describe('MobileBottomNav', () => {
  afterEach(cleanup);

  it('renders 5 thumb-zone tabs and marks the active route', () => {
    mockPathname = '/news';
    render(<MobileBottomNav />);
    const nav = screen.getByRole('navigation', { name: 'Mobile primary navigation' });
    expect(nav).toBeInTheDocument();

    const newsLink = screen.getByRole('link', { name: 'News' });
    expect(newsLink).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Vote' })).not.toHaveAttribute('aria-current');
    expect(screen.getAllByRole('link')).toHaveLength(5);
  });

  it('hides on /embed/* routes', () => {
    mockPathname = '/embed/ballot/123';
    const { container } = render(<MobileBottomNav />);
    expect(container.firstChild).toBeNull();
  });
});
