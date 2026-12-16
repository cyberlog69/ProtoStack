'use client';

import React, { useState } from 'react';
import { Search, Globe, Clock, CheckCircle2, AlertTriangle, Server } from 'lucide-react';

const RECORD_TYPES = ['A', 'AAAA', 'MX', 'TXT', 'CNAME', 'NS'] as const;
type RecordType = (typeof RECORD_TYPES)[number];

const RECORD_TYPE_INFO: Record<RecordType, { summary: string; example: string }> = {
  A: {
    summary: 'Maps a hostname to one or more 32-bit IPv4 addresses.',
    example: 'example.com. 300 IN A 203.0.113.10',
  },
  AAAA: {
    summary: 'Maps a hostname to 128-bit IPv6 addresses. A hostname with only A records can legitimately have no AAAA answer.',
    example: 'example.com. 300 IN AAAA 2001:db8::10',
  },
  MX: {
    summary: 'Names the mail exchangers for a domain, each with a preference value (lower is preferred first).',
    example: 'example.com. 300 IN MX 10 mail.example.com.',
  },
  TXT: {
    summary: 'Carries arbitrary text records, commonly used for SPF, DKIM, DMARC and domain verification.',
    example: 'example.com. 300 IN TXT "v=spf1 -all"',
  },
  CNAME: {
    summary: 'Aliases one hostname to another canonical hostname. The resolver may return the alias target only.',
    example: 'www.example.com. 300 IN CNAME example.com.',
  },
  NS: {
    summary: 'Delegates a DNS zone to its authoritative name servers.',
    example: 'example.com. 86400 IN NS ns1.example.net.',
  },
};

const PRESET_DOMAINS = ['cloudflare.com', 'google.com', 'github.com', 'wikipedia.org', 'nasa.gov'];

interface DnsAnswer {
  name: string;
  type: number;
  TTL: number | null;
  data: string;
}

interface DnsResponse {
  Status: number;
  RD?: boolean;
  RA?: boolean;
  AD?: boolean;
  ADVerified?: boolean;
  Resolver?: string;
  Question?: { name: string; type: number }[];
  Answer?: DnsAnswer[];
  latencyMs?: number;
  error?: string;
}

function statusExplanation(result: DnsResponse, answers: DnsAnswer[], recordType: RecordType): string {
  if (result.Status === 0 && answers.length > 0) {
    return `The resolver returned ${answers.length} ${recordType} record${answers.length === 1 ? '' : 's'}. TTL values are reported by the server-side resolver when its API exposes them.`;
  }
  if (result.Status === 0 && answers.length === 0) {
    return `NOERROR with an empty answer section: the name exists, but the resolver returned no ${recordType} records. This route reports ENODATA as status 3, so an empty NOERROR is unusual and worth investigating.`;
  }
  if (result.Status === 3) {
    return `NXDOMAIN (status 3): the resolver reported that no ${recordType} record exists for this name. This route maps both “name does not exist” (ENOTFOUND) and “name exists but has no records of this type” (ENODATA) to status 3, so check the record type or try another hostname.`;
  }
  if (result.Status === 2) {
    return 'SERVFAIL (status 2): the resolver could not complete the query. This can be a timeout, an upstream failure, or a DNSSEC validation problem at the resolver.';
  }
  return `The resolver returned DNS status code ${result.Status}.`;
}

const inputClass =
  'min-h-[40px] w-full border border-console-line bg-console-panel px-3 py-2 font-mono text-xs text-console-text placeholder:text-console-dim focus:border-console-cyan/60 focus:outline-none';

export default function DnsSandbox() {
  const [domain, setDomain] = useState('cloudflare.com');
  const [recordType, setRecordType] = useState<RecordType>('A');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<DnsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleResolve = async (targetDomain = domain, targetType: RecordType = recordType) => {
    const trimmed = targetDomain.trim();
    if (!trimmed) return;

    setIsLoading(true);
    setResult(null);
    setError(null);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(
        `/api/dns?name=${encodeURIComponent(trimmed)}&type=${encodeURIComponent(targetType)}`,
        { signal: controller.signal, cache: 'no-store' },
      );

      const data = (await response.json()) as DnsResponse;

      if (!response.ok) {
        setError(data.error || `DNS request failed with HTTP ${response.status}.`);
        return;
      }

      setResult(data);
      if (data.error) setError(data.error);
    } catch (fetchError) {
      setError(
        fetchError instanceof DOMException && fetchError.name === 'AbortError'
          ? 'DNS request timed out after 8 seconds.'
          : 'Could not reach the DNS API. Check your connection and try again.',
      );
    } finally {
      clearTimeout(timeout);
      setIsLoading(false);
    }
  };

  const answers = result?.Answer ?? [];
  const hasAnswer = result?.Status === 0 && !error && answers.length > 0;
  const latency = result?.latencyMs;
  const typeInfo = RECORD_TYPE_INFO[recordType];

  return (
    <div className="overflow-hidden rounded-2xl border border-console-line bg-console-panel">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-console-line px-5 py-4">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 text-base font-bold text-console-text">
            <Globe className="h-4 w-4 text-console-cyan" aria-hidden="true" />
            DNS Resolver Bench
            <span className="border border-console-cyan/40 bg-console-cyan/10 px-2 py-0.5 font-mono text-[10px] font-normal uppercase tracking-[0.08em] text-console-cyan">
              Live server resolver
            </span>
          </h3>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-console-muted">
            Queries are resolved on this app&apos;s server through Node&apos;s DNS APIs. Answers are real or the request
            fails with an explicit error; nothing is fabricated. Only public hostnames are accepted.
          </p>
        </div>

        {latency !== undefined && (
          <div className="flex items-center gap-2 border border-console-lime/30 bg-console-lime/10 px-3 py-1.5 font-mono text-xs text-console-lime">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Resolution latency: {latency} ms</span>
          </div>
        )}
      </div>

      <div className="space-y-3 border-b border-console-line p-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_190px_auto]">
          <div className="min-w-0">
            <label htmlFor="dns-domain" className="label-mono block">
              Hostname
            </label>
            <input
              id="dns-domain"
              type="text"
              value={domain}
              onChange={(event) => setDomain(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void handleResolve();
              }}
              placeholder="e.g. example.com"
              autoComplete="off"
              spellCheck={false}
              className={`${inputClass} mt-1.5`}
            />
          </div>

          <div>
            <label htmlFor="dns-record-type" className="label-mono block">
              Record type
            </label>
            <select
              id="dns-record-type"
              value={recordType}
              onChange={(event) => setRecordType(event.target.value as RecordType)}
              className={`${inputClass} mt-1.5 font-bold text-console-cyan`}
            >
              {RECORD_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type} record
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => void handleResolve()}
              disabled={isLoading || !domain.trim()}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 border border-console-cyan bg-console-cyan px-5 py-2 text-xs font-bold text-console-bg transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {isLoading ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-console-bg border-t-transparent" aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isLoading ? 'Resolving…' : 'Query DNS'}</span>
            </button>
          </div>
        </div>

        <p className="border border-console-line bg-console-bg px-3 py-2 text-[11px] leading-relaxed text-console-muted">
          <span className="font-mono font-bold text-console-cyan">{recordType}</span> — {typeInfo.summary}{' '}
          <span className="font-mono text-console-dim">{typeInfo.example}</span>
        </p>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="label-mono">Quick test:</span>
          {PRESET_DOMAINS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setDomain(preset);
                void handleResolve(preset, recordType);
              }}
              className="border border-console-line bg-console-bg px-2.5 py-1 font-mono text-[10px] text-console-muted transition-colors hover:border-console-strong hover:text-console-text"
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      <div aria-live="polite" className="space-y-4 p-5">
        {error && (
          <div role="alert" className="flex items-start gap-2 border border-rose-500/40 bg-rose-500/10 p-3.5 font-mono text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {!result && !error && !isLoading && (
          <p className="font-mono text-xs text-console-dim">
            No query sent yet. Enter a public hostname and choose a record type to see the real resolver answer.
          </p>
        )}

        {result && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="border border-console-line bg-console-bg p-3 font-mono">
                <span className="block text-[10px] uppercase tracking-[0.08em] text-console-dim">Response status</span>
                <span
                  className={`mt-0.5 flex items-center gap-1.5 text-sm font-bold ${
                    hasAnswer ? 'text-console-lime' : result.Status === 0 ? 'text-console-amber' : 'text-rose-300'
                  }`}
                >
                  {hasAnswer ? (
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  )}
                  {result.Status === 0 ? '0 (NOERROR)' : `Code ${result.Status}`}
                </span>
              </div>

              <div className="border border-console-line bg-console-bg p-3 font-mono">
                <span className="block text-[10px] uppercase tracking-[0.08em] text-console-dim">Recursion flags</span>
                <span className="mt-1 block text-xs font-semibold text-console-cyan">
                  {result.RD ? 'RD (desired)' : ''} {result.RA ? '· RA (available)' : ''}
                  {!result.RD && !result.RA ? 'Not exposed' : ''}
                </span>
              </div>

              <div className="border border-console-line bg-console-bg p-3 font-mono">
                <span className="block text-[10px] uppercase tracking-[0.08em] text-console-dim">DNSSEC AD flag</span>
                <span className="mt-1 block text-xs font-semibold text-console-amber">
                  {result.ADVerified
                    ? `AD = ${result.AD ? '1' : '0'} (verified by resolver)`
                    : 'Not reported by the local resolver'}
                </span>
              </div>

              <div className="border border-console-line bg-console-bg p-3 font-mono">
                <span className="block text-[10px] uppercase tracking-[0.08em] text-console-dim">Answer count</span>
                <span className="mt-0.5 block text-sm font-bold text-console-cyan">
                  {answers.length} record{answers.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            <p className="border border-console-line bg-console-bg px-3 py-2.5 text-[11px] leading-relaxed text-console-muted">
              {statusExplanation(result, answers, recordType)}
            </p>

            <div className="overflow-hidden border border-console-line bg-console-bg font-mono text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-console-line bg-console-panel px-4 py-2.5 font-semibold text-console-muted">
                <span className="text-[10px] uppercase tracking-[0.08em]">Answer section · resource records</span>
                <span className="flex items-center gap-1 text-[11px] text-console-dim">
                  <Server className="h-3 w-3" aria-hidden="true" />
                  {result.Resolver || 'system resolver'}
                </span>
              </div>

              <div className="divide-y divide-console-line/70">
                {answers.length > 0 ? (
                  answers.map((answer, index) => (
                    <div
                      key={`${answer.type}-${answer.data}-${index}`}
                      className="flex flex-col items-start justify-between gap-3 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="border border-console-cyan/40 bg-console-cyan/10 px-2 py-0.5 text-[11px] font-bold text-console-cyan">
                            {recordType}
                          </span>
                          <span className="break-all font-bold text-console-text">{answer.name}</span>
                        </div>
                        <div className="text-[11px] text-console-muted">
                          TTL:{' '}
                          <span className="font-semibold text-console-amber">
                            {typeof answer.TTL === 'number' ? `${answer.TTL}s` : 'not exposed'}
                          </span>
                          {typeof answer.TTL === 'number' && (
                            <span className="text-console-dim"> ({Math.round(answer.TTL / 60)} min cache)</span>
                          )}
                        </div>
                      </div>

                      <div className="max-w-full select-all break-all border border-console-line bg-console-panel px-3 py-1.5 font-bold text-console-lime">
                        {answer.data}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-6 text-center text-console-dim">
                    No {recordType} records returned for {domain}.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
