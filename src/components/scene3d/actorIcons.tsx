import React from 'react';
import {
  Clock,
  Cpu,
  CreditCard,
  Database,
  Globe,
  Laptop,
  Network,
  Radio,
  Server,
  ShieldCheck,
  Smartphone,
  Terminal,
  type LucideIcon,
} from 'lucide-react';

interface ActorIconSpec {
  Icon: LucideIcon;
  className: string;
}

/**
 * Actor icon vocabulary shared by the 2D flow and the 3D corridor so both
 * views use the same glyph for the same participant.
 */
const ACTOR_ICONS: Record<string, ActorIconSpec> = {
  Laptop: { Icon: Laptop, className: 'text-indigo-400' },
  Server: { Icon: Server, className: 'text-cyan-400' },
  Globe: { Icon: Globe, className: 'text-amber-400' },
  Database: { Icon: Database, className: 'text-emerald-400' },
  ShieldCheck: { Icon: ShieldCheck, className: 'text-rose-400' },
  Cpu: { Icon: Cpu, className: 'text-emerald-400' },
  Smartphone: { Icon: Smartphone, className: 'text-amber-400' },
  Network: { Icon: Network, className: 'text-blue-400' },
  Clock: { Icon: Clock, className: 'text-emerald-400' },
  CreditCard: { Icon: CreditCard, className: 'text-rose-400' },
  Terminal: { Icon: Terminal, className: 'text-slate-300' },
};

export function actorIcon(name: string, className?: string): React.ReactNode {
  const spec = ACTOR_ICONS[name];
  const Icon = spec?.Icon ?? Radio;
  return <Icon className={className ?? `w-5 h-5 ${spec?.className ?? 'text-indigo-400'}`} aria-hidden="true" />;
}
