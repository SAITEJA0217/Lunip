import React from 'react';
import {
  Sparkles,
  Workflow,
  Activity,
  Terminal,
  ShieldCheck,
  Settings,
  PictureInPicture2,
  Lock,
} from 'lucide-react';
import { LunipLogo } from '../shared/LunipLogo';

export type NavPage =
  | 'home'
  | 'automations'
  | 'activity'
  | 'commands'
  | 'permissions'
  | 'settings';

interface TopNavProps {
  activePage: NavPage;
  onSelect: (page: NavPage) => void;
  onEnterFloating: () => void;
  hostname?: string;
}

const NAV_ITEMS: { id: NavPage; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'home', label: 'Agent', icon: Sparkles },
  { id: 'automations', label: 'Automations', icon: Workflow },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'commands', label: 'Commands', icon: Terminal },
  { id: 'permissions', label: 'Permissions', icon: ShieldCheck },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const TopNav: React.FC<TopNavProps> = ({
  activePage,
  onSelect,
  onEnterFloating,
  hostname,
}) => {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#1E293B]/80 bg-[#07090F]/95 px-5 backdrop-blur">
      {/* Top Identity */}
      <div className="flex items-center gap-3">
        <LunipLogo size={30} />
        <div className="leading-tight">
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-bold tracking-[0.18em] text-[#F8FAFC]">
              LUNIP
            </span>
            <span className="hidden text-[10px] font-medium uppercase tracking-[0.18em] text-[#D4AF37] sm:inline">
              Intelligent Desktop Agent
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-[#8A96A8]">
            <Lock className="h-2.5 w-2.5 text-[#3B82F6]" />
            <span>Local Engine{hostname ? ` • ${hostname}` : ''}</span>
          </div>
        </div>
      </div>

      {/* Minimal Navigation */}
      <nav className="flex items-center gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelect(item.id)}
              title={item.label}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-[#0E1422] text-[#F8FAFC] border border-[#2563EB]/60'
                  : 'text-[#8A96A8] hover:bg-[#0E1422]/60 hover:text-[#F8FAFC]'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#3B82F6]' : 'text-[#8A96A8]'}`} />
              <span className="hidden md:inline">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Floating Agent Mode Trigger */}
      <button
        type="button"
        onClick={onEnterFloating}
        title="Switch to compact Floating Agent Mode"
        className="flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#0E1422] px-2.5 py-1.5 text-xs font-medium text-[#8A96A8] transition-colors hover:border-[#D4AF37]/60 hover:text-[#F8FAFC]"
      >
        <PictureInPicture2 className="h-3.5 w-3.5 text-[#D4AF37]" />
        <span className="hidden sm:inline">Float</span>
      </button>
    </header>
  );
};
