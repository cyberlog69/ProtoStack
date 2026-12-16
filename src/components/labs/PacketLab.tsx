'use client';

import React, { useMemo, useState } from 'react';
import { Binary, Network, Calculator, ArrowRight } from 'lucide-react';
import { buildIpv4Header, buildUdpDatagram } from '@/lib/packets';
import { parseIpv4Header, parseUdpDatagram } from '@/lib/header-fields';
import { calculateSubnet } from '@/lib/subnet';
import AnnotatedHex from './AnnotatedHex';

type Tab = 'ipv4' | 'udp' | 'subnet';

const PROTOCOL_NUMBERS = [
  { value: 1, label: '1 · ICMP' },
  { value: 6, label: '6 · TCP' },
  { value: 17, label: '17 · UDP' },
  { value: 47, label: '47 · GRE' },
];

function ErrorList({ errors }: { errors: string[] }) {
  if (errors.length === 0) return null;
  return (
    <ul role="alert" className="space-y-1 border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
      {errors.map((error) => (
        <li key={error}>{error}</li>
      ))}
    </ul>
  );
}

function Field({
  id,
  label,
  error,
  children,
  hint,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="label-mono block">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-[10px] leading-snug text-console-dim">{hint}</p>}
      {error && <p className="mt-1 text-[10px] leading-snug text-rose-300">{error}</p>}
    </div>
  );
}

const inputClass =
  'mt-1.5 min-h-[40px] w-full border border-console-line bg-console-panel px-3 py-2 font-mono text-xs text-console-text placeholder:text-console-dim focus:border-console-lime/60 focus:outline-none';

function Ipv4Lab() {
  const [source, setSource] = useState('192.0.2.10');
  const [destination, setDestination] = useState('198.51.100.20');
  const [protocol, setProtocol] = useState(6);
  const [ttl, setTtl] = useState(64);
  const [dscp, setDscp] = useState(0);
  const [ecn, setEcn] = useState(0);
  const [identification, setIdentification] = useState(0x1234);
  const [dontFragment, setDontFragment] = useState(true);
  const [moreFragments, setMoreFragments] = useState(false);
  const [fragmentOffset, setFragmentOffset] = useState(0);
  const [payloadLength, setPayloadLength] = useState(40);
  const [tampered, setTampered] = useState(false);

  const result = useMemo(
    () =>
      buildIpv4Header({
        source,
        destination,
        protocol,
        ttl,
        dscp,
        ecn,
        identification,
        dontFragment,
        moreFragments,
        fragmentOffset,
        payloadLength,
      }),
    [source, destination, protocol, ttl, dscp, ecn, identification, dontFragment, moreFragments, fragmentOffset, payloadLength],
  );

  // The tamper switch flips the low bit of the TTL byte without touching the
  // checksum, so the verification result is computed from the shown bytes.
  const displayBytes = useMemo(() => {
    if (!result.ok) return null;
    if (!tampered) return result.bytes;
    const copy = Uint8Array.from(result.bytes);
    copy[8] = copy[8] ^ 0x01;
    return copy;
  }, [result, tampered]);

  const parsed = useMemo(() => (displayBytes ? parseIpv4Header(displayBytes) : null), [displayBytes]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field id="ipv4-source" label="Source IPv4">
          <input id="ipv4-source" type="text" value={source} onChange={(event) => setSource(event.target.value)} spellCheck={false} className={inputClass} />
        </Field>
        <Field id="ipv4-destination" label="Destination IPv4">
          <input id="ipv4-destination" type="text" value={destination} onChange={(event) => setDestination(event.target.value)} spellCheck={false} className={inputClass} />
        </Field>
        <Field id="ipv4-protocol" label="Payload protocol">
          <select id="ipv4-protocol" value={protocol} onChange={(event) => setProtocol(Number(event.target.value))} className={inputClass}>
            {PROTOCOL_NUMBERS.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="ipv4-ttl" label="TTL (1–255)">
          <input id="ipv4-ttl" type="number" min={1} max={255} value={ttl} onChange={(event) => setTtl(Number(event.target.value))} className={inputClass} />
        </Field>
        <Field id="ipv4-identification" label="Identification (0–65535)">
          <input id="ipv4-identification" type="number" min={0} max={65535} value={identification} onChange={(event) => setIdentification(Number(event.target.value))} className={inputClass} />
        </Field>
        <Field id="ipv4-payload-length" label="Payload length (bytes)">
          <input id="ipv4-payload-length" type="number" min={0} max={65515} value={payloadLength} onChange={(event) => setPayloadLength(Number(event.target.value))} className={inputClass} />
        </Field>
        <Field id="ipv4-dscp" label="DSCP (0–63)">
          <input id="ipv4-dscp" type="number" min={0} max={63} value={dscp} onChange={(event) => setDscp(Number(event.target.value))} className={inputClass} />
        </Field>
        <Field id="ipv4-ecn" label="ECN (0–3)">
          <input id="ipv4-ecn" type="number" min={0} max={3} value={ecn} onChange={(event) => setEcn(Number(event.target.value))} className={inputClass} />
        </Field>
        <Field id="ipv4-fragment-offset" label="Fragment offset (8-byte units)">
          <input id="ipv4-fragment-offset" type="number" min={0} max={8191} value={fragmentOffset} onChange={(event) => setFragmentOffset(Number(event.target.value))} className={inputClass} />
        </Field>
      </div>

      <fieldset className="flex flex-wrap items-center gap-4 border border-console-line bg-console-bg/60 px-3 py-2.5">
        <legend className="label-mono px-1">Flags</legend>
        <label htmlFor="ipv4-df" className="inline-flex items-center gap-2 font-mono text-xs text-console-muted">
          <input id="ipv4-df" type="checkbox" checked={dontFragment} onChange={(event) => setDontFragment(event.target.checked)} className="h-4 w-4 accent-[#b8f36b]" />
          DF · Don&apos;t Fragment
        </label>
        <label htmlFor="ipv4-mf" className="inline-flex items-center gap-2 font-mono text-xs text-console-muted">
          <input id="ipv4-mf" type="checkbox" checked={moreFragments} onChange={(event) => setMoreFragments(event.target.checked)} className="h-4 w-4 accent-[#b8f36b]" />
          MF · More Fragments
        </label>
        <span className="font-mono text-[10px] text-console-dim">Total length = 20 B header + payload</span>
      </fieldset>

      {!result.ok ? (
        <ErrorList errors={result.errors} />
      ) : displayBytes && parsed ? (
        <div className="grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {[
                ['Header checksum', `0x${parsed.checksum.toString(16).padStart(4, '0')}`],
                ['Total length', `${parsed.totalLength} B`],
                ['Version / IHL', `${parsed.version} / ${parsed.ihl} (${parsed.headerLength} B)`],
                ['TTL', `${parsed.ttl}`],
              ].map(([label, value]) => (
                <div key={label} className="border border-console-line bg-console-bg px-3 py-2">
                  <span className="block font-mono text-[9px] uppercase tracking-[0.1em] text-console-dim">{label}</span>
                  <span className="mt-0.5 block font-mono text-xs font-bold text-console-lime">{value}</span>
                </div>
              ))}
            </div>

            <div className="space-y-2 border border-console-line bg-console-bg p-3">
              <label htmlFor="ipv4-tamper" className="flex items-start gap-2 font-mono text-[11px] text-console-muted">
                <input
                  id="ipv4-tamper"
                  type="checkbox"
                  checked={tampered}
                  onChange={(event) => setTampered(event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#b8f36b]"
                />
                <span>Flip one bit in the TTL byte, leaving the checksum untouched</span>
              </label>
              <p
                role="status"
                className={`font-mono text-[11px] leading-relaxed ${
                  parsed.checksumValid ? 'text-console-lime' : 'text-console-rose'
                }`}
              >
                {parsed.checksumValid
                  ? 'Verifies: the one\u2019s-complement sum over these 20 bytes is 0x0000, so the header is accepted.'
                  : 'Fails: the sum over these 20 bytes is not zero, so a receiver discards the header.'}
              </p>
              {tampered && (
                <p className="text-[10px] leading-relaxed text-console-dim">
                  TTL now decodes to {parsed.ttl}. The checksum field still holds the value computed for TTL{' '}
                  {ttl}; that mismatch is exactly what a one-bit transmission error looks like to a receiver.
                </p>
              )}
            </div>

            <p className="border border-console-line bg-console-bg p-3 text-[11px] leading-relaxed text-console-muted">
              The checksum is the RFC 1071 one&apos;s-complement sum of the 20-byte header with the checksum field
              zeroed. Recomputing it over the finished header yields zero. Change the TTL and watch the checksum move.
            </p>
          </div>
          <AnnotatedHex
            bytes={displayBytes}
            fields={parsed.fields}
            label="IPv4 header"
            footer="Built locally from your inputs in the browser. Nothing is transmitted; every field above is decoded from the bytes shown."
          />
        </div>
      ) : null}
    </div>
  );
}

function UdpLab() {
  const [sourceIp, setSourceIp] = useState('192.0.2.10');
  const [destinationIp, setDestinationIp] = useState('198.51.100.20');
  const [sourcePort, setSourcePort] = useState(53000);
  const [destinationPort, setDestinationPort] = useState(53);
  const [payload, setPayload] = useState('hello UDP');
  const [checksumEnabled, setChecksumEnabled] = useState(true);

  const result = useMemo(
    () =>
      buildUdpDatagram({
        sourceIp,
        destinationIp,
        sourcePort,
        destinationPort,
        payload,
        checksumEnabled,
      }),
    [sourceIp, destinationIp, sourcePort, destinationPort, payload, checksumEnabled],
  );

  const parsed = useMemo(() => (result.ok ? parseUdpDatagram(result.bytes) : null), [result]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field id="udp-source-ip" label="Source IPv4">
          <input id="udp-source-ip" type="text" value={sourceIp} onChange={(event) => setSourceIp(event.target.value)} spellCheck={false} className={inputClass} />
        </Field>
        <Field id="udp-destination-ip" label="Destination IPv4">
          <input id="udp-destination-ip" type="text" value={destinationIp} onChange={(event) => setDestinationIp(event.target.value)} spellCheck={false} className={inputClass} />
        </Field>
        <Field id="udp-source-port" label="Source port">
          <input id="udp-source-port" type="number" min={0} max={65535} value={sourcePort} onChange={(event) => setSourcePort(Number(event.target.value))} className={inputClass} />
        </Field>
        <Field id="udp-destination-port" label="Destination port">
          <input id="udp-destination-port" type="number" min={0} max={65535} value={destinationPort} onChange={(event) => setDestinationPort(Number(event.target.value))} className={inputClass} />
        </Field>
      </div>

      <Field id="udp-payload" label="Payload (UTF-8 text)">
        <textarea
          id="udp-payload"
          value={payload}
          onChange={(event) => setPayload(event.target.value)}
          rows={2}
          className="mt-1.5 w-full border border-console-line bg-console-panel px-3 py-2 font-mono text-xs text-console-text focus:border-console-lime/60 focus:outline-none"
        />
      </Field>

      <label htmlFor="udp-checksum" className="inline-flex items-center gap-2 font-mono text-xs text-console-muted">
        <input id="udp-checksum" type="checkbox" checked={checksumEnabled} onChange={(event) => setChecksumEnabled(event.target.checked)} className="h-4 w-4 accent-[#b8f36b]" />
        Compute checksum over IPv4 pseudo-header + UDP header + payload
      </label>

      {result.ok ? (
        <div className="grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {[
                ['UDP checksum', checksumEnabled ? `0x${result.checksum.toString(16).padStart(4, '0')}` : '0x0000 (disabled)'],
                ['Datagram length', `${result.length} B`],
                ['Payload bytes', `${result.payloadLength} B (UTF-8)`],
                ['Header', '8 B'],
              ].map(([label, value]) => (
                <div key={label} className="border border-console-line bg-console-bg px-3 py-2">
                  <span className="block font-mono text-[9px] uppercase tracking-[0.1em] text-console-dim">{label}</span>
                  <span className="mt-0.5 block font-mono text-xs font-bold text-console-cyan">{value}</span>
                </div>
              ))}
            </div>
            <p className="border border-console-line bg-console-bg p-3 text-[11px] leading-relaxed text-console-muted">
              The UDP checksum covers a 12-byte pseudo-header (source IP, destination IP, zero, protocol 17, UDP length)
              followed by the UDP header and payload. In IPv4, <code>0x0000</code> means the checksum was not computed.
              Multi-byte UTF-8 characters count as their encoded bytes.
            </p>
          </div>
          {parsed && (
            <AnnotatedHex
              bytes={result.bytes}
              fields={parsed.fields}
              label="UDP datagram"
              footer="Built locally from your inputs in the browser. Nothing is transmitted; the payload is the UTF-8 encoding of the text above."
            />
          )}
        </div>
      ) : (
        <ErrorList errors={result.errors} />
      )}
    </div>
  );
}

function SubnetLab() {
  const [address, setAddress] = useState('192.0.2.130');
  const [prefix, setPrefix] = useState(26);

  const result = useMemo(() => calculateSubnet(address, prefix), [address, prefix]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
        <Field id="subnet-address" label="IPv4 address">
          <input id="subnet-address" type="text" value={address} onChange={(event) => setAddress(event.target.value)} spellCheck={false} className={inputClass} />
        </Field>
        <Field id="subnet-prefix" label="Prefix length (0–32)">
          <input id="subnet-prefix" type="number" min={0} max={32} value={prefix} onChange={(event) => setPrefix(Number(event.target.value))} className={inputClass} />
        </Field>
      </div>

      <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
        <span className="uppercase tracking-[0.08em] text-console-dim">Try:</span>
        {[
          ['10.0.0.50', 8],
          ['172.16.4.20', 22],
          ['192.168.1.10', 24],
          ['203.0.113.4', 31],
        ].map(([sampleAddress, samplePrefix]) => (
          <button
            key={`${sampleAddress}/${samplePrefix}`}
            type="button"
            onClick={() => {
              setAddress(String(sampleAddress));
              setPrefix(Number(samplePrefix));
            }}
            className="border border-console-line bg-console-panel px-2 py-1 text-console-muted transition-colors hover:border-console-lime/40 hover:text-console-lime"
          >
            {sampleAddress}/{samplePrefix}
          </button>
        ))}
      </div>

      {result.ok ? (
        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Network address', result.network],
              ['Broadcast address', result.broadcast],
              ['First usable host', result.firstHost ?? '—'],
              ['Last usable host', result.lastHost ?? '—'],
              ['Subnet mask', result.netmask],
              ['Wildcard mask', result.wildcard],
              ['Total addresses', String(result.totalAddresses)],
              ['Usable hosts', String(result.usableHosts)],
            ].map(([label, value]) => (
              <div key={label} className="border border-console-line bg-console-bg px-3 py-2.5">
                <span className="block font-mono text-[9px] uppercase tracking-[0.1em] text-console-dim">{label}</span>
                <span className="mt-0.5 block break-all font-mono text-xs font-bold text-console-lime">{value}</span>
              </div>
            ))}
          </div>

          <div className="border border-console-line bg-console-bg">
            <div className="border-b border-console-line px-3 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-console-dim">
              Binary view · network bits vs host bits
            </div>
            <div className="space-y-2 p-3 font-mono text-[11px]">
              {[
                ['Address', result.binary.address],
                ['Mask', result.binary.mask],
                ['Network', result.binary.network],
                ['Broadcast', result.binary.broadcast],
              ].map(([label, bits]) => (
                <div key={label} className="flex flex-wrap items-baseline gap-x-3">
                  <span className="w-20 shrink-0 text-[10px] uppercase tracking-[0.08em] text-console-dim">{label}</span>
                  <span className="tracking-[0.04em] text-console-text">{bits}</span>
                </div>
              ))}
            </div>
          </div>

          {result.notes.length > 0 && (
            <ul className="space-y-1.5 border border-console-amber/40 bg-console-amber/10 p-3 text-[11px] leading-relaxed text-console-amber">
              {result.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <ErrorList errors={result.errors} />
      )}
    </div>
  );
}

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'ipv4', label: 'IPv4 header', icon: <Network className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'udp', label: 'UDP datagram', icon: <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'subnet', label: 'Subnet / CIDR', icon: <Calculator className="h-3.5 w-3.5" aria-hidden="true" /> },
];

export default function PacketLab() {
  const [tab, setTab] = useState<Tab>('ipv4');

  return (
    <div className="overflow-hidden rounded-2xl border border-console-line bg-console-panel">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-console-line px-5 py-4">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2 text-base font-bold text-console-text">
            <Binary className="h-4 w-4 text-console-lime" aria-hidden="true" />
            Packet &amp; Subnet Lab
            <span className="border border-console-cyan/40 bg-console-cyan/10 px-2 py-0.5 font-mono text-[10px] font-normal uppercase tracking-[0.08em] text-console-cyan">
              Local computation
            </span>
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-console-muted">
            Build real IPv4 and UDP headers byte-for-byte or work out a subnet. Every value is computed in your browser
            from the inputs below; nothing is sent over the network.
          </p>
        </div>
      </div>

      <div role="tablist" aria-label="Packet lab tools" className="scroll-x flex gap-1 border-b border-console-line bg-console-bg px-5 py-2.5">
        {TABS.map((entry) => {
          const active = entry.id === tab;
          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              id={`lab-tab-${entry.id}`}
              aria-selected={active}
              aria-controls={`lab-panel-${entry.id}`}
              onClick={() => setTab(entry.id)}
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 border px-3 py-1.5 font-mono text-[11px] transition-colors ${
                active
                  ? 'border-console-lime bg-console-lime font-bold text-console-bg'
                  : 'border-console-line bg-console-panel text-console-muted hover:border-console-strong hover:text-console-text'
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
        id={`lab-panel-${tab}`}
        aria-labelledby={`lab-tab-${tab}`}
        className="p-5"
      >
        {tab === 'ipv4' && <Ipv4Lab />}
        {tab === 'udp' && <UdpLab />}
        {tab === 'subnet' && <SubnetLab />}
      </div>
    </div>
  );
}
