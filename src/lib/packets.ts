/**
 * Protocol maths used by the interactive header / datagram labs.
 *
 * Everything here is computed locally from the caller's inputs. No packet is
 * transmitted and no value is copied from a live capture.
 */

export type PacketBuildResult<T> = ({ ok: true } & T) | { ok: false; errors: string[] };

export function parseIpv4Address(input: string): Uint8Array | null {
  const parts = input.trim().split('.');
  if (parts.length !== 4) return null;

  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith('0')) return null;
    const value = Number(part);
    if (!Number.isInteger(value) || value < 0 || value > 255) return null;
    octets.push(value);
  }

  return Uint8Array.from(octets);
}

export function formatIpv4Address(bytes: Uint8Array): string {
  if (bytes.length !== 4) throw new Error('An IPv4 address must be 4 bytes.');
  return Array.from(bytes).join('.');
}

/**
 * RFC 1071 Internet checksum: one's-complement sum of 16-bit big-endian words,
 * then bitwise inversion. Odd trailing bytes are padded with zero.
 */
export function internetChecksum(bytes: Uint8Array): number {
  let sum = 0;
  for (let index = 0; index < bytes.length; index += 2) {
    const high = bytes[index];
    const low = index + 1 < bytes.length ? bytes[index + 1] : 0;
    sum += (high << 8) | low;
    sum = (sum & 0xffff) + (sum >>> 16);
  }
  while (sum >>> 16) {
    sum = (sum & 0xffff) + (sum >>> 16);
  }
  return ~sum & 0xffff;
}

function writeUint16(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = (value >>> 8) & 0xff;
  bytes[offset + 1] = value & 0xff;
}

function validateInteger(
  label: string,
  value: number,
  min: number,
  max: number,
  errors: string[],
): boolean {
  if (!Number.isInteger(value) || value < min || value > max) {
    errors.push(`${label} must be a whole number between ${min} and ${max}.`);
    return false;
  }
  return true;
}

export interface Ipv4HeaderInput {
  source: string;
  destination: string;
  protocol: number;
  ttl: number;
  dscp?: number;
  ecn?: number;
  identification?: number;
  dontFragment?: boolean;
  moreFragments?: boolean;
  /** Position of this fragment in 8-byte units (0–8191). */
  fragmentOffset?: number;
  payloadLength: number;
}

export interface Ipv4HeaderOutput {
  bytes: Uint8Array;
  checksum: number;
  totalLength: number;
}

export function buildIpv4Header(input: Ipv4HeaderInput): PacketBuildResult<Ipv4HeaderOutput> {
  const errors: string[] = [];
  const source = parseIpv4Address(input.source);
  const destination = parseIpv4Address(input.destination);

  if (!source) errors.push('Source must be a valid dotted-decimal IPv4 address (for example 192.0.2.10).');
  if (!destination) {
    errors.push('Destination must be a valid dotted-decimal IPv4 address (for example 198.51.100.20).');
  }

  validateInteger('TTL', input.ttl, 1, 255, errors);
  validateInteger('Protocol', input.protocol, 0, 255, errors);

  const dscp = input.dscp ?? 0;
  const ecn = input.ecn ?? 0;
  const identification = input.identification ?? 0;
  const fragmentOffset = input.fragmentOffset ?? 0;
  const dontFragment = Boolean(input.dontFragment);
  const moreFragments = Boolean(input.moreFragments);

  validateInteger('DSCP', dscp, 0, 63, errors);
  validateInteger('ECN', ecn, 0, 3, errors);
  validateInteger('Identification', identification, 0, 65535, errors);
  validateInteger('Fragment offset', fragmentOffset, 0, 8191, errors);
  validateInteger('Payload length', input.payloadLength, 0, 65515, errors);

  if (dontFragment && (moreFragments || fragmentOffset > 0)) {
    errors.push('DF (Don\u2019t Fragment) cannot be combined with MF or a non-zero fragment offset.');
  }

  if (errors.length > 0 || !source || !destination) {
    return { ok: false, errors };
  }

  const totalLength = 20 + input.payloadLength;
  const header = new Uint8Array(20);

  header[0] = 0x45; // Version 4, IHL 5 (20-byte header)
  header[1] = ((dscp & 0x3f) << 2) | (ecn & 0x03);
  writeUint16(header, 2, totalLength);
  writeUint16(header, 4, identification);

  const flagsAndOffset =
    (dontFragment ? 0x4000 : 0) | (moreFragments ? 0x2000 : 0) | (fragmentOffset & 0x1fff);
  writeUint16(header, 6, flagsAndOffset);

  header[8] = input.ttl;
  header[9] = input.protocol;
  // Bytes 10–11 remain zero while the checksum is computed.
  header.set(source, 12);
  header.set(destination, 16);

  const checksum = internetChecksum(header);
  writeUint16(header, 10, checksum);

  return {
    ok: true,
    bytes: header,
    checksum,
    totalLength,
  };
}

export interface UdpDatagramInput {
  sourceIp: string;
  destinationIp: string;
  sourcePort: number;
  destinationPort: number;
  payload: string | Uint8Array;
  checksumEnabled?: boolean;
}

export interface UdpDatagramOutput {
  bytes: Uint8Array;
  checksum: number;
  length: number;
  payloadLength: number;
}

const UDP_PROTOCOL_NUMBER = 17;
const MAX_UDP_PAYLOAD = 65535 - 20 - 8;

export function buildUdpDatagram(input: UdpDatagramInput): PacketBuildResult<UdpDatagramOutput> {
  const errors: string[] = [];
  const sourceIp = parseIpv4Address(input.sourceIp);
  const destinationIp = parseIpv4Address(input.destinationIp);

  if (!sourceIp) errors.push('Source IP must be a valid dotted-decimal IPv4 address.');
  if (!destinationIp) errors.push('Destination IP must be a valid dotted-decimal IPv4 address.');

  validateInteger('Source port', input.sourcePort, 0, 65535, errors);
  validateInteger('Destination port', input.destinationPort, 0, 65535, errors);

  const payloadBytes =
    typeof input.payload === 'string' ? new TextEncoder().encode(input.payload) : input.payload;

  if (payloadBytes.byteLength > MAX_UDP_PAYLOAD) {
    errors.push(
      `Payload is too large for UDP over IPv4 (${payloadBytes.byteLength} B; maximum ${MAX_UDP_PAYLOAD} B).`,
    );
  }

  if (errors.length > 0 || !sourceIp || !destinationIp) {
    return { ok: false, errors };
  }

  const udpLength = 8 + payloadBytes.byteLength;
  const bytes = new Uint8Array(udpLength);
  writeUint16(bytes, 0, input.sourcePort);
  writeUint16(bytes, 2, input.destinationPort);
  writeUint16(bytes, 4, udpLength);
  // Checksum field starts at zero; it is filled below when enabled.
  bytes.set(payloadBytes, 8);

  let checksum = 0;
  if (input.checksumEnabled !== false) {
    const pseudoHeader = new Uint8Array(12);
    pseudoHeader.set(sourceIp, 0);
    pseudoHeader.set(destinationIp, 4);
    pseudoHeader[8] = 0;
    pseudoHeader[9] = UDP_PROTOCOL_NUMBER;
    writeUint16(pseudoHeader, 10, udpLength);

    const checksumInput = new Uint8Array(pseudoHeader.length + bytes.length);
    checksumInput.set(pseudoHeader, 0);
    checksumInput.set(bytes, pseudoHeader.length);

    checksum = internetChecksum(checksumInput);
    // RFC 768: a computed checksum of zero is transmitted as all ones because
    // 0x0000 in an IPv4 UDP header means "checksum not computed".
    if (checksum === 0) checksum = 0xffff;
    writeUint16(bytes, 6, checksum);
  }

  return {
    ok: true,
    bytes,
    checksum,
    length: udpLength,
    payloadLength: payloadBytes.byteLength,
  };
}
