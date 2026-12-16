import React from 'react';
import Link from 'next/link';
import { PROTOCOLS } from '@/data/protocols';
import { Layers } from 'lucide-react';

const LEARN_LINKS = [
  { href: '/start', label: 'Start here path' },
  { href: '/layers', label: 'OSI & TCP/IP layers' },
  { href: '/labs', label: 'Packet & subnet lab' },
  { href: '/compare', label: 'Protocol comparison' },
  { href: '/quiz', label: 'Knowledge quizzes' },
  { href: '/dashboard', label: 'Learning dashboard' },
  { href: '/record', label: 'Learning record' },
];

const REFERENCE_LINKS = [
  { href: '/attacks', label: 'Attack library' },
  { href: '/reference', label: 'Reference registry' },
  { href: '/glossary', label: 'Glossary' },
  { href: '/standards', label: 'How to read an RFC' },
  { href: '/coverage', label: 'Coverage & scope' },
];

const CORE_LINKS = [
  { href: '/protocols/dns', label: 'DNS' },
  { href: '/protocols/tcp', label: 'TCP' },
  { href: '/protocols/arp', label: 'ARP' },
  { href: '/protocols/http', label: 'HTTP / HTTPS' },
  { href: '/protocols/mqtt', label: 'MQTT' },
  { href: '/protocols/coap', label: 'CoAP' },
  { href: '/protocols/websocket', label: 'WebSocket' },
  { href: '/protocols/tls', label: 'TLS 1.3' },
];

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: { href: string; label: string }[];
}) {
  return (
    <div>
      <h2 className="mb-3 font-mono text-[9px] uppercase tracking-[0.16em] text-console-dim">{title}</h2>
      <ul className="space-y-2">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="text-xs text-console-muted transition-colors hover:text-console-lime"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Footer() {
  return (
    <footer className="mt-20 border-t border-console-line bg-[#070b10]">
      <div className="mx-auto max-w-[1500px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-[1.7fr_1fr_1fr_1fr]">
          <div className="max-w-sm space-y-4">
            <Link href="/" className="flex items-center gap-2.5" aria-label="ProtoStack home">
              <span className="grid h-8 w-8 place-items-center border border-console-strong bg-console-raised text-console-lime">
                <Layers className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-base font-bold tracking-[-0.02em] text-console-text">ProtoStack</span>
            </Link>
            <p className="text-xs leading-relaxed text-console-muted">
              A free, open-source field guide to the protocols behind the internet. Every sandbox is labelled live or
              simulated, and nothing is fabricated to look real.
            </p>
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-console-dim">
              MIT licensed · progress stays in your browser
            </p>
          </div>

          <FooterColumn title="Learn" links={LEARN_LINKS} />
          <FooterColumn title="Reference" links={REFERENCE_LINKS} />

          <div>
            <h2 className="mb-3 font-mono text-[9px] uppercase tracking-[0.16em] text-console-dim">
              Core protocols
            </h2>
            <ul className="flex flex-wrap gap-1.5">
              {CORE_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-block border border-console-line bg-console-panel px-2 py-1 font-mono text-[10px] text-console-muted transition-colors hover:border-console-lime/40 hover:text-console-lime"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              href="/#protocols"
              className="mt-3 inline-block font-mono text-[10px] uppercase tracking-[0.1em] text-console-lime hover:text-lime-300"
            >
              All {PROTOCOLS.length} lessons →
            </Link>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-console-line pt-5 font-mono text-[10px] uppercase tracking-[0.1em] text-console-dim sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} ProtoStack · built with Next.js &amp; Tailwind</p>
          <p>No account · no ads · no tracking</p>
        </div>
      </div>
    </footer>
  );
}
