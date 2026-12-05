import type { ComponentType } from 'react';
import {
  Activity,
  Bot,
  Box,
  Building2,
  Droplets,
  FileText,
  IndianRupee,
  LayoutDashboard,
  MapPin,
  Recycle,
  Settings,
  SlidersHorizontal,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import type { NavSection } from '../lib/types';

interface NavItemConfig {
  id: NavSection;
  label: string;
  group: 'Core Digital Twin' | 'Village Systems' | 'Intelligence & Admin';
  icon: ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Overview', group: 'Core Digital Twin', icon: LayoutDashboard },
  { id: 'village3d', label: '3D Digital Twin', group: 'Core Digital Twin', icon: Box },
  { id: 'geomap', label: 'GIS Map', group: 'Core Digital Twin', icon: MapPin },

  { id: 'population', label: 'Population', group: 'Village Systems', icon: TrendingUp },
  { id: 'water', label: 'Water Management', group: 'Village Systems', icon: Droplets },
  { id: 'electricity', label: 'Electricity', group: 'Village Systems', icon: Zap },
  { id: 'infrastructure', label: 'Infrastructure', group: 'Village Systems', icon: Building2 },
  { id: 'waste', label: 'Waste Management', group: 'Village Systems', icon: Recycle },
  { id: 'budget', label: 'Budget & Development', group: 'Village Systems', icon: IndianRupee },

  { id: 'simulator', label: 'Scenario Simulator', group: 'Intelligence & Admin', icon: SlidersHorizontal },
  { id: 'assistant', label: 'AI Assistant', group: 'Intelligence & Admin', icon: Bot },
  { id: 'reports', label: 'Reports', group: 'Intelligence & Admin', icon: FileText },
  { id: 'settings', label: 'Settings', group: 'Intelligence & Admin', icon: Settings },
];

interface SidebarNavProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  criticalCount: number;
  openAlertsCount: number;
  villageName: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function SidebarNav({
  activeSection,
  onSelect,
  criticalCount,
  openAlertsCount,
  villageName,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const groups: Array<NavItemConfig['group']> = [
    'Core Digital Twin',
    'Village Systems',
    'Intelligence & Admin',
  ];

  const content = (
    <div className="flex h-full flex-col bg-[#0B1526] border-r border-slate-800/80 text-slate-200">
      <div className="flex items-start justify-between px-5 pt-5 pb-4 border-b border-slate-800/70">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-500/15 border border-teal-400/35 text-teal-300">
              <Activity className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-display text-[15px] font-bold tracking-tight text-white whitespace-nowrap">
              DIGITALTWIN VILLAGE
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Smart Village Digital Twin Platform
          </p>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-3.5 space-y-4">
        {groups.map((group) => (
          <div key={group}>
            <p className="px-3 mb-1.5 text-[11px] font-medium tracking-wide text-slate-500">
              {group}
            </p>
            <ul className="space-y-0.5">
              {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(item.id);
                        onCloseMobile();
                      }}
                      aria-current={active ? 'page' : undefined}
                      className={`group flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-teal-500/15 text-teal-200 ring-1 ring-inset ring-teal-400/30'
                          : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active ? 'text-teal-300' : 'text-slate-400 group-hover:text-slate-200'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.id === 'dashboard' && openAlertsCount > 0 && (
                        <span className="font-mono text-[11px] tabular-nums text-rose-300">
                          {openAlertsCount}
                        </span>
                      )}
                      {item.id === 'infrastructure' && criticalCount > 0 && (
                        <span className="font-mono text-[11px] tabular-nums text-amber-300">
                          {criticalCount}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-800/70 px-5 py-3.5 text-xs text-slate-400 space-y-1">
        <p className="font-medium text-slate-200 truncate">{villageName}</p>
        <p className="text-[11px] text-slate-500">
          SQLite Local Twin · 13 Active Modules
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {content}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/75"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[82vw] h-full">{content}</div>
        </div>
      )}
    </>
  );
}
