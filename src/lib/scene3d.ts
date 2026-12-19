/**
 * Geometry for the CSS 3D scenes.
 *
 * The scenes are drawn with `transform-style: preserve-3d` rather than WebGL,
 * so every position here is plain arithmetic that can be unit-tested in node.
 * Units are scene pixels and degrees; the caller owns the perspective.
 */

export const TILT_MIN = -74;
export const TILT_MAX = 26;

/** Clamps the camera tilt so the scene never flips inside out. */
export function clampTilt(degrees: number): number {
  if (!Number.isFinite(degrees)) return 0;
  return Math.min(TILT_MAX, Math.max(TILT_MIN, degrees));
}

/** Normalises a yaw angle into (-180, 180]. */
export function wrapYaw(degrees: number): number {
  if (!Number.isFinite(degrees)) return 0;
  return ((((degrees + 180) % 360) + 360) % 360) - 180;
}

export function orbitTransform(tilt: number, yaw: number, scale = 1): string {
  const safeScale = Number.isFinite(scale) ? Math.min(1.8, Math.max(0.3, scale)) : 1;
  return `scale(${safeScale.toFixed(3)}) rotateX(${clampTilt(tilt).toFixed(2)}deg) rotateY(${wrapYaw(yaw).toFixed(2)}deg)`;
}

export interface NodePlacement {
  index: number;
  x: number;
  z: number;
}

/**
 * Spreads actors evenly across the corridor, centred on the origin.
 * Nodes at the edges drift slightly backwards so the row reads as an arc
 * instead of a flat line once the scene is rotated.
 */
export function layoutNodes(count: number, maxWidth = 640, spacing = 200): NodePlacement[] {
  if (count <= 0) return [];

  const step = count > 1 ? Math.min(spacing, maxWidth / (count - 1)) : 0;

  return Array.from({ length: count }, (_, index) => {
    const x = (index - (count - 1) / 2) * step;
    const z = -Math.round(Math.abs(x) * 0.12) || 0;
    return { index, x, z };
  });
}

/** Position of a travelling packet between two nodes. `progress` is 0–1. */
export function packetX(progress: number, fromX: number, toX: number): number {
  const clamped = Math.min(1, Math.max(0, progress));
  return fromX + (toX - fromX) * clamped;
}

/** Arc height of the packet, peaking at the midpoint of the trip. */
export function packetLift(progress: number, height = 46): number {
  const clamped = Math.min(1, Math.max(0, progress));
  if (clamped === 0 || clamped === 1) return 0;
  return Math.sin(clamped * Math.PI) * height;
}

export interface SlabSpec {
  id: string;
  name: string;
  bytes: number | null;
}

export interface SlabPlacement extends SlabSpec {
  index: number;
  thickness: number;
  /** Centre of the slab. Negative values stack upwards from the base. */
  y: number;
}

/**
 * Slab thickness uses a log scale: a 4-byte VLAN tag and a 40-byte IPv6 header
 * cannot both be proportional on screen without one of them vanishing. The
 * scene states that it is a log scale so the reader is not misled.
 */
export function layerThickness(bytes: number | null): number {
  if (bytes === null) return 14;
  const safe = Math.max(0, bytes);
  return Math.round(Math.min(46, 10 + Math.log2(1 + safe) * 5));
}

/** Stacks header layers bottom-up with a fixed gap between them. */
export function stackSlabs(slabs: SlabSpec[], gap = 14): { placements: SlabPlacement[]; height: number } {
  const placements: SlabPlacement[] = [];
  let cursor = 0;

  slabs.forEach((slab, index) => {
    const thickness = layerThickness(slab.bytes);
    placements.push({ ...slab, index, thickness, y: -(cursor + thickness / 2) });
    cursor += thickness + gap;
  });

  return { placements, height: slabs.length === 0 ? 0 : cursor - gap };
}

export type AttackPhaseId = 'precondition' | 'action' | 'impact';

/**
 * The attack scene has no continuous clock: steps advance on a timer, so the
 * packet is parked at a phase-appropriate point and animated by CSS transition
 * rather than pretending to know a real byte offset.
 */
export function phaseProgress(phase: AttackPhaseId): number {
  switch (phase) {
    case 'precondition':
      return 0.15;
    case 'action':
      return 0.55;
    case 'impact':
      return 0.92;
    default:
      return 0.15;
  }
}

export interface AttackPacketPose {
  x: number;
  opacity: number;
  stopped: boolean;
}

/**
 * When a control is applied the packet is halted short of the shield instead of
 * reaching the target, which is the whole point of the mitigation toggle.
 */
export function attackPacketPose(
  progress: number,
  mitigated: boolean,
  fromX = -250,
  toX = 250,
  shieldX = 0,
): AttackPacketPose {
  const clamped = Math.min(1, Math.max(0, progress));

  if (!mitigated) {
    return { x: fromX + (toX - fromX) * clamped, opacity: 1, stopped: false };
  }

  // Stop on the side the frame approached from, so traffic travelling right to
  // left is blocked before crossing the barrier too.
  const approach = fromX >= shieldX ? 1 : -1;
  const stopX = shieldX + approach * 52;
  return {
    x: fromX + (stopX - fromX) * clamped,
    opacity: 1 - clamped * 0.3,
    stopped: clamped >= 0.9,
  };
}
