/**
 * Field maps for the bytes built by `src/lib/packets.ts`.
 *
 * Every value is decoded from the byte array the caller passes in, so the
 * inspector always describes the exact bytes on screen — including bytes the
 * learner has deliberately corrupted. Nothing here reads a live capture.
 */

import { internetChecksum } from './packets';

export interface HexField {
  id: string;
  name: string;
  /** First byte offset covered by the field, inclusive. */
  start: number;
  /** Last byte offset covered by the field, inclusive. May be less than start for an empty field. */
  end: number;
  value: string;
  note: string;
}

const IP_PROTOCOL_NAMES: Record<number, string> = {
  1: 'ICMP',
  6: 'TCP',
  17: 'UDP',
  47: 'GRE',
  58: 'ICMPv6',
};

function hexWord(value: number): string {
  return value.toString(16).padStart(4, '0');
}

function readUint16(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0);
}

/** RFC 1071 verification: a correct checksum makes the one's-complement sum zero. */
export function verifyInternetChecksum(bytes: Uint8Array): boolean {
  return internetChecksum(bytes) === 0;
}

export interface ParsedIpv4Header {
  fields: HexField[];
  version: number;
  ihl: number;
  headerLength: number;
  dscp: number;
  ecn: number;
  totalLength: number;
  identification: number;
  dontFragment: boolean;
  moreFragments: boolean;
  fragmentOffset: number;
  ttl: number;
  protocol: number;
  checksum: number;
  checksumValid: boolean;
  source: string;
  destination: string;
}

/**
 * Decodes the fixed IPv4 fields from `bytes`. Returns null when the buffer is
 * too short or the version nibble is not 4, rather than guessing.
 */
export function parseIpv4Header(bytes: Uint8Array): ParsedIpv4Header | null {
  if (bytes.length < 20) return null;

  const version = (bytes[0] ?? 0) >> 4;
  if (version !== 4) return null;

  const ihl = (bytes[0] ?? 0) & 0x0f;
  const headerLength = ihl * 4;
  if (headerLength < 20 || headerLength > bytes.length) return null;

  const header = bytes.slice(0, headerLength);
  const dscp = (bytes[1] ?? 0) >> 2;
  const ecn = (bytes[1] ?? 0) & 0x03;
  const totalLength = readUint16(bytes, 2);
  const identification = readUint16(bytes, 4);
  const flagsAndOffset = readUint16(bytes, 6);
  const dontFragment = (flagsAndOffset & 0x4000) !== 0;
  const moreFragments = (flagsAndOffset & 0x2000) !== 0;
  const fragmentOffset = flagsAndOffset & 0x1fff;
  const ttl = bytes[8] ?? 0;
  const protocol = bytes[9] ?? 0;
  const checksum = readUint16(bytes, 10);
  const checksumValid = verifyInternetChecksum(header);

  const source = `${bytes[12]}.${bytes[13]}.${bytes[14]}.${bytes[15]}`;
  const destination = `${bytes[16]}.${bytes[17]}.${bytes[18]}.${bytes[19]}`;

  const flagsLabel =
    [dontFragment ? 'DF' : null, moreFragments ? 'MF' : null].filter(Boolean).join('+') || 'none';

  const fields: HexField[] = [
    {
      id: 'version-ihl',
      name: 'Version + IHL',
      start: 0,
      end: 0,
      value: `v${version} · IHL ${ihl} (${headerLength} B)`,
      note: 'RFC 791 §3.1. The high nibble is the IP version; IHL counts 32-bit words, so 5 means a 20-byte header.',
    },
    {
      id: 'dscp-ecn',
      name: 'DSCP + ECN',
      start: 1,
      end: 1,
      value: `DSCP ${dscp} · ECN ${ecn}`,
      note: 'RFC 2474 differentiated services and RFC 3168 explicit congestion notification share this byte.',
    },
    {
      id: 'total-length',
      name: 'Total length',
      start: 2,
      end: 3,
      value: `${totalLength} B`,
      note: 'Header plus payload in bytes, maximum 65,535. Receivers use it to find the end of the datagram.',
    },
    {
      id: 'identification',
      name: 'Identification',
      start: 4,
      end: 5,
      value: `0x${hexWord(identification)}`,
      note: 'RFC 791. Fragments that belong to one datagram carry the same identification value.',
    },
    {
      id: 'flags-offset',
      name: 'Flags + fragment offset',
      start: 6,
      end: 7,
      value: `${flagsLabel} · offset ${fragmentOffset}`,
      note: 'DF = 0x4000, MF = 0x2000. The low 13 bits locate this fragment in 8-byte units.',
    },
    {
      id: 'ttl',
      name: 'TTL',
      start: 8,
      end: 8,
      value: `${ttl}`,
      note: 'RFC 791. Each router decrements TTL by one; a datagram that reaches zero is dropped and reported with ICMP.',
    },
    {
      id: 'protocol',
      name: 'Protocol',
      start: 9,
      end: 9,
      value: `${protocol}${IP_PROTOCOL_NAMES[protocol] ? ` (${IP_PROTOCOL_NAMES[protocol]})` : ''}`,
      note: 'RFC 790 payload protocol number: 1 ICMP, 6 TCP, 17 UDP, 47 GRE.',
    },
    {
      id: 'checksum',
      name: 'Header checksum',
      start: 10,
      end: 11,
      value: `0x${hexWord(checksum)} · ${checksumValid ? 'verifies' : 'fails'}`,
      note: 'RFC 1071 one\u2019s-complement sum over the header with this field set to zero. A valid header sums to zero.',
    },
    {
      id: 'source',
      name: 'Source address',
      start: 12,
      end: 15,
      value: source,
      note: 'RFC 791. The sender address; it is not authenticated by IPv4 itself.',
    },
    {
      id: 'destination',
      name: 'Destination address',
      start: 16,
      end: 19,
      value: destination,
      note: 'RFC 791. The address routers forward toward; NAT rewrites it in transit.',
    },
  ];

  return {
    fields,
    version,
    ihl,
    headerLength,
    dscp,
    ecn,
    totalLength,
    identification,
    dontFragment,
    moreFragments,
    fragmentOffset,
    ttl,
    protocol,
    checksum,
    checksumValid,
    source,
    destination,
  };
}

export interface ParsedUdpDatagram {
  fields: HexField[];
  sourcePort: number;
  destinationPort: number;
  length: number;
  checksum: number;
  payloadLength: number;
}

/** Decodes the 8-byte UDP header and marks the payload range. */
export function parseUdpDatagram(bytes: Uint8Array): ParsedUdpDatagram | null {
  if (bytes.length < 8) return null;

  const sourcePort = readUint16(bytes, 0);
  const destinationPort = readUint16(bytes, 2);
  const length = readUint16(bytes, 4);
  const checksum = readUint16(bytes, 6);
  const payloadLength = Math.max(0, bytes.length - 8);

  const fields: HexField[] = [
    {
      id: 'udp-source-port',
      name: 'Source port',
      start: 0,
      end: 1,
      value: `${sourcePort}`,
      note: 'RFC 768. The sending application\u2019s port; replies are addressed to it.',
    },
    {
      id: 'udp-destination-port',
      name: 'Destination port',
      start: 2,
      end: 3,
      value: `${destinationPort}`,
      note: 'RFC 768. Selects the receiving application. 53 is DNS, 123 NTP, 443 QUIC.',
    },
    {
      id: 'udp-length',
      name: 'Length',
      start: 4,
      end: 5,
      value: `${length} B`,
      note: 'Header plus payload. The minimum is 8 bytes; the IPv4 maximum is 65,507 bytes.',
    },
    {
      id: 'udp-checksum',
      name: 'Checksum',
      start: 6,
      end: 7,
      value: checksum === 0 ? '0x0000 (not computed)' : `0x${hexWord(checksum)}`,
      note: 'Covers a 12-byte IPv4 pseudo-header plus the UDP header and payload. 0x0000 means the sender skipped it.',
    },
    {
      id: 'udp-payload',
      name: 'Payload',
      start: 8,
      end: bytes.length - 1,
      value: `${payloadLength} B`,
      note: 'Application data. UDP adds no ordering, acknowledgement or retransmission.',
    },
  ];

  return { fields, sourcePort, destinationPort, length, checksum, payloadLength };
}

/** Finds the field that owns a byte offset, if any. */
export function fieldForOffset(fields: HexField[], offset: number): HexField | undefined {
  return fields.find((field) => field.end >= field.start && offset >= field.start && offset <= field.end);
}
