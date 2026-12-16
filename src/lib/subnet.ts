/**
 * IPv4 subnet / CIDR maths for the local labs page.
 *
 * Everything is computed in the browser from the caller's input. No lookup or
 * network request is involved.
 */
import { parseIpv4Address, type PacketBuildResult } from './packets.ts';

export interface SubnetResult {
  address: string;
  prefix: number;
  network: string;
  broadcast: string;
  firstHost: string | null;
  lastHost: string | null;
  netmask: string;
  wildcard: string;
  totalAddresses: number;
  usableHosts: number;
  binary: {
    address: string;
    mask: string;
    network: string;
    broadcast: string;
  };
  notes: string[];
}

export function ipv4ToUint32(bytes: Uint8Array): number {
  if (bytes.length !== 4) throw new Error('An IPv4 address must be 4 bytes.');
  return ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
}

export function uint32ToIpv4(value: number): string {
  const v = value >>> 0;
  return [v >>> 24, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff].join('.');
}

function toBinary(value: number): string {
  const v = value >>> 0;
  return [v >>> 24, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff]
    .map((octet) => octet.toString(2).padStart(8, '0'))
    .join('.');
}

export function prefixToMask(prefix: number): number {
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    throw new Error('Prefix must be a whole number between 0 and 32.');
  }
  if (prefix === 0) return 0;
  return (0xffffffff << (32 - prefix)) >>> 0;
}

export function calculateSubnet(input: string, prefix: number): PacketBuildResult<SubnetResult> {
  const errors: string[] = [];
  const addressBytes = parseIpv4Address(input);
  if (!addressBytes) {
    errors.push('Address must be a valid dotted-decimal IPv4 address (for example 192.0.2.10).');
  }
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    errors.push('Prefix must be a whole number between 0 and 32.');
  }
  if (errors.length > 0 || !addressBytes) {
    return { ok: false, errors };
  }

  const addressInt = ipv4ToUint32(addressBytes);
  const mask = prefixToMask(prefix);
  const wildcard = (~mask) >>> 0;
  const network = (addressInt & mask) >>> 0;
  const broadcast = (network | wildcard) >>> 0;

  let firstHost: string | null;
  let lastHost: string | null;
  let usableHosts: number;
  const notes: string[] = [];

  if (prefix === 32) {
    // RFC 3021 style single-host route: the address is the only address.
    firstHost = uint32ToIpv4(network);
    lastHost = uint32ToIpv4(network);
    usableHosts = 1;
    notes.push('/32 is a single-host route: the address is its own network and broadcast point.');
  } else if (prefix === 31) {
    // RFC 3021 point-to-point link: both addresses are usable, no broadcast.
    firstHost = uint32ToIpv4(network);
    lastHost = uint32ToIpv4(broadcast);
    usableHosts = 2;
    notes.push('/31 is the RFC 3021 point-to-point case: both addresses are usable and there is no broadcast.');
  } else {
    firstHost = uint32ToIpv4(network + 1);
    lastHost = uint32ToIpv4(broadcast - 1);
    usableHosts = 2 ** (32 - prefix) - 2;
  }

  if (prefix <= 30 && (addressInt === network || addressInt === broadcast)) {
    notes.push(
      addressInt === network
        ? 'The address you entered is the network address, not a host address.'
        : 'The address you entered is the broadcast address, not a host address.',
    );
  }

  return {
    ok: true,
    address: uint32ToIpv4(addressInt),
    prefix,
    network: uint32ToIpv4(network),
    broadcast: uint32ToIpv4(broadcast),
    firstHost,
    lastHost,
    netmask: uint32ToIpv4(mask),
    wildcard: uint32ToIpv4(wildcard),
    totalAddresses: 2 ** (32 - prefix),
    usableHosts,
    binary: {
      address: toBinary(addressInt),
      mask: toBinary(mask),
      network: toBinary(network),
      broadcast: toBinary(broadcast),
    },
    notes,
  };
}
