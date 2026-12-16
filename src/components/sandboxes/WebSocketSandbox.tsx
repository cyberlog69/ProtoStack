'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Power,
  Radio,
  Send,
  Terminal,
  Zap,
} from 'lucide-react';

interface WebSocketMessage {
  id: string;
  type: 'sent' | 'received' | 'system';
  text: string;
  timestamp: string;
  opcode: string;
  wire?: string;
}

type Mode = 'simulated' | 'live';

const LIVE_ECHO_URL = 'wss://echo.websocket.events';
const PING_PROBE = '__protostack_ping__';

// The browser WebSocket API only permits 1000 and the 3000–4999 range for
// scripted closes. Reserved protocol codes such as 1002 cannot be sent by JS.
const CLOSE_CODES: { code: number; label: string; meaning: string }[] = [
  { code: 1000, label: '1000 · Normal closure', meaning: 'The purpose of the connection has been fulfilled.' },
  { code: 1001, label: '1001 · Going away', meaning: 'The endpoint is going away (page unload or server shutdown).' },
  { code: 3000, label: '3000 · App code', meaning: 'Library/framework-defined; the meaning comes from the application protocol.' },
  { code: 4000, label: '4000 · App code', meaning: 'Private-use range for application-specific close reasons.' },
];

function utf8Length(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

function describeTextFrame(direction: 'client' | 'server', text: string): string {
  const length = utf8Length(text);
  const lengthField = length < 126 ? `${length} (7-bit length)` : `${length} (extended length)`;
  const masked = direction === 'client' ? 'masked = 1 (browser supplies the 4-byte key)' : 'masked = 0 (server frames are not masked)';
  return `FIN=1 · opcode=0x1 TEXT · ${lengthField} · ${masked}`;
}

function explainCloseCode(code: number): string {
  const known = CLOSE_CODES.find((entry) => entry.code === code);
  if (known) return known.meaning;
  if (code === 1002) return 'Protocol error (reserved codes are sent by the endpoint, not scripted by browser JS).';
  if (code === 1006) return 'Abnormal closure: no CLOSE frame was received (connection failed or dropped).';
  if (code === 1008) return 'Policy violation.';
  if (code === 1011) return 'Server encountered an unexpected condition.';
  if (code >= 3000 && code < 4000) return 'Registered library/framework code.';
  if (code >= 4000 && code < 5000) return 'Private-use application code.';
  return 'Close code reported by the peer.';
}

const inputClass =
  'min-h-[40px] w-full border border-console-line bg-console-panel px-3 py-2 font-mono text-xs text-console-text placeholder:text-console-dim focus:border-console-cyan/60 focus:outline-none';

export default function WebSocketSandbox() {
  const [mode, setMode] = useState<Mode>('simulated');
  const [isConnected, setIsConnected] = useState(false);
  const [inputMessage, setInputMessage] = useState(
    '{"type": "chat", "user": "Engineer", "msg": "Hello WebSocket!"}',
  );
  const [messages, setMessages] = useState<WebSocketMessage[]>([]);
  const [pingLatency, setPingLatency] = useState<number | null>(null);
  const [closeCode, setCloseCode] = useState(1000);

  const socketRef = useRef<WebSocket | null>(null);
  const pingStartRef = useRef<{ startedAt: number } | null>(null);

  const addMessage = (
    type: WebSocketMessage['type'],
    text: string,
    opcode = '0x1 TEXT',
    wire?: string,
  ) => {
    const timeStr = new Date().toTimeString().split(' ')[0];
    setMessages((previous) =>
      [
        {
          id: `msg-${Date.now()}-${Math.random().toString(16).slice(2)}`,
          type,
          text,
          timestamp: timeStr,
          opcode,
          wire,
        },
        ...previous,
      ].slice(0, 40),
    );
  };

  const closeSocket = () => {
    const socket = socketRef.current;
    socketRef.current = null;
    if (socket && socket.readyState <= WebSocket.OPEN) {
      const reason = 'Normal closure';
      socket.close(closeCode, reason);
      addMessage(
        'system',
        `CLOSE frame sent with code ${closeCode}${reason ? ` ("${reason}")` : ''}.`,
        '0x8 CLOSE',
        `FIN=1 · opcode=0x8 CLOSE · payload: 2-byte code ${closeCode} + reason`,
      );
    }
  };

  useEffect(() => {
    return () => {
      const socket = socketRef.current;
      socketRef.current = null;
      if (socket && socket.readyState <= WebSocket.OPEN) socket.close();
    };
  }, []);

  const handleConnect = () => {
    if (isConnected) {
      if (mode === 'live') {
        closeSocket();
      } else {
        addMessage(
          'system',
          `Simulated CLOSE sent with code ${closeCode} (${explainCloseCode(closeCode).replace(/\.$/, '')}).`,
          '0x8 CLOSE',
          `FIN=1 · opcode=0x8 CLOSE · simulated payload: code ${closeCode}`,
        );
      }
      setIsConnected(false);
      if (mode !== 'live') {
        // already logged the simulated close above
      }
      return;
    }

    if (mode === 'simulated') {
      setIsConnected(true);
      addMessage(
        'system',
        'Simulated duplex session opened locally. No WebSocket connection was created and no handshake happened.',
        'SIM',
      );
      return;
    }

    addMessage(
      'system',
      `Opening ${LIVE_ECHO_URL}. The browser sends an HTTP Upgrade request; the server decides whether to accept it.`,
      'UPGRADE',
      'GET path HTTP/1.1 · Upgrade: websocket · Sec-WebSocket-Key: <random>',
    );

    try {
      const socket = new WebSocket(LIVE_ECHO_URL);
      socketRef.current = socket;

      socket.onopen = () => {
        setIsConnected(true);
        addMessage('system', 'Live socket open: the server accepted the WebSocket upgrade.', '0x1 TEXT');
      };

      socket.onmessage = (event) => {
        const data = typeof event.data === 'string' ? event.data : '[non-text frame]';
        const pendingPing = pingStartRef.current;

        if (pendingPing && data.includes(PING_PROBE)) {
          const latency = Math.round(performance.now() - pendingPing.startedAt);
          pingStartRef.current = null;
          setPingLatency(latency);
          addMessage(
            'received',
            `Echo returned in ${latency} ms (application-level probe).`,
            '0x1 TEXT',
            typeof event.data === 'string' ? describeTextFrame('server', data) : undefined,
          );
          return;
        }

        addMessage(
          'received',
          data,
          '0x1 TEXT',
          typeof event.data === 'string' ? describeTextFrame('server', data) : undefined,
        );
      };

      socket.onerror = () => {
        addMessage(
          'system',
          'Live socket error. The connection is not open; check the network or try simulated mode.',
          'ERROR',
        );
      };

      socket.onclose = (event) => {
        setIsConnected(false);
        socketRef.current = null;
        addMessage(
          'system',
          `Live socket closed (code ${event.code}: ${explainCloseCode(event.code).replace(/\.$/, '')}${event.reason ? ` Server reason: "${event.reason}".` : ''})`,
          '0x8 CLOSE',
        );
      };
    } catch {
      socketRef.current = null;
      addMessage('system', 'Could not create a WebSocket connection in this browser.', 'ERROR');
    }
  };

  const handleModeChange = (nextMode: Mode) => {
    if (nextMode === mode) return;
    if (isConnected) {
      if (mode === 'live') closeSocket();
      setIsConnected(false);
      addMessage('system', 'Session closed because the mode changed.', 'SIM');
    }
    setPingLatency(null);
    pingStartRef.current = null;
    setMode(nextMode);
  };

  const handleSend = (event?: React.FormEvent) => {
    event?.preventDefault();
    const text = inputMessage.trim();
    if (!text || !isConnected) return;

    if (mode === 'live') {
      const socket = socketRef.current;
      if (!socket || socket.readyState !== WebSocket.OPEN) {
        addMessage('system', 'Socket is not open. Message was not transmitted.', 'ERROR');
        return;
      }
      socket.send(text);
      addMessage('sent', text, '0x1 TEXT', describeTextFrame('client', text));
      return;
    }

    addMessage(
      'sent',
      text,
      'SIM',
      `Simulated client frame · FIN=1 · opcode=0x1 TEXT · ${utf8Length(text)} payload bytes`,
    );
    window.setTimeout(() => {
      addMessage(
        'received',
        `Simulated echo: ${text}`,
        'SIM',
        `Simulated server frame · FIN=1 · opcode=0x1 TEXT · ${utf8Length(`Simulated echo: ${text}`)} payload bytes`,
      );
    }, 40);
  };

  const handlePing = () => {
    if (!isConnected) return;

    if (mode === 'simulated') {
      const started = performance.now();
      addMessage('sent', 'Simulated application probe (not a protocol PING frame).', 'SIM');
      window.setTimeout(() => {
        const latency = Math.round(performance.now() - started);
        setPingLatency(latency);
        addMessage('received', `Simulated echo returned in ${latency} ms.`, 'SIM');
      }, 35);
      return;
    }

    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      addMessage('system', 'Socket is not open. Probe was not sent.', 'ERROR');
      return;
    }

    // The browser WebSocket API cannot send raw control frames. This is an
    // application-level probe that measures the echo round-trip instead.
    pingStartRef.current = { startedAt: performance.now() };
    socket.send(PING_PROBE);
    addMessage(
      'sent',
      'Application-level probe sent (not a protocol PING frame). The browser API does not expose control-frame sending.',
      '0x1 TEXT',
    );
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-console-line bg-console-panel">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-console-line px-5 py-4">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 text-base font-bold text-console-text">
            <Radio className="h-4 w-4 text-console-cyan" aria-hidden="true" />
            WebSocket Duplex Terminal
            <span
              className={`border px-2 py-0.5 font-mono text-[10px] font-normal uppercase tracking-[0.08em] ${
                mode === 'live'
                  ? 'border-console-lime/40 bg-console-lime/10 text-console-lime'
                  : 'border-console-amber/40 bg-console-amber/10 text-console-amber'
              }`}
            >
              {mode === 'live' ? 'Live echo server' : 'Simulated'}
            </span>
          </h3>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-console-muted">
            Simulated mode runs entirely in the browser with local echo. Live mode opens a real socket to{' '}
            <code>{LIVE_ECHO_URL}</code>; frames and close codes are reported as received. Browser JavaScript cannot
            send raw RFC 6455 control frames, so the probe is an application-level echo measurement, not a PING frame.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center border border-console-line bg-console-bg p-1"
            role="group"
            aria-label="WebSocket mode"
          >
            <button
              type="button"
              onClick={() => handleModeChange('simulated')}
              aria-pressed={mode === 'simulated'}
              className={`min-h-[30px] px-3 py-1 font-mono text-xs transition-colors ${
                mode === 'simulated'
                  ? 'bg-console-amber/15 text-console-amber'
                  : 'text-console-dim hover:text-console-text'
              }`}
            >
              Simulated
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('live')}
              aria-pressed={mode === 'live'}
              className={`min-h-[30px] px-3 py-1 font-mono text-xs transition-colors ${
                mode === 'live'
                  ? 'bg-console-lime/15 text-console-lime'
                  : 'text-console-dim hover:text-console-text'
              }`}
            >
              Live
            </button>
          </div>

          {pingLatency !== null && (
            <span className="border border-console-lime/30 bg-console-lime/10 px-2.5 py-1 font-mono text-xs text-console-lime">
              RTT: {pingLatency} ms
            </span>
          )}

          <button
            type="button"
            onClick={handleConnect}
            aria-pressed={isConnected}
            className={`inline-flex min-h-[38px] items-center gap-1.5 border px-3.5 py-1.5 font-mono text-xs font-bold transition-colors ${
              isConnected
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                : 'border-console-lime bg-console-lime text-console-bg hover:bg-lime-300'
            }`}
          >
            <Power className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isConnected ? 'Disconnect' : 'Connect Socket'}</span>
          </button>
        </div>
      </div>

      <div className="grid gap-4 border-b border-console-line p-5 lg:grid-cols-[1fr_240px]">
        <form onSubmit={handleSend} className="flex flex-col gap-2 sm:flex-row">
          <label htmlFor="ws-message" className="sr-only">
            WebSocket message
          </label>
          <input
            id="ws-message"
            type="text"
            value={inputMessage}
            onChange={(event) => setInputMessage(event.target.value)}
            disabled={!isConnected}
            placeholder={isConnected ? 'Type a text frame to transmit…' : 'Connect the socket first'}
            className={`${inputClass} flex-1 disabled:opacity-50`}
          />

          <button
            type="button"
            onClick={handlePing}
            disabled={!isConnected}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 border border-console-line bg-console-bg px-4 py-2 font-mono text-xs font-semibold text-console-muted transition-colors hover:border-console-strong hover:text-console-text disabled:opacity-40"
          >
            <Zap className="h-3.5 w-3.5 text-console-amber" aria-hidden="true" />
            <span>Probe</span>
          </button>

          <button
            type="submit"
            disabled={!isConnected || !inputMessage.trim()}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 border border-console-cyan bg-console-cyan px-5 py-2 text-xs font-bold text-console-bg transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Send Frame</span>
          </button>
        </form>

        <div>
          <label htmlFor="ws-close-code" className="label-mono block">
            Close code
          </label>
          <select
            id="ws-close-code"
            value={closeCode}
            onChange={(event) => setCloseCode(Number(event.target.value))}
            className={`${inputClass} mt-1.5`}
          >
            {CLOSE_CODES.map((entry) => (
              <option key={entry.code} value={entry.code}>
                {entry.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-0 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="border-b border-console-line p-5 lg:border-b-0 lg:border-r">
          <p className="label-mono">Session frames</p>
          <div
            className="mt-2 h-[300px] space-y-2 overflow-y-auto border border-console-line bg-console-bg p-3 font-mono text-xs"
            aria-live="polite"
          >
            {messages.length === 0 ? (
              <p className="text-console-dim">
                No frames yet. {mode === 'simulated' ? 'Connect the simulated session' : 'Connect the live socket'} to
                start.
              </p>
            ) : (
              messages.map((message) => {
                let badgeColor = 'border-console-line bg-console-panel text-console-dim';
                let textColor = 'text-console-muted';
                let icon = <Terminal className="h-3.5 w-3.5" aria-hidden="true" />;

                if (message.type === 'sent') {
                  badgeColor = 'border-console-amber/40 bg-console-amber/10 text-console-amber';
                  textColor = 'text-console-text';
                  icon = <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />;
                } else if (message.type === 'received') {
                  badgeColor = 'border-console-lime/40 bg-console-lime/10 text-console-lime';
                  textColor = 'font-bold text-console-lime';
                  icon = <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />;
                } else if (message.opcode === 'ERROR') {
                  badgeColor = 'border-rose-500/40 bg-rose-500/10 text-rose-300';
                  textColor = 'text-rose-200';
                  icon = <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />;
                }

                return (
                  <div key={message.id} className="space-y-1 border border-console-line bg-console-panel p-2.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] text-console-dim">
                      <span className={`flex items-center gap-1 border px-2 py-0.5 font-bold ${badgeColor}`}>
                        {icon}
                        {message.type.toUpperCase()} · {message.opcode}
                      </span>
                      <span>{message.timestamp}</span>
                    </div>
                    <div className={`break-all pl-1 text-xs ${textColor}`}>{message.text}</div>
                    {message.wire && (
                      <div className="break-all border-t border-console-line pt-1 pl-1 text-[10px] text-console-dim">
                        {message.wire}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="space-y-3 p-5">
          <p className="label-mono">RFC 6455 frame anatomy</p>
          <div className="space-y-1.5 border border-console-line bg-console-bg p-3 font-mono text-[10px] leading-relaxed text-console-muted">
            <div className="flex flex-wrap gap-1">
              {['FIN (1b)', 'RSV1-3 (3b)', 'opcode (4b)'].map((part) => (
                <span key={part} className="border border-console-line bg-console-panel px-1.5 py-0.5 text-console-cyan">
                  {part}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap gap-1">
              {['MASK (1b)', 'payload len (7b / 16b / 64b)'].map((part) => (
                <span key={part} className="border border-console-line bg-console-panel px-1.5 py-0.5 text-console-lime">
                  {part}
                </span>
              ))}
            </div>
            <div className="border border-console-line bg-console-panel px-1.5 py-0.5 text-console-amber">
              masking key (4 bytes if MASK=1) · payload
            </div>
          </div>
          <ul className="space-y-1.5 text-[11px] leading-relaxed text-console-muted">
            <li>
              <span className="font-mono text-console-cyan">0x1</span> text ·{' '}
              <span className="font-mono text-console-cyan">0x2</span> binary ·{' '}
              <span className="font-mono text-console-cyan">0x8</span> close ·{' '}
              <span className="font-mono text-console-cyan">0x9</span> ping ·{' '}
              <span className="font-mono text-console-cyan">0xA</span> pong
            </li>
            <li>Client-to-server frames must be masked; server-to-client frames must not be.</li>
            <li>
              Selected close code {closeCode}: {explainCloseCode(closeCode)}
            </li>
            <li className="text-console-dim">
              Wire summaries are computed from UTF-8 payload length and RFC rules. The browser hides the random masking
              key, so it is not displayed.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
