'use client';

import React, { useState } from 'react';
import { Binary, Check, Copy } from 'lucide-react';
import { fieldForOffset, type HexField } from '@/lib/header-fields';

interface AnnotatedHexProps {
  bytes: Uint8Array;
  fields: HexField[];
  label: string;
  footer?: string;
}

const BYTES_PER_ROW = 16;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join(' ');
}

function printable(byte: number): string {
  return byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : '.';
}

/**
 * A hex dump where every byte belongs to a named field. Hovering or focusing a
 * field highlights its exact bytes, and hovering a byte names its field. The
 * field list carries the same information as text, so the grid stays out of the
 * accessibility tree.
 */
export default function AnnotatedHex({ bytes, fields, label, footer }: AnnotatedHexProps) {
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const activeId = hoverId ?? pinnedId;
  const active = fields.find((field) => field.id === activeId) ?? null;

  const activeRange = new Set<number>();
  if (active && active.end >= active.start) {
    for (let offset = active.start; offset <= active.end; offset += 1) activeRange.add(offset);
  }

  const rows: { offset: number; values: number[] }[] = [];
  for (let offset = 0; offset < bytes.length; offset += BYTES_PER_ROW) {
    rows.push({ offset, values: Array.from(bytes.slice(offset, offset + BYTES_PER_ROW)) });
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${label}\n${toHex(bytes)}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="border border-console-line bg-console-bg">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-console-line px-3 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-console-dim">
        <span className="inline-flex items-center gap-1.5">
          <Binary className="h-3 w-3 text-console-lime" aria-hidden="true" />
          {label} · {bytes.length} B
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex min-h-[28px] items-center gap-1 border border-console-line bg-console-panel px-2 py-1 text-[10px] text-console-muted transition-colors hover:border-console-strong hover:text-console-lime"
        >
          {copied ? (
            <Check className="h-3 w-3 text-console-lime" aria-hidden="true" />
          ) : (
            <Copy className="h-3 w-3" aria-hidden="true" />
          )}
          {copied ? 'Copied' : 'Copy hex'}
        </button>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <ul
          className="divide-y divide-console-line border-b border-console-line lg:border-b-0 lg:border-r"
          aria-label={`${label} field map`}
        >
          {fields.map((field) => {
            const isActive = activeId === field.id;
            const range =
              field.end >= field.start
                ? field.start === field.end
                  ? `byte ${field.start}`
                  : `bytes ${field.start}–${field.end}`
                : 'no bytes';

            return (
              <li key={field.id}>
                <button
                  type="button"
                  onMouseEnter={() => setHoverId(field.id)}
                  onMouseLeave={() => setHoverId(null)}
                  onFocus={() => setHoverId(field.id)}
                  onBlur={() => setHoverId(null)}
                  onClick={() => setPinnedId((current) => (current === field.id ? null : field.id))}
                  aria-pressed={pinnedId === field.id}
                  className={`w-full px-3 py-2 text-left transition-colors ${
                    isActive ? 'bg-console-lime/10' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className={`font-mono text-[11px] font-bold ${isActive ? 'text-console-lime' : 'text-console-text'}`}>
                      {field.name}
                    </span>
                    <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-console-dim">{range}</span>
                  </span>
                  <span className="mt-0.5 block break-anywhere font-mono text-[11px] text-console-cyan">{field.value}</span>
                  <span className="mt-0.5 block text-[10px] leading-snug text-console-dim">{field.note}</span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="scroll-x p-3 font-mono text-[10px] leading-relaxed" onMouseLeave={() => setHoverId(null)} aria-hidden="true">
          {rows.map((row) => (
            <div key={row.offset} className="flex items-baseline gap-2 whitespace-nowrap">
              <span className="shrink-0 text-console-lime">{row.offset.toString(16).padStart(4, '0')}</span>
              <span className="flex gap-[2px]">
                {row.values.map((value, index) => {
                  const offset = row.offset + index;
                  const owner = fieldForOffset(fields, offset);
                  const highlighted = activeRange.has(offset);
                  return (
                    <span
                      key={offset}
                      title={owner ? `${owner.name}: ${owner.value}` : undefined}
                      onMouseEnter={() => setHoverId(owner?.id ?? null)}
                      className={`inline-flex h-5 w-[1.55rem] items-center justify-center border ${
                        highlighted
                          ? 'border-console-lime bg-console-lime font-bold text-console-bg'
                          : active
                            ? 'border-transparent text-console-dim'
                            : 'border-transparent text-console-muted'
                      }`}
                    >
                      {value.toString(16).padStart(2, '0')}
                    </span>
                  );
                })}
              </span>
              <span className="ml-auto pl-3 text-console-dim">{row.values.map(printable).join('')}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-console-line px-3 py-2 text-[10px] leading-relaxed" aria-live="polite">
        {active ? (
          <span className="font-mono text-console-muted">
            <span className="font-bold text-console-lime">{active.name}</span>
            {' · '}
            {active.start === active.end ? `byte ${active.start}` : `bytes ${active.start}–${active.end}`}
            {' · '}
            <span className="text-console-cyan">{active.value}</span>
          </span>
        ) : (
          <span className="text-console-dim">
            Hover or focus a field to highlight its bytes, or hover a byte to name its field. Click a field to pin it.
          </span>
        )}
      </div>

      <p className="border-t border-console-line px-3 py-2 text-[10px] leading-relaxed text-console-dim">
        {footer ??
          'Built locally from your inputs in the browser. Nothing is transmitted, and no value is copied from a capture.'}
      </p>
    </div>
  );
}
