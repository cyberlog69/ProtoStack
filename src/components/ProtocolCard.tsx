'use client';

import React from 'react';
import Link from 'next/link';
import { Protocol } from '@/types/protocol';
import { getLayerColor, getCategoryBadge, getDifficultyBadge, getTierBadge } from '@/lib/utils';
import { getCoverage } from '@/data/coverage';
import { ArrowRight, Terminal, Shield, Cpu, Network, Globe } from 'lucide-react';

interface ProtocolCardProps {
  protocol: Protocol;
}

export default function ProtocolCard({ protocol }: ProtocolCardProps) {
  const catBadge = getCategoryBadge(protocol.category);
  const layerBadge = getLayerColor(protocol.osiLayer);
  const coverage = getCoverage(protocol.slug);
  const tierBadge = coverage ? getTierBadge(coverage.tier) : null;
  const difficultyBadge = coverage ? getDifficultyBadge(coverage.difficulty) : null;

  const getCategoryIcon = () => {
    switch (protocol.category) {
      case 'iot':
        return <Cpu className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />;
      case 'security':
        return <Shield className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />;
      case 'network':
        return <Network className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />;
      default:
        return <Globe className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />;
    }
  };

  return (
    <article className="glow-card group flex h-full flex-col border border-console-line bg-console-panel p-5 hover:border-console-strong hover:bg-console-raised">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`flex items-center gap-1.5 border px-2 py-0.5 text-[10px] font-semibold ${catBadge.color}`}>
            {getCategoryIcon()}
            {catBadge.label}
          </span>
          {tierBadge && (
            <span className={`border px-1.5 py-0.5 font-mono text-[9px] ${tierBadge.color}`}>
              {tierBadge.label}
            </span>
          )}
        </div>

        <span className={`border px-1.5 py-0.5 font-mono text-[9px] ${layerBadge}`}>
          {protocol.osiLayer}
        </span>
      </div>

      <div className="flex items-baseline gap-2">
        <h3 className="text-lg font-bold tracking-[-0.02em] text-console-text transition-colors group-hover:text-console-lime">
          {protocol.name}
        </h3>
        {protocol.port && (
          <span className="font-mono text-[10px] text-console-dim">port {protocol.port}</span>
        )}
      </div>
      <p className="mt-1 truncate font-mono text-[10px] uppercase tracking-[0.06em] text-console-dim">
        {protocol.fullName}
      </p>

      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-console-muted">
        {protocol.shortSummary}
      </p>

      <div className="mb-5 mt-4 space-y-1.5">
        {protocol.keyFeatures.slice(0, 2).map((feature, index) => (
          <div key={index} className="flex items-center gap-2 text-[11px] text-console-muted">
            <span className="h-1 w-1 shrink-0 bg-console-lime" aria-hidden="true" />
            <span className="truncate">{feature}</span>
          </div>
        ))}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-console-line pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 font-mono text-[10px] text-console-dim">
            <Terminal className="h-3 w-3 text-console-lime" aria-hidden="true" />
            {protocol.interactiveSteps.length} steps
          </span>
          {difficultyBadge && (
            <span className={`border px-1.5 py-0.5 font-mono text-[9px] ${difficultyBadge.color}`}>
              {difficultyBadge.label}
            </span>
          )}
        </div>

        <Link
          href={`/protocols/${protocol.slug}`}
          className="inline-flex min-h-[34px] items-center gap-1.5 border border-transparent px-2 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-console-lime transition-colors hover:border-console-lime/40 hover:bg-console-lime/[0.06]"
          aria-label={`Open ${protocol.name} lesson`}
        >
          <span>Open</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
