'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

const STEPS = [
  {
    flag: 'SYN',
    route: 'client → server',
    detail: 'The client picks an initial sequence number and advertises options such as window scale and maximum segment size.',
  },
  {
    flag: 'SYN-ACK',
    route: 'server → client',
    detail: 'The server acknowledges that sequence number, chooses its own, and confirms the options it supports.',
  },
  {
    flag: 'ACK',
    route: 'client → server',
    detail: 'The client acknowledges the server. The connection is open and application data can start to flow.',
  },
];

/**
 * A teaching model of the three-way handshake, not captured traffic. The
 * sequence values are deliberately simple and labelled as examples.
 */
export default function HomeHandshake() {
  const [selected, setSelected] = useState(0);
  const step = STEPS[selected];

  return (
    <section
      className="panel console-glow mx-auto w-full max-w-2xl xl:max-w-none"
      aria-label="TCP handshake teaching model"
    >
      <div className="panel-head">
        <span className="label-mono">
          TCP handshake <span className="text-console-dim">/ 3-way</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="border border-console-amber/30 bg-console-amber/[0.06] px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-console-amber">
            Simulated
          </span>
          <span className="hidden border border-console-line px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-console-dim sm:inline">
            Teaching model
          </span>
        </span>
      </div>

      <div className="p-4">
        <svg
          viewBox="0 0 460 186"
          className="h-auto w-full"
          role="img"
          aria-label="Three-way TCP handshake between a client and a server: SYN, SYN-ACK, ACK"
        >
          <defs>
            <marker id="handshake-lime" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#b8f36b" />
            </marker>
            <marker id="handshake-cyan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#5bd6e8" />
            </marker>
          </defs>

          <text x="18" y="12" fill="#6d8090" fontFamily="Consolas, monospace" fontSize="8" letterSpacing="1.4">CLIENT</text>
          <text x="382" y="12" fill="#6d8090" fontFamily="Consolas, monospace" fontSize="8" letterSpacing="1.4">SERVER</text>
          <path d="M62 22V172M398 22V172" stroke="#2b3d49" strokeWidth="1" strokeDasharray="2 4" />

          <g opacity={selected === 0 ? 1 : 0.3}>
            <circle cx="62" cy="22" r="3" fill="#b8f36b" />
            <path d="M62 56H390" stroke="#b8f36b" strokeWidth="1.3" markerEnd="url(#handshake-lime)" />
            <text x="74" y="48" fill="#b8f36b" fontFamily="Consolas, monospace" fontSize="9">SYN</text>
            <text x="320" y="48" fill="#6d8090" fontFamily="Consolas, monospace" fontSize="8">seq = 0</text>
          </g>

          <g opacity={selected === 1 ? 1 : 0.3}>
            <circle cx="398" cy="22" r="3" fill="#5bd6e8" />
            <path d="M398 100H70" stroke="#5bd6e8" strokeWidth="1.3" markerEnd="url(#handshake-cyan)" />
            <text x="300" y="92" fill="#5bd6e8" fontFamily="Consolas, monospace" fontSize="9">SYN-ACK</text>
            <text x="74" y="92" fill="#6d8090" fontFamily="Consolas, monospace" fontSize="8">seq = 0, ack = 1</text>
          </g>

          <g opacity={selected === 2 ? 1 : 0.3}>
            <path d="M62 144H390" stroke="#b8f36b" strokeWidth="1.3" markerEnd="url(#handshake-lime)" />
            <text x="74" y="136" fill="#b8f36b" fontFamily="Consolas, monospace" fontSize="9">ACK</text>
            <text x="338" y="136" fill="#6d8090" fontFamily="Consolas, monospace" fontSize="8">ack = 1</text>
          </g>

          <text x="62" y="172" fill="#6d8090" fontFamily="Consolas, monospace" fontSize="7.5" letterSpacing="0.6">
            ESTABLISHED — APPLICATION DATA MAY FLOW
          </text>
        </svg>

        <div className="mt-3 border-t border-console-line pt-3">
          <div className="flex flex-wrap gap-1">
            {STEPS.map((item, index) => (
              <button
                key={item.flag}
                type="button"
                onClick={() => setSelected(index)}
                aria-pressed={selected === index}
                className={`min-h-[32px] border px-2.5 py-1 font-mono text-[10px] transition-colors ${
                  selected === index
                    ? 'border-console-lime/50 bg-console-lime/[0.08] text-console-lime'
                    : 'border-console-line text-console-muted hover:border-console-strong hover:text-console-text'
                }`}
              >
                {String(index + 1).padStart(2, '0')} {item.flag}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-console-muted">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-console-dim">
              {step.route}
            </span>
            <span className="mx-1.5 text-console-line" aria-hidden="true">/</span>
            {step.detail}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-console-line px-4 py-2.5">
        <span className="font-mono text-[9px] text-console-dim">
          Sequence values are examples, not captured traffic.
        </span>
        <Link
          href="/protocols/tcp"
          className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.08em] text-console-lime hover:text-lime-300"
        >
          TCP lesson
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
