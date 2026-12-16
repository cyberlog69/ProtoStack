'use client';

import React from 'react';
import Link from 'next/link';
import { PROTOCOLS } from '@/data/protocols';
import { START_HERE_PATH } from '@/data/curriculum';
import { useProgress } from '@/context/ProgressContext';
import { ArrowRight, CheckCircle2, Play, ScrollText } from 'lucide-react';

const PATH_LESSONS = START_HERE_PATH.flatMap((module) =>
  module.lessons.map((lesson) => {
    const protocol = PROTOCOLS.find((entry) => entry.slug === lesson.slug);
    return protocol ? { slug: protocol.slug, name: protocol.name, moduleTitle: module.title } : null;
  }),
).filter((lesson): lesson is { slug: string; name: string; moduleTitle: string } => Boolean(lesson));

export default function ContinueLearning() {
  const { learnedProtocols, isLoaded } = useProgress();

  if (!isLoaded) return null;

  const learnedIds = new Set(learnedProtocols);
  const learnedFlags = PATH_LESSONS.map((lesson) => {
    const protocol = PROTOCOLS.find((entry) => entry.slug === lesson.slug);
    return protocol ? learnedIds.has(protocol.id) : false;
  });
  const learnedCount = learnedFlags.filter(Boolean).length;
  const nextIndex = learnedFlags.findIndex((learned) => !learned);
  const nextLesson = nextIndex >= 0 ? PATH_LESSONS[nextIndex] : null;
  const percent = PATH_LESSONS.length > 0 ? Math.round((learnedCount / PATH_LESSONS.length) * 100) : 0;

  return (
    <section aria-label="Continue learning" className="panel">
      <div className="panel-head">
        <span className="label-mono">Continue / guided path</span>
        <span className="font-mono text-[10px] text-console-lime">{percent}%</span>
      </div>

      <div className="p-4 sm:p-5">
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-console-dim">
          {nextLesson
            ? `Lesson ${nextIndex + 1} of ${PATH_LESSONS.length} · ${nextLesson.moduleTitle}`
            : `${PATH_LESSONS.length} of ${PATH_LESSONS.length} lessons marked learned`}
        </p>

        <h2 className="mt-2 flex items-start gap-2 text-xl font-bold tracking-[-0.03em] text-console-text">
          {nextLesson ? (
            nextLesson.name
          ) : (
            <>
              <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-console-lime" aria-hidden="true" />
              <span>Path complete</span>
            </>
          )}
        </h2>

        <p className="mt-1 text-xs leading-relaxed text-console-muted">
          {nextLesson
            ? `Pick up where you left off. ${learnedCount} of ${PATH_LESSONS.length} path lessons are marked learned in this browser.`
            : 'Every path lesson is marked learned. Continue with the wider catalog or check your knowledge.'}
        </p>

        <div
          className="mt-4 flex gap-1"
          role="progressbar"
          aria-label="Guided path progress"
          aria-valuemin={0}
          aria-valuemax={PATH_LESSONS.length}
          aria-valuenow={learnedCount}
        >
          {learnedFlags.map((learned, index) => (
            <span
              key={PATH_LESSONS[index].slug}
              className={`h-1.5 flex-1 ${learned ? 'bg-console-lime' : 'bg-console-line'}`}
            />
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Link
            href={nextLesson ? `/protocols/${nextLesson.slug}` : '/coverage'}
            className="btn-signal flex-1 sm:flex-none"
          >
            {nextLesson ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            {nextLesson ? 'Resume lesson' : 'Browse what is next'}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link href="/record" className="btn-outline">
            <ScrollText className="h-3.5 w-3.5" aria-hidden="true" />
            My record
          </Link>
        </div>
      </div>
    </section>
  );
}
