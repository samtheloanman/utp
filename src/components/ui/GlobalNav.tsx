'use client';

import { usePathname } from 'next/navigation';
import { TopBar } from './Shared';

export function GlobalNav() {
  const pathname = usePathname() ?? '';
  // Keep /embed/* chrome-free; pages that render <TopBar /> directly skip GlobalNav to avoid duplicates.
  if (
    pathname === '/' ||
    pathname === '/news' ||
    pathname.startsWith('/news/stories/') ||
    pathname.startsWith('/embed/') ||
    pathname === '/how-it-works' ||
    pathname === '/moderate' ||
    pathname.startsWith('/issue/')
  ) {
    return null;
  }
  return <TopBar />;
}
