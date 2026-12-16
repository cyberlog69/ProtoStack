'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Terminal,
} from 'lucide-react';
import {
  buildTcpSession,
  type TcpCondition,
  type TcpConnectionState,
} from '@/lib/tcp-session';

const CLIENT_ENDPOINT = '192.0.2.104:54321';
const SERVER_ENDPOINT = '198.51.100.34:80';
const DEFAULT_PAYLOAD = 'GET / HTTP/1.1';

function createIsn(): number {
  const range = 1_000_000;
  if (typeof crypto !== 'undefined') {
    if ('randomInt' in crypto && typeof crypto.randomInt === 'function') {
      return crypto.randomInt(range);
    }
    if ('getRandomValues' in crypto) {
      const maxUint32PlusOne = 0x1_0000_0000;
      const limit = Math.floor(maxUint32PlusOne / range) * range;
      const buffer = new Uint32Array(1);
      while (true) {
        crypto.getRandomValues(buffer);
        const value = buffer[0];
        if (value < limit) {
          return value % range;
        }
      }
    }
  }
  return Math.floor(Math.random() * range);
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    Boolean(target.closest('input, textarea, select, button, a, summary, [contenteditable="true"]'))
  );
}

function stateTone(state: TcpConnectionState): string {
  if (state === 'ESTABLISHED') return 'border-console-lime/50 bg-console-lime/10 text-console-lime';
  if (state === 'TIME_WAIT') return 'border-console-cyan/40 bg-console-cyan/10 text-console-cyan';
  if (state === 'CLOSED' || state === 'LISTEN') {
    return 'border-console-line bg-console-bg text-console-muted';
  }
  return 'border-console-amber/40 bg-console-amber/10 text-console-amber';
}

const CONDITION_LABELS: Record<TcpCondition, string> = {
  clean: 'Clean path',
  'drop-syn-ack': 'Drop first SYN-ACK (client retransmits SYN)',
  'drop-data': 'Drop first data segment (client retransmits data)',
};

export default function TcpSandbox() {
  // Deterministic first render so the server and client markup match. Random
  // per-session ISNs are applied after hydration.
  const [clientSeq, setClientSeq] = useState(1000);
  const [serverSeq, setServerSeq] = useState(5000);
  const [condition, setCondition] = useState<TcpCondition>('clean');
  const [payload, setPayload] = useState(DEFAULT_PAYLOAD);
  const [eventIndex, setEventIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setClientSeq(createIsn());
    setServerSeq(createIsn());
  }, []);

  const session = useMemo(
    () => buildTcpSession(clientSeq, serverSeq, payload, condition),
    [clientSeq, serverSeq, payload, condition],
  );
  const events = session.events;

  useEffect(() => {
    setEventIndex(0);
    setIsPlaying(false);
  }, [condition, payload]);

  const goToEvent = useCallback(
    (index: number) => {
      setIsPlaying(false);
      setEventIndex(Math.max(0, Math.min(events.length - 1, index)));
    },
    [events.length],
  );

  const handlePrev = useCallback(() => {
    goToEvent(eventIndex - 1);
  }, [eventIndex, goToEvent]);

  const handleNext = useCallback(() => {
    goToEvent(eventIndex + 1);
  }, [eventIndex, goToEvent]);

  const handleReset = useCallback(() => {
    setEventIndex(0);
    setIsPlaying(false);
    setClientSeq(createIsn());
    setServerSeq(createIsn());
  }, []);

  const handlePlayToggle = useCallback(() => {
    if (eventIndex >= events.length - 1) {
      setEventIndex(0);
      setIsPlaying(true);
      return;
    }
    setIsPlaying((previous) => !previous);
  }, [eventIndex, events.length]);

  useEffect(() => {
    if (!isPlaying) return;
    if (eventIndex >= events.length - 1) {
      setIsPlaying(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setEventIndex((previous) => Math.min(events.length - 1, previous + 1));
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [eventIndex, events.length, isPlaying]);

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

  const safeIndex = Math.min(eventIndex, events.length - 1);
  const currentEvent = events[safeIndex];
  const fromLabel = currentEvent.from === 'client' ? 'Client' : 'Server';
  const toLabel = currentEvent.to === 'client' ? 'Client' : 'Server';

  return (
    <div
      ref={panelRef}
      tabIndex={0}
      aria-label="TCP session sandbox"
      className="overflow-hidden rounded-2xl border border-console-line bg-console-panel focus:outline-none focus-visible:ring-2 focus-visible:ring-console-lime/60"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-console-line px-5 py-4">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 text-base font-bold text-console-text">
            <Terminal className="h-4 w-4 text-console-lime" aria-hidden="true" />
            TCP Connection Sandbox
            <span className="border border-console-amber/40 bg-console-amber/10 px-2 py-0.5 font-mono text-[10px] font-normal uppercase tracking-[0.08em] text-console-amber">
              Simulated
            </span>
          </h3>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-console-muted">
            Walk through connection setup, data transfer with acknowledgements, optional loss recovery, and the
            four-way teardown. Sequence numbers are generated for this session; state transitions and sequence
            arithmetic follow the TCP model. No packets are sent.
          </p>
          <p className="mt-1 font-mono text-[10px] text-console-dim">
            Endpoints use documentation addresses (192.0.2.0/24, 198.51.100.0/24).
          </p>
        </div>

        <span className="hidden items-center gap-1.5 border border-console-line bg-console-bg px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-console-dim sm:inline-flex">
          Focus panel: ← → Space
        </span>
      </div>

      {/* Scenario inputs */}
      <div className="grid gap-3 border-b border-console-line bg-console-bg/50 px-5 py-4 md:grid-cols-[0.9fr_1.1fr]">
        <div>
          <label htmlFor="tcp-condition" className="label-mono block">
            Simulated network condition
          </label>
          <select
            id="tcp-condition"
            value={condition}
            onChange={(event) => setCondition(event.target.value as TcpCondition)}
            className="mt-1.5 min-h-[40px] w-full border border-console-line bg-console-panel px-3 py-2 font-mono text-xs text-console-text focus:border-console-lime/60 focus:outline-none"
          >
            {(Object.keys(CONDITION_LABELS) as TcpCondition[]).map((value) => (
              <option key={value} value={value}>
                {CONDITION_LABELS[value]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="tcp-payload" className="label-mono block">
              Application payload (UTF-8)
            </label>
            <span className="font-mono text-[10px] text-console-dim">{session.payloadLength} B</span>
          </div>
          <input
            id="tcp-payload"
            type="text"
            value={payload}
            maxLength={120}
            onChange={(event) => setPayload(event.target.value)}
            placeholder="Type a payload to see sequence numbers advance"
            className="mt-1.5 min-h-[40px] w-full border border-console-line bg-console-panel px-3 py-2 font-mono text-xs text-console-text placeholder:text-console-dim focus:border-console-lime/60 focus:outline-none"
          />
        </div>
      </div>

      {/* Playback controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-console-line px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrev}
            disabled={safeIndex === 0}
            aria-label="Previous event"
            title="Previous event (Left Arrow)"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center border border-console-line bg-console-panel text-console-muted transition-colors hover:border-console-strong hover:text-console-text disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handlePlayToggle}
            aria-label={isPlaying ? 'Pause session' : 'Play session'}
            className="inline-flex min-h-[40px] items-center gap-1.5 border border-console-lime bg-console-lime px-4 py-2 text-xs font-bold text-console-bg transition-colors hover:bg-lime-300"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                {safeIndex >= events.length - 1 ? 'Replay' : 'Play'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleNext}
            disabled={safeIndex >= events.length - 1}
            aria-label="Next event"
            title="Next event (Right Arrow)"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center border border-console-line bg-console-panel text-console-muted transition-colors hover:border-console-strong hover:text-console-text disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset session with new initial sequence numbers"
            title="Reset session and generate new ISNs"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center border border-console-line bg-console-panel text-console-muted transition-colors hover:border-console-strong hover:text-console-text"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-console-dim">
          Event <span className="text-console-text">{safeIndex + 1}</span> / {events.length}
        </div>
      </div>

      <div className="grid lg:grid-cols-[1.15fr_0.85fr]">
        {/* State + current event */}
        <div className="border-b border-console-line p-5 lg:border-b-0 lg:border-r">
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  key: 'client' as const,
                  label: 'Client',
                  endpoint: CLIENT_ENDPOINT,
                  isn: session.clientIsn,
                  state: currentEvent.clientState,
                },
                {
                  key: 'server' as const,
                  label: 'Server',
                  endpoint: SERVER_ENDPOINT,
                  isn: session.serverIsn,
                  state: currentEvent.serverState,
                },
              ] as const
            ).map((endpoint) => (
              <div key={endpoint.key} className="border border-console-line bg-console-bg p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-mono text-[10px] font-bold uppercase tracking-[0.1em] ${
                      endpoint.key === 'client' ? 'text-console-lime' : 'text-console-cyan'
                    }`}
                  >
                    {endpoint.label}
                  </span>
                  <span className="font-mono text-[10px] text-console-dim">{endpoint.endpoint}</span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-console-dim">
                    State
                  </span>
                  <span
                    className={`border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] ${stateTone(
                      endpoint.state,
                    )}`}
                  >
                    {endpoint.state}
                  </span>
                </div>
                <p className="mt-2 font-mono text-[10px] text-console-dim">
                  ISN <span className="text-console-text">{endpoint.isn}</span>
                </p>
              </div>
            ))}
          </div>

          <div className="mt-4 border border-console-line bg-console-bg" aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-console-line px-4 py-2">
              <span className="label-mono">{currentEvent.phase}</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {currentEvent.lost && (
                  <span className="inline-flex items-center gap-1 border border-rose-500/40 bg-rose-500/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.06em] text-rose-300">
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    Lost in transit
                  </span>
                )}
                {currentEvent.retransmission && (
                  <span className="border border-console-amber/40 bg-console-amber/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.06em] text-console-amber">
                    Retransmission
                  </span>
                )}
                <span className="font-mono text-[10px] text-console-dim">
                  Event {safeIndex + 1}
                </span>
              </div>
            </div>

            <div className="space-y-3 p-4">
              {currentEvent.kind === 'segment' && currentEvent.from && currentEvent.to && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-base font-bold text-console-text">{currentEvent.title}</h4>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-console-muted">
                    <span className={currentEvent.from === 'client' ? 'text-console-lime' : 'text-console-cyan'}>
                      {fromLabel}
                    </span>
                    <ArrowRight className="h-3 w-3 text-console-dim" aria-hidden="true" />
                    <span className={currentEvent.to === 'client' ? 'text-console-lime' : 'text-console-cyan'}>
                      {toLabel}
                    </span>
                  </span>
                </div>
              )}

              {currentEvent.kind === 'notice' && (
                <h4 className="text-base font-bold text-console-text">{currentEvent.title}</h4>
              )}

              {currentEvent.kind === 'segment' && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      ['Flags', currentEvent.flags ?? '—'],
                      ['Seq', currentEvent.seq === null ? '—' : String(currentEvent.seq)],
                      ['Ack', currentEvent.ack === null ? '—' : String(currentEvent.ack)],
                      ['Payload', `${currentEvent.length} B`],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="border border-console-line bg-console-panel px-2.5 py-2">
                      <span className="block font-mono text-[9px] uppercase tracking-[0.1em] text-console-dim">
                        {label}
                      </span>
                      <span className="mt-0.5 block font-mono text-xs font-bold text-console-text">{value}</span>
                    </div>
                  ))}
                </div>
              )}

              {currentEvent.payloadPreview && (
                <div className="border border-console-line bg-console-panel px-3 py-2 font-mono text-[11px] text-console-muted">
                  <span className="text-console-dim">Payload: </span>
                  <span className="whitespace-pre-wrap break-all text-console-text">
                    {currentEvent.payloadPreview}
                  </span>
                </div>
              )}

              <p className="text-sm leading-relaxed text-console-muted">{currentEvent.note}</p>
            </div>
          </div>
        </div>

        {/* Event timeline */}
        <div className="p-5">
          <p className="label-mono">Session timeline</p>
          <ol className="mt-3 max-h-[420px] divide-y divide-console-line/70 overflow-y-auto border border-console-line bg-console-bg">
            {events.map((event, index) => {
              const active = index === safeIndex;
              return (
                <li key={event.id}>
                  <button
                    type="button"
                    onClick={() => goToEvent(index)}
                    aria-current={active ? 'step' : undefined}
                    className={`flex w-full items-start gap-2.5 px-3 py-2 text-left transition-colors ${
                      active ? 'bg-console-lime/[0.07]' : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    <span
                      className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                        event.lost
                          ? 'bg-rose-400'
                          : event.retransmission
                            ? 'bg-console-amber'
                            : event.kind === 'notice'
                              ? 'bg-console-cyan'
                              : 'bg-console-lime'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span
                          className={`truncate text-xs font-semibold ${
                            active ? 'text-console-lime' : 'text-console-text'
                          }`}
                        >
                          {String(index + 1).padStart(2, '0')} · {event.title}
                        </span>
                        {event.kind === 'segment' && (
                          <span className="shrink-0 font-mono text-[9px] text-console-dim">
                            {event.from === 'client' ? 'C→S' : 'S→C'}
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate font-mono text-[10px] text-console-dim">
                        {event.kind === 'segment'
                          ? `Seq ${event.seq ?? '—'} · Ack ${event.ack ?? '—'} · Len ${event.length}`
                          : 'Timer event · no segment on the wire'}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-[10px] leading-relaxed text-console-dim">
            The timeline is generated from your chosen network condition and payload. Tap any event to inspect the
            resulting TCP state on both endpoints.
          </p>
        </div>
      </div>
    </div>
  );
}
