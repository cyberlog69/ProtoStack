'use client';

import React from 'react';
import type { InteractiveStep, Protocol } from '@/types/protocol';
import { layoutNodes, packetLift, packetX } from '@/lib/scene3d';
import OrbitScene from './OrbitScene';
import Box3D, { SceneLabel } from './Box3D';
import { actorIcon } from './actorIcons';

interface PacketCorridor3DProps {
  protocol: Protocol;
  step: InteractiveStep;
  /** 0–100, driven by the same play loop as the flat flow. */
  progress: number;
}

/**
 * The packet exchange as a corridor: actors are standing slabs on a wire, and
 * the frame travels between them. Positions come from the protocol model, so
 * this is a diagram you can walk around, not a capture.
 */
/** Boxes narrow slightly as the cast grows so the whole corridor still fits. */
function corridorBoxWidth(count: number): number {
  if (count >= 5) return 84;
  if (count === 4) return 96;
  return 104;
}

function corridorSpacing(count: number): number {
  if (count >= 5) return 102;
  if (count === 4) return 120;
  if (count === 3) return 164;
  return 200;
}

export default function PacketCorridor3D({ protocol, step, progress }: PacketCorridor3DProps) {
  const actors = protocol.actors;
  const placements = layoutNodes(actors.length, 560, corridorSpacing(actors.length));

  if (actors.length === 0) {
    return (
      <div className="border border-console-line bg-console-panel p-6 text-center text-xs text-console-muted">
        No actors are defined for this protocol, so there is nothing to place in the scene.
      </div>
    );
  }

  const sourceIndex = actors.findIndex((actor) => actor.id === step.actorSource);
  const targetIndex = actors.findIndex((actor) => actor.id === step.actorTarget);
  const source = placements[Math.max(0, sourceIndex)] ?? placements[0];
  const target = placements[Math.max(0, targetIndex)] ?? placements[placements.length - 1];

  const fraction = Math.min(1, Math.max(0, progress / 100));
  const packetPosX = packetX(fraction, source.x, target.x);
  const lift = packetLift(fraction, 24);
  const packetY = -74 - lift;
  const boxWidth = corridorBoxWidth(actors.length);
  const span = Math.abs(placements[placements.length - 1].x - placements[0].x);
  const floorWidth = Math.max(460, span + boxWidth + 24);
  const trailFrom = Math.min(source.x, packetPosX);
  const trailWidth = Math.max(2, Math.abs(packetPosX - source.x));
  const packetType = step.packetInfo?.type ?? 'Protocol message';
  const sourceActor = sourceIndex >= 0 ? actors[sourceIndex] : null;
  const targetActor = targetIndex >= 0 ? actors[targetIndex] : null;

  return (
    <OrbitScene
      label={`${protocol.name} packet exchange in 3D`}
      summary={`A 3D corridor of ${actors.length} actors. ${sourceActor?.label ?? 'The sender'} transmits ${
        step.packetInfo?.type ?? 'a message'
      } to ${targetActor?.label ?? 'the receiver'} in step ${step.step}.`}
      initialTilt={14}
      initialYaw={-16}
      stageClassName="h-[300px] sm:h-[340px]"
      sceneWidth={floorWidth}
    >
      {/* Floor and wire */}
      <Box3D width={floorWidth} height={8} depth={300} y={112} tone="dim" />
      <Box3D width={span + 40} height={3} depth={3} y={64} tone="dim" />
      <Box3D
        width={trailWidth}
        height={3}
        depth={3}
        x={trailFrom + trailWidth / 2}
        y={64}
        tone="lime"
        opacity={fraction > 0 ? 0.9 : 0}
      />

      {/* Actors */}
      {actors.map((actor, index) => {
        const placement = placements[index];
        const isSource = index === sourceIndex;
        const isTarget = index === targetIndex;
        const tone = isSource ? 'lime' : isTarget ? 'cyan' : 'panel';
        const address = isSource
          ? step.packetInfo?.source
          : isTarget
            ? step.packetInfo?.destination
            : null;

        return (
          <React.Fragment key={actor.id}>
            <Box3D
              width={boxWidth}
              height={110}
              depth={22}
              x={placement.x}
              y={0}
              z={placement.z}
              tone={tone}
              opacity={isSource || isTarget ? 1 : 0.75}
            >
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-1 text-center">
                {actorIcon(actor.icon, 'h-5 w-5')}
                <span
                  className="line-clamp-2 text-center text-[9px] font-bold leading-tight text-console-text"
                  style={{ maxWidth: boxWidth - 8 }}
                >
                  {actor.label}
                </span>
                {isSource || isTarget ? (
                  <>
                    <span
                      className={`font-mono text-[7px] uppercase tracking-[0.1em] ${
                        isSource ? 'text-console-lime' : 'text-console-cyan'
                      }`}
                    >
                      {isSource ? 'sends' : 'receives'}
                    </span>
                    {address && (
                      <span
                        className="truncate font-mono text-[7px] text-console-dim"
                        style={{ maxWidth: boxWidth - 8 }}
                      >
                        {address}
                      </span>
                    )}
                  </>
                ) : (
                  <span
                    className="truncate font-mono text-[7px] text-console-dim"
                    style={{ maxWidth: boxWidth - 8 }}
                  >
                    {actor.id}
                  </span>
                )}
              </div>
            </Box3D>
          </React.Fragment>
        );
      })}

      {/* Travelling frame */}
      <Box3D
        width={30}
        height={30}
        depth={30}
        x={packetPosX}
        y={packetY}
        z={52}
        tone="lime"
        className="transition-transform duration-150 ease-linear"
      />
      <SceneLabel x={packetPosX} y={packetY - 32} z={52} tone="lime">
        <span className="text-[9px]">{packetType.length > 24 ? `${packetType.slice(0, 23)}…` : packetType}</span>
      </SceneLabel>
    </OrbitScene>
  );
}
