'use client';

import React, { useState } from 'react';
import type { Protocol } from '@/types/protocol';
import { getHeaderLayer, getProtocolLayout, type HeaderLayer } from '@/data/headerLayouts';
import { stackSlabs, type SlabSpec } from '@/lib/scene3d';
import OrbitScene from './OrbitScene';
import Box3D, { SceneLabel } from './Box3D';
import { Layers } from 'lucide-react';

const SLAB_TONES = ['cyan', 'violet', 'amber', 'lime', 'panel'] as const;

function toneFor(index: number) {
  return SLAB_TONES[index % SLAB_TONES.length];
}

interface Encapsulation3DProps {
  protocol: Protocol;
}

/**
 * Exploded view of the encapsulation stack for this protocol.
 *
 * Thickness is a log scale of the real header size, stated on the panel — a
 * 4-byte VLAN tag and a 40-byte IPv6 header cannot be drawn proportionally
 * without one of them disappearing.
 */
export default function Encapsulation3D({ protocol }: Encapsulation3DProps) {
  const [active, setActive] = useState<number | null>(null);

  const layout = getProtocolLayout(protocol.slug);
  const layers = (layout?.layers ?? [])
    .map((id) => getHeaderLayer(id))
    .filter((layer): layer is HeaderLayer => Boolean(layer));

  const hasLayout = layers.length > 0;
  const slabs: SlabSpec[] = hasLayout
    ? layers.map((layer) => ({ id: layer.id, name: layer.name, bytes: layer.bytes }))
    : [{ id: 'payload', name: `${protocol.name} message`, bytes: null }];

  const { placements, height } = stackSlabs(slabs);
  const offset = height / 2;
  const activeSlab = active === null ? null : placements.find((slab) => slab.index === active) ?? null;
  const totalBytes = placements.reduce((sum, slab) => sum + (slab.bytes ?? 0), 0);
  const hasVariableLayer = placements.some((slab) => slab.bytes === null);

  return (
    <div className="border border-console-line bg-console-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-console-line px-4 py-2.5">
        <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-console-muted">
          <Layers className="h-3.5 w-3.5 text-console-cyan" aria-hidden="true" />
          Encapsulation stack · 3D
        </span>
        <span className="font-mono text-[10px] text-console-dim">
          {placements.length} layer{placements.length === 1 ? '' : 's'}
          {hasVariableLayer ? ' · variable length' : ` · ${totalBytes} B fixed`}
        </span>
      </div>

      <div className="p-3 sm:p-4">
        <OrbitScene
          label={`${protocol.name} encapsulation stack in 3D`}
          summary={`An exploded 3D stack of ${placements.length} layer${placements.length === 1 ? '' : 's'} for ${protocol.name}: ${placements
            .map((slab) => `${slab.name}${slab.bytes === null ? ' with variable length' : `, ${slab.bytes} bytes`}`)
            .join('; ')}.`}
          initialTilt={8}
          initialYaw={-26}
          stageClassName="h-[280px] sm:h-[320px]"
          sceneWidth={430}
        >
          {placements.map((slab) => {
            const isActive = active === slab.index;
            return (
              <Box3D
                key={slab.id}
                width={300}
                height={slab.thickness}
                depth={170}
                y={slab.y + offset}
                z={isActive ? 46 : 0}
                tone={isActive ? 'lime' : toneFor(slab.index)}
                opacity={active === null || isActive ? 1 : 0.7}
                className="transition-transform duration-200 ease-out"
              >
                <div className="flex h-full w-full items-center justify-between gap-2 px-2">
                  <span className="truncate text-[9px] font-bold leading-none text-console-text">{slab.name}</span>
                  <span className="shrink-0 font-mono text-[8px] leading-none text-console-dim">
                    {slab.bytes === null ? 'var' : `${slab.bytes} B`}
                  </span>
                </div>
              </Box3D>
            );
          })}

          {/* Payload rides on top of the last header when a layout is recorded. */}
          {hasLayout && (
            <Box3D
              width={300}
              height={18}
              depth={170}
              y={-height - 14 + offset}
              tone="amber"
              opacity={active === null ? 1 : 0.7}
            >
              <div className="flex h-full w-full items-center justify-center">
                <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-console-text">payload</span>
              </div>
            </Box3D>
          )}

          <SceneLabel x={0} y={offset + 34} tone="dim">
            <span className="text-[9px] uppercase tracking-[0.14em]">wire</span>
          </SceneLabel>
        </OrbitScene>

        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Highlight a layer in the 3D stack">
          {placements.map((slab) => {
            const isActive = active === slab.index;
            return (
              <button
                key={slab.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActive(isActive ? null : slab.index)}
                className={`inline-flex min-h-[30px] items-center gap-1.5 border px-2 py-1 font-mono text-[10px] transition-colors ${
                  isActive
                    ? 'border-console-lime bg-console-lime/10 text-console-lime'
                    : 'border-console-line bg-console-bg text-console-muted hover:border-console-strong hover:text-console-text'
                }`}
              >
                <span className={`h-2 w-2 ${isActive ? 'bg-console-lime' : 'bg-console-strong'}`} aria-hidden="true" />
                {slab.name}
                <span className="text-console-dim">{slab.bytes === null ? 'var' : `${slab.bytes} B`}</span>
              </button>
            );
          })}
        </div>

        <p className="mt-2 text-[10px] leading-relaxed text-console-dim">
          {hasLayout ? (
            <>
              Slab heights use a log scale of the header size; widths are uniform. Drag the scene to orbit, or pick a
              layer to lift it out.
              {activeSlab?.bytes === null && ' This layer has a variable length, so no byte count is shown.'}
            </>
          ) : (
            <>
              No header layout is recorded for {protocol.name}, so the scene shows the message as a single block rather
              than inventing fields. Drag the scene to orbit.
            </>
          )}
        </p>
      </div>
    </div>
  );
}
