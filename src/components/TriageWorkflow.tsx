'use client';

import React, { useMemo, useState } from 'react';
import { Bell, Check, Clock, Copy, Crosshair, ExternalLink, ListTree, ShieldCheck, Tag } from 'lucide-react';
import type { AttackScenario } from '@/data/attacks';
import { attackCategory } from '@/data/attackCategories';
import { attackPhase } from '@/data/attackPhases';
import { mitreTechnique } from '@/data/mitre';

type StageId = 'triage' | 'investigate' | 'scope' | 'attribute' | 'decide';

const STAGES: { id: StageId; label: string; question: string; icon: React.ReactNode }[] = [
  {
    id: 'triage',
    label: 'Triage',
    question: 'What fired, and what is the first clue?',
    icon: <Bell className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  {
    id: 'investigate',
    label: 'Investigate',
    question: 'What is the order of events across log sources?',
    icon: <ListTree className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  {
    id: 'scope',
    label: 'Scope',
    question: 'What is exposed if the precondition holds?',
    icon: <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  {
    id: 'attribute',
    label: 'Attribute',
    question: 'Which reviewed technique does this resemble?',
    icon: <Tag className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  {
    id: 'decide',
    label: 'Decide',
    question: 'Which control removes the precondition?',
    icon: <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />,
  },
];

interface TriageWorkflowProps {
  attack: AttackScenario;
}

/**
 * A five-stage SOC triage loop rendered from the authored scenario data. It
 * invents no alerts, timestamps or scores: offsets only encode step order and
 * telemetry sources are generic examples mapped from the attack category.
 */
export default function TriageWorkflow({ attack }: TriageWorkflowProps) {
  const [stage, setStage] = useState<StageId>('investigate');
  const [copied, setCopied] = useState(false);

  const category = attackCategory(attack.category);

  const timeline = useMemo(() => {
    const sources = attackCategory(attack.category)?.telemetry ?? [];
    return attack.steps.map((step, index) => ({
      step,
      index,
      offset: `T+${String(index * 2).padStart(2, '0')}:00`,
      source: sources[index % sources.length] ?? 'No source mapped',
    }));
  }, [attack.category, attack.steps]);

  const buildBrief = () =>
    [
      'INCIDENT BRIEF — authored ProtoStack scenario, not a live alert',
      attack.name,
      `Category: ${category?.label ?? attack.category}`,
      '',
      'Summary',
      attack.summary,
      '',
      'Timeline (relative offsets encode order only; not observed timestamps)',
      ...timeline.map(
        ({ step, offset, source }) =>
          `${offset} [${attackPhase(step.phase)?.label ?? step.phase}] ${step.title} — source: ${source}\n  signal: ${step.detection}`,
      ),
      '',
      'Impact if unmitigated',
      attack.impact,
      '',
      'Reviewed techniques',
      attack.mitreIds.length > 0
        ? attack.mitreIds.map((id) => `${id}${mitreTechnique(id) ? ` ${mitreTechnique(id)?.name}` : ''}`).join('; ')
        : 'None published for this scenario',
      '',
      'Controls',
      ...attack.mitigations.map((mitigation, index) => `${index + 1}. ${mitigation}`),
    ].join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildBrief());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/70 overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 px-4 py-3">
        <div className="space-y-0.5">
          <h5 className="text-xs font-bold text-white">Defender triage workflow</h5>
          <p className="text-[10px] text-slate-400">
            The same scenario walked through triage → investigate → scope → attribute → decide.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[10px] font-mono text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
        >
          {copied ? (
            <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
          ) : (
            <Copy className="h-3 w-3" aria-hidden="true" />
          )}
          {copied ? 'Brief copied' : 'Copy brief'}
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Triage stages"
        className="scroll-x flex gap-1 border-b border-slate-800 bg-slate-950 px-4 py-2"
      >
        {STAGES.map((entry) => {
          const active = entry.id === stage;
          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              id={`triage-tab-${entry.id}`}
              aria-selected={active}
              aria-controls={`triage-panel-${entry.id}`}
              onClick={() => setStage(entry.id)}
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                active
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              {entry.icon}
              {entry.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`triage-panel-${stage}`}
        aria-labelledby={`triage-tab-${stage}`}
        className="p-4 space-y-3"
      >
        <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
          {STAGES.find((entry) => entry.id === stage)?.question}
        </p>

        {stage === 'triage' && (
          <div className="space-y-3">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
              <span className="block text-[10px] font-mono uppercase tracking-wider text-slate-500">Alert summary</span>
              <p className="mt-1 text-xs leading-relaxed text-slate-200">{attack.summary}</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-slate-500">
                  First observable signal
                </span>
                <p className="mt-1 font-mono text-[11px] leading-relaxed text-cyan-200">{attack.steps[0]?.detection}</p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-slate-500">Category</span>
                <p className="mt-1 text-xs text-slate-200">{category?.label ?? attack.category}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{category?.description}</p>
              </div>
            </div>
            <p className="text-[10px] leading-relaxed text-slate-500">
              Authored scenario text, not a received alert. No severity score or event count is invented for it.
            </p>
          </div>
        )}

        {stage === 'investigate' && (
          <div className="space-y-3">
            <ol className="space-y-2">
              {timeline.map(({ step, index, offset, source }) => {
                const phase = attackPhase(step.phase);
                return (
                  <li key={`${step.title}-${index}`} className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-amber-300">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {offset}
                      </span>
                      {phase && (
                        <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase ${phase.color}`}>
                          {phase.label}
                        </span>
                      )}
                      <span className="text-[11px] font-bold text-white">{step.title}</span>
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-slate-400">Likely source: {source}</p>
                    <p className="mt-1 font-mono text-[11px] leading-relaxed text-slate-200">{step.detection}</p>
                  </li>
                );
              })}
            </ol>
            <p className="text-[10px] leading-relaxed text-slate-500">
              Offsets only encode step order; they are placeholders, not observed timestamps. Log sources are generic
              examples mapped from the attack category — your environment may collect the same signal elsewhere.
            </p>
          </div>
        )}

        {stage === 'scope' && (
          <div className="space-y-3">
            <div className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-3">
              <span className="block text-[10px] font-mono uppercase tracking-wider text-rose-300">Impact if unmitigated</span>
              <p className="mt-1 text-xs leading-relaxed text-slate-200">{attack.impact}</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
              <span className="block text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Precondition the attacker needs
              </span>
              <p className="mt-1 text-xs leading-relaxed text-slate-200">{attack.steps[0]?.description}</p>
            </div>
            <p className="text-[10px] leading-relaxed text-slate-500">
              Scope the assets that share that precondition — the same segment, trust domain or configuration. This
              scenario documents the class of impact; it does not assert a live blast radius.
            </p>
          </div>
        )}

        {stage === 'attribute' && (
          <div className="space-y-3">
            {attack.mitreIds.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {attack.mitreIds.map((id) => (
                  <a
                    key={id}
                    href={`https://attack.mitre.org/techniques/${id.replace('.', '/')}/`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-violet-500/40 bg-violet-500/10 px-2 py-1 font-mono text-[10px] text-violet-300 transition-colors hover:bg-violet-500/20"
                  >
                    <span>{id}</span>
                    {mitreTechnique(id) && <span className="text-violet-200/80">{mitreTechnique(id)?.name}</span>}
                    <ExternalLink className="h-2.5 w-2.5 opacity-60" aria-hidden="true" />
                  </a>
                ))}
              </div>
            ) : (
              <p className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs leading-relaxed text-slate-300">
                No MITRE ATT&amp;CK technique is mapped for this scenario. Use the category —{' '}
                <span className="text-slate-100">{category?.label ?? attack.category}</span> — as the attribution hint
                and compare behaviour with the timeline before naming a technique.
              </p>
            )}
            <p className="text-[10px] leading-relaxed text-slate-500">
              Mappings are reviewed for this scenario only. Attribution is a hypothesis until the evidence in your own
              logs supports it.
            </p>
          </div>
        )}

        {stage === 'decide' && (
          <div className="space-y-3">
            <ol className="space-y-2">
              {attack.mitigations.map((mitigation, index) => (
                <li
                  key={mitigation}
                  className={`flex items-start gap-2 rounded-lg border p-3 text-xs leading-relaxed ${
                    index === 0
                      ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-100'
                      : 'border-slate-800 bg-slate-900/70 text-slate-300'
                  }`}
                >
                  <span className="mt-0.5 shrink-0 font-mono text-[10px] text-slate-500">{index + 1}</span>
                  <span>
                    {mitigation}
                    {index === 0 && (
                      <span className="ml-2 font-mono text-[9px] uppercase tracking-wider text-emerald-300">
                        removes the precondition
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
            <p className="text-[10px] leading-relaxed text-slate-500">
              Validation order: confirm the first control blocks the precondition in your configuration, then verify the
              remaining controls still emit the detection signals above.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
