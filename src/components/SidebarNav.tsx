import type { ComponentType } from 'react';
import {
  Bot,
  Box,
  Building2,
  Compass,
  Droplets,
  FileText,
  IndianRupee,
  LayoutDashboard,
  MapPin,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Recycle,
  Settings,
  SlidersHorizontal,
  Sun,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import type { NavSection } from '../lib/types';
import { useTheme } from '../lib/theme';

interface NavItemConfig {
  id: NavSection;
  code: string;
  label: string;
  shortLabel: string;
  group: 'SPATIAL CORE' | 'INFRASTRUCTURE' | 'ANALYSIS';
  icon: ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', code: '01', label: 'Overview', shortLabel: 'Overview', group: 'SPATIAL CORE', icon: LayoutDashboard },
  { id: 'village3d', code: '02', label: '3D Digital Twin', shortLabel: '3D Twin', group: 'SPATIAL CORE', icon: Box },
  { id: 'geomap', code: '03', label: 'GIS Map', shortLabel: 'GIS Map', group: 'SPATIAL CORE', icon: MapPin },

  { id: 'population', code: '04', label: 'Population', shortLabel: 'Demog.', group: 'INFRASTRUCTURE', icon: TrendingUp },
  { id: 'water', code: '05', label: 'Water Management', shortLabel: 'Water', group: 'INFRASTRUCTURE', icon: Droplets },
  { id: 'electricity', code: '06', label: 'Electricity', shortLabel: 'Grid', group: 'INFRASTRUCTURE', icon: Zap },
  { id: 'infrastructure', code: '07', label: 'Infrastructure', shortLabel: 'Assets', group: 'INFRASTRUCTURE', icon: Building2 },
  { id: 'waste', code: '08', label: 'Waste Management', shortLabel: 'Waste', group: 'INFRASTRUCTURE', icon: Recycle },
  { id: 'budget', code: '09', label: 'Budget & Development', shortLabel: 'Budget', group: 'INFRASTRUCTURE', icon: IndianRupee },

  { id: 'simulator', code: '10', label: 'Scenario Simulator', shortLabel: 'Sim', group: 'ANALYSIS', icon: SlidersHorizontal },
  { id: 'assistant', code: '11', label: 'AI Assistant', shortLabel: 'Analyst', group: 'ANALYSIS', icon: Bot },
  { id: 'reports', code: '12', label: 'Reports', shortLabel: 'Reports', group: 'ANALYSIS', icon: FileText },
  { id: 'settings', code: '13', label: 'Settings', shortLabel: 'Config', group: 'ANALYSIS', icon: Settings },
];

interface SidebarNavProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  criticalCount: number;
  openAlertsCount: number;
  villageName: string;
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
  mobileOpen,
  onCloseMobile,
  collapsed,
  onToggleCollapse,
}: SidebarNavProps) {
  const { isDark, toggleTheme } = useTheme();
  const groups: Array<NavItemConfig['group']> = [
    'SPATIAL CORE',
    'INFRASTRUCTURE',
    'ANALYSIS',
  ];

  const renderRailContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col bg-surface border-r border-hairline text-ink">
      {/* Architectural Station Masthead */}
      <div
        className={`flex items-start justify-between border-b border-hairline ${
          isCompact ? 'px-2.5 py-3.5 justify-center' : 'px-4 py-4'
        }`}
      >
        {isCompact ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand navigation rail"
            className="flex h-9 w-9 items-center justify-center rounded-[2px] border border-hairline-strong/40 bg-forest text-warmwhite hover:border-signal-fill transition-colors"
          >
            <Compass className="h-4 w-4 text-signal-fill" aria-hidden="true" />
          </button>
        ) : (
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] bg-forest text-warmwhite border border-hairline-strong/30">
                  <Compass className="h-4 w-4 text-signal-fill" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="font-mono text-[10px] font-medium tracking-[0.14em] text-olive uppercase leading-none">
                    TERRAFORM 2070
                  </p>
                  <p className="font-display text-[12px] font-bold tracking-tight text-ink leading-tight mt-0.5 whitespace-nowrap">
                    DIGITALTWIN VILLAGE
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Collapse navigation rail"
                title="Collapse rail"
                className="hidden lg:inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] text-ink-muted hover:bg-surface-alt hover:text-ink transition-colors"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="lg:hidden rounded-[2px] p-1 text-ink-muted hover:bg-surface-alt hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 font-mono text-[10px] text-ink-muted truncate">
              22.5645°N · 72.9289°E · +42m
            </p>
          </div>
        )}
      </div>

      {/* Indexed Vertical Navigation Rail */}
      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto py-3 space-y-3.5">
        {groups.map((group) => (
          <div key={group}>
            {!isCompact && (
              <p className="px-4 mb-1.5 font-mono text-[10px] font-medium tracking-[0.14em] text-ink-muted uppercase">
                {group}
              </p>
            )}
            <ul className={isCompact ? 'px-1.5 space-y-1' : 'px-2 space-y-0.5'}>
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
                      title={isCompact ? `${item.code} ${item.label}` : undefined}
                      aria-current={active ? 'page' : undefined}
                      className={`relative group flex w-full items-center rounded-[2px] transition-colors whitespace-nowrap ${
                        isCompact
                          ? 'justify-center py-2 px-1'
                          : 'justify-between gap-2 px-2.5 py-1.5 text-[13px]'
                      } ${
                        active
                          ? 'bg-forest text-warmwhite dark:bg-surface-alt dark:text-ink font-medium'
                          : 'text-ink-secondary hover:bg-surface-alt hover:text-ink'
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-0 bottom-0 w-[2px] bg-signal-fill"
                        />
                      )}
                      {isCompact ? (
                        <div className="flex flex-col items-center gap-0.5">
                          <Icon
                            className={`h-4 w-4 ${
                              active ? 'text-signal-fill' : 'text-ink-muted group-hover:text-ink'
                            }`}
                          />
                          <span className="font-mono text-[9px] tracking-tight opacity-75">
                            {item.code}
                          </span>
                        </div>
                      ) : (
                        <>
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`font-mono text-[10px] tabular-nums w-4 shrink-0 ${
                                active ? 'text-signal-fill' : 'text-ink-muted'
                              }`}
                            >
                              {item.code}
                            </span>
                            <Icon
                              className={`h-3.5 w-3.5 shrink-0 ${
                                active
                                  ? 'text-signal-fill'
                                  : 'text-olive group-hover:text-ink'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {badgeCount > 0 && (
                            <span
                              className={`font-mono text-[10px] font-semibold tabular-nums ${
                                active
                                  ? 'text-signal-fill'
                                  : item.id === 'dashboard'
                                    ? 'text-critical'
                                    : 'text-signal'
                              }`}
                            >
                              {badgeCount}
                            </span>
                          )}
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

      {/* Station Footer + Environment Switch */}
      <div
        className={`border-t border-hairline ${
          isCompact ? 'p-2 flex flex-col items-center gap-2' : 'px-3.5 py-3 space-y-2.5'
        }`}
      >
        {isCompact ? (
          <>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Limestone Light Mode' : 'Switch to Deep Forest Dark Mode'}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="flex h-8 w-8 items-center justify-center rounded-[2px] border border-hairline bg-surface-alt text-ink hover:border-signal-fill transition-colors"
            >
              {isDark ? <Sun className="h-3.5 w-3.5 text-signal-fill" /> : <Moon className="h-3.5 w-3.5 text-olive" />}
            </button>
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand navigation rail"
              title="Expand rail"
              className="flex h-8 w-8 items-center justify-center rounded-[2px] text-ink-muted hover:bg-surface-alt hover:text-ink transition-colors"
            >
              <PanelLeftOpen className="h-3.5 w-3.5" />
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink truncate">{villageName}</p>
                <p className="font-mono text-[10px] text-ink-muted">
                  SQLite Authority · 13 Stations
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="w-full flex items-center justify-between gap-2 rounded-[2px] border border-hairline bg-surface-alt hover:border-hairline-strong px-2.5 py-1.5 text-[11px] font-mono text-ink transition-colors"
            >
              <span className="flex items-center gap-1.5">
                {isDark ? (
                  <Sun className="h-3.5 w-3.5 text-signal-fill" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-olive" />
                )}
                <span>{isDark ? 'DEEP FOREST' : 'LIMESTONE'}</span>
              </span>
              <span className="text-[10px] text-ink-muted uppercase">
                {isDark ? 'Light' : 'Dark'}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:block lg:shrink-0 lg:sticky lg:top-0 lg:h-screen transition-[width] duration-200 ${
          collapsed ? 'lg:w-[64px]' : 'lg:w-[244px]'
        }`}
      >
        {renderRailContent(collapsed)}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-forest/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-64 max-w-[82vw] h-full">
            {renderRailContent(false)}
          </div>
        </div>
      )}
    </>
  );
}
