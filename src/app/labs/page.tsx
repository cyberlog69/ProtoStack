import type { Metadata } from 'next';
import PacketLab from '@/components/labs/PacketLab';
import { FlaskConical, ShieldCheck } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Packet & Subnet Lab',
  description:
    'Build IPv4 headers and UDP datagrams byte-for-byte, inspect each field against its bytes, verify Internet checksums, test a corrupted header and work out IPv4 subnets locally in your browser.',
  alternates: { canonical: '/labs' },
};

export default function LabsPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <header className="space-y-4 border-b border-console-line pb-8">
        <div className="inline-flex items-center gap-2 border border-console-cyan/40 bg-console-cyan/10 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-console-cyan">
          <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Local labs · nothing leaves your browser</span>
        </div>
        <h1 className="text-3xl font-black tracking-[-0.03em] text-console-text sm:text-4xl">
          Packet &amp; Subnet Lab
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-console-muted">
          These tools compute real protocol bytes and addressing maths locally. They are not packet captures and do not
          send anything: every checksum, length and mask below is derived from the values you type. Hover or focus a
          field in the inspector to highlight the exact bytes that carry it.
        </p>
      </header>

      <PacketLab />

      <section className="grid gap-4 md:grid-cols-3">
        {[
          {
            title: 'What is real here',
            body: 'Header bytes, RFC 1071 checksums, UDP pseudo-header checksums, UTF-8 byte lengths and subnet addresses are computed from your inputs with the same arithmetic an implementation would use.',
          },
          {
            title: 'What is not modelled',
            body: 'These views build a header or datagram only. They do not encapsulate a full Ethernet frame, run routing, or represent a real network path or capture.',
          },
          {
            title: 'Why check both ways',
            body: 'Recompute the checksum over a finished header to see it verify to zero, then use the tamper switch to flip one bit in the TTL without updating the checksum. Verification fails for exactly that reason on a real receiver.',
          },
        ].map((card) => (
          <div key={card.title} className="border border-console-line bg-console-panel p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-console-lime" aria-hidden="true" />
              <h2 className="text-sm font-bold text-console-text">{card.title}</h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-console-muted">{card.body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
