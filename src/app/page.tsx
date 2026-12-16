'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PROTOCOLS, CATEGORIES_META } from '@/data/protocols';
import { ATTACKS } from '@/data/attacks';
import { ATTACK_CATEGORIES } from '@/data/attackCategories';
import { REFERENCE_ENTRIES } from '@/data/reference';
import { GLOSSARY } from '@/data/glossary';
import { START_HERE_PATH } from '@/data/curriculum';
import { Protocol } from '@/types/protocol';
import ProtocolCard from '@/components/ProtocolCard';
import ContinueLearning from '@/components/ContinueLearning';
import HomeHandshake from '@/components/HomeHandshake';
import { useProgress } from '@/context/ProgressContext';
import { ArrowRight, Layers, Search, ShieldAlert, X } from 'lucide-react';

const OSI_LAYERS = [
  'all',
  'Application',
  'Presentation',
  'Session',
  'Transport',
  'Network',
  'Data Link',
  'Physical',
];

const POPULAR_SEARCHES = ['DNS', 'MQTT', '53', '443', '1883', 'TLS', 'TCP', 'IoT', 'RFC 791'];

const PATH_ROWS = START_HERE_PATH.flatMap((module) =>
  module.lessons.map((lesson) => {
    const protocol = PROTOCOLS.find((entry) => entry.slug === lesson.slug);
    return protocol
      ? {
          slug: protocol.slug,
          id: protocol.id,
          name: protocol.name,
          fullName: protocol.fullName,
          moduleTitle: module.title,
        }
      : null;
  }),
).filter(
  (row): row is { slug: string; id: string; name: string; fullName: string; moduleTitle: string } =>
    Boolean(row),
);

function matchesSearch(protocol: Protocol, query: string) {
  if (!query) return true;
  const q = query.toLowerCase().trim();
  const portStr = protocol.port ? protocol.port.toString().toLowerCase() : '';
  const rfcStr = protocol.rfc ? protocol.rfc.toLowerCase() : '';

  return (
    protocol.name.toLowerCase().includes(q) ||
    protocol.fullName.toLowerCase().includes(q) ||
    protocol.shortSummary.toLowerCase().includes(q) ||
    protocol.description.toLowerCase().includes(q) ||
    portStr.includes(q) ||
    rfcStr.includes(q) ||
    protocol.category.toLowerCase().includes(q) ||
    protocol.osiLayer.toLowerCase().includes(q) ||
    protocol.keyFeatures.some((feature) => feature.toLowerCase().includes(q)) ||
    protocol.useCases.some((useCase) => useCase.toLowerCase().includes(q))
  );
}

function Metric({
  label,
  value,
  unit,
  caption,
  percent,
}: {
  label: string;
  value: string;
  unit?: string;
  caption: string;
  percent?: number;
}) {
  return (
    <div className="bg-[#070b10] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-console-dim">
        <span>{label}</span>
        {unit && <span className="text-console-dim">{unit}</span>}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-console-text tabular-nums">{value}</p>
      {typeof percent === 'number' && (
        <div className="mt-2 h-1 bg-console-line" aria-hidden="true">
          <div className="h-full bg-console-lime" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
        </div>
      )}
      <p className="mt-2 text-[10px] leading-snug text-console-dim">{caption}</p>
    </div>
  );
}

export default function HomePage() {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedLayer, setSelectedLayer] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [featuredIndex, setFeaturedIndex] = useState(0);

  const { learnedProtocols, quizScores, attackScores, isLoaded } = useProgress();

  useEffect(() => {
    setFeaturedIndex(Math.floor(Date.now() / 86400000) % ATTACKS.length);
  }, []);

  const { filteredProtocols, isSearchingGlobally } = useMemo(() => {
    const query = searchQuery.trim();

    let filtered = PROTOCOLS.filter((protocol) => {
      const matchesCategory = selectedCategory === 'all' || protocol.category === selectedCategory;
      const matchesLayer = selectedLayer === 'all' || protocol.osiLayer === selectedLayer;
      return matchesCategory && matchesLayer && matchesSearch(protocol, query);
    });

    let searchingGlobally = false;

    // If the query has no matches in the active category/layer but matches globally, widen the search.
    if (query && filtered.length === 0 && (selectedCategory !== 'all' || selectedLayer !== 'all')) {
      const globalMatches = PROTOCOLS.filter((protocol) => matchesSearch(protocol, query));
      if (globalMatches.length > 0) {
        filtered = globalMatches;
        searchingGlobally = true;
      }
    }

    return { filteredProtocols: filtered, isSearchingGlobally: searchingGlobally };
  }, [selectedCategory, selectedLayer, searchQuery]);

  const learnedIds = useMemo(() => new Set(learnedProtocols), [learnedProtocols]);
  const pathLearned = PATH_ROWS.filter((row) => learnedIds.has(row.id)).length;
  const pathPercent = PATH_ROWS.length > 0 ? Math.round((pathLearned / PATH_ROWS.length) * 100) : 0;
  const nextPathIndex = PATH_ROWS.findIndex((row) => !learnedIds.has(row.id));

  const quizEntries = Object.values(quizScores);
  const quizAverage =
    quizEntries.length > 0
      ? Math.round(
          (quizEntries.reduce((sum, entry) => sum + entry.score / entry.total, 0) / quizEntries.length) * 100,
        )
      : null;

  const drillsScored = Object.keys(attackScores).length;

  const drillsPreview = useMemo(() => {
    const unscored = ATTACKS.filter((attack) => !attackScores[attack.id]);
    const source = unscored.length >= 3 ? unscored : ATTACKS;
    return source.slice(0, 3);
  }, [attackScores]);

  const featured = ATTACKS[featuredIndex] ?? ATTACKS[0];
  const featuredCategory = featured
    ? ATTACK_CATEGORIES.find((category) => category.id === featured.category)?.label ?? featured.category
    : '';

  const heroStats = [
    { label: 'Path position', value: isLoaded ? `${pathLearned}/${PATH_ROWS.length}` : '—' },
    { label: 'Lessons', value: `${PROTOCOLS.length}` },
    { label: 'Threat models', value: `${ATTACKS.length}` },
    { label: 'Glossary terms', value: `${GLOSSARY.length}` },
  ];

  return (
    <div className="pb-4">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-console-line">
        <div className="bg-grid-pattern pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-[1500px] gap-10 px-4 py-12 sm:px-6 lg:px-8 lg:py-16 xl:grid-cols-[1.06fr_0.94fr] xl:items-center">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-console-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-console-lime" aria-hidden="true" />
              Free / no account / progress stays local
            </p>

            <h1 className="mt-5 text-[2.65rem] font-bold leading-[0.98] tracking-[-0.045em] text-console-text sm:text-6xl">
              Watch the packet.
              <br />
              Then learn to <span className="text-console-lime">defend it.</span>
            </h1>

            <p className="mt-5 max-w-xl text-sm leading-relaxed text-console-muted sm:text-[15px]">
              {PROTOCOLS.length} step-by-step lessons, real header anatomy, and sandboxes that are explicitly
              labelled live or simulated. Every lesson pairs a packet flow with a defensive threat model — and
              contains no exploit code or payloads.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-2">
              <Link href="/start" className="btn-signal">
                Start the path
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link href="/attacks" className="btn-outline">
                <ShieldAlert className="h-3.5 w-3.5 text-console-amber" aria-hidden="true" />
                Open the attack lab
              </Link>
            </div>

            <dl className="mt-8 grid grid-cols-2 gap-4 border-t border-console-line pt-5 sm:grid-cols-4">
              {heroStats.map((stat) => (
                <div key={stat.label}>
                  <dt className="font-mono text-[9px] uppercase tracking-[0.12em] text-console-dim">
                    {stat.label}
                  </dt>
                  <dd className="mt-1 text-xl font-semibold tracking-[-0.02em] text-console-text tabular-nums">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <HomeHandshake />
        </div>
      </section>

      {/* Real local metrics. Nothing here is estimated. */}
      <section aria-label="Your local learning metrics" className="border-b border-console-line">
        <div className="mx-auto grid max-w-[1500px] grid-cols-2 gap-px bg-console-line sm:grid-cols-4">
          <Metric
            label="Path completion"
            value={isLoaded ? `${pathPercent}%` : '—'}
            unit={isLoaded ? `${pathLearned}/${PATH_ROWS.length}` : undefined}
            caption={
              isLoaded
                ? `${pathLearned} of ${PATH_ROWS.length} guided lessons marked learned`
                : 'Reading progress stored in this browser'
            }
            percent={isLoaded ? pathPercent : undefined}
          />
          <Metric
            label="Quiz best scores"
            value={quizAverage === null ? '—' : `${quizAverage}%`}
            unit={quizEntries.length > 0 ? `${quizEntries.length} quizzes` : undefined}
            caption={
              quizAverage === null
                ? 'No quiz attempts in this browser yet'
                : 'Average of your best score on each attempted quiz'
            }
            percent={quizAverage === null ? undefined : quizAverage}
          />
          <Metric
            label="Defender drills"
            value={isLoaded ? `${drillsScored}` : '—'}
            unit={`of ${ATTACKS.length}`}
            caption={
              isLoaded
                ? `${drillsScored} defensive scenarios scored, ${ATTACKS.length - drillsScored} still open`
                : 'Reading drill scores stored in this browser'
            }
            percent={isLoaded ? (drillsScored / ATTACKS.length) * 100 : undefined}
          />
          <Metric
            label="Reference cards"
            value={`${REFERENCE_ENTRIES.length}`}
            unit="cards"
            caption="Compact standards that do not have a full lesson yet"
          />
        </div>
      </section>

      {/* Curriculum and local state */}
      <section className="mx-auto grid max-w-[1500px] gap-5 px-4 py-10 sm:px-6 lg:px-8 xl:grid-cols-[1.45fr_0.55fr]">
        <div className="panel min-w-0 self-start">
          <div className="panel-head">
            <span className="label-mono">Curriculum / guided path</span>
            <Link
              href="/start"
              className="font-mono text-[10px] uppercase tracking-[0.08em] text-console-muted transition-colors hover:text-console-lime"
            >
              All {PATH_ROWS.length} lessons →
            </Link>
          </div>

          <table className="w-full border-collapse text-left">
            <caption className="sr-only">
              The first lessons of the guided path and their status in this browser
            </caption>
            <thead>
              <tr className="border-b border-console-line">
                <th scope="col" className="w-12 px-4 py-2 font-mono text-[9px] font-normal uppercase tracking-[0.12em] text-console-dim">
                  #
                </th>
                <th scope="col" className="px-2 py-2 font-mono text-[9px] font-normal uppercase tracking-[0.12em] text-console-dim">
                  Lesson
                </th>
                <th scope="col" className="hidden px-2 py-2 font-mono text-[9px] font-normal uppercase tracking-[0.12em] text-console-dim md:table-cell">
                  Module
                </th>
                <th scope="col" className="px-4 py-2 text-right font-mono text-[9px] font-normal uppercase tracking-[0.12em] text-console-dim">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {PATH_ROWS.slice(0, 7).map((row, index) => {
                const learned = learnedIds.has(row.id);
                const isNext = !learned && index === nextPathIndex;
                return (
                  <tr
                    key={row.slug}
                    className="border-b border-console-line/70 transition-colors last:border-0 hover:bg-white/[0.02]"
                  >
                    <td className="px-4 py-3 font-mono text-[10px] text-console-dim">
                      {String(index + 1).padStart(2, '0')}
                    </td>
                    <td className="px-2 py-3">
                      <Link
                        href={`/protocols/${row.slug}`}
                        className="text-xs font-semibold text-console-text transition-colors hover:text-console-lime"
                      >
                        {row.name}
                      </Link>
                      <span className="mt-0.5 block truncate font-mono text-[9px] text-console-dim">
                        {row.fullName}
                      </span>
                    </td>
                    <td className="hidden px-2 py-3 text-[10px] text-console-muted md:table-cell">
                      {row.moduleTitle}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`inline-block border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.06em] ${
                          learned
                            ? 'border-console-lime/30 text-console-lime'
                            : isNext
                              ? 'border-console-amber/30 text-console-amber'
                              : 'border-console-line text-console-dim'
                        }`}
                      >
                        {learned ? 'Complete' : isNext ? 'Next' : 'Open'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="flex items-center justify-between gap-3 border-t border-console-line px-4 py-2.5">
            <span className="font-mono text-[9px] text-console-dim">
              {isLoaded ? `${pathLearned} of ${PATH_ROWS.length} marked learned` : 'Local progress'}
            </span>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.08em] text-console-lime hover:text-lime-300"
            >
              Dashboard
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="space-y-5">
          <ContinueLearning />

          <section className="panel" aria-label="Defender drills">
            <div className="panel-head">
              <span className="label-mono">Defender drills</span>
              <Link
                href="/attacks"
                className="font-mono text-[10px] uppercase tracking-[0.08em] text-console-muted transition-colors hover:text-console-lime"
              >
                All {ATTACKS.length} →
              </Link>
            </div>
            <ul>
              {drillsPreview.map((attack) => {
                const score = attackScores[attack.id];
                const category = ATTACK_CATEGORIES.find((entry) => entry.id === attack.category)?.label;
                return (
                  <li key={attack.id}>
                    <Link
                      href={`/protocols/${attack.protocolSlug}#attacks`}
                      className="group flex items-center gap-3 border-b border-console-line/70 px-4 py-3 transition-colors last:border-0 hover:bg-white/[0.02]"
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center border border-console-line text-console-amber">
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-console-text transition-colors group-hover:text-console-lime">
                          {attack.name}
                        </span>
                        <span className="mt-0.5 block font-mono text-[9px] uppercase tracking-[0.06em] text-console-dim">
                          {category} · level {attack.difficulty}/3
                        </span>
                      </span>
                      <span className="font-mono text-[10px] text-console-dim">
                        {score ? `${score.score}/${score.total}` : '—'}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <p className="border-t border-console-line px-4 py-3 text-[10px] leading-relaxed text-console-dim">
              Defensive education only. Scenarios teach detection and mitigation; they contain no exploit code or
              payloads.
            </p>
          </section>
        </div>
      </section>

      {/* Protocol catalog */}
      <section id="protocols" className="mx-auto max-w-[1500px] px-4 pb-12 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-console-line pb-4">
          <div>
            <p className="label-mono">Protocol catalog</p>
            <h2 className="mt-1 text-2xl font-bold tracking-[-0.03em] text-console-text sm:text-3xl">
              Every lesson, one index
            </h2>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-console-dim">
            {PROTOCOLS.length} lessons · {REFERENCE_ENTRIES.length} reference cards
          </p>
        </div>

        <div className="mt-5 space-y-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
            <div className="relative w-full max-w-lg">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-console-lime" aria-hidden="true" />
              <input
                id="search-input"
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search protocol, port, RFC or layer…"
                aria-label="Search protocols"
                className="min-h-[40px] w-full border border-console-line bg-console-panel py-2 pl-9 pr-10 font-mono text-xs text-console-text placeholder:text-console-dim transition-colors focus:border-console-lime/60 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-console-muted hover:text-console-text"
                  title="Clear search"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="scroll-x flex items-center gap-2 pb-1 xl:ml-auto">
              <span className="flex shrink-0 items-center gap-1 font-mono text-[10px] uppercase tracking-[0.08em] text-console-dim">
                <Layers className="h-3 w-3" aria-hidden="true" />
                Layer
              </span>
              {OSI_LAYERS.map((layer) => (
                <button
                  key={layer}
                  type="button"
                  onClick={() => setSelectedLayer(layer)}
                  aria-pressed={selectedLayer === layer}
                  className={`min-h-[32px] shrink-0 border px-2 py-1 font-mono text-[10px] transition-colors ${
                    selectedLayer === layer
                      ? 'border-console-lime bg-console-lime font-semibold text-console-bg'
                      : 'border-console-line bg-console-panel text-console-muted hover:border-console-strong hover:text-console-text'
                  }`}
                >
                  {layer === 'all' ? 'All' : layer}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.08em] text-console-dim">
              Quick search
            </span>
            {POPULAR_SEARCHES.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setSearchQuery(term)}
                className="border border-console-line bg-console-panel px-2 py-1 font-mono text-[10px] text-console-muted transition-colors hover:border-console-strong hover:text-console-lime"
              >
                {term}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES_META.map((category) => {
              const active = selectedCategory === category.id && !isSearchingGlobally;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setSelectedCategory(category.id)}
                  aria-pressed={active}
                  className={`flex min-h-[32px] items-center gap-1.5 border px-2.5 py-1 text-[11px] transition-colors ${
                    active
                      ? 'border-console-lime bg-console-lime font-semibold text-console-bg'
                      : 'border-console-line bg-console-panel text-console-muted hover:border-console-strong hover:text-console-text'
                  }`}
                >
                  <span>{category.label}</span>
                  <span
                    className={`font-mono text-[9px] ${
                      active ? 'text-console-bg/70' : 'text-console-dim'
                    }`}
                  >
                    {category.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {isSearchingGlobally && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-console-amber/30 bg-console-amber/[0.05] px-3 py-2.5 text-[11px] text-console-amber">
            <span>
              No protocols in &quot;{selectedCategory}&quot; matched &quot;{searchQuery}&quot;. Showing{' '}
              <strong>{filteredProtocols.length} matches</strong> across all categories.
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSelectedLayer('all');
              }}
              className="shrink-0 font-mono text-[10px] uppercase tracking-[0.08em] underline underline-offset-2 hover:text-console-text"
            >
              Reset filters
            </button>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-b border-console-line pb-2 font-mono text-[10px] uppercase tracking-[0.06em] text-console-dim">
          <span>
            Showing <strong className="text-console-text">{filteredProtocols.length}</strong> of {PROTOCOLS.length}{' '}
            protocols
          </span>
          {(searchQuery || selectedCategory !== 'all' || selectedLayer !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
                setSelectedLayer('all');
              }}
              className="inline-flex items-center gap-1 text-console-lime hover:text-lime-300"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              Reset all filters
            </button>
          )}
        </div>

        {filteredProtocols.length > 0 ? (
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredProtocols.map((protocol) => (
              <ProtocolCard key={protocol.id} protocol={protocol} />
            ))}
          </div>
        ) : (
          <div className="mt-5 border border-dashed border-console-line bg-console-panel px-6 py-16 text-center">
            <Layers className="mx-auto h-8 w-8 text-console-dim" aria-hidden="true" />
            <h3 className="mt-3 text-sm font-bold text-console-text">
              No matching protocols found for &quot;{searchQuery}&quot;
            </h3>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-console-muted">
              Try a protocol name (DNS, MQTT, TCP), a standard port (53, 443, 1883), or an RFC number.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSelectedLayer('all');
                setSearchQuery('');
              }}
              className="mt-4 font-mono text-[10px] uppercase tracking-[0.08em] text-console-lime hover:text-lime-300"
            >
              Reset all filters
            </button>
          </div>
        )}
      </section>

      {/* Daily threat */}
      {featured && (
        <section className="mx-auto max-w-[1500px] px-4 pb-16 sm:px-6 lg:px-8">
          <div className="border border-console-line bg-console-panel">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-console-line px-4 py-2.5">
              <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-console-rose">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                Threat of the day
              </span>
              <Link
                href="/attacks"
                className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.08em] text-console-muted transition-colors hover:text-console-lime"
              >
                All {ATTACKS.length} scenarios
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[1fr_auto] lg:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <h2 className="text-xl font-bold tracking-[-0.03em] text-console-text sm:text-2xl">
                    {featured.name}
                  </h2>
                  <span className="border border-console-line px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-console-amber">
                    Teaching level {featured.difficulty}/3
                  </span>
                  <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-console-dim">
                    {featuredCategory}
                  </span>
                </div>
                <p className="mt-3 max-w-3xl text-sm leading-relaxed text-console-muted">{featured.summary}</p>
                <p className="mt-2 font-mono text-[10px] text-console-dim">
                  {featured.steps.length} defensive steps · detection and mitigation only
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/protocols/${featured.protocolSlug}#attacks`} className="btn-signal">
                  Open the scenario
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link href="/attacks" className="btn-outline">
                  Browse taxonomy
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
