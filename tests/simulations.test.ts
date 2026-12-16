import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildIpv4Header,
  buildUdpDatagram,
  formatIpv4Address,
  internetChecksum,
  parseIpv4Address,
} from '../src/lib/packets.ts';
import { buildTcpSession } from '../src/lib/tcp-session.ts';
import {
  qosExchange,
  topicMatches,
  validatePublishTopic,
  validateSubscriptionFilter,
} from '../src/lib/mqtt.ts';
import { calculateSubnet, ipv4ToUint32, prefixToMask } from '../src/lib/subnet.ts';
import {
  fieldForOffset,
  parseIpv4Header,
  parseUdpDatagram,
  verifyInternetChecksum,
} from '../src/lib/header-fields.ts';

test('parses only strict dotted-decimal IPv4 addresses', () => {
  assert.deepEqual(Array.from(parseIpv4Address('192.0.2.10') ?? []), [192, 0, 2, 10]);
  assert.equal(parseIpv4Address('256.0.0.1'), null);
  assert.equal(parseIpv4Address('192.0.2'), null);
  assert.equal(parseIpv4Address('192.0.2.01'), null);
  assert.equal(parseIpv4Address('not-an-ip'), null);
  assert.equal(formatIpv4Address(Uint8Array.from([203, 0, 113, 7])), '203.0.113.7');
});

test('RFC 1071 checksum matches the documented example and verifies to zero', () => {
  const sample = Uint8Array.from([0x00, 0x01, 0xf2, 0x03, 0xf4, 0xf5, 0xf6, 0xf7]);
  assert.equal(internetChecksum(sample), 0x220d);

  // Odd-length input is padded with a zero byte on the right.
  assert.equal(internetChecksum(Uint8Array.from([0x01, 0x02, 0x03])), internetChecksum(Uint8Array.from([0x01, 0x02, 0x03, 0x00])));
});

test('IPv4 header lab computes total length, flags and a verifiable checksum', () => {
  const result = buildIpv4Header({
    source: '192.0.2.10',
    destination: '198.51.100.20',
    protocol: 6,
    ttl: 64,
    dscp: 0,
    identification: 0x1234,
    dontFragment: true,
    payloadLength: 40,
  });

  assert.equal(result.ok, true);
  if (!result.ok) return;

  const bytes = result.bytes;
  assert.equal(bytes.length, 20);
  assert.equal(bytes[0], 0x45);
  assert.equal(result.totalLength, 60);
  assert.equal((bytes[2] << 8) | bytes[3], 60);
  assert.equal((bytes[6] << 8) | bytes[7], 0x4000); // DF set
  assert.equal(bytes[8], 64);
  assert.equal(bytes[9], 6);
  assert.deepEqual(Array.from(bytes.slice(12, 16)), [192, 0, 2, 10]);
  assert.deepEqual(Array.from(bytes.slice(16, 20)), [198, 51, 100, 20]);
  assert.equal((bytes[10] << 8) | bytes[11], result.checksum);

  // A header containing its own checksum must sum to 0xFFFF (verify to zero).
  assert.equal(internetChecksum(bytes), 0);

  const differentTtl = buildIpv4Header({
    source: '192.0.2.10',
    destination: '198.51.100.20',
    protocol: 6,
    ttl: 63,
    dscp: 0,
    identification: 0x1234,
    dontFragment: true,
    payloadLength: 40,
  });
  assert.equal(differentTtl.ok, true);
  if (differentTtl.ok) {
    assert.notEqual(differentTtl.checksum, result.checksum);
  }
});

test('IPv4 header lab validates inputs and rejects contradictory flags', () => {
  const invalidIp = buildIpv4Header({
    source: '999.0.0.1',
    destination: '198.51.100.20',
    protocol: 17,
    ttl: 64,
    payloadLength: 10,
  });
  assert.equal(invalidIp.ok, false);
  if (!invalidIp.ok) assert.match(invalidIp.errors.join(' '), /Source/);

  const conflictingFlags = buildIpv4Header({
    source: '192.0.2.10',
    destination: '198.51.100.20',
    protocol: 17,
    ttl: 64,
    dontFragment: true,
    moreFragments: true,
    payloadLength: 10,
  });
  assert.equal(conflictingFlags.ok, false);
  if (!conflictingFlags.ok) assert.match(conflictingFlags.errors.join(' '), /DF/);

  const badTtl = buildIpv4Header({
    source: '192.0.2.10',
    destination: '198.51.100.20',
    protocol: 17,
    ttl: 0,
    payloadLength: 10,
  });
  assert.equal(badTtl.ok, false);

  const tooLarge = buildIpv4Header({
    source: '192.0.2.10',
    destination: '198.51.100.20',
    protocol: 17,
    ttl: 64,
    payloadLength: 65516,
  });
  assert.equal(tooLarge.ok, false);
});

test('IPv4 fragmentation fields encode MF and 8-byte fragment offset', () => {
  const result = buildIpv4Header({
    source: '192.0.2.10',
    destination: '198.51.100.20',
    protocol: 17,
    ttl: 32,
    moreFragments: true,
    fragmentOffset: 185,
    payloadLength: 1480,
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal((result.bytes[6] << 8) | result.bytes[7], 0x2000 | 185);
});

test('UDP lab computes a real pseudo-header checksum and can omit it', () => {
  const result = buildUdpDatagram({
    sourceIp: '192.0.2.10',
    destinationIp: '198.51.100.20',
    sourcePort: 53000,
    destinationPort: 53,
    payload: 'café',
  });

  assert.equal(result.ok, true);
  if (!result.ok) return;

  // 'café' is 4 characters but 5 UTF-8 bytes.
  assert.equal(result.payloadLength, 5);
  assert.equal(result.length, 13);
  assert.equal(result.bytes.length, 13);
  assert.equal(result.checksum !== 0, true);
  assert.equal((result.bytes[6] << 8) | result.bytes[7], result.checksum);
  assert.equal(((result.bytes[0] << 8) | result.bytes[1]), 53000);
  assert.equal(((result.bytes[4] << 8) | result.bytes[5]), 13);

  // Recomputing the checksum over pseudo-header + datagram must yield zero.
  const pseudoHeader = Uint8Array.from([
    192, 0, 2, 10,
    198, 51, 100, 20,
    0, 17,
    0, 13,
  ]);
  const combined = new Uint8Array(pseudoHeader.length + result.bytes.length);
  combined.set(pseudoHeader, 0);
  combined.set(result.bytes, pseudoHeader.length);
  assert.equal(internetChecksum(combined), 0);

  const noChecksum = buildUdpDatagram({
    sourceIp: '192.0.2.10',
    destinationIp: '198.51.100.20',
    sourcePort: 53000,
    destinationPort: 53,
    payload: 'hello',
    checksumEnabled: false,
  });
  assert.equal(noChecksum.ok, true);
  if (noChecksum.ok) {
    assert.equal(noChecksum.checksum, 0);
    assert.equal((noChecksum.bytes[6] << 8) | noChecksum.bytes[7], 0);
  }
});

test('UDP lab rejects bad addresses, ports and oversized payloads', () => {
  const badPort = buildUdpDatagram({
    sourceIp: '192.0.2.10',
    destinationIp: '198.51.100.20',
    sourcePort: 70000,
    destinationPort: 53,
    payload: 'x',
  });
  assert.equal(badPort.ok, false);

  const badIp = buildUdpDatagram({
    sourceIp: '192.0.2.10',
    destinationIp: '20.0.0',
    sourcePort: 1234,
    destinationPort: 53,
    payload: 'x',
  });
  assert.equal(badIp.ok, false);

  const oversized = buildUdpDatagram({
    sourceIp: '192.0.2.10',
    destinationIp: '198.51.100.20',
    sourcePort: 1234,
    destinationPort: 53,
    payload: new Uint8Array(65508),
  });
  assert.equal(oversized.ok, false);
});

test('TCP clean session advances sequence numbers and reaches CLOSED', () => {
  const payload = 'GET / HTTP/1.1';
  const session = buildTcpSession(1000, 5000, payload, 'clean');
  const segments = session.events.filter((event) => event.kind === 'segment');
  const lengths = Array.from(segments, (event) => event.length);

  assert.equal(session.payloadLength, payload.length);
  assert.equal(session.events.some((event) => event.lost), false);
  assert.equal(session.events.some((event) => event.retransmission), false);
  assert.equal(lengths.some((value) => Number.isNaN(value)), false);

  const syn = segments.find((event) => event.flags === 'SYN');
  assert.deepEqual([syn?.seq, syn?.ack, syn?.clientState], [1000, null, 'SYN_SENT']);

  const synAck = segments.find((event) => event.flags === 'SYN, ACK');
  assert.deepEqual([synAck?.seq, synAck?.ack, synAck?.serverState], [5000, 1001, 'SYN_RECEIVED']);

  const data = segments.find((event) => event.length > 0);
  assert.deepEqual([data?.seq, data?.ack, data?.length], [1001, 5001, payload.length]);

  const dataAck = segments.find(
    (event) => event.from === 'server' && event.ack === 1001 + payload.length,
  );
  assert.equal(dataAck?.seq, 5001);

  const clientFin = segments.find((event) => event.flags === 'FIN, ACK' && event.from === 'client');
  assert.deepEqual([clientFin?.seq, clientFin?.ack, clientFin?.clientState], [
    1001 + payload.length,
    5001,
    'FIN_WAIT_1',
  ]);

  const finalAck = segments.at(-1);
  assert.deepEqual(
    [finalAck?.flags, finalAck?.seq, finalAck?.ack, finalAck?.clientState, finalAck?.serverState],
    ['ACK', 1002 + payload.length, 5002, 'TIME_WAIT', 'CLOSED'],
  );

  const notice = session.events.at(-1);
  assert.equal(notice?.kind, 'notice');
  assert.deepEqual([notice?.clientState, notice?.serverState], ['CLOSED', 'CLOSED']);
});

test('TCP sequence arithmetic counts UTF-8 payload bytes, not characters', () => {
  const session = buildTcpSession(1000, 5000, 'café', 'clean');
  assert.equal(session.payloadLength, 5);
  const dataAck = session.events.find(
    (event) => event.kind === 'segment' && event.from === 'server' && event.ack === 1006,
  );
  assert.ok(dataAck);
});

test('TCP loss scenarios show retransmission with the original sequence number', () => {
  const synthLoss = buildTcpSession(1000, 5000, 'hello', 'drop-syn-ack');
  const lostSynAck = synthLoss.events.find((event) => event.lost);
  assert.equal(lostSynAck?.title, 'SYN-ACK dropped in transit');
  const retransmittedSyn = synthLoss.events.find(
    (event) => event.retransmission && event.flags === 'SYN',
  );
  assert.equal(retransmittedSyn?.seq, 1000);
  assert.equal(synthLoss.events.at(-1)?.clientState, 'CLOSED');

  const dataLoss = buildTcpSession(1000, 5000, 'hello', 'drop-data');
  const lostData = dataLoss.events.find((event) => event.lost);
  assert.equal(lostData?.length, 5);
  const retransmittedData = dataLoss.events.find(
    (event) => event.retransmission && event.from === 'client' && event.length === 5,
  );
  assert.equal(retransmittedData?.seq, lostData?.seq);
  assert.equal(dataLoss.events.at(-1)?.serverState, 'CLOSED');
});

test('MQTT topic matching follows wildcard and $SYS rules', () => {
  assert.equal(topicMatches('smart-home/+/temp', 'smart-home/livingroom/temp'), true);
  assert.equal(topicMatches('smart-home/+/temp', 'smart-home/kitchen/humidity'), false);
  assert.equal(topicMatches('smart-home/#', 'smart-home'), true);
  assert.equal(topicMatches('smart-home/#', 'smart-home/a/b/c'), true);
  assert.equal(topicMatches('#', 'any/topic'), true);
  assert.equal(topicMatches('#', '$SYS/broker/uptime'), false);
  assert.equal(topicMatches('+/broker/uptime', '$SYS/broker/uptime'), false);
  assert.equal(topicMatches('$SYS/#', '$SYS/broker/uptime'), true);
  assert.equal(topicMatches('a/+/c', 'a//c'), true);
});

test('MQTT filter and publish validation catches invalid wildcard placement', () => {
  assert.equal(validateSubscriptionFilter('smart-home/#').ok, true);
  assert.equal(validateSubscriptionFilter('smart-home/+/temp').ok, true);
  assert.equal(validateSubscriptionFilter('#').ok, true);
  assert.equal(validateSubscriptionFilter('').ok, false);
  assert.equal(validateSubscriptionFilter('sensors/#/temp').ok, false);
  assert.equal(validateSubscriptionFilter('sensors/temp#').ok, false);
  assert.equal(validateSubscriptionFilter('sensors/temp+').ok, false);
  assert.equal(validateSubscriptionFilter('sensors/a+b/temp').ok, false);

  assert.equal(validatePublishTopic('smart-home/livingroom/temp').ok, true);
  assert.equal(validatePublishTopic('').ok, false);
  assert.equal(validatePublishTopic('smart-home/+/temp').ok, false);
  assert.equal(validatePublishTopic('smart-home/#').ok, false);
});

test('MQTT QoS exchanges match the protocol handshake and delivery points', () => {
  const qos0 = qosExchange(0, null);
  assert.deepEqual(qos0.map((packet) => packet.packet), ['PUBLISH']);
  assert.equal(qos0[0].deliversToSubscribers, true);

  const qos1 = qosExchange(1, 7);
  assert.deepEqual(qos1.map((packet) => packet.packet), ['PUBLISH', 'PUBACK']);
  assert.equal(qos1[0].deliversToSubscribers, true);
  assert.match(qos1[0].note, /id 7/);

  const qos2 = qosExchange(2, 9);
  assert.deepEqual(qos2.map((packet) => packet.packet), ['PUBLISH', 'PUBREC', 'PUBREL', 'PUBCOMP']);
  assert.deepEqual(qos2.map((packet) => packet.deliversToSubscribers), [false, false, true, false]);
});

test('subnet calculator derives network, broadcast and host range', () => {
  const result = calculateSubnet('192.0.2.130', 26);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.network, '192.0.2.128');
  assert.equal(result.broadcast, '192.0.2.191');
  assert.equal(result.netmask, '255.255.255.192');
  assert.equal(result.wildcard, '0.0.0.63');
  assert.equal(result.firstHost, '192.0.2.129');
  assert.equal(result.lastHost, '192.0.2.190');
  assert.equal(result.usableHosts, 62);
  assert.equal(result.totalAddresses, 64);
  assert.equal(result.binary.address, '11000000.00000000.00000010.10000010');
  assert.deepEqual(result.notes, []);
});

test('subnet calculator handles /31, /32, host bits in network address and bad input', () => {
  const pointToPoint = calculateSubnet('203.0.113.4', 31);
  assert.equal(pointToPoint.ok, true);
  if (pointToPoint.ok) {
    assert.equal(pointToPoint.usableHosts, 2);
    assert.equal(pointToPoint.firstHost, '203.0.113.4');
    assert.equal(pointToPoint.lastHost, '203.0.113.5');
  }

  const single = calculateSubnet('203.0.113.9', 32);
  assert.equal(single.ok, true);
  if (single.ok) {
    assert.equal(single.network, '203.0.113.9');
    assert.equal(single.broadcast, '203.0.113.9');
    assert.equal(single.usableHosts, 1);
  }

  const networkAddress = calculateSubnet('198.51.100.0', 24);
  assert.equal(networkAddress.ok, true);
  if (networkAddress.ok) {
    assert.match(networkAddress.notes.join(' '), /network address/);
  }

  assert.equal(calculateSubnet('198.51.100.1', 33).ok, false);
  assert.equal(calculateSubnet('198.51.100', 24).ok, false);
  assert.equal(calculateSubnet('198.51.100.1', 24.5).ok, false);
  assert.equal(ipv4ToUint32(Uint8Array.from([255, 255, 255, 255])), 0xffffffff);
  assert.equal(prefixToMask(0), 0);
  assert.equal(prefixToMask(24), 0xffffff00);
});

test('IPv4 field inspector decodes every field from the shown bytes', () => {
  const built = buildIpv4Header({
    source: '192.0.2.10',
    destination: '198.51.100.20',
    protocol: 6,
    ttl: 64,
    dscp: 10,
    ecn: 2,
    identification: 0x1234,
    dontFragment: true,
    payloadLength: 40,
  });
  assert.equal(built.ok, true);
  if (!built.ok) return;

  const parsed = parseIpv4Header(built.bytes);
  assert.ok(parsed);
  if (!parsed) return;

  assert.equal(parsed.version, 4);
  assert.equal(parsed.ihl, 5);
  assert.equal(parsed.headerLength, 20);
  assert.equal(parsed.dscp, 10);
  assert.equal(parsed.ecn, 2);
  assert.equal(parsed.totalLength, 60);
  assert.equal(parsed.identification, 0x1234);
  assert.equal(parsed.dontFragment, true);
  assert.equal(parsed.moreFragments, false);
  assert.equal(parsed.fragmentOffset, 0);
  assert.equal(parsed.ttl, 64);
  assert.equal(parsed.protocol, 6);
  assert.equal(parsed.checksum, built.checksum);
  assert.equal(parsed.checksumValid, true);
  assert.equal(parsed.source, '192.0.2.10');
  assert.equal(parsed.destination, '198.51.100.20');
  assert.equal(parsed.fields.length, 10);

  // Fields tile the 20-byte header exactly once, in offset order.
  let cursor = 0;
  for (const field of parsed.fields) {
    assert.equal(field.start, cursor, `${field.id} should start at byte ${cursor}`);
    assert.ok(field.end >= field.start, `${field.id} has an invalid range`);
    cursor = field.end + 1;
  }
  assert.equal(cursor, 20);

  assert.equal(fieldForOffset(parsed.fields, 0)?.id, 'version-ihl');
  assert.equal(fieldForOffset(parsed.fields, 8)?.id, 'ttl');
  assert.equal(fieldForOffset(parsed.fields, 11)?.id, 'checksum');
  assert.equal(fieldForOffset(parsed.fields, 17)?.id, 'destination');
  assert.equal(fieldForOffset(parsed.fields, 20), undefined);
});

test('one flipped TTL bit fails checksum verification', () => {
  const built = buildIpv4Header({
    source: '192.0.2.10',
    destination: '198.51.100.20',
    protocol: 17,
    ttl: 64,
    payloadLength: 12,
  });
  assert.equal(built.ok, true);
  if (!built.ok) return;

  assert.equal(verifyInternetChecksum(built.bytes), true);

  const corrupted = Uint8Array.from(built.bytes);
  corrupted[8] = corrupted[8] ^ 0x01;

  assert.equal(verifyInternetChecksum(corrupted), false);
  const parsed = parseIpv4Header(corrupted);
  assert.ok(parsed);
  assert.equal(parsed?.ttl, 65);
  assert.equal(parsed?.checksumValid, false);
  assert.equal(parsed?.checksum, built.checksum);
});

test('IPv4 field inspector refuses buffers that are not IPv4 headers', () => {
  assert.equal(parseIpv4Header(new Uint8Array(19)), null);
  const ipv6 = new Uint8Array(20);
  ipv6[0] = 0x60;
  assert.equal(parseIpv4Header(ipv6), null);

  const badIhl = new Uint8Array(20);
  badIhl[0] = 0x43; // version 4, IHL 3 → 12-byte header, below the minimum
  assert.equal(parseIpv4Header(badIhl), null);
});

test('UDP field inspector maps the header and payload range', () => {
  const built = buildUdpDatagram({
    sourceIp: '192.0.2.10',
    destinationIp: '198.51.100.20',
    sourcePort: 53000,
    destinationPort: 53,
    payload: 'café',
  });
  assert.equal(built.ok, true);
  if (!built.ok) return;

  const parsed = parseUdpDatagram(built.bytes);
  assert.ok(parsed);
  if (!parsed) return;

  assert.equal(parsed.sourcePort, 53000);
  assert.equal(parsed.destinationPort, 53);
  assert.equal(parsed.length, 13);
  assert.equal(parsed.checksum, built.checksum);
  assert.equal(parsed.payloadLength, 5);

  const payloadField = parsed.fields.find((field) => field.id === 'udp-payload');
  assert.deepEqual([payloadField?.start, payloadField?.end, payloadField?.value], [8, 12, '5 B']);
  assert.equal(fieldForOffset(parsed.fields, 7)?.id, 'udp-checksum');
  assert.equal(fieldForOffset(parsed.fields, 8)?.id, 'udp-payload');

  const empty = buildUdpDatagram({
    sourceIp: '192.0.2.10',
    destinationIp: '198.51.100.20',
    sourcePort: 53000,
    destinationPort: 53,
    payload: '',
  });
  assert.equal(empty.ok, true);
  if (!empty.ok) return;
  const emptyParsed = parseUdpDatagram(empty.bytes);
  const emptyPayload = emptyParsed?.fields.find((field) => field.id === 'udp-payload');
  assert.equal(emptyParsed?.payloadLength, 0);
  assert.equal(emptyPayload?.end, emptyPayload ? emptyPayload.start - 1 : 0);
  assert.equal(parseUdpDatagram(new Uint8Array(7)), null);

  const noChecksum = buildUdpDatagram({
    sourceIp: '192.0.2.10',
    destinationIp: '198.51.100.20',
    sourcePort: 53000,
    destinationPort: 53,
    payload: 'hello',
    checksumEnabled: false,
  });
  assert.equal(noChecksum.ok, true);
  if (!noChecksum.ok) return;
  const noChecksumParsed = parseUdpDatagram(noChecksum.bytes);
  assert.equal(noChecksumParsed?.fields.find((field) => field.id === 'udp-checksum')?.value, '0x0000 (not computed)');
});
