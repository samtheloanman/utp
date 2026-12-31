'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from './icons';

interface MobileTabItem {
  href: string;
  label: string;
  icon: string;
  match: (pathname: string) => boolean;
}

const MOBILE_TABS: readonly MobileTabItem[] = [
  {
    href: '/',
    label: 'Vote',
    icon: 'poll',
    match: (p) => p === '/' || p.startsWith('/issue/'),
  },
  {
    href: '/news',
    label: 'News',
    icon: 'news',
    match: (p) => p.startsWith('/news'),
  },
  {
    href: '/bills',
    label: 'Bills',
    icon: 'doc',
    match: (p) => p.startsWith('/bills') || p.startsWith('/bill/'),
  },
  {
    href: '/minds',
    label: 'Minds',
    icon: 'spark',
    match: (p) => p.startsWith('/minds'),
  },
  {
    href: '/debates',
    label: 'Debates',
    icon: 'debate',
    match: (p) => p.startsWith('/debates'),
  },
];

/**
 * Mobile-only thumb-zone bottom navigation bar (< 960px).
 * Keeps the 5 core civic destinations one thumb tap away with >= 48px targets.
 */
export function MobileBottomNav() {
  const pathname = usePathname() ?? '/';
  if (pathname.startsWith('/embed/')) return null;

  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile primary navigation">
      {MOBILE_TABS.map((tab) => {
        const active = tab.match(pathname);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`mobile-tab-item${active ? ' active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            <Icon name={tab.icon} size={20} stroke={active ? 2.2 : 1.8} />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
