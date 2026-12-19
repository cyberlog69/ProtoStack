'use client';

import React from 'react';

export type BoxTone = 'panel' | 'lime' | 'cyan' | 'rose' | 'amber' | 'violet' | 'dim';

interface TonePalette {
  base: string;
  edge: string;
  glow: string;
}

const TONES: Record<BoxTone, TonePalette> = {
  panel: { base: '#101c25', edge: '#2b3d49', glow: 'none' },
  lime: { base: '#1d3311', edge: '#b8f36b', glow: '0 0 26px rgba(184,243,107,0.30)' },
  cyan: { base: '#0d2b33', edge: '#5bd6e8', glow: '0 0 26px rgba(91,214,232,0.30)' },
  rose: { base: '#33140f', edge: '#ff7a6b', glow: '0 0 26px rgba(255,122,107,0.30)' },
  amber: { base: '#33230d', edge: '#ffbd70', glow: '0 0 26px rgba(255,189,112,0.26)' },
  violet: { base: '#1f1433', edge: '#c084fc', glow: '0 0 26px rgba(192,132,252,0.26)' },
  dim: { base: '#0a1117', edge: '#1c2a34', glow: 'none' },
};

interface Box3DProps {
  width: number;
  height: number;
  depth: number;
  x?: number;
  y?: number;
  z?: number;
  tone?: BoxTone;
  opacity?: number;
  className?: string;
  /** Rendered on the front face only. */
  children?: React.ReactNode;
}

interface FaceSpec {
  key: string;
  width: number;
  height: number;
  transform: string;
  brightness: number;
}

/**
 * A six-face cuboid in a preserve-3d parent.
 *
 * Faces are tinted by brightness instead of separate colour tokens so a tone
 * only has to be defined once. The element itself carries no transform-origin
 * tricks: it is centred with translate(-50%, -50%) after the world offset.
 */
export default function Box3D({
  width,
  height,
  depth,
  x = 0,
  y = 0,
  z = 0,
  tone = 'panel',
  opacity = 1,
  className = '',
  children,
}: Box3DProps) {
  const palette = TONES[tone];

  const faces: FaceSpec[] = [
    { key: 'front', width, height, transform: `translateZ(${depth / 2}px)`, brightness: 1 },
    { key: 'back', width, height, transform: `rotateY(180deg) translateZ(${depth / 2}px)`, brightness: 0.45 },
    { key: 'right', width: depth, height, transform: `rotateY(90deg) translateZ(${width / 2}px)`, brightness: 0.7 },
    { key: 'left', width: depth, height, transform: `rotateY(-90deg) translateZ(${width / 2}px)`, brightness: 0.55 },
    { key: 'top', width, height: depth, transform: `rotateX(90deg) translateZ(${height / 2}px)`, brightness: 1.3 },
    { key: 'bottom', width, height: depth, transform: `rotateX(-90deg) translateZ(${height / 2}px)`, brightness: 0.35 },
  ];

  return (
    <div
      className={`absolute left-1/2 top-1/2 ${className}`}
      style={{
        width,
        height,
        transformStyle: 'preserve-3d',
        transform: `translate3d(${x}px, ${y}px, ${z}px) translate(-50%, -50%)`,
      }}
      aria-hidden="true"
    >
      {faces.map((face) => (
        <div
          key={face.key}
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: face.width,
            height: face.height,
            marginLeft: -face.width / 2,
            marginTop: -face.height / 2,
            transform: face.transform,
            background: palette.base,
            border: `1px solid ${palette.edge}`,
            filter: `brightness(${face.brightness})`,
            boxShadow: face.key === 'front' ? palette.glow : undefined,
            // Opacity goes on the faces: an element with opacity < 1 flattens
            // preserve-3d, which would collapse the cuboid into overlapping cards.
            opacity,
          }}
        >
          {face.key === 'front' ? children : null}
        </div>
      ))}
    </div>
  );
}

interface SceneLabelProps {
  x?: number;
  y?: number;
  z?: number;
  tone?: 'text' | 'muted' | 'dim' | 'lime' | 'cyan' | 'rose' | 'amber';
  className?: string;
  children: React.ReactNode;
}

const LABEL_TONES: Record<NonNullable<SceneLabelProps['tone']>, string> = {
  text: 'text-console-text',
  muted: 'text-console-muted',
  dim: 'text-console-dim',
  lime: 'text-console-lime',
  cyan: 'text-console-cyan',
  rose: 'text-console-rose',
  amber: 'text-console-amber',
};

/** Flat text anchored at a 3D point. Rotates with the scene, by design. */
export function SceneLabel({ x = 0, y = 0, z = 0, tone = 'muted', className = '', children }: SceneLabelProps) {
  return (
    <div
      className={`pointer-events-none absolute left-1/2 top-1/2 whitespace-nowrap font-mono ${LABEL_TONES[tone]} ${className}`}
      style={{ transform: `translate3d(${x}px, ${y}px, ${z}px) translate(-50%, -50%)` }}
      aria-hidden="true"
    >
      {children}
    </div>
  );
}
