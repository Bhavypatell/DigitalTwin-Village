import type { ComponentType } from 'react';
import {
  Bell,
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
  index: string;
  label: string;
  subtitle: string;
  group: 'Spatial' | 'Systems' | 'Intelligence';
  icon: ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'dashboard',
    index: '01',
    label: 'Overview',
    subtitle: 'A unified view of infrastructure, resources and sustainable development',
    group: 'Spatial',
    icon: LayoutDashboard,
  },
  {
    id: 'village3d',
    index: '02',
    label: '3D Village',
    subtitle: 'Interactive spatial master plan synchronized with live infrastructure records',
    group: 'Spatial',
    icon: Box,
  },
  {
    id: 'geomap',
    index: '03',
    label: 'Geographic Map',
    subtitle: 'Cartographic survey of village boundaries, corridors, and public facilities',
    group: 'Spatial',
    icon: MapPin,
  },
  {
    id: 'population',
    index: '04',
    label: 'Population',
    subtitle: 'Demographic records, household distribution, and multi-horizon forecasts',
    group: 'Systems',
    icon: TrendingUp,
  },
  {
    id: 'water',
    index: '05',
    label: 'Water Management',
    subtitle: 'Storage reserves, daily supply-demand balance, and leakage simulations',
    group: 'Systems',
    icon: Droplets,
  },
  {
    id: 'electricity',
    index: '06',
    label: 'Electricity & Solar',
    subtitle: 'Grid feeder capacity, solar microgrid output, and transformer load status',
    group: 'Systems',
    icon: Zap,
  },
  {
    id: 'infrastructure',
    index: '07',
    label: 'Infrastructure',
    subtitle: 'Authoritative registry of village buildings, utilities, and maintenance status',
    group: 'Systems',
    icon: Building2,
  },
  {
    id: 'waste',
    index: '08',
    label: 'Waste Management',
    subtitle: 'Ward collection coverage, segregation, composting, and circular recovery',
    group: 'Systems',
    icon: Recycle,
  },
  {
    id: 'budget',
    index: '09',
    label: 'Budget & Development',
    subtitle: 'Allocated capital, itemized project estimates, and development progress',
    group: 'Systems',
    icon: IndianRupee,
  },
  {
    id: 'simulator',
    index: '10',
    label: 'Simulations',
    subtitle: 'Explore development scenarios and understand their impact before implementation',
    group: 'Intelligence',
    icon: SlidersHorizontal,
  },
  {
    id: 'assistant',
    index: '11',
    label: 'AI Assistant',
    subtitle: 'Ask questions, understand village resources, and plan sustainable development',
    group: 'Intelligence',
    icon: Bot,
  },
  {
    id: 'alerts',
    index: '12',
    label: 'Alerts',
    subtitle: 'Active infrastructure, water, power, waste, and fiscal advisories',
    group: 'Intelligence',
    icon: Bell,
  },
  {
    id: 'reports',
    index: '13',
    label: 'Reports',
    subtitle: 'Structured PDF dossiers and data exports compiled from live village records',
    group: 'Intelligence',
    icon: FileText,
  },
  {
    id: 'settings',
    index: '14',
    label: 'Settings',
    subtitle: 'Appearance preferences, village profile defaults, and dataset controls',
    group: 'Intelligence',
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
  const groups: Array<NavItemConfig['group']> = ['Spatial', 'Systems', 'Intelligence'];

  const renderLogo = () => (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="16" height="16" stroke="currentColor" strokeWidth="1.4" />
      <path d="M2 11H18M9.5 2V18" stroke="currentColor" strokeWidth="1.2" />
      <rect x="9.5" y="11" width="8.5" height="7" fill="var(--sw-accent)" />
    </svg>
  );

  const renderRailContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col bg-surface border-r border-hairline text-ink">
      {/* Swiss Architectural Wordmark Header */}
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
            className="flex h-8 w-8 items-center justify-center rounded-[2px] border border-hairline bg-stone text-ink hover:border-accent transition-colors"
          >
            {renderLogo()}
          </button>
        ) : (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border border-hairline-strong bg-stone text-ink">
                {renderLogo()}
              </div>
              <div className="min-w-0">
                <p className="font-display text-[13px] font-bold tracking-[0.12em] uppercase text-ink leading-none truncate">
                  DIGITALTWIN
                </p>
                <p className="font-mono text-[10px] tracking-[0.18em] uppercase text-ink-muted leading-none mt-1 truncate">
                  VILLAGE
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

      {/* Swiss Numbered Navigation Rail */}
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
                  item.id === 'alerts'
                    ? openAlertsCount
                    : item.id === 'infrastructure'
                      ? criticalCount
                      : 0;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      data-testid={`nav-${item.id}`}
                      onClick={() => {
                        onSelect(item.id);
                        onCloseMobile();
                      }}
                      title={isCompact ? `${item.index} — ${item.label}` : undefined}
                      aria-current={active ? 'page' : undefined}
                      className={`group flex w-full items-center rounded-[2px] transition-colors whitespace-nowrap ${
                        isCompact
                          ? 'justify-center p-2'
                          : 'justify-between gap-2 px-2.5 py-1.5 text-[13px]'
                      } ${
                        active
                          ? 'bg-stone text-ink font-semibold'
                          : 'text-ink-secondary hover:bg-canvas hover:text-ink'
                      }`}
                    >
                      {isCompact ? (
                        <Icon
                          className={`h-4 w-4 ${
                            active ? 'text-accent' : 'text-ink-muted group-hover:text-ink'
                          }`}
                        />
                      ) : (
                        <>
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`font-mono text-[10px] tabular-nums w-4 shrink-0 ${
                                active ? 'text-accent font-semibold' : 'text-ink-subtle'
                              }`}
                            >
                              {item.index}
                            </span>
                            <Icon
                              className={`h-3.5 w-3.5 shrink-0 ${
                                active
                                  ? 'text-accent'
                                  : 'text-ink-muted group-hover:text-ink'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {badgeCount > 0 ? (
                            <span
                              className={`font-mono text-[11px] tabular-nums ${
                                item.id === 'alerts'
                                  ? 'text-critical font-semibold'
                                  : 'text-accent font-medium'
                              }`}
                            >
                              {badgeCount}
                            </span>
                          ) : active ? (
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 bg-accent shrink-0"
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
          isCompact ? 'p-2 flex justify-center' : 'px-4 py-3 bg-canvas/70'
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
        className={`hidden lg:block lg:shrink-0 lg:sticky lg:top-0 lg:h-screen transition-[width] duration-150 ${
          collapsed ? 'lg:w-[60px]' : 'lg:w-[244px]'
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
          <div className="relative z-10 w-64 max-w-[84vw] h-full border-r border-hairline">
            {renderRailContent(false)}
          </div>
        </div>
      )}
    </>
  );
}
