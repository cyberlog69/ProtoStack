'use client';

import React from 'react';
import { Skull, Shield, ShieldCheck } from 'lucide-react';
import type { AttackStep } from '@/data/attacks';
import { attackPhase } from '@/data/attackPhases';
import { attackPacketPose, phaseProgress } from '@/lib/scene3d';
import type { SimulationState } from '../PacketFlowAnimation';
import OrbitScene from './OrbitScene';
import Box3D, { SceneLabel } from './Box3D';

interface AttackPath3DProps {
  step: AttackStep;
  mitigated: boolean;
  protocolName: string;
  state: SimulationState;
}

const STATE_TEXT: Record<SimulationState, string> = {
  idle: 'ready',
  running: 'traffic in transit',
  paused: 'paused',
  complete: 'sequence delivered',
};

/**
 * The attack path as a 3D room: attacker on the left, target on the right, and
 * a control plane that physically stops the frame when mitigations are on.
 * Nothing here sends or generates traffic — the position comes from the phase.
 */
export default function AttackPath3D({ step, mitigated, protocolName, state }: AttackPath3DProps) {
  const phase = attackPhase(step.phase);
  const reversed = step.trafficDirection === 'target-to-attacker';
  const from = reversed ? 225 : -225;
  const to = reversed ? -225 : 225;
  const progress = phaseProgress(step.phase);
  const pose = attackPacketPose(progress, mitigated, from, to);
  const running = state === 'running';

  return (
    <OrbitScene
      label={`${protocolName} attack path in 3D`}
      summary={`A 3D attack path for ${step.title}. ${
        mitigated ? 'A security control blocks the frame before it reaches the target.' : 'The frame travels from the attacker to the target.'
      } Phase: ${phase?.label ?? step.phase}.`}
      initialTilt={13}
      initialYaw={-14}
      stageClassName="h-[280px] sm:h-[320px]"
      sceneWidth={580}
    >
      <Box3D width={540} height={8} depth={260} y={100} tone="dim" />
      <Box3D
        width={460}
        height={3}
        depth={3}
        y={60}
        tone={mitigated ? 'lime' : running ? 'rose' : 'dim'}
        opacity={state === 'idle' ? 0.4 : 0.9}
      />

      {/* Attacker */}
      <Box3D width={92} height={92} depth={22} x={-225} y={0} tone={mitigated ? 'dim' : 'rose'} opacity={mitigated ? 0.6 : 1}>
        <div className="flex h-full w-full flex-col items-center justify-center gap-1">
          <Skull className={`h-5 w-5 ${mitigated ? 'text-console-dim' : 'text-console-rose'}`} aria-hidden="true" />
          <span className="text-[9px] font-bold text-console-text">Attacker</span>
          <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-console-dim">
            {phase?.label ?? step.phase}
          </span>
        </div>
      </Box3D>
      <SceneLabel x={-225} y={70} tone={mitigated ? 'dim' : 'rose'}>
        <span className="text-[9px] uppercase tracking-[0.12em]">untrusted</span>
      </SceneLabel>

      {/* Target */}
      <Box3D width={92} height={92} depth={22} x={225} y={0} tone={mitigated ? 'lime' : 'cyan'}>
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-1">
          {mitigated ? (
            <ShieldCheck className="h-5 w-5 text-console-lime" aria-hidden="true" />
          ) : (
            <Shield className="h-5 w-5 text-console-cyan" aria-hidden="true" />
          )}
          <span className="max-w-[84px] truncate text-[9px] font-bold text-console-text">{protocolName}</span>
          <span
            className={`font-mono text-[8px] uppercase tracking-[0.1em] ${
              mitigated ? 'text-console-lime' : 'text-console-dim'
            }`}
          >
            {mitigated ? 'protected' : 'target'}
          </span>
        </div>
      </Box3D>
      <SceneLabel x={225} y={70} tone={mitigated ? 'lime' : 'cyan'}>
        <span className="text-[9px] uppercase tracking-[0.12em]">{mitigated ? 'contained' : 'at risk'}</span>
      </SceneLabel>

      {/* Control plane */}
      {mitigated && (
        <Box3D
          width={10}
          height={190}
          depth={190}
          x={0}
          y={-6}
          tone="lime"
          opacity={0.9}
          className="transition-opacity duration-300"
        />
      )}
      {mitigated && (
        <SceneLabel x={0} y={-118} tone="lime">
          <span className="text-[9px] uppercase tracking-[0.12em]">control</span>
        </SceneLabel>
      )}

      {/* Frame */}
      <Box3D
        width={26}
        height={26}
        depth={26}
        x={pose.x}
        y={-14}
        tone={mitigated ? 'amber' : 'rose'}
        opacity={pose.opacity}
        className="transition-transform duration-700 ease-out"
      />
      <SceneLabel x={pose.x} y={-54} tone={mitigated ? 'amber' : 'rose'}>
        <span className="text-[9px]">{mitigated && pose.stopped ? 'blocked' : phase?.label ?? step.phase}</span>
      </SceneLabel>

      <SceneLabel x={0} y={148} tone="dim">
        <span className="text-[9px] uppercase tracking-[0.14em]">{STATE_TEXT[state]}</span>
      </SceneLabel>
    </OrbitScene>
  );
}
