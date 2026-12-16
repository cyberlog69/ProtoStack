'use client';

import React, { useMemo, useState } from 'react';
import { Globe, Send, AlertTriangle, Server, Plus, Trash2 } from 'lucide-react';

const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
type Method = (typeof METHODS)[number];

const BODY_METHODS: Method[] = ['POST', 'PUT', 'PATCH'];

const RESTRICTED_REQUEST_HEADERS = new Set([
  'host',
  'content-length',
  'connection',
  'transfer-encoding',
  'upgrade',
  'keep-alive',
  'te',
  'trailer',
  'proxy-connection',
  'cookie',
  'authorization',
  'proxy-authorization',
]);

interface HeaderRow {
  id: number;
  name: string;
  value: string;
}

interface HttpResult {
  status: number;
  statusText: string;
  timeMs: number;
  finalUrl?: string;
  truncated?: boolean;
  bytes?: number;
  headers: Record<string, string>;
  body: unknown;
}

function isExternalTarget(target: string): boolean {
  return /^https?:\/\//i.test(target.trim());
}

function isValidHeaderName(name: string): boolean {
  return /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(name);
}

function isRestrictedHeader(name: string): boolean {
  return RESTRICTED_REQUEST_HEADERS.has(name.toLowerCase());
}

const inputClass =
  'min-h-[40px] w-full border border-console-line bg-console-panel px-3 py-2 font-mono text-xs text-console-text placeholder:text-console-dim focus:border-console-lime/60 focus:outline-none';

export default function HttpSandbox() {
  const [method, setMethod] = useState<Method>('GET');
  const [url, setUrl] = useState('/api/http-demo');
  const [requestBody, setRequestBody] = useState('{"message": "hello from ProtoStack"}');
  const [headers, setHeaders] = useState<HeaderRow[]>([{ id: 1, name: 'X-Lab', value: 'protostack' }]);
  const [nextHeaderId, setNextHeaderId] = useState(2);
  const [response, setResponse] = useState<HttpResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [sentPreview, setSentPreview] = useState<string | null>(null);

  const hasBody = BODY_METHODS.includes(method);
  const isExternal = isExternalTarget(url);

  const headerAnalysis = useMemo(() => {
    const errors: string[] = [];
    const skipped: string[] = [];
    const active: Record<string, string> = {};

    for (const row of headers) {
      const name = row.name.trim();
      const value = row.value.trim();
      if (!name && !value) continue;
      if (!name) {
        errors.push('A header has a value but no name.');
        continue;
      }
      if (!isValidHeaderName(name)) {
        errors.push(`"${name}" is not a valid header name (use letters, digits and - _ . only).`);
        continue;
      }
      if (/[\r\n]/.test(value)) {
        errors.push(`Header "${name}" contains a line break.`);
        continue;
      }
      if (value.length > 1024) {
        errors.push(`Header "${name}" is longer than 1024 characters.`);
        continue;
      }
      if (isRestrictedHeader(name)) {
        skipped.push(name);
        continue;
      }
      active[name] = value;
    }

    return { errors, skipped, active };
  }, [headers]);

  const requestPreview = useMemo(() => {
    const bodyText = hasBody ? requestBody : '';
    const lines = [
      `${method} ${url.trim() || '/'} HTTP/1.1`,
      ...Object.entries(headerAnalysis.active).map(([name, value]) => `${name}: ${value}`),
    ];
    if (hasBody) {
      lines.push(`Content-Type: ${headerAnalysis.active['Content-Type'] ?? 'application/json'}`);
      lines.push(`Content-Length: ${new TextEncoder().encode(bodyText).byteLength}`);
      lines.push('', bodyText);
    }
    return lines.join('\n');
  }, [hasBody, headerAnalysis.active, method, requestBody, url]);

  const updateHeader = (id: number, field: 'name' | 'value', value: string) => {
    setHeaders((previous) =>
      previous.map((row) => (row.id === id ? { ...row, [field]: value } : row)),
    );
  };

  const addHeader = () => {
    setHeaders((previous) => [...previous, { id: nextHeaderId, name: '', value: '' }]);
    setNextHeaderId((previous) => previous + 1);
  };

  const removeHeader = (id: number) => {
    setHeaders((previous) => previous.filter((row) => row.id !== id));
  };

  const handleSend = async () => {
    const target = url.trim();
    if (!target) {
      setError('Enter a local path or an allowed external URL.');
      return;
    }
    if (headerAnalysis.errors.length > 0) {
      setError(headerAnalysis.errors.join(' '));
      return;
    }

    setIsLoading(true);
    setResponse(null);
    setError(null);
    setSentPreview(requestPreview);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    const started = performance.now();

    try {
      if (isExternal) {
        const proxyResponse = await fetch('/api/http-test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: target,
            method,
            body: hasBody ? requestBody : undefined,
            headers: headerAnalysis.active,
          }),
          signal: controller.signal,
        });

        const data = (await proxyResponse.json()) as HttpResult & { error?: string };
        if (!proxyResponse.ok) {
          setError(data.error || `Outbound request failed with HTTP ${proxyResponse.status}.`);
          return;
        }
        setResponse(data);
        return;
      }

      // Same-origin/local request: this exercises the real local echo route.
      const localResponse = await fetch(target, {
        method,
        headers: {
          ...headerAnalysis.active,
          ...(hasBody && !headerAnalysis.active['Content-Type']
            ? { 'Content-Type': 'application/json' }
            : {}),
        },
        body: hasBody ? requestBody : undefined,
        cache: 'no-store',
        signal: controller.signal,
      });

      const rawText = method === 'HEAD' ? '' : await localResponse.text();
      let parsedBody: unknown = rawText;
      if (rawText) {
        try {
          parsedBody = JSON.parse(rawText);
        } catch {
          parsedBody = rawText;
        }
      }

      const responseHeaders: Record<string, string> = {};
      localResponse.headers.forEach((value, key) => {
        responseHeaders[key] = value;
      });

      setResponse({
        status: localResponse.status,
        statusText: localResponse.statusText,
        timeMs: Math.round(performance.now() - started),
        finalUrl: localResponse.url,
        bytes: new TextEncoder().encode(rawText).byteLength,
        headers: responseHeaders,
        body: parsedBody,
      });
    } catch (fetchError) {
      setError(
        fetchError instanceof DOMException && fetchError.name === 'AbortError'
          ? 'Request timed out after 10 seconds.'
          : 'Request failed before a response was received. Check the URL and connection.',
      );
    } finally {
      clearTimeout(timeout);
      setIsLoading(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-console-line bg-console-panel">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-console-line px-5 py-4">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 text-base font-bold text-console-text">
            <Globe className="h-4 w-4 text-console-lime" aria-hidden="true" />
            HTTP / HTTPS Request Bench
            <span className="border border-console-lime/40 bg-console-lime/10 px-2 py-0.5 font-mono text-[10px] font-normal uppercase tracking-[0.08em] text-console-lime">
              {isExternal ? 'Allowlisted proxy' : 'Live local echo'}
            </span>
          </h3>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-console-muted">
            Defaults to the local <code>/api/http-demo</code> echo route. External URLs are proxied by the server only
            for allowlisted hosts, with timeouts and a 64 KB response cap. Custom headers are sent for real; the
            browser and proxy strip a small set of transport and credential headers.
          </p>
        </div>
      </div>

      <div className="space-y-4 border-b border-console-line p-5">
        <div className="grid gap-3 sm:grid-cols-[150px_1fr_auto]">
          <div>
            <label htmlFor="http-method" className="label-mono block">
              Method
            </label>
            <select
              id="http-method"
              value={method}
              onChange={(event) => setMethod(event.target.value as Method)}
              className={`${inputClass} mt-1.5 font-bold text-console-lime`}
            >
              {METHODS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label htmlFor="http-url" className="label-mono block">
              Request URL
            </label>
            <input
              id="http-url"
              type="text"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void handleSend();
              }}
              spellCheck={false}
              autoComplete="off"
              placeholder="/api/http-demo or https://example.com"
              className={`${inputClass} mt-1.5`}
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => void handleSend()}
              disabled={isLoading}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 border border-console-lime bg-console-lime px-5 py-2 text-xs font-bold text-console-bg transition-colors hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {isLoading ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-console-bg border-t-transparent" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isLoading ? 'Sending…' : 'Send Request'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="label-mono">Try:</span>
          {['/api/http-demo', 'https://example.com', 'https://httpbin.org/get', 'https://httpbin.org/headers'].map(
            (preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setUrl(preset)}
                className="border border-console-line bg-console-bg px-2.5 py-1 font-mono text-[10px] text-console-muted transition-colors hover:border-console-strong hover:text-console-text"
              >
                {preset}
              </button>
            ),
          )}
        </div>

        {/* Headers */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="label-mono">Request headers ({headers.length})</span>
            <button
              type="button"
              onClick={addHeader}
              className="inline-flex min-h-[30px] items-center gap-1 border border-console-line bg-console-bg px-2 py-1 font-mono text-[10px] text-console-muted transition-colors hover:border-console-lime/40 hover:text-console-lime"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              Add header
            </button>
          </div>
          <div className="space-y-2">
            {headers.map((row) => (
              <div key={row.id} className="grid gap-2 sm:grid-cols-[0.8fr_1.2fr_auto]">
                <label htmlFor={`http-header-name-${row.id}`} className="sr-only">
                  Header name
                </label>
                <input
                  id={`http-header-name-${row.id}`}
                  type="text"
                  value={row.name}
                  onChange={(event) => updateHeader(row.id, 'name', event.target.value)}
                  placeholder="Header name"
                  spellCheck={false}
                  className={inputClass}
                />
                <label htmlFor={`http-header-value-${row.id}`} className="sr-only">
                  Header value
                </label>
                <input
                  id={`http-header-value-${row.id}`}
                  type="text"
                  value={row.value}
                  onChange={(event) => updateHeader(row.id, 'value', event.target.value)}
                  placeholder="Header value"
                  spellCheck={false}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => removeHeader(row.id)}
                  aria-label={`Remove header ${row.name || row.id}`}
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center border border-console-line bg-console-bg text-console-dim transition-colors hover:border-rose-500/40 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
            {headers.length === 0 && (
              <p className="border border-dashed border-console-line bg-console-bg px-3 py-2.5 font-mono text-[11px] text-console-dim">
                No custom headers. The browser and server add their own defaults.
              </p>
            )}
          </div>
          {headerAnalysis.skipped.length > 0 && (
            <p role="status" className="border border-console-amber/40 bg-console-amber/10 px-3 py-2 text-[11px] leading-relaxed text-console-amber">
              Not sent: {headerAnalysis.skipped.join(', ')}. Credential and transport headers are stripped by the browser
              or the proxy.
            </p>
          )}
        </div>

        {hasBody && (
          <div>
            <label htmlFor="http-body" className="label-mono block">
              Request body (16 KB max)
            </label>
            <textarea
              id="http-body"
              value={requestBody}
              onChange={(event) => setRequestBody(event.target.value)}
              rows={3}
              className="mt-1.5 w-full border border-console-line bg-console-panel px-3 py-2 font-mono text-xs text-console-text focus:border-console-lime/60 focus:outline-none"
            />
          </div>
        )}

        <details className="group border border-console-line bg-console-bg">
          <summary className="cursor-pointer px-3 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-console-muted transition-colors hover:text-console-lime">
            Outgoing request preview
          </summary>
          <pre className="max-h-48 overflow-auto border-t border-console-line p-3 font-mono text-[11px] leading-relaxed text-console-muted">
            {requestPreview}
          </pre>
        </details>
      </div>

      <div aria-live="polite" className="space-y-4 p-5">
        {error && (
          <div role="alert" className="flex items-start gap-2 border border-rose-500/40 bg-rose-500/10 p-3.5 font-mono text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {!response && !error && !isLoading && (
          <p className="font-mono text-xs text-console-dim">
            No request sent yet. Press &quot;Send Request&quot; to see the real response status, headers, timing and
            body.
          </p>
        )}

        {response && (
          <div className="space-y-4 font-mono text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border border-console-line bg-console-bg p-3">
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`border px-2.5 py-1 text-xs font-bold ${
                    response.status < 400
                      ? 'border-console-lime/40 bg-console-lime/10 text-console-lime'
                      : response.status < 500
                        ? 'border-console-amber/40 bg-console-amber/10 text-console-amber'
                        : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  {response.status} {response.statusText}
                </span>
                <span className="text-console-muted">Client RTT: {response.timeMs} ms</span>
                {typeof response.bytes === 'number' && (
                  <span className="text-console-dim">{response.bytes} bytes</span>
                )}
                {response.truncated && (
                  <span className="text-console-amber">Response truncated at 64 KB</span>
                )}
              </div>
              <span className="flex min-w-0 items-center gap-1 text-[11px] text-console-dim">
                <Server className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="max-w-[300px] truncate">{response.finalUrl || url}</span>
              </span>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <div className="overflow-x-auto border border-console-line bg-console-bg p-4">
                <div className="mb-2 text-[11px] text-console-dim">{'// Response headers'}</div>
                <pre className="whitespace-pre-wrap break-all text-console-muted">
                  {Object.keys(response.headers).length > 0
                    ? JSON.stringify(response.headers, null, 2)
                    : 'No response headers were exposed to the browser.'}
                </pre>
              </div>

              <div className="overflow-x-auto border border-console-line bg-console-bg p-4">
                <div className="mb-2 text-[11px] text-console-dim">{'// Response body'}</div>
                <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap break-all text-console-muted">
                  {response.body === null || response.body === undefined || response.body === ''
                    ? '(empty body)'
                    : typeof response.body === 'string'
                      ? response.body
                      : JSON.stringify(response.body, null, 2)}
                </pre>
              </div>
            </div>

            {sentPreview && (
              <details className="border border-console-line bg-console-bg">
                <summary className="cursor-pointer px-3 py-2 text-[10px] uppercase tracking-[0.08em] text-console-dim transition-colors hover:text-console-lime">
                  Request that produced this response
                </summary>
                <pre className="max-h-48 overflow-auto border-t border-console-line p-3 text-[11px] leading-relaxed text-console-muted">
                  {sentPreview}
                </pre>
              </details>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
