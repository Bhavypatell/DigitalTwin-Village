import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Box,
  Check,
  CheckCircle2,
  Droplets,
  MapPin,
  PowerOff,
  Recycle,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  buildRecentActivities,
  computeVillageKPIs,
  formatInr,
} from '../lib/simulation';
import { useTheme } from '../lib/theme';
import type {
  AlertStatus,
  NavSection,
  VillageSnapshot,
} from '../lib/types';

interface DashboardViewProps {
  snapshot: VillageSnapshot;
  onNavigate: (section: NavSection) => void;
  onInspectAssetIn3D: (assetId: number) => void;
  onUpdateAlertStatus: (id: number, status: AlertStatus) => Promise<void>;
}

export function DashboardView({
  snapshot,
  onNavigate,
  onInspectAssetIn3D,
  onUpdateAlertStatus,
}: DashboardViewProps) {
  const { chartPalette } = useTheme();
  const { village, infrastructure, developmentProjects, alerts, transformers } = snapshot;
  const [alertFilter, setAlertFilter] = useState<'active' | 'all'>('active');
  const [updatingAlertId, setUpdatingAlertId] = useState<number | null>(null);

  const kpis = computeVillageKPIs(snapshot);
  const { waterSim, elecSim, wasteSim, storage } = kpis;

  const waterForecastChart = waterSim.forecasts.map((f) => ({
    year: String(f.year),
    demandKl: Number((f.netDemandLpd / 1000).toFixed(1)),
    supplyKl: Number((f.effectiveSupplyLpd / 1000).toFixed(1)),
    shortageKl: Number((f.shortageLpd / 1000).toFixed(1)),
  }));

  const categoryHealthMap = new Map<string, { sum: number; count: number }>();
  for (const item of infrastructure) {
    const entry = categoryHealthMap.get(item.category) ?? { sum: 0, count: 0 };
    entry.sum += item.conditionScore;
    entry.count += 1;
    categoryHealthMap.set(item.category, entry);
  }
  const sectorHealthData = Array.from(categoryHealthMap.entries())
    .map(([category, d]) => ({
      sector: category.charAt(0).toUpperCase() + category.slice(1),
      score: Math.round(d.sum / d.count),
    }))
    .sort((a, b) => a.score - b.score);

  const visibleAlerts =
    alertFilter === 'active'
      ? alerts.filter((a) => a.status !== 'Resolved')
      : alerts;

  const recentActivity = buildRecentActivities(snapshot);

  const handleAlertAction = async (id: number, status: AlertStatus) => {
    setUpdatingAlertId(id);
    try {
      await onUpdateAlertStatus(id, status);
    } finally {
      setUpdatingAlertId(null);
    }
  };

  const kpiCells = [
    {
      idx: '01',
      testId: 'kpi-population',
      label: 'Total Population',
      value: kpis.totalPopulation.toLocaleString('en-IN'),
      sub: `Growth ${village.annualGrowthRatePct}%/yr · ${village.areaSqKm} km²`,
      tone: 'text-ink',
      barPct: null as number | null,
      barColor: 'bg-olive',
    },
    {
      idx: '02',
      testId: 'kpi-total-households',
      label: 'Total Households',
      value: kpis.totalHouseholds.toLocaleString('en-IN'),
      sub: `${kpis.housesCount} synced 3D houses · ${snapshot.households.length} wards`,
      tone: 'text-ink',
      barPct: null as number | null,
      barColor: 'bg-olive',
    },
    {
      idx: '03',
      testId: 'kpi-total-infrastructure',
      label: 'Total Infrastructure',
      value: `${kpis.totalInfrastructureCount} Assets`,
      sub: `Health ${kpis.infrastructureHealthScore}% · ${kpis.criticalInfrastructureCount} critical`,
      tone: kpis.infrastructureHealthScore < 72 ? 'text-signal' : 'text-ink',
      barPct: kpis.infrastructureHealthScore,
      barColor: kpis.infrastructureHealthScore < 72 ? 'bg-signal-fill' : 'bg-olive',
    },
    {
      idx: '04',
      testId: 'kpi-water-availability',
      label: kpis.isWaterSimulated
        ? 'Water Availability (Simulated)'
        : 'Water Availability (Baseline)',
      value: `${kpis.waterAvailabilityPct}%`,
      sub:
        kpis.waterDisruptedAssetsCount > 0
          ? `${kpis.waterDisruptedAssetsCount} asset(s) water disrupted · ESR ${kpis.waterStoragePct}%`
          : kpis.dailyWaterShortageLpd > 0
            ? `Deficit ${(kpis.dailyWaterShortageLpd / 1000).toFixed(1)} kL/d · ESR ${kpis.waterStoragePct}%`
            : `Surplus ${(waterSim.dailySurplusLpd / 1000).toFixed(1)} kL/d · ESR ${kpis.waterStoragePct}%`,
      tone:
        kpis.waterAvailabilityPct < 85 || kpis.waterDisruptedAssetsCount > 0
          ? 'text-critical'
          : kpis.waterAvailabilityPct < 98
            ? 'text-signal'
            : 'text-blueprint',
      barPct: Math.min(100, kpis.waterAvailabilityPct),
      barColor:
        kpis.waterAvailabilityPct < 85 || kpis.waterDisruptedAssetsCount > 0
          ? 'bg-critical'
          : 'bg-blueprint-fill',
    },
    {
      idx: '05',
      testId: 'kpi-electricity-availability',
      label: 'Electricity Availability',
      value: `${kpis.electricityAvailabilityPct}%`,
      sub:
        kpis.electricityDisruptedAssetsCount > 0
          ? `${kpis.electricityDisruptedAssetsCount} asset(s) power disrupted · Solar ${elecSim.renewableSharePct}%`
          : village.outageSimulated
            ? `GRID OUTAGE ACTIVE · Solar ${elecSim.effectiveSolarKwh} kWh`
            : `Solar ${elecSim.renewableSharePct}% · ${elecSim.totalDemandKwh.toLocaleString('en-IN')} kWh/d`,
      tone:
        village.outageSimulated ||
        kpis.electricityAvailabilityPct < 85 ||
        kpis.electricityDisruptedAssetsCount > 0
          ? 'text-critical'
          : kpis.electricityAvailabilityPct < 98
            ? 'text-signal'
            : 'text-ok',
      barPct: Math.min(100, kpis.electricityAvailabilityPct),
      barColor:
        village.outageSimulated || kpis.electricityAvailabilityPct < 85
          ? 'bg-critical'
          : 'bg-olive',
    },
    {
      idx: '06',
      testId: 'kpi-waste',
      label: 'Waste Management',
      value: `${kpis.wastePerformancePct}/100`,
      sub: `${kpis.wasteDiversionPct}% diverted · ${wasteSim.totalDailyWasteKg.toLocaleString('en-IN')} kg/day`,
      tone: kpis.wastePerformancePct < 65 ? 'text-signal' : 'text-ok',
      barPct: kpis.wastePerformancePct,
      barColor: kpis.wastePerformancePct < 65 ? 'bg-signal-fill' : 'bg-ok',
    },
    {
      idx: '07',
      testId: 'kpi-dev-score',
      label: 'Development Score',
      value: `${kpis.developmentScore}/100`,
      sub: `5-pillar composite · ${kpis.activeProjectsCount} active projects`,
      tone: 'text-ink',
      barPct: kpis.developmentScore,
      barColor: 'bg-signal-fill',
    },
    {
      idx: '08',
      testId: 'kpi-open-alerts',
      label: 'Active Smart Alerts',
      value: `${kpis.openAlertsCount}`,
      sub:
        kpis.openCriticalAlertsCount > 0
          ? `${kpis.openCriticalAlertsCount} critical alerts require action`
          : 'No critical alerts pending',
      tone: kpis.openCriticalAlertsCount > 0 ? 'text-critical' : 'text-ok',
      barPct: null as number | null,
      barColor: 'bg-critical',
    },
  ];

  const primaryAssetFor3D =
    infrastructure.find((a) => a.condition === 'Critical')?.id ??
    infrastructure.find((a) => a.code === 'WATER-TANK-001')?.id ??
    infrastructure[0]?.id;

  return (
    <div className="space-y-6">
      {/* Asymmetric Editorial Geospatial Command Header */}
      <section className="rounded-[2px] border border-hairline-strong/40 bg-surface tf-grid-bg">
        <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-hairline">
          <div className="xl:col-span-7 p-6 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-[0.12em]">
              <span className="font-semibold text-olive">GEOSPATIAL COMMAND</span>
              <span className="text-hairline">|</span>
              <span className="text-ink-muted">
                {village.district}, {village.state}
              </span>
              <span className="text-hairline">|</span>
              <span className="text-ink-muted">
                {village.latitude.toFixed(4)}°N {village.longitude.toFixed(4)}°E
              </span>
              {village.outageSimulated && (
                <>
                  <span className="text-hairline">|</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-critical">
                    <PowerOff className="h-3.5 w-3.5" />
                    GRID OUTAGE SIMULATED
                  </span>
                </>
              )}
              {kpis.isWaterSimulated && (
                <>
                  <span className="text-hairline">|</span>
                  <span
                    data-testid="dashboard-water-sim-badge"
                    className="inline-flex items-center gap-1 font-semibold text-critical"
                  >
                    <Droplets className="h-3.5 w-3.5" />
                    SIMULATED: {kpis.activeWaterSimulationLabel}
                  </span>
                </>
              )}
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-ink leading-[1.08]">
              {village.name}
            </h1>

            <p className="max-w-2xl text-sm text-ink-secondary leading-relaxed">
              Authoritative SQLite digital twin synchronizing{' '}
              <span className="font-mono font-semibold text-ink">{infrastructure.length}</span>{' '}
              mapped physical assets, elevated water storage, 11kV distribution substations,
              resource recovery wards, and deterministic stress models.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('village3d')}
                className="inline-flex items-center gap-2 rounded-[2px] bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest px-4 py-2 text-xs font-mono font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                <Box className="h-3.5 w-3.5" />
                Launch 3D Digital Twin
              </button>
              <button
                type="button"
                onClick={() => onNavigate('simulator')}
                className="inline-flex items-center gap-2 rounded-[2px] bg-surface-alt border border-hairline hover:border-hairline-strong px-3.5 py-2 text-xs font-mono font-medium text-ink transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-olive" />
                What-If Simulator
              </button>
              <button
                type="button"
                onClick={() => onNavigate('electricity')}
                className="inline-flex items-center gap-2 rounded-[2px] bg-surface-alt border border-hairline hover:border-hairline-strong px-3.5 py-2 text-xs font-mono font-medium text-ink transition-colors whitespace-nowrap"
              >
                <Zap className="h-3.5 w-3.5 text-signal" />
                Electricity Grid
              </button>
            </div>
          </div>

          {/* Right Panel: Ruled Live Spatial Telemetry Strips */}
          <div className="xl:col-span-5 bg-surface p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-olive">
                  Spatial Station Telemetry
                </p>
                <p className="text-xs text-ink-muted mt-0.5">
                  Synchronized live with 3D master plan coordinates
                </p>
              </div>
              {primaryAssetFor3D && (
                <button
                  type="button"
                  onClick={() => onInspectAssetIn3D(primaryAssetFor3D)}
                  className="font-mono text-[11px] font-semibold text-signal hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                >
                  Inspect Critical <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="inline-flex items-center gap-1.5 text-ink-secondary font-medium">
                    <Droplets className="h-3.5 w-3.5 text-blueprint" /> ESR Tank Reserve
                  </span>
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {storage.storageFillPct}%{' '}
                    <span className="font-normal text-ink-muted">
                      ({(storage.currentStorageLiters / 1000).toFixed(0)}/
                      {(storage.capacityLiters / 1000).toFixed(0)} kL)
                    </span>
                  </span>
                </div>
                <div className="h-1.5 w-full bg-surface-alt overflow-hidden">
                  <div
                    className={`h-full ${storage.storageFillPct < 45 ? 'bg-critical' : 'bg-blueprint-fill'}`}
                    style={{ width: `${Math.min(100, storage.storageFillPct)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="inline-flex items-center gap-1.5 text-ink-secondary font-medium">
                    <Zap className="h-3.5 w-3.5 text-signal" /> Peak Substation Load
                  </span>
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {village.outageSimulated ? 'OFFLINE' : `${elecSim.peakTransformerLoadPct}%`}{' '}
                    <span className="font-normal text-ink-muted">
                      ({transformers.length} units)
                    </span>
                  </span>
                </div>
                <div className="h-1.5 w-full bg-surface-alt overflow-hidden">
                  <div
                    className={`h-full ${
                      village.outageSimulated || elecSim.peakTransformerLoadPct >= 88
                        ? 'bg-critical'
                        : 'bg-signal-fill'
                    }`}
                    style={{
                      width: `${village.outageSimulated ? 100 : Math.min(100, elecSim.peakTransformerLoadPct)}%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="inline-flex items-center gap-1.5 text-ink-secondary font-medium">
                    <Recycle className="h-3.5 w-3.5 text-olive" /> Resource Waste Diversion
                  </span>
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {wasteSim.diversionRatePct}%{' '}
                    <span className="font-normal text-ink-muted">
                      ({wasteSim.totalDailyWasteKg} kg/d)
                    </span>
                  </span>
                </div>
                <div className="h-1.5 w-full bg-surface-alt overflow-hidden">
                  <div
                    className="h-full bg-olive"
                    style={{ width: `${Math.min(100, wasteSim.diversionRatePct)}%` }}
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-hairline flex items-center justify-between font-mono text-[11px] text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-olive" /> GIS Nodes Mapped
                </span>
                <span className="text-ink font-semibold tabular-nums">
                  {infrastructure.length} assets + {snapshot.waterResources.length} water sources
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Ruled 4x2 Engineering Measurement Ledger (Unified Hairline Grid) */}
      <section
        aria-label="Key performance indicators"
        className="rounded-[2px] border border-hairline bg-hairline grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px"
      >
        {kpiCells.map((kpi) => (
          <div
            key={kpi.label}
            data-testid={kpi.testId}
            className="bg-surface p-5 flex flex-col justify-between gap-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.11em] text-ink-muted">
                {kpi.label}
              </p>
              <span className="font-mono text-[10px] text-ink-muted/70">{kpi.idx}</span>
            </div>
            <p
              className={`font-mono text-2xl sm:text-[26px] font-semibold tracking-tight tabular-nums leading-none ${kpi.tone}`}
            >
              {kpi.value}
            </p>
            <div className="space-y-1.5">
              {kpi.barPct !== null && (
                <div className="h-1 w-full bg-surface-alt overflow-hidden">
                  <div
                    className={`h-full ${kpi.barColor}`}
                    style={{ width: `${Math.max(0, Math.min(100, kpi.barPct))}%` }}
                  />
                </div>
              )}
              <p className="text-xs text-ink-muted leading-snug">{kpi.sub}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Smart Alerts & Automated Diagnostics Ledger */}
      <section className="rounded-[2px] bg-surface border border-hairline p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-hairline pb-4 mb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-ink flex items-center gap-2">
              <Bell className="h-4 w-4 text-signal" />
              Smart Alerts &amp; Automated Diagnostics
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Evaluated from ESR storage, 11kV substation load, asset health, waste diversion, and
              budget ledger — persisted in SQLite
            </p>
          </div>
          <div className="flex items-center border border-hairline bg-surface-alt p-0.5 rounded-[2px] shrink-0">
            <button
              type="button"
              onClick={() => setAlertFilter('active')}
              className={`rounded-[2px] px-3 py-1 text-xs font-mono transition-colors whitespace-nowrap ${
                alertFilter === 'active'
                  ? 'bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest font-semibold'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Active ({kpis.openAlertsCount})
            </button>
            <button
              type="button"
              onClick={() => setAlertFilter('all')}
              className={`rounded-[2px] px-3 py-1 text-xs font-mono transition-colors whitespace-nowrap ${
                alertFilter === 'all'
                  ? 'bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest font-semibold'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              All ({alerts.length})
            </button>
          </div>
        </div>

        {visibleAlerts.length === 0 ? (
          <div className="flex items-center gap-3 py-5 text-sm text-ok font-mono">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>All smart alerts in this filter are resolved. Village telemetry is nominal.</span>
          </div>
        ) : (
          <div className="divide-y divide-hairline">
            {visibleAlerts.map((alert) => {
              const isBusy = updatingAlertId === alert.id;
              const sevColor =
                alert.severity === 'Critical'
                  ? 'text-critical'
                  : alert.severity === 'Warning'
                    ? 'text-signal'
                    : 'text-blueprint';
              return (
                <div
                  key={alert.id}
                  data-testid={`alert-item-${alert.code}`}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                      <AlertTriangle className={`h-3.5 w-3.5 shrink-0 ${sevColor}`} />
                      <span className={`font-semibold uppercase ${sevColor}`}>{alert.severity}</span>
                      <span className="text-hairline">·</span>
                      <span className="text-ink-secondary font-medium">{alert.category}</span>
                      {alert.relatedAssetCode && (
                        <>
                          <span className="text-hairline">·</span>
                          <span className="font-semibold text-blueprint">{alert.relatedAssetCode}</span>
                        </>
                      )}
                      <span className="text-hairline">·</span>
                      <span className="text-ink-muted">
                        {alert.updatedAt.slice(0, 16).replace('T', ' ')}
                      </span>
                      <span className="text-hairline">·</span>
                      <span
                        className={
                          alert.status === 'Resolved'
                            ? 'text-ok'
                            : alert.status === 'Acknowledged'
                              ? 'text-blueprint'
                              : 'text-signal'
                        }
                      >
                        {alert.status}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-ink">{alert.title}</p>
                    <p className="text-xs text-ink-muted leading-relaxed">{alert.detail}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {alert.relatedAssetId && (
                      <button
                        type="button"
                        onClick={() => onInspectAssetIn3D(alert.relatedAssetId!)}
                        className="rounded-[2px] bg-surface-alt hover:border-signal-fill border border-hairline px-2.5 py-1 text-xs font-mono font-medium text-ink transition-colors whitespace-nowrap"
                      >
                        Inspect 3D
                      </button>
                    )}
                    {alert.status === 'Open' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAlertAction(alert.id, 'Acknowledged')}
                        className="rounded-[2px] bg-surface hover:bg-surface-alt border border-hairline px-2.5 py-1 text-xs font-mono text-ink-secondary disabled:opacity-50 whitespace-nowrap"
                      >
                        Acknowledge
                      </button>
                    )}
                    {alert.status !== 'Resolved' ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAlertAction(alert.id, 'Resolved')}
                        className="inline-flex items-center gap-1 rounded-[2px] bg-ok/15 hover:bg-ok/25 border border-ok/40 px-2.5 py-1 text-xs font-mono font-medium text-ok disabled:opacity-50 whitespace-nowrap"
                      >
                        <Check className="h-3 w-3" />
                        Resolve
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAlertAction(alert.id, 'Open')}
                        className="rounded-[2px] bg-surface hover:bg-surface-alt border border-hairline px-2.5 py-1 text-xs font-mono text-ink-muted disabled:opacity-50 whitespace-nowrap"
                      >
                        Reopen
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Asymmetric 7/5 Engineering Analytics Row */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 rounded-[2px] bg-surface border border-hairline p-6">
          <div className="flex items-start justify-between gap-4 mb-5 border-b border-hairline pb-3">
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
                Hydrological Projection · 20-Year Horizon
              </p>
              <h2 className="mt-0.5 font-display text-lg font-bold text-ink">
                Water Demand vs. Effective Supply
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                {(village.dailyWaterSupplyLiters / 1000).toFixed(0)} kL/d gross supply ·{' '}
                {village.distributionLossPct}% loss · {village.annualGrowthRatePct}% growth
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('water')}
              className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-medium text-signal hover:underline whitespace-nowrap pt-1"
            >
              Water Station <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={waterForecastChart}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="tfDemandGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={chartPalette.signal} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={chartPalette.signal} stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="tfSupplyGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={chartPalette.blueprint} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={chartPalette.blueprint} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} />
                <XAxis dataKey="year" stroke={chartPalette.axisText} fontSize={11} />
                <YAxis stroke={chartPalette.axisText} fontSize={11} unit=" kL" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: chartPalette.tooltipBg,
                    border: `1px solid ${chartPalette.tooltipBorder}`,
                    borderRadius: '2px',
                    fontSize: '12px',
                    color: chartPalette.tooltipText,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="demandKl"
                  name="Net Demand (kL/day)"
                  stroke={chartPalette.signal}
                  strokeWidth={2}
                  fill="url(#tfDemandGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="supplyKl"
                  name="Effective Supply (kL/day)"
                  stroke={chartPalette.blueprint}
                  strokeWidth={2}
                  fill="url(#tfSupplyGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 rounded-[2px] bg-surface border border-hairline p-6">
          <div className="flex items-start justify-between gap-2 mb-5 border-b border-hairline pb-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
                Asset Condition Audit
              </p>
              <h2 className="mt-0.5 font-display text-lg font-bold text-ink">
                Health Score by Sector
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Mean structural condition (0–100) across DB registry
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('infrastructure')}
              className="inline-flex items-center gap-1 font-mono text-xs font-medium text-signal hover:underline whitespace-nowrap pt-1"
            >
              Registry <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={sectorHealthData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} horizontal={false} />
                <XAxis type="number" domain={[0, 100]} stroke={chartPalette.axisText} fontSize={11} />
                <YAxis
                  type="category"
                  dataKey="sector"
                  stroke={chartPalette.axisText}
                  fontSize={11}
                  width={84}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: chartPalette.tooltipBg,
                    border: `1px solid ${chartPalette.tooltipBorder}`,
                    borderRadius: '2px',
                    fontSize: '12px',
                    color: chartPalette.tooltipText,
                  }}
                />
                <Bar dataKey="score" name="Condition Score" radius={[0, 2, 2, 0]} barSize={16}>
                  {sectorHealthData.map((entry) => (
                    <Cell
                      key={entry.sector}
                      fill={
                        entry.score < 55
                          ? chartPalette.critical
                          : entry.score < 75
                            ? chartPalette.signal
                            : chartPalette.olive
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Bottom Engineering Schedule: Works Progress + Transformers + Activity Log */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 rounded-[2px] bg-surface border border-hairline p-6">
          <div className="flex items-center justify-between border-b border-hairline pb-3 mb-4">
            <h2 className="font-display text-base font-bold text-ink">
              Development Projects
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('budget')}
              className="font-mono text-xs font-medium text-signal hover:underline whitespace-nowrap"
            >
              Budget &amp; BOQ →
            </button>
          </div>
          <ul className="space-y-4">
            {developmentProjects.map((project) => (
              <li key={project.id} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-medium text-ink truncate">{project.name}</p>
                  <span className="font-mono text-xs font-semibold text-signal tabular-nums shrink-0">
                    {project.progressPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full bg-surface-alt overflow-hidden">
                  <div
                    className="h-full bg-olive"
                    style={{ width: `${Math.min(100, project.progressPct)}%` }}
                  />
                </div>
                <p className="font-mono text-[11px] text-ink-muted">
                  {project.sector} · {project.status} · Est.{' '}
                  <span className="text-ink-secondary tabular-nums">
                    {formatInr(project.estimatedCostInr)}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </div>

        <div className="xl:col-span-4 rounded-[2px] bg-surface border border-hairline p-6">
          <div className="flex items-center justify-between border-b border-hairline pb-3 mb-4">
            <h2 className="font-display text-base font-bold text-ink">
              11kV Transformers
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('electricity')}
              className="font-mono text-xs font-medium text-signal hover:underline whitespace-nowrap"
            >
              Grid Control →
            </button>
          </div>
          <ul className="divide-y divide-hairline">
            {transformers.map((tx) => (
              <li key={tx.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-ink truncate">{tx.name}</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      tx.loadPct >= 88
                        ? 'text-critical'
                        : tx.loadPct >= 75
                          ? 'text-signal'
                          : 'text-ok'
                    }`}
                  >
                    {tx.loadPct}% load
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-ink-muted">
                  {tx.code} · {tx.capacityKva} kVA · {tx.temperatureC}°C ·{' '}
                  <span
                    className={
                      tx.condition === 'Critical'
                        ? 'text-critical'
                        : tx.condition === 'Moderate'
                          ? 'text-signal'
                          : 'text-ok'
                    }
                  >
                    {tx.status}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </div>

        <div className="xl:col-span-3 rounded-[2px] bg-surface border border-hairline p-6 flex flex-col justify-between gap-5">
          <div>
            <h2 className="font-display text-base font-bold text-ink border-b border-hairline pb-3 mb-3.5">
              Recent Field Log
            </h2>
            <ul className="space-y-3">
              {recentActivity.slice(0, 5).map((act) => (
                <li key={act.id} className="text-xs">
                  <p className="text-ink font-medium truncate">{act.title}</p>
                  <p className="font-mono text-[10px] text-ink-muted">
                    {act.timestamp} · {act.category}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-3 border-t border-hairline flex flex-col gap-2 font-mono text-xs">
            <button
              type="button"
              onClick={() => onNavigate('geomap')}
              className="inline-flex items-center gap-1.5 font-medium text-blueprint hover:underline"
            >
              <MapPin className="h-3.5 w-3.5" /> Topographic GIS Map
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-1.5 font-medium text-signal hover:underline"
            >
              <ArrowRight className="h-3.5 w-3.5" /> Query AI Analyst
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
