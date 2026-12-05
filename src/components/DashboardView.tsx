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

const CONDITION_COLORS: Record<string, string> = {
  Optimal: '#10b981',
  Good: '#14b8a6',
  Moderate: '#f59e0b',
  Critical: '#f43f5e',
};

export function DashboardView({
  snapshot,
  onNavigate,
  onInspectAssetIn3D,
  onUpdateAlertStatus,
}: DashboardViewProps) {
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

  const kpiCards = [
    {
      testId: 'kpi-population',
      label: 'Total Population',
      value: kpis.totalPopulation.toLocaleString('en-IN'),
      sub: `Growth ${village.annualGrowthRatePct}%/yr · ${village.areaSqKm} km²`,
      accent: 'text-white',
    },
    {
      testId: 'kpi-total-households',
      label: 'Total Households',
      value: kpis.totalHouseholds.toLocaleString('en-IN'),
      sub: `${kpis.housesCount} synced 3D houses · ${snapshot.households.length} wards`,
      accent: 'text-white',
    },
    {
      testId: 'kpi-total-infrastructure',
      label: 'Total Infrastructure',
      value: `${kpis.totalInfrastructureCount} Assets`,
      sub: `Health ${kpis.infrastructureHealthScore}% · ${kpis.criticalInfrastructureCount} critical`,
      accent: kpis.infrastructureHealthScore < 72 ? 'text-amber-300' : 'text-teal-300',
    },
    {
      testId: 'kpi-water-availability',
      label: kpis.isWaterSimulated
        ? 'Water Availability (Simulated)'
        : 'Water Availability (Baseline)',
      value: `${kpis.waterAvailabilityPct}%`,
      sub:
        kpis.waterDisruptedAssetsCount > 0
          ? `${kpis.waterDisruptedAssetsCount} asset(s) water disrupted · Tank ${kpis.waterStoragePct}%`
          : kpis.dailyWaterShortageLpd > 0
            ? `Deficit ${(kpis.dailyWaterShortageLpd / 1000).toFixed(1)} kL/d · Tank ${kpis.waterStoragePct}%`
            : `Surplus ${(waterSim.dailySurplusLpd / 1000).toFixed(1)} kL/d · Tank ${kpis.waterStoragePct}%`,
      accent:
        kpis.waterAvailabilityPct < 85 || kpis.waterDisruptedAssetsCount > 0
          ? 'text-rose-400'
          : kpis.waterAvailabilityPct < 98
            ? 'text-amber-300'
            : 'text-teal-300',
    },
    {
      testId: 'kpi-electricity-availability',
      label: 'Electricity Availability',
      value: `${kpis.electricityAvailabilityPct}%`,
      sub:
        kpis.electricityDisruptedAssetsCount > 0
          ? `${kpis.electricityDisruptedAssetsCount} asset(s) power disrupted · Solar ${elecSim.renewableSharePct}%`
          : village.outageSimulated
            ? `GRID OUTAGE ACTIVE · Solar ${elecSim.effectiveSolarKwh} kWh`
            : `Solar ${elecSim.renewableSharePct}% · ${elecSim.totalDemandKwh.toLocaleString('en-IN')} kWh/d`,
      accent:
        village.outageSimulated ||
        kpis.electricityAvailabilityPct < 85 ||
        kpis.electricityDisruptedAssetsCount > 0
          ? 'text-rose-400'
          : kpis.electricityAvailabilityPct < 98
            ? 'text-amber-300'
            : 'text-emerald-300',
    },
    {
      testId: 'kpi-waste',
      label: 'Waste Management',
      value: `${kpis.wastePerformancePct}/100`,
      sub: `${kpis.wasteDiversionPct}% diverted · ${wasteSim.totalDailyWasteKg.toLocaleString('en-IN')} kg/day`,
      accent: kpis.wastePerformancePct < 65 ? 'text-amber-300' : 'text-emerald-300',
    },
    {
      testId: 'kpi-dev-score',
      label: 'Development Score',
      value: `${kpis.developmentScore}/100`,
      sub: `5-pillar composite · ${kpis.activeProjectsCount} active projects`,
      accent: 'text-teal-300',
    },
    {
      testId: 'kpi-open-alerts',
      label: 'Active Smart Alerts',
      value: `${kpis.openAlertsCount}`,
      sub:
        kpis.openCriticalAlertsCount > 0
          ? `${kpis.openCriticalAlertsCount} critical alerts require action`
          : 'No critical alerts pending',
      accent: kpis.openCriticalAlertsCount > 0 ? 'text-rose-400' : 'text-emerald-300',
    },
  ];

  const primaryAssetFor3D =
    infrastructure.find((a) => a.condition === 'Critical')?.id ??
    infrastructure.find((a) => a.code === 'WATER-TANK-001')?.id ??
    infrastructure[0]?.id;

  return (
    <div className="space-y-7">
      {/* Control Room Hero Focal Card — 3D Digital Twin Spotlight */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0E1D34] via-[#0B1628] to-[#081222] border border-teal-500/25 p-6 sm:p-7">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-center">
          <div className="xl:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-mono font-medium text-teal-300">
                SMART VILLAGE CONTROL ROOM
              </span>
              <span className="text-slate-600">|</span>
              <span className="text-slate-300">
                {village.district}, {village.state}
              </span>
              {village.outageSimulated && (
                <>
                  <span className="text-slate-600">|</span>
                  <span className="inline-flex items-center gap-1 font-mono font-semibold text-rose-400">
                    <PowerOff className="h-3.5 w-3.5" />
                    GRID OUTAGE SIMULATED
                  </span>
                </>
              )}
              {kpis.isWaterSimulated && (
                <>
                  <span className="text-slate-600">|</span>
                  <span
                    data-testid="dashboard-water-sim-badge"
                    className="inline-flex items-center gap-1 font-mono font-semibold text-rose-400"
                  >
                    <Droplets className="h-3.5 w-3.5" />
                    SIMULATED: {kpis.activeWaterSimulationLabel}
                  </span>
                </>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              {village.name} Digital Twin
            </h1>

            <p className="max-w-2xl text-sm text-slate-300 leading-relaxed">
              Live database-synchronized 3D master plan connecting{' '}
              <span className="font-mono text-white">{infrastructure.length}</span> village assets,
              elevated water tank storage, 11kV electricity transformers, composting operations, and
              automated risk alerts.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('village3d')}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-teal-400 transition-colors whitespace-nowrap"
              >
                <Box className="h-4 w-4" />
                Launch 3D Digital Twin
              </button>
              <button
                type="button"
                onClick={() => onNavigate('simulator')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#111F35] border border-slate-700/80 px-4 py-2.5 text-sm font-medium text-slate-100 hover:border-teal-400/50 hover:text-white transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="h-4 w-4 text-teal-300" />
                What-If Simulator
              </button>
              <button
                type="button"
                onClick={() => onNavigate('electricity')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#111F35] border border-slate-700/80 px-4 py-2.5 text-sm font-medium text-slate-100 hover:border-emerald-400/50 hover:text-white transition-colors whitespace-nowrap"
              >
                <Zap className="h-4 w-4 text-emerald-300" />
                Electricity Grid
              </button>
            </div>
          </div>

          {/* Interactive Spatial Twin Status Summary Card */}
          <div className="xl:col-span-5 rounded-xl bg-[#08101E]/90 border border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <p className="text-xs font-medium text-teal-300">Live 3D Spatial Telemetry</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Synchronized with SQLite asset coordinates & status
                </p>
              </div>
              {primaryAssetFor3D && (
                <button
                  type="button"
                  onClick={() => onInspectAssetIn3D(primaryAssetFor3D)}
                  className="text-xs font-medium text-teal-300 hover:text-teal-200 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  Inspect Critical <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-[#0E1A2E] border border-slate-800/90 p-3">
                <p className="text-slate-400 flex items-center gap-1.5">
                  <Droplets className="h-3.5 w-3.5 text-cyan-400" /> ESR Tank Level
                </p>
                <p className="mt-1.5 font-mono text-base font-semibold text-white tabular-nums">
                  {storage.storageFillPct}%{' '}
                  <span className="text-[11px] font-normal text-slate-400">
                    ({(storage.currentStorageLiters / 1000).toFixed(0)}/
                    {(storage.capacityLiters / 1000).toFixed(0)} kL)
                  </span>
                </p>
              </div>
              <div className="rounded-lg bg-[#0E1A2E] border border-slate-800/90 p-3">
                <p className="text-slate-400 flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-emerald-400" /> Transformers
                </p>
                <p className="mt-1.5 font-mono text-base font-semibold text-white tabular-nums">
                  {transformers.length} Units{' '}
                  <span className="text-[11px] font-normal text-slate-400">
                    (Peak {elecSim.peakTransformerLoadPct}%)
                  </span>
                </p>
              </div>
              <div className="rounded-lg bg-[#0E1A2E] border border-slate-800/90 p-3">
                <p className="text-slate-400 flex items-center gap-1.5">
                  <Recycle className="h-3.5 w-3.5 text-teal-400" /> Waste Diversion
                </p>
                <p className="mt-1.5 font-mono text-base font-semibold text-white tabular-nums">
                  {wasteSim.diversionRatePct}%{' '}
                  <span className="text-[11px] font-normal text-slate-400">
                    ({wasteSim.totalDailyWasteKg} kg/d)
                  </span>
                </p>
              </div>
              <div className="rounded-lg bg-[#0E1A2E] border border-slate-800/90 p-3">
                <p className="text-slate-400 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-amber-400" /> GIS Coverage
                </p>
                <p className="mt-1.5 font-mono text-base font-semibold text-white tabular-nums">
                  {infrastructure.length} Nodes{' '}
                  <span className="text-[11px] font-normal text-slate-400">
                    + {snapshot.waterResources.length} sources
                  </span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8 KPI Metrics Grid */}
      <section aria-label="Key performance indicators">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {kpiCards.map((kpi) => (
            <div
              key={kpi.label}
              data-testid={kpi.testId}
              className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5 flex flex-col justify-between"
            >
              <p className="text-xs font-medium text-slate-400">{kpi.label}</p>
              <p
                className={`mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums ${kpi.accent}`}
              >
                {kpi.value}
              </p>
              <p className="mt-2 text-xs text-slate-400 leading-relaxed">{kpi.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Smart Alerts Panel (Full Persisted SQLite Workflow) */}
      <section className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-800/80 pb-4 mb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
              <Bell className="h-4 w-4 text-amber-400" />
              Smart Alerts & Automated Diagnostics
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Auto-evaluated from water storage, electricity grid load, asset condition, waste load,
              and fiscal budget — persisted in SQLite
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#08101E] border border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setAlertFilter('active')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                alertFilter === 'active'
                  ? 'bg-teal-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Active ({kpis.openAlertsCount})
            </button>
            <button
              type="button"
              onClick={() => setAlertFilter('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                alertFilter === 'all'
                  ? 'bg-teal-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              All ({alerts.length})
            </button>
          </div>
        </div>

        {visibleAlerts.length === 0 ? (
          <div className="flex items-center gap-3 py-6 text-sm text-emerald-300">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>All smart alerts in this filter are resolved. Village telemetry is nominal.</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {visibleAlerts.map((alert) => {
              const isBusy = updatingAlertId === alert.id;
              const sevColor =
                alert.severity === 'Critical'
                  ? 'text-rose-400'
                  : alert.severity === 'Warning'
                    ? 'text-amber-300'
                    : 'text-cyan-300';
              return (
                <div
                  key={alert.id}
                  data-testid={`alert-item-${alert.code}`}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <AlertTriangle className={`h-3.5 w-3.5 shrink-0 ${sevColor}`} />
                      <span className={`font-semibold ${sevColor}`}>{alert.severity}</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-300 font-medium">{alert.category}</span>
                      {alert.relatedAssetCode && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="font-mono text-teal-300">{alert.relatedAssetCode}</span>
                        </>
                      )}
                      <span className="text-slate-600">·</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {alert.updatedAt.slice(0, 16).replace('T', ' ')}
                      </span>
                      <span className="text-slate-600">·</span>
                      <span
                        className={`font-mono text-[11px] ${
                          alert.status === 'Resolved'
                            ? 'text-emerald-300'
                            : alert.status === 'Acknowledged'
                              ? 'text-cyan-300'
                              : 'text-amber-300'
                        }`}
                      >
                        {alert.status}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-white">{alert.title}</p>
                    <p className="text-xs text-slate-400 leading-relaxed">{alert.detail}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {alert.relatedAssetId && (
                      <button
                        type="button"
                        onClick={() => onInspectAssetIn3D(alert.relatedAssetId!)}
                        className="rounded-md bg-slate-800/90 hover:bg-teal-500/20 border border-slate-700 hover:border-teal-400/50 px-2.5 py-1.5 text-xs font-medium text-teal-300 transition-colors whitespace-nowrap"
                      >
                        Inspect 3D
                      </button>
                    )}
                    {alert.status === 'Open' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAlertAction(alert.id, 'Acknowledged')}
                        className="rounded-md bg-[#08101E] hover:bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 disabled:opacity-50 whitespace-nowrap"
                      >
                        Acknowledge
                      </button>
                    )}
                    {alert.status !== 'Resolved' ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAlertAction(alert.id, 'Resolved')}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 px-2.5 py-1.5 text-xs font-medium text-emerald-300 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Resolve
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAlertAction(alert.id, 'Open')}
                        className="rounded-md bg-[#08101E] hover:bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-400 disabled:opacity-50 whitespace-nowrap"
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

      {/* Charts Row: Water Forecast & Sector Infrastructure Health */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-white">
                Water Demand vs. Effective Supply (20-Year Trajectory)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Calculated from {(village.dailyWaterSupplyLiters / 1000).toFixed(0)} kL/day gross
                supply at {village.distributionLossPct}% loss & {village.annualGrowthRatePct}% growth
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('water')}
              className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-teal-300 hover:text-teal-200 whitespace-nowrap pt-1"
            >
              Open Water Module <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={waterForecastChart}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="demandGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="supplyGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#14b8a6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} unit=" kL" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1526',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="demandKl"
                  name="Net Demand (kL/day)"
                  stroke="#22d3ee"
                  strokeWidth={2}
                  fill="url(#demandGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="supplyKl"
                  name="Effective Supply (kL/day)"
                  stroke="#14b8a6"
                  strokeWidth={2}
                  fill="url(#supplyGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6">
          <div className="flex items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Infrastructure Health by Sector
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Mean inspection score (0–100) across registered assets
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('infrastructure')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-300 hover:text-teal-200 whitespace-nowrap"
            >
              Manage <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={sectorHealthData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} stroke="#94a3b8" fontSize={12} />
                <YAxis
                  type="category"
                  dataKey="sector"
                  stroke="#cbd5e1"
                  fontSize={12}
                  width={84}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1526',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="score" name="Condition Score" radius={[0, 5, 5, 0]} barSize={18}>
                  {sectorHealthData.map((entry) => (
                    <Cell
                      key={entry.sector}
                      fill={
                        entry.score < 55
                          ? '#f43f5e'
                          : entry.score < 75
                            ? '#f59e0b'
                            : '#14b8a6'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Bottom Row: Development Progress + Transformers + Recent Activity */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-white">
              Development Projects
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('budget')}
              className="text-xs font-medium text-teal-300 hover:text-teal-200 whitespace-nowrap"
            >
              Budget & BOQ
            </button>
          </div>
          <ul className="space-y-4">
            {developmentProjects.map((project) => (
              <li key={project.id} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-medium text-slate-100 truncate">{project.name}</p>
                  <span className="font-mono text-xs text-teal-300 tabular-nums shrink-0">
                    {project.progressPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-400"
                    style={{ width: `${Math.min(100, project.progressPct)}%` }}
                  />
                </div>
                <p className="text-xs text-slate-400">
                  {project.sector} · {project.status} · Est.{' '}
                  <span className="font-mono tabular-nums">
                    {formatInr(project.estimatedCostInr)}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </div>

        <div className="xl:col-span-4 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-white">
              Electricity Transformers
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('electricity')}
              className="text-xs font-medium text-emerald-300 hover:text-emerald-200 whitespace-nowrap"
            >
              Grid Control
            </button>
          </div>
          <ul className="divide-y divide-slate-800/70">
            {transformers.map((tx) => (
              <li key={tx.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-white truncate">{tx.name}</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      tx.loadPct >= 88
                        ? 'text-rose-400'
                        : tx.loadPct >= 75
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                    }`}
                  >
                    {tx.loadPct}% load
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  {tx.code} · {tx.capacityKva} kVA · {tx.temperatureC}°C ·{' '}
                  <span style={{ color: CONDITION_COLORS[tx.condition] ?? '#94a3b8' }}>
                    {tx.status}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </div>

        <div className="xl:col-span-3 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 flex flex-col justify-between gap-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-white mb-3">
              Recent Activity
            </h2>
            <ul className="space-y-3">
              {recentActivity.slice(0, 5).map((act) => (
                <li key={act.id} className="text-xs">
                  <p className="text-slate-200 font-medium truncate">{act.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {act.timestamp} · {act.category}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-3 border-t border-slate-800/80 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onNavigate('geomap')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-300 hover:text-teal-200"
            >
              <MapPin className="h-3.5 w-3.5" /> Open GIS Infrastructure Map
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200"
            >
              <ArrowRight className="h-3.5 w-3.5" /> Ask AI Village Analyst
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
