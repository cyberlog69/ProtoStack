export type AttackCategory =
  | 'spoofing'
  | 'interception'
  | 'injection'
  | 'denial-of-service'
  | 'credential'
  | 'downgrade'
  | 'abuse'
  | 'reconnaissance';

export const ATTACK_CATEGORIES: {
  id: AttackCategory;
  label: string;
  description: string;
  color: string;
  /** Example telemetry sources that can carry a signal for this category, earliest first. */
  telemetry: string[];
}[] = [
  {
    id: 'spoofing',
    label: 'Spoofing',
    description: 'Pretending to be another device, server or network.',
    color: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    telemetry: ['DHCP / ARP / NDP snooping logs', 'Switch control-plane syslog', 'IDS/IPS signature alerts'],
  },
  {
    id: 'interception',
    label: 'Interception',
    description: 'Placing the attacker between two parties to read or alter traffic.',
    color: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    telemetry: ['Wireless IDS BSSID events', 'TLS and certificate transparency logs', 'NetFlow session metadata'],
  },
  {
    id: 'injection',
    label: 'Injection',
    description: 'Inserting data, commands or messages the protocol did not intend.',
    color: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    telemetry: ['WAF and reverse-proxy alerts', 'Application and API logs', 'Database audit logs'],
  },
  {
    id: 'denial-of-service',
    label: 'Denial of service',
    description: 'Exhausting resources so legitimate users cannot be served.',
    color: 'bg-red-500/15 text-red-300 border-red-500/30',
    telemetry: ['NetFlow / sFlow volume metrics', 'Device CPU and table-usage syslog', 'Load-balancer and edge logs'],
  },
  {
    id: 'credential',
    label: 'Credential attack',
    description: 'Stealing, guessing or replaying authentication material.',
    color: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30',
    telemetry: ['Authentication logs (IdP, VPN, SSH)', 'Account lockout and MFA events', 'Endpoint process telemetry'],
  },
  {
    id: 'downgrade',
    label: 'Downgrade',
    description: 'Forcing a weaker version or configuration than the peers support.',
    color: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30',
    telemetry: ['TLS handshake metadata', 'Configuration change log', 'Protocol negotiation logs'],
  },
  {
    id: 'abuse',
    label: 'Feature abuse',
    description: 'Using legitimate protocol features for an unintended purpose.',
    color: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    telemetry: ['Service audit logs', 'Authorization and ACL decision logs', 'Egress proxy logs'],
  },
  {
    id: 'reconnaissance',
    label: 'Reconnaissance',
    description: 'Learning topology, identities or versions without yet attacking.',
    color: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    telemetry: ['DNS query logs', 'Perimeter firewall deny logs', 'Discovery protocol telemetry'],
  },
];

export function attackCategory(id: AttackCategory) {
  return ATTACK_CATEGORIES.find((category) => category.id === id);
}
