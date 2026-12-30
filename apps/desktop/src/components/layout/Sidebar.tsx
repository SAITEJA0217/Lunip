import React from 'react';
import {
  Home,
  Workflow,
  Activity,
  Terminal,
  ShieldCheck,
  Settings,
  Lock,
} from 'lucide-react';
import { AvesyaLogo } from '../shared/AvesyaLogo';

export type NavPage =
  | 'home'
  | 'automations'
  | 'activity'
  | 'commands'
  | 'permissions'
  | 'settings';

interface SidebarProps {
  activePage: NavPage;
  onSelect: (page: NavPage) => void;
}

const NAV_ITEMS: { id: NavPage; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'automations', label: 'Automations', icon: Workflow },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'commands', label: 'Command Library', icon: Terminal },
  { id: 'permissions', label: 'Permissions', icon: ShieldCheck },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({ activePage, onSelect }) => {
  return (
    <aside className="flex h-full w-60 shrink-0 flex-col justify-between border-r border-[#253045] bg-[#10151F] px-3 py-5">
      <div>
        <div className="mb-7 flex items-center gap-3 px-2.5">
          <AvesyaLogo size={36} />
          <div>
            <div className="font-display text-base font-bold tracking-[0.14em] text-[#F5F7FA]">
              AVESYA
            </div>
            <div className="text-[11px] text-[#8491A5]">Offline Assistant</div>
          </div>
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelect(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#1D2638] text-[#35C8BE] border border-[#253045]'
                    : 'text-[#8491A5] hover:bg-[#161D2B] hover:text-[#F5F7FA]'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-[#35C8BE]' : 'text-[#8491A5]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="rounded-lg border border-[#253045] bg-[#161D2B] p-3">
        <div className="flex items-center gap-2 text-xs font-medium text-[#F5F7FA]">
          <Lock className="h-3.5 w-3.5 text-[#35C8BE]" />
          <span>100% Local &amp; Private</span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-[#8491A5]">
          Zero cloud LLMs. Commands and voice stay on your Windows PC.
        </p>
      </div>
    </aside>
  );
};
