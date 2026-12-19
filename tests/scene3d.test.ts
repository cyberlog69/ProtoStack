import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TILT_MAX,
  TILT_MIN,
  attackPacketPose,
  clampTilt,
  layerThickness,
  layoutNodes,
  orbitTransform,
  packetLift,
  packetX,
  phaseProgress,
  stackSlabs,
  wrapYaw,
} from '../src/lib/scene3d.ts';

test('camera tilt is clamped to the safe range and survives junk input', () => {
  assert.equal(clampTilt(90), TILT_MAX);
  assert.equal(clampTilt(-200), TILT_MIN);
  assert.equal(clampTilt(12), 12);
  assert.equal(clampTilt(Number.NaN), 0);
  assert.equal(clampTilt(Number.POSITIVE_INFINITY), 0);
});

test('yaw wraps into a single turn so dragging never accumulates', () => {
  assert.equal(wrapYaw(0), 0);
  assert.equal(wrapYaw(190), -170);
  assert.equal(wrapYaw(-190), 170);
  assert.equal(wrapYaw(360), 0);
  assert.equal(wrapYaw(720 + 45), 45);
});

test('orbit transform clamps scale and keeps both angles', () => {
  assert.equal(orbitTransform(12, -18, 1), 'scale(1.000) rotateX(12.00deg) rotateY(-18.00deg)');
  assert.match(orbitTransform(200, 400, 9), /^scale\(1\.800\)/);
  assert.match(orbitTransform(200, 400, 0.1), /^scale\(0\.300\)/);
  assert.match(orbitTransform(0, 0, Number.NaN), /^scale\(1\.000\)/);
});

test('actors are spread evenly and centred on the origin', () => {
  const five = layoutNodes(5);
  assert.equal(five.length, 5);
  assert.deepEqual(
    five.map((node) => node.x),
    [-320, -160, 0, 160, 320],
  );
  assert.equal(five[0].x + five[4].x, 0);
  assert.equal(five[2].z, 0);
  assert.ok(five[0].z < 0, 'edge nodes drift backwards');

  assert.deepEqual(layoutNodes(1), [{ index: 0, x: 0, z: 0 }]);
  assert.deepEqual(layoutNodes(0), []);
});

test('packet travel is clamped and arcs at the midpoint', () => {
  assert.equal(packetX(-1, -100, 100), -100);
  assert.equal(packetX(0.5, -100, 100), 0);
  assert.equal(packetX(4, -100, 100), 100);

  assert.equal(packetLift(0), 0);
  assert.equal(packetLift(1), 0);
  assert.ok(Math.abs(packetLift(0.5, 50) - 50) < 1e-9);
});

test('layer thickness is log-scaled, monotonic and bounded', () => {
  const sizes = [0, 4, 14, 20, 40, 60, 120];
  const thickness = sizes.map((bytes) => layerThickness(bytes));

  for (let index = 1; index < thickness.length; index += 1) {
    assert.ok(thickness[index] >= thickness[index - 1], `${sizes[index]} B must not shrink`);
  }

  assert.equal(layerThickness(null), 14);
  assert.equal(layerThickness(0), 10);
  assert.ok(layerThickness(100000) <= 46, 'huge headers are capped');
  assert.equal(layerThickness(-5), layerThickness(0));
});

test('stacked slabs never overlap and report their total height', () => {
  const { placements, height } = stackSlabs([
    { id: 'ethernet', name: 'Ethernet II', bytes: 14 },
    { id: 'ipv4', name: 'IPv4', bytes: 20 },
    { id: 'tcp', name: 'TCP', bytes: 20 },
  ]);

  assert.deepEqual(
    placements.map((slab) => slab.y),
    [-15, -60, -106],
  );
  assert.equal(height, 122);

  for (let index = 1; index < placements.length; index += 1) {
    const lower = placements[index - 1];
    const upper = placements[index];
    const clearance = lower.y - upper.y;
    assert.ok(
      clearance >= (lower.thickness + upper.thickness) / 2 + 14 - 1e-9,
      'slabs must keep the configured gap',
    );
  }

  assert.deepEqual(stackSlabs([]), { placements: [], height: 0 });
});

test('attack phases move the frame forward in order', () => {
  const precondition = phaseProgress('precondition');
  const action = phaseProgress('action');
  const impact = phaseProgress('impact');

  assert.ok(precondition < action && action < impact);
  assert.ok(precondition >= 0 && impact <= 1);
});

test('a mitigated attack stops short of the shield', () => {
  const open = attackPacketPose(0.5, false);
  assert.equal(open.x, 0);
  assert.equal(open.opacity, 1);
  assert.equal(open.stopped, false);

  const blocked = attackPacketPose(1, true);
  assert.equal(blocked.x, -52);
  assert.equal(blocked.stopped, true);
  assert.ok(blocked.opacity < 1);

  const early = attackPacketPose(0, true);
  assert.equal(early.x, -250);
  assert.equal(early.stopped, false);

  // Return traffic is stopped on its own side of the barrier.
  const reversed = attackPacketPose(1, true, 250, -250);
  assert.equal(reversed.x, 52);
  assert.equal(reversed.stopped, true);
});
