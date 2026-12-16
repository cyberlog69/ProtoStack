'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import {
  Layers,
  Search,
  BookOpen,
  ArrowLeftRight,
  Brain,
  Award,
  Compass,
  FlaskConical,
  ShieldAlert,
  Menu,
  ScrollText,
  X,
} from 'lucide-react';

const SearchModal = dynamic(() => import('./SearchModal'), { ssr: false });

const NAV_ITEMS = [
  { href: '/start', label: 'Start', icon: Compass },
  { href: '/#protocols', label: 'Protocols', icon: BookOpen },
  { href: '/layers', label: 'Layers', icon: Layers },
  { href: '/compare', label: 'Compare', icon: ArrowLeftRight },
  { href: '/labs', label: 'Labs', icon: FlaskConical },
  { href: '/attacks', label: 'Attacks', icon: ShieldAlert },
  { href: '/quiz', label: 'Quizzes', icon: Brain },
  { href: '/dashboard', label: 'Dashboard', icon: Award },
];

const MOBILE_ONLY_ITEMS = [
  { href: '/record', label: 'My record', icon: ScrollText },
];

export default function Navbar({ attackCount }: { attackCount: number }) {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  // The search dialog is a separate chunk. Mount it only after the first open so
  // the home page does not pay for it during the initial load.
  const [hasOpenedSearch, setHasOpenedSearch] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  const openSearch = () => {
    setHasOpenedSearch(true);
    setIsSearchOpen(true);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (isSearchOpen) {
          setIsSearchOpen(false);
          return;
        }
        setHasOpenedSearch(true);
        setIsSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchOpen]);

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isMobileMenuOpen]);

  const isActive = (href: string) =>
    href !== '/#protocols' && (pathname === href || pathname.startsWith(`${href}/`));

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-console-line bg-console-bg/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-3 px-4 sm:px-6 lg:gap-5 lg:px-8">
          <Link href="/" className="group flex min-w-0 shrink-0 items-center gap-3" aria-label="ProtoStack home">
            <span className="grid h-9 w-9 place-items-center border border-console-strong bg-console-raised text-console-lime transition-colors group-hover:border-console-lime/50">
              <Layers className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[17px] font-bold leading-none tracking-[-0.02em] text-console-text">
                ProtoStack
              </span>
              <span className="mt-1 block font-mono text-[8px] uppercase leading-none tracking-[0.16em] text-console-dim">
                Network protocol lab
              </span>
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden min-w-0 flex-1 items-center min-[1180px]:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex h-16 items-center gap-1.5 whitespace-nowrap px-2.5 text-[12.5px] font-medium transition-colors xl:px-3 ${
                    active ? 'text-console-text' : 'text-console-muted hover:text-console-text'
                  }`}
                >
                  {active && (
                    <span className="absolute inset-x-2 bottom-0 h-px bg-console-lime" aria-hidden="true" />
                  )}
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-console-lime' : 'text-console-dim'}`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                  {item.href === '/attacks' && (
                    <span className="ml-0.5 border border-console-line bg-console-panel px-1 font-mono text-[9px] leading-4 text-console-muted">
                      {attackCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={openSearch}
              className="flex min-h-[38px] items-center gap-2 border border-console-line bg-console-panel px-2.5 font-mono text-[11px] text-console-muted transition-colors hover:border-console-strong hover:text-console-text"
              title="Search lessons, glossary, attacks and reference (Ctrl+K)"
              aria-label="Search all learning content"
            >
              <Search className="h-3.5 w-3.5 text-console-lime" aria-hidden="true" />
              <span className="hidden min-[1400px]:inline">Search everything</span>
              <kbd className="hidden border border-console-line bg-console-raised px-1.5 py-0.5 text-[9px] text-console-dim md:inline">
                Ctrl K
              </kbd>
            </button>

            <Link
              href="/record"
              aria-current={isActive('/record') ? 'page' : undefined}
              className={`hidden min-h-[38px] items-center gap-2 border px-3 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors min-[1400px]:inline-flex ${
                isActive('/record')
                  ? 'border-console-lime/40 text-console-lime'
                  : 'border-console-strong text-console-text hover:border-console-lime/50 hover:text-console-lime'
              }`}
            >
              <ScrollText className="h-3.5 w-3.5" aria-hidden="true" />
              My record
            </Link>

            <button
              type="button"
              onClick={() => setIsMobileMenuOpen((previous) => !previous)}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center border border-console-line bg-console-panel p-2.5 text-console-muted transition-colors hover:border-console-strong hover:text-console-text min-[1180px]:hidden"
              aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-navigation"
            >
              {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {isMobileMenuOpen && (
          <nav
            id="mobile-navigation"
            aria-label="Mobile"
            className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-console-line bg-console-bg px-4 py-4 min-[1180px]:hidden"
          >
            <p className="mb-2 font-mono text-[9px] uppercase tracking-[0.16em] text-console-dim">Navigation</p>
            <ul className="grid grid-cols-2 gap-1">
              {[...NAV_ITEMS, ...MOBILE_ONLY_ITEMS].map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setIsMobileMenuOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-[46px] items-center gap-2.5 border px-3 py-3 text-sm transition-colors ${
                        active
                          ? 'border-console-lime/30 bg-console-lime/[0.06] text-console-text'
                          : 'border-console-line bg-console-panel text-console-muted hover:text-console-text'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${active ? 'text-console-lime' : 'text-console-dim'}`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 truncate">{item.label}</span>
                      {item.href === '/attacks' && (
                        <span className="ml-auto font-mono text-[9px] text-console-dim">{attackCount}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </header>

      {hasOpenedSearch && (
        <SearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
      )}
    </>
  );
}
