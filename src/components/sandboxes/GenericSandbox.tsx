'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Protocol } from '@/types/protocol';
import { crc32Hex, hexDump } from '@/lib/hex';
import {
  ArrowRight,
  Binary,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pause,
  Play,
  RotateCcw,
  Terminal,
} from 'lucide-react';

function isInteractiveTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    Boolean(target.closest('input, textarea, select, button, a, summary, [contenteditable="true"]'))
  );
}

function formatValue(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

function buildTranscript(protocol: Protocol): string {
  const blocks = protocol.interactiveSteps.map((step) => {
    const lines = [
      `Step ${step.step}: ${step.title}`,
      `  Flow: ${step.actorSource} -> ${step.actorTarget}`,
    ];

    if (step.packetInfo) {
      lines.push(`  Packet: ${step.packetInfo.type}`);
      lines.push(`  Summary: ${step.packetInfo.summary}`);
      const fields = Object.entries(step.packetInfo.payload ?? {});
      if (fields.length > 0) {
        lines.push(
          `  Fields: ${fields.map(([key, value]) => `${key}=${formatValue(value)}`).join(', ')}`,
        );
      }
    }

    lines.push(`  Description: ${step.description}`);
    lines.push(`  Explanation: ${step.explanation}`);
    return lines.join('\n');
  });

  return [
    `ProtoStack - ${protocol.name} simulated session transcript`,
    'Stored teaching model, not a live capture. Byte previews are UTF-8 JSON of the model fields.',
    '',
    blocks.join('\n\n'),
  ].join('\n');
}

export default function GenericSandbox({ protocol }: { protocol: Protocol }) {
  const steps = protocol.interactiveSteps;
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setStepIndex(0);
    setIsPlaying(false);
    setCopyState('idle');
  }, [protocol.id]);

  const goToStep = useCallback(
    (index: number) => {
      setIsPlaying(false);
      setStepIndex(Math.max(0, Math.min(steps.length - 1, index)));
    },
    [steps.length],
  );

  const handleNext = useCallback(() => {
    if (stepIndex < steps.length - 1) goToStep(stepIndex + 1);
  }, [goToStep, stepIndex, steps.length]);

  const handlePrev = useCallback(() => {
    if (stepIndex > 0) goToStep(stepIndex - 1);
  }, [goToStep, stepIndex]);

  const handleReset = useCallback(() => {
    setIsPlaying(false);
    setStepIndex(0);
  }, []);

  const handlePlayToggle = useCallback(() => {
    if (steps.length <= 1) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (stepIndex >= steps.length - 1) {
      setStepIndex(0);
    }
    setIsPlaying(true);
  }, [isPlaying, stepIndex, steps.length]);

  useEffect(() => {
    if (!isPlaying || steps.length <= 1) return;
    if (stepIndex >= steps.length - 1) {
      setIsPlaying(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setStepIndex((previous) => Math.min(steps.length - 1, previous + 1));
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [isPlaying, stepIndex, steps.length]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isInteractiveTarget(event.target)) return;

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        handleNext();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        handlePrev();
      } else if (event.key === ' ') {
        event.preventDefault();
        handlePlayToggle();
      }
    };

    panel.addEventListener('keydown', handleKeyDown);
    return () => panel.removeEventListener('keydown', handleKeyDown);
  }, [handleNext, handlePrev, handlePlayToggle]);

  const transcript = useMemo(() => buildTranscript(protocol), [protocol]);

  const handleCopyTranscript = async () => {
    try {
      await navigator.clipboard.writeText(transcript);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  if (steps.length === 0) {
    return (
      <div className="panel p-6 text-sm text-console-muted">
        No simulated interaction steps are defined for {protocol.name} yet.
      </div>
    );
  }

  const currentStep = steps[Math.min(stepIndex, steps.length - 1)];
  const payload = currentStep.packetInfo?.payload ?? {};
  const payloadEntries = Object.entries(payload);
  const payloadJson = JSON.stringify(payload);
  const payloadBytes = payloadEntries.length > 0 ? new TextEncoder().encode(payloadJson).byteLength : 0;
  const checksum = payloadEntries.length > 0 ? crc32Hex(payloadJson) : null;
  const hexLines = payloadEntries.length > 0 ? hexDump(payloadJson, 128) : [];

  const sourceActor = protocol.actors.find((actor) => actor.id === currentStep.actorSource);
  const targetActor = protocol.actors.find((actor) => actor.id === currentStep.actorTarget);
  const packet = currentStep.packetInfo;

  return (
    <div
      ref={panelRef}
      tabIndex={0}
      aria-label={`${protocol.name} simulated session console`}
      className="overflow-hidden rounded-2xl border border-console-line bg-console-panel focus:outline-none focus-visible:ring-2 focus-visible:ring-console-lime/60"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-console-line px-5 py-4">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 text-base font-bold text-console-text">
            <Terminal className="h-4 w-4 text-console-lime" aria-hidden="true" />
            {protocol.name} Session Simulator
            <span className="border border-console-amber/40 bg-console-amber/10 px-2 py-0.5 font-mono text-[10px] font-normal uppercase tracking-[0.08em] text-console-amber">
              Simulated
            </span>
          </h3>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-console-muted">
            Steps through the stored {steps.length}-step {protocol.name} model in your browser. No packets leave
            this page; the byte preview is generated from the model fields for illustration, not captured traffic.
          </p>
        </div>

        <span className="hidden items-center gap-1.5 border border-console-line bg-console-bg px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-console-dim sm:inline-flex">
          Focus panel: ← → Space
        </span>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-console-line bg-console-bg/60 px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrev}
            disabled={stepIndex === 0}
            aria-label="Previous step"
            title="Previous step (Left Arrow)"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center border border-console-line bg-console-panel text-console-muted transition-colors hover:border-console-strong hover:text-console-text disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handlePlayToggle}
            disabled={steps.length <= 1}
            aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
            className="inline-flex min-h-[40px] items-center gap-1.5 border border-console-lime bg-console-lime px-4 py-2 text-xs font-bold text-console-bg transition-colors hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                {stepIndex >= steps.length - 1 ? 'Replay' : 'Play'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleNext}
            disabled={stepIndex >= steps.length - 1}
            aria-label="Next step"
            title="Next step (Right Arrow)"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center border border-console-line bg-console-panel text-console-muted transition-colors hover:border-console-strong hover:text-console-text disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset simulation"
            title="Reset to step 1"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center border border-console-line bg-console-panel text-console-muted transition-colors hover:border-console-strong hover:text-console-text"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.08em] text-console-dim">
          <span>
            Step <span className="text-console-text">{stepIndex + 1}</span> / {steps.length}
          </span>
          <span className="flex gap-1" aria-hidden="true">
            {steps.map((step, index) => (
              <span
                key={step.step}
                className={`h-1.5 w-4 ${index <= stepIndex ? 'bg-console-lime' : 'bg-console-line'}`}
              />
            ))}
          </span>
        </div>
      </div>

      {/* Timeline */}
      <div className="scroll-x flex gap-1.5 border-b border-console-line bg-console-bg px-5 py-2.5">
        {steps.map((step, index) => {
          const active = index === stepIndex;
          const complete = index < stepIndex;
          return (
            <button
              key={step.step}
              type="button"
              onClick={() => goToStep(index)}
              aria-current={active ? 'step' : undefined}
              aria-label={`Go to step ${step.step}: ${step.title}`}
              title={step.title}
              className={`flex min-h-[30px] shrink-0 items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] transition-colors ${
                active
                  ? 'border-console-lime bg-console-lime font-bold text-console-bg'
                  : complete
                    ? 'border-console-lime/30 bg-console-lime/5 text-console-lime'
                    : 'border-console-line bg-console-panel text-console-dim hover:border-console-strong hover:text-console-text'
              }`}
            >
              {complete ? (
                <Check className="h-3 w-3" aria-hidden="true" />
              ) : (
                <span className="opacity-70">{String(step.step).padStart(2, '0')}</span>
              )}
              <span className="max-w-[160px] truncate">{step.title}</span>
            </button>
          );
        })}
      </div>

      {/* Stage + inspector */}
      <div className="grid gap-0 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="border-b border-console-line p-5 lg:border-b-0 lg:border-r" aria-live="polite">
          <p className="label-mono">
            Step {String(currentStep.step).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}
          </p>
          <h4 className="mt-1 text-lg font-bold tracking-[-0.02em] text-console-text">{currentStep.title}</h4>

          {/* Actors */}
          <div className="mt-4 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {protocol.actors.map((actor) => {
                const isSource = actor.id === currentStep.actorSource;
                const isTarget = actor.id === currentStep.actorTarget;
                const address = isSource
                  ? packet?.source
                  : isTarget
                    ? packet?.destination
                    : undefined;

                return (
                  <div
                    key={actor.id}
                    className={`min-w-0 flex-1 basis-[130px] border px-3 py-2 ${
                      isSource
                        ? 'border-console-lime/60 bg-console-lime/[0.06]'
                        : isTarget
                          ? 'border-console-cyan/50 bg-console-cyan/[0.05]'
                          : 'border-console-line bg-console-bg/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate text-[11px] font-bold ${
                          isSource
                            ? 'text-console-lime'
                            : isTarget
                              ? 'text-console-cyan'
                              : 'text-console-muted'
                        }`}
                      >
                        {actor.label}
                      </span>
                      {isSource && (
                        <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.08em] text-console-lime">
                          Sends
                        </span>
                      )}
                      {isTarget && (
                        <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.08em] text-console-cyan">
                          Receives
                        </span>
                      )}
                    </div>
                    <span className="mt-0.5 block truncate font-mono text-[10px] text-console-dim">
                      {address || actor.id}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border border-console-line bg-console-bg px-3 py-2 font-mono text-[10px] text-console-muted">
              <span className="text-console-lime">{sourceActor?.label ?? currentStep.actorSource}</span>
              <ArrowRight className="h-3 w-3 text-console-dim" aria-hidden="true" />
              <span className="text-console-cyan">{targetActor?.label ?? currentStep.actorTarget}</span>
              {packet && (
                <>
                  <span className="text-console-dim">·</span>
                  <span className="text-console-text">{packet.type}</span>
                </>
              )}
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <p className="label-mono">What happens</p>
              <p className="mt-1.5 text-sm leading-relaxed text-console-muted">{currentStep.description}</p>
            </div>
            <div className="border border-console-line bg-console-bg p-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-console-cyan">
                Why it matters
              </p>
              <p className="mt-1 text-xs leading-relaxed text-console-muted">{currentStep.explanation}</p>
            </div>
            {packet?.summary && (
              <p className="font-mono text-[11px] leading-relaxed text-console-muted">
                <span className="text-console-dim">Model summary: </span>
                {packet.summary}
              </p>
            )}
          </div>
        </div>

        {/* Inspector */}
        <div className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="label-mono">Model packet fields</p>
            {packet && (
              <span className="font-mono text-[10px] text-console-dim">
                {payloadEntries.length} field{payloadEntries.length === 1 ? '' : 's'}
              </span>
            )}
          </div>

          {packet && payloadEntries.length > 0 ? (
            <div className="mt-3 overflow-x-auto border border-console-line">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">Model payload fields for this step</caption>
                <thead className="border-b border-console-line bg-console-bg font-mono text-[10px] uppercase tracking-[0.08em] text-console-dim">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-normal">
                      Field
                    </th>
                    <th scope="col" className="px-3 py-2 font-normal">
                      Value
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-console-line/70">
                  {payloadEntries.map(([key, value]) => (
                    <tr key={key}>
                      <th scope="row" className="whitespace-nowrap px-3 py-2 font-mono text-[11px] font-normal text-console-dim">
                        {key}
                      </th>
                      <td className="break-all px-3 py-2 font-mono text-[11px] text-console-text">
                        {formatValue(value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-3 border border-dashed border-console-line bg-console-bg px-3 py-4 text-xs text-console-dim">
              This step does not carry model payload fields.
            </p>
          )}

          <div className="mt-4 border border-console-line bg-console-bg">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-console-line px-3 py-2 font-mono text-[10px] text-console-dim">
              <span className="inline-flex items-center gap-1.5">
                <Binary className="h-3 w-3 text-console-lime" aria-hidden="true" />
                Derived byte preview
              </span>
              {checksum && (
                <span className="text-console-cyan">
                  {payloadBytes} B · CRC32 {checksum}
                </span>
              )}
            </div>

            {checksum ? (
              <div className="space-y-2 p-3">
                <div className="overflow-x-auto font-mono text-[10px] leading-relaxed text-console-muted">
                  {hexLines.map((line) => (
                    <div key={line.offset} className="whitespace-pre">
                      <span className="text-console-lime">{line.offset}</span>
                      {'  '}
                      {line.hex}
                      {'  '}
                      <span className="text-console-dim">{line.ascii}</span>
                    </div>
                  ))}
                </div>
                <p className="border-t border-console-line pt-2 text-[10px] leading-relaxed text-console-dim">
                  UTF-8 JSON of this step&apos;s model fields. This is an illustrative preview generated in the
                  browser, not a wire-format encoder or captured packet.
                </p>
              </div>
            ) : (
              <p className="p-3 text-xs text-console-dim">
                Nothing to encode for this step because it has no model fields.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Transcript */}
      <div className="border-t border-console-line bg-console-bg/50 px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-console-dim">
            Session transcript · stored model, no live capture
          </p>
          <button
            type="button"
            onClick={() => void handleCopyTranscript()}
            className="inline-flex min-h-[32px] items-center gap-1.5 border border-console-line bg-console-panel px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.06em] text-console-muted transition-colors hover:border-console-strong hover:text-console-lime"
          >
            {copyState === 'copied' ? (
              <Check className="h-3 w-3 text-console-lime" aria-hidden="true" />
            ) : (
              <Copy className="h-3 w-3" aria-hidden="true" />
            )}
            {copyState === 'copied' ? 'Copied' : 'Copy transcript'}
          </button>
        </div>
        {copyState === 'failed' && (
          <p role="status" className="mt-2 text-[11px] text-console-amber">
            Clipboard access is unavailable in this browser. Open the transcript below and copy it manually.
          </p>
        )}
        <details className="group mt-2">
          <summary className="cursor-pointer font-mono text-[10px] uppercase tracking-[0.06em] text-console-muted hover:text-console-lime">
            Show full transcript
          </summary>
          <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap border border-console-line bg-console-panel p-3 font-mono text-[10px] leading-relaxed text-console-muted">
            {transcript}
          </pre>
        </details>
      </div>
    </div>
  );
}
