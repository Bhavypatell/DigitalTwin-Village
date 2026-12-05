import type { ComponentType } from 'react';
import {
  Bot,
  Box,
  Building2,
  Droplets,
  FileText,
  IndianRupee,
  LayoutDashboard,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  Recycle,
  Settings,
  SlidersHorizontal,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import type { NavSection } from '../lib/types';

export interface NavItemConfig {
  id: NavSection;
  label: string;
  subtitle: string;
  group: 'Village' | 'Systems' | 'Planning';
  icon: ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'dashboard',
    label: 'Overview',
    subtitle: 'Executive summary of village demographics, utilities, and capital works',
    group: 'Village',
    icon: LayoutDashboard,
  },
  {
    id: 'village3d',
    label: '3D Village',
    subtitle: 'Interactive spatial master plan synchronized with live infrastructure records',
    group: 'Village',
    icon: Box,
  },
  {
    id: 'geomap',
    label: 'Geographic Map',
    subtitle: 'Cartographic survey of village boundaries, corridors, and public facilities',
    group: 'Village',
    icon: MapPin,
  },

  {
    id: 'population',
    label: 'Population',
    subtitle: 'Multi-horizon demographic projections and household expansion curves',
    group: 'Systems',
    icon: TrendingUp,
  },
  {
    id: 'water',
    label: 'Water Management',
    subtitle: 'Overhead storage reserves, supply-demand balance, and leakage analysis',
    group: 'Systems',
    icon: Droplets,
  },
  {
    id: 'electricity',
    label: 'Electricity',
    subtitle: 'Grid feeder capacity, solar microgrid output, and transformer load diagnostics',
    group: 'Systems',
    icon: Zap,
  },
  {
    id: 'infrastructure',
    label: 'Infrastructure',
    subtitle: 'Authoritative registry of village buildings, utilities, and maintenance status',
    group: 'Systems',
    icon: Building2,
  },
  {
    id: 'waste',
    label: 'Waste Management',
    subtitle: 'Ward collection coverage, organic composting, and circular recovery metrics',
    group: 'Systems',
    icon: Recycle,
  },
  {
    id: 'budget',
    label: 'Budget & Development',
    subtitle: 'Itemized capital works estimates, sector allocations, and cost-benefit review',
    group: 'Systems',
    icon: IndianRupee,
  },

  {
    id: 'simulator',
    label: 'Simulations',
    subtitle: 'What-if modeling for population growth, water, solar capacity, and fiscal impact',
    group: 'Planning',
    icon: SlidersHorizontal,
  },
  {
    id: 'assistant',
    label: 'AI Assistant',
    subtitle: 'Data-grounded village advisory for risk identification and development priorities',
    group: 'Planning',
    icon: Bot,
  },
  {
    id: 'reports',
    label: 'Reports',
    subtitle: 'Structured PDF dossiers compiled from live village records and active scenarios',
    group: 'Planning',
    icon: FileText,
  },
  {
    id: 'settings',
    label: 'Settings',
    subtitle: 'Village master-plan defaults, utility capacities, and snapshot management',
    group: 'Planning',
    icon: Settings,
  },
];

interface SidebarNavProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  criticalCount: number;
  openAlertsCount: number;
  villageName: string;
  villageLocation?: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function SidebarNav({
  activeSection,
  onSelect,
  criticalCount,
  openAlertsCount,
  villageName,
  villageLocation,
  mobileOpen,
  onCloseMobile,
  collapsed,
  onToggleCollapse,
}: SidebarNavProps) {
  const groups: Array<NavItemConfig['group']> = ['Village', 'Systems', 'Planning'];

  const renderRailContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col bg-surface border-r border-hairline text-ink">
      {/* Architectural Monogram Header */}
      <div
        className={`flex items-center justify-between border-b border-hairline h-16 ${
          isCompact ? 'px-2 justify-center' : 'px-4'
        }`}
      >
        {isCompact ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-[2px] bg-ink text-surface hover:bg-burgundy transition-colors"
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
              <rect x="2.5" y="2.5" width="15" height="15" stroke="currentColor" strokeWidth="1.4" />
              <path d="M2.5 11.5H17.5M10 2.5V17.5" stroke="currentColor" strokeWidth="1.2" />
              <rect x="10" y="11.5" width="7.5" height="6" fill="#A34F42" />
            </svg>
          </button>
        ) : (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] bg-ink text-surface">
                <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
                  <rect x="2.5" y="2.5" width="15" height="15" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M2.5 11.5H17.5M10 2.5V17.5" stroke="currentColor" strokeWidth="1.2" />
                  <rect x="10" y="11.5" width="7.5" height="6" fill="#A34F42" />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="font-display text-[15px] font-semibold text-ink leading-none truncate">
                  DigitalTwin
                </p>
                <p className="font-mono text-[10px] tracking-[0.14em] uppercase text-ink-muted leading-none mt-1 truncate">
                  Village Atlas
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="hidden lg:inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] text-ink-muted hover:bg-stone hover:text-ink transition-colors"
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="lg:hidden rounded-[2px] p-1.5 text-ink-muted hover:bg-stone hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      {/* Structured Architectural Rail Navigation */}
      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto py-3">
        {groups.map((group, groupIdx) => (
          <div
            key={group}
            className={groupIdx > 0 ? 'mt-3 pt-3 border-t border-hairline' : ''}
          >
            {!isCompact && (
              <p className="px-4 mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                {group}
              </p>
            )}
            <ul className={isCompact ? 'px-2 space-y-1' : 'px-2 space-y-0.5'}>
              {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                const badgeCount =
                  item.id === 'dashboard'
                    ? openAlertsCount
                    : item.id === 'infrastructure'
                      ? criticalCount
                      : 0;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(item.id);
                        onCloseMobile();
                      }}
                      title={isCompact ? item.label : undefined}
                      aria-current={active ? 'page' : undefined}
                      className={`group flex w-full items-center rounded-[2px] transition-colors whitespace-nowrap ${
                        isCompact
                          ? 'justify-center p-2'
                          : 'justify-between gap-2 px-2.5 py-2 text-[13px]'
                      } ${
                        active
                          ? 'bg-stone text-ink font-semibold'
                          : 'text-ink-secondary hover:bg-canvas hover:text-ink'
                      }`}
                    >
                      {isCompact ? (
                        <Icon
                          className={`h-4 w-4 ${
                            active ? 'text-burgundy' : 'text-ink-muted group-hover:text-ink'
                          }`}
                        />
                      ) : (
                        <>
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className={`h-3.5 w-3.5 shrink-0 ${
                                active
                                  ? 'text-burgundy'
                                  : 'text-ink-muted group-hover:text-ink'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {badgeCount > 0 ? (
                            <span
                              className={`font-mono text-[11px] tabular-nums ${
                                active
                                  ? 'text-burgundy font-semibold'
                                  : item.id === 'dashboard'
                                    ? 'text-critical'
                                    : 'text-burgundy'
                              }`}
                            >
                              {badgeCount}
                            </span>
                          ) : active ? (
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 bg-burgundy shrink-0"
                            />
                          ) : null}
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Quiet Village Colophon */}
      <div
        className={`border-t border-hairline ${
          isCompact ? 'p-2 flex justify-center' : 'px-4 py-3 bg-canvas/60'
        }`}
      >
        {isCompact ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-[2px] text-ink-muted hover:bg-stone hover:text-ink transition-colors"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        ) : (
          <div className="min-w-0">
            <p className="font-display text-xs font-semibold text-ink truncate">{villageName}</p>
            <p className="font-mono text-[10px] text-ink-muted truncate mt-0.5">
              {villageLocation || 'Rural Development Atlas'}
            </p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:block lg:shrink-0 lg:sticky lg:top-0 lg:h-screen transition-[width] duration-200 ${
          collapsed ? 'lg:w-[60px]' : 'lg:w-[228px]'
        }`}
      >
        {renderRailContent(collapsed)}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-ink/45"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-60 max-w-[82vw] h-full border-r border-hairline">
            {renderRailContent(false)}
          </div>
        </div>
      )}
    </>
  );
}
