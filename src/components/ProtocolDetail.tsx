'use client';

import React from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Protocol } from '@/types/protocol';
import { getLayerColor, getCategoryBadge, getDifficultyBadge, getTierBadge } from '@/lib/utils';
import { useProgress } from '@/context/ProgressContext';
import type { AttackScenario } from '@/data/attacks';
import AttackLab from '@/components/AttackLab';
import Encapsulation3D from '@/components/scene3d/Encapsulation3D';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Activity,
  Terminal,
  Check,
  X,
  Globe,
  Bookmark,
  CheckCircle2,
  Compass,
  ShieldAlert,
} from 'lucide-react';

const InteractiveVisualizer = dynamic(() => import('@/components/InteractiveVisualizer'), {
  loading: () => <div className="h-72 rounded-2xl border border-slate-800 bg-slate-900/60 animate-pulse" />,
});

const DnsSandbox = dynamic(() => import('@/components/sandboxes/DnsSandbox'), {
  loading: () => <SandboxSkeleton />,
});
const MqttSandbox = dynamic(() => import('@/components/sandboxes/MqttSandbox'), {
  loading: () => <SandboxSkeleton />,
});
const TcpSandbox = dynamic(() => import('@/components/sandboxes/TcpSandbox'), {
  loading: () => <SandboxSkeleton />,
});
const HttpSandbox = dynamic(() => import('@/components/sandboxes/HttpSandbox'), {
  loading: () => <SandboxSkeleton />,
});
const WebSocketSandbox = dynamic(() => import('@/components/sandboxes/WebSocketSandbox'), {
  loading: () => <SandboxSkeleton />,
});
const GenericSandbox = dynamic(() => import('@/components/sandboxes/GenericSandbox'), {
  loading: () => <SandboxSkeleton />,
});
const QuizSection = dynamic(() => import('@/components/QuizSection'), {
  loading: () => <div className="h-48 rounded-2xl border border-slate-800 bg-slate-900/60 animate-pulse" />,
});

function SandboxSkeleton() {
  return <div className="h-64 rounded-2xl border border-slate-800 bg-slate-900/60 animate-pulse" />;
}

export interface PathLessonInfo {
  position: number;
  total: number;
  moduleTitle: string;
  previous: { slug: string; name: string } | null;
  next: { slug: string; name: string } | null;
}

interface ProtocolDetailProps {
  protocol: Protocol;
  previousProtocol: { slug: string; name: string } | null;
  nextProtocol: { slug: string; name: string } | null;
  tier: string | null;
  difficulty: string | null;
  lastReviewed: string | null;
  prerequisites: { slug: string; name: string }[];
  attacks: AttackScenario[];
  attackDistractors: string[];
  pathLesson: PathLessonInfo | null;
}

export default function ProtocolDetail({
  protocol,
  previousProtocol,
  nextProtocol,
  tier,
  difficulty,
  lastReviewed,
  prerequisites,
  attacks,
  attackDistractors,
  pathLesson,
}: ProtocolDetailProps) {
  const { toggleLearned, toggleBookmark, isLearned, isBookmarked } = useProgress();

  const learned = isLearned(protocol.id);
  const bookmarked = isBookmarked(protocol.id);
  const catBadge = getCategoryBadge(protocol.category);
  const layerBadge = getLayerColor(protocol.osiLayer);
  const tierBadge = tier ? getTierBadge(tier) : null;
  const difficultyBadge = difficulty ? getDifficultyBadge(difficulty) : null;

  const renderSandbox = () => {
    switch (protocol.liveSandboxType) {
      case 'dns-resolver':
        return <DnsSandbox />;
      case 'mqtt-broker':
        return <MqttSandbox />;
      case 'tcp-handshake':
        return <TcpSandbox />;
      case 'http-client':
        return <HttpSandbox />;
      case 'websocket-chat':
        return <WebSocketSandbox />;
      default:
        return <GenericSandbox protocol={protocol} />;
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
      {/* Top Navigation & Breadcrumbs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <Link
          href="/#protocols"
          className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to all protocols</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => toggleBookmark(protocol.id)}
            aria-pressed={bookmarked}
            className={`px-3 py-2 rounded-lg border text-xs font-mono flex items-center gap-1.5 transition-all min-h-[38px] ${
              bookmarked
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Bookmark this protocol"
          >
            <Bookmark className={`w-3.5 h-3.5 ${bookmarked ? 'fill-current' : ''}`} aria-hidden="true" />
            <span>{bookmarked ? 'Bookmarked' : 'Bookmark'}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleLearned(protocol.id)}
            aria-pressed={learned}
            className={`px-3 py-2 rounded-lg border text-xs font-mono flex items-center gap-1.5 transition-all min-h-[38px] ${
              learned
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Mark as learned"
          >
            <CheckCircle2 className={`w-3.5 h-3.5 ${learned ? 'text-emerald-400' : ''}`} aria-hidden="true" />
            <span>{learned ? 'Learned' : 'Mark Learned'}</span>
          </button>

          {previousProtocol && (
            <Link
              href={`/protocols/${previousProtocol.slug}`}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 hover:border-slate-700 flex items-center gap-1 font-mono min-h-[38px]"
            >
              <ArrowLeft className="w-3 h-3" aria-hidden="true" />
              <span>{previousProtocol.name}</span>
            </Link>
          )}
          {nextProtocol && (
            <Link
              href={`/protocols/${nextProtocol.slug}`}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 hover:border-slate-700 flex items-center gap-1 font-mono min-h-[38px]"
            >
              <span>{nextProtocol.name}</span>
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      {/* Protocol Header Banner */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className={`text-xs font-semibold px-3 py-1 rounded-full border ${catBadge.color}`}>
            {catBadge.label}
          </span>
          {tierBadge && (
            <span className={`text-xs font-mono px-2.5 py-1 rounded-md border ${tierBadge.color}`}>
              {`${tierBadge.label} track`}
            </span>
          )}
          {difficultyBadge && (
            <span className={`text-xs font-mono px-2.5 py-1 rounded-md border ${difficultyBadge.color}`}>
              {difficultyBadge.label}
            </span>
          )}
          <span className={`text-xs font-mono px-2.5 py-1 rounded-md border ${layerBadge}`}>
            OSI: {protocol.osiLayer} Layer
          </span>
          {protocol.port && (
            <span className="text-xs font-mono px-2.5 py-1 rounded-md bg-slate-900 border border-slate-800 text-slate-300">
              Default Port: {protocol.port}
            </span>
          )}
          {protocol.rfc && (
            <span className="text-xs font-mono px-2.5 py-1 rounded-md bg-slate-900 border border-slate-800 text-slate-400">
              Standard: {protocol.rfc}
            </span>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline gap-3">
            <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight">
              {protocol.name}
            </h1>
            <span className="text-base sm:text-lg text-indigo-400 font-mono font-medium">
              — {protocol.fullName}
            </span>
          </div>
          <p className="text-base text-slate-300 max-w-3xl leading-relaxed">
            {protocol.description}
          </p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-400">
            {prerequisites.length > 0 ? (
              <span>
                Read first:{' '}
                {prerequisites.map((prerequisite, index) => (
                  <span key={prerequisite.slug}>
                    {index > 0 && ', '}
                    <Link href={`/protocols/${prerequisite.slug}`} className="text-cyan-300 hover:underline">
                      {prerequisite.name}
                    </Link>
                  </span>
                ))}
              </span>
            ) : (
              <span className="text-emerald-300">No prerequisites — a valid entry point.</span>
            )}
            {lastReviewed && <span className="font-mono text-slate-500">Content reviewed {lastReviewed}</span>}
          </div>
        </div>
      </div>

      {pathLesson && (
        <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Compass className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-indigo-200">
                On the Start Here path · Lesson {pathLesson.position} of {pathLesson.total}
              </p>
              <p className="text-[11px] text-slate-400">{pathLesson.moduleTitle}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {pathLesson.previous && (
              <Link
                href={`/protocols/${pathLesson.previous.slug}`}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-300 hover:border-slate-700 hover:text-white transition-colors min-h-[36px]"
              >
                <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                {pathLesson.previous.name}
              </Link>
            )}
            {pathLesson.next ? (
              <Link
                href={`/protocols/${pathLesson.next.slug}`}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-indigo-600/20 border border-indigo-500/40 text-[11px] font-mono text-indigo-200 hover:bg-indigo-600 hover:text-white transition-colors min-h-[36px]"
              >
                {pathLesson.next.name}
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </Link>
            ) : (
              <Link
                href="/start"
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-[11px] font-mono text-emerald-200 hover:bg-emerald-600 hover:text-white transition-colors min-h-[36px]"
              >
                Path complete
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      )}

      {/* SECTION 1: Interactive Animated Visualizer */}
      <section className="space-y-4">
        <SectionHeading
          icon={<Activity className="w-4 h-4 text-indigo-400" aria-hidden="true" />}
          iconClassName="bg-indigo-600/20 border-indigo-500/30"
          title={`Interactive Session: How ${protocol.name} Works`}
          subtitle="Step through the packet exchange sequence between nodes."
        />
        <InteractiveVisualizer protocol={protocol} />
      </section>

      {/* SECTION 2: Live Sandbox Example */}
      <section className="space-y-4">
        <SectionHeading
          icon={<Terminal className="w-4 h-4 text-emerald-400" aria-hidden="true" />}
          iconClassName="bg-emerald-600/20 border-emerald-500/30"
          title="Interactive Execution Sandbox"
          subtitle={`Interact with a live or clearly-labelled simulated instance of ${protocol.name}.`}
        />
        <Encapsulation3D protocol={protocol} />
        {renderSandbox()}
      </section>

      {/* SECTION 3: Threat Model & Attack Simulation */}
      {attacks.length > 0 && (
        <section id="attacks" className="space-y-4 scroll-mt-24">
          <SectionHeading
            icon={<ShieldAlert className="w-4 h-4 text-rose-400" aria-hidden="true" />}
            iconClassName="bg-rose-600/20 border-rose-500/30"
            title="Threat Model & Attack Simulation"
            subtitle="How this protocol is attacked in practice, what defenders can see, and which control stops it."
          />
          <AttackLab protocolName={protocol.name} protocolSlug={protocol.slug} attacks={attacks} distractors={attackDistractors} />
        </section>
      )}

      {/* SECTION 4: Deep Dive Theory & Specs */}
      <section className="space-y-6">
        <SectionHeading
          icon={<BookOpen className="w-4 h-4 text-cyan-400" aria-hidden="true" />}
          iconClassName="bg-cyan-600/20 border-cyan-500/30"
          title="Protocol Specification & Architecture"
          subtitle="Key characteristics, real-world deployment patterns, and trade-offs."
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <InfoList title="Core Technical Features" icon={<Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />} items={protocol.keyFeatures} dotClassName="bg-indigo-500" />
          <InfoList title="Real-World Use Cases" icon={<Globe className="w-4 h-4 text-cyan-400" aria-hidden="true" />} items={protocol.useCases} dotClassName="bg-cyan-500" />
          <InfoList title="Advantages & Strengths" icon={<Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />} items={protocol.pros} dotClassName="bg-emerald-400" />
          <InfoList title="Limitations & Vulnerabilities" icon={<X className="w-4 h-4 text-rose-400" aria-hidden="true" />} items={protocol.cons} dotClassName="bg-rose-400" />
        </div>
      </section>

      {/* SECTION 4: Quiz & Knowledge Check */}
      <section>
        <QuizSection questions={protocol.quiz} protocolName={protocol.name} protocolId={protocol.id} />
      </section>

      {pathLesson?.next && (
        <section className="rounded-2xl border border-indigo-500/30 bg-indigo-950/30 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Compass className="w-4 h-4 text-indigo-300" aria-hidden="true" />
              Next on the Start Here path
            </h2>
            <p className="text-xs text-slate-400">
              Lesson {pathLesson.position + 1} of {pathLesson.total}: {pathLesson.next.name}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Link
              href="/start"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300 hover:border-slate-700 transition-colors min-h-[38px]"
            >
              Back to the path
            </Link>
            <Link
              href={`/protocols/${pathLesson.next.slug}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors min-h-[38px]"
            >
              Continue: {pathLesson.next.name}
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

function SectionHeading({
  icon,
  iconClassName,
  title,
  subtitle,
}: {
  icon: React.ReactNode;
  iconClassName: string;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <div className={`w-7 h-7 shrink-0 rounded-lg border flex items-center justify-center ${iconClassName}`}>
        {icon}
      </div>
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-white text-balance">{title}</h2>
        <p className="text-xs text-slate-400">{subtitle}</p>
      </div>
    </div>
  );
}

function InfoList({
  title,
  icon,
  items,
  dotClassName,
}: {
  title: string;
  icon: React.ReactNode;
  items: string[];
  dotClassName: string;
}) {
  return (
    <div className="p-6 rounded-2xl border border-slate-800 bg-slate-900/60 space-y-4">
      <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono flex items-center gap-2">
        {icon}
        {title}
      </h3>
      <ul className="space-y-2.5">
        {items.map((item, index) => (
          <li key={index} className="text-xs text-slate-300 flex items-start gap-2.5">
            <span className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${dotClassName}`} />
            <span className="leading-relaxed">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
