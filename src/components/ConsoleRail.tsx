'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookMarked,
  Compass,
  Home,
  Layers,
  Library,
  ScrollText,
  ShieldAlert,
} from 'lucide-react';

const RAIL_ITEMS = [
  { href: '/', label: 'Overview', icon: Home },
  { href: '/start', label: 'Guided path', icon: Compass },
  { href: '/layers', label: 'Layers', icon: Layers },
  { href: '/attacks', label: 'Attack lab', icon: ShieldAlert },
  { href: '/reference', label: 'Reference', icon: Library },
  { href: '/glossary', label: 'Glossary', icon: BookMarked },
  { href: '/record', label: 'My record', icon: ScrollText },
];

/**
 * Desktop navigation rail. It is chrome only: the same destinations stay in the
 * top bar and the mobile menu, so hiding this on small screens loses nothing.
 */
export default function ConsoleRail() {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <aside
      aria-label="Console navigation"
      className="fixed inset-y-0 left-0 z-50 hidden w-[72px] flex-col border-r border-console-line bg-[#070b10] lg:flex"
    >
      <Link
        href="/"
        aria-label="ProtoStack home"
        className="flex h-16 w-full shrink-0 items-center justify-center border-b border-console-line"
      >
        <span className="grid h-9 w-9 place-items-center border border-console-strong bg-console-raised text-console-lime console-glow">
          <Layers className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
      </Link>

      <nav className="flex w-full flex-1 flex-col items-center gap-1 overflow-y-auto py-3">
        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={`group relative flex h-11 w-11 shrink-0 items-center justify-center border transition-colors ${
                active
                  ? 'border-console-lime/25 bg-console-lime/[0.07] text-console-lime'
                  : 'border-transparent text-console-dim hover:border-console-line hover:text-console-text'
              }`}
            >
              {active && (
                <span className="absolute left-0 h-5 w-0.5 bg-console-lime" aria-hidden="true" />
              )}
              <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              <span className="pointer-events-none absolute left-[52px] z-10 hidden whitespace-nowrap border border-console-line bg-console-raised px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-console-text shadow-lg group-hover:block group-focus-visible:block">
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="flex w-full shrink-0 flex-col items-center gap-2 border-t border-console-line py-4">
        <span
          className="h-2 w-2 rounded-full bg-console-lime console-glow"
          title="Progress is stored in this browser"
        />
        <span className="font-mono text-[8px] uppercase tracking-[0.18em] text-console-dim">Local</span>
      </div>
    </aside>
  );
}
