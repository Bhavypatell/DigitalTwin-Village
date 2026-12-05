import { useMemo, useState } from 'react';
import { Bell, Box, CheckCircle2, RotateCcw, Search, X } from 'lucide-react';
import type { AlertSeverity, AlertStatus, SmartAlert, VillageSnapshot } from '../lib/types';

interface AlertsViewProps {
  snapshot: VillageSnapshot;
  onUpdateAlertStatus: (id: number, status: AlertStatus) => Promise<void>;
  onInspectAssetIn3D: (assetId: number) => void;
}

const ALERT_CATEGORIES = [
  'All',
  'Water',
  'Electricity',
  'Infrastructure',
  'Waste',
  'Budget',
  'Development',
] as const;

type CategoryFilter = (typeof ALERT_CATEGORIES)[number];

export function AlertsView({
  snapshot,
  onUpdateAlertStatus,
  onInspectAssetIn3D,
}: AlertsViewProps) {
  const { alerts, infrastructure } = snapshot;

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [severityFilter, setSeverityFilter] = useState<'All' | AlertSeverity>('All');
  const [statusFilter, setStatusFilter] = useState<'active' | 'resolved' | 'all'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const assetByCode = useMemo(() => {
    const map = new Map<string, number>();
    for (const asset of infrastructure) {
      map.set(asset.code, asset.id);
    }
    return map;
  }, [infrastructure]);

  const activeAlerts = alerts.filter((a) => a.status !== 'Resolved');
  const criticalCount = activeAlerts.filter((a) => a.severity === 'Critical').length;
  const warningCount = activeAlerts.filter((a) => a.severity === 'Warning').length;
  const resolvedCount = alerts.filter((a) => a.status === 'Resolved').length;

  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return alerts.filter((alert) => {
      if (statusFilter === 'active' && alert.status === 'Resolved') return false;
      if (statusFilter === 'resolved' && alert.status !== 'Resolved') return false;
      if (severityFilter !== 'All' && alert.severity !== severityFilter) return false;
      if (categoryFilter !== 'All') {
        const catNorm = alert.category.toLowerCase();
        const target = categoryFilter.toLowerCase();
        if (target === 'development') {
          if (!catNorm.includes('develop') && !catNorm.includes('project') && !catNorm.includes('population')) {
            return false;
          }
        } else if (!catNorm.includes(target)) {
          return false;
        }
      }
      if (q) {
        const hay = `${alert.title} ${alert.detail} ${alert.category} ${alert.relatedAssetCode ?? ''} ${alert.severity}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [alerts, categoryFilter, severityFilter, statusFilter, searchQuery]);

  const handleStatusChange = async (alert: SmartAlert, nextStatus: AlertStatus) => {
    setUpdatingId(alert.id);
    try {
      await onUpdateAlertStatus(alert.id, nextStatus);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Swiss Editorial Header */}
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
            Village / Advisory &amp; Risk Monitoring
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
            Alerts &amp; Notifications
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
            Rule-evaluated advisories derived from live SQLite infrastructure records, water
            storage reserves, transformer loads, waste coverage, and capital budgets.
          </p>
        </div>

        <div className="inline-flex rounded-[2px] border border-hairline bg-surface p-0.5 shrink-0">
          {(
            [
              { id: 'active', label: `Active (${activeAlerts.length})` },
              { id: 'resolved', label: `Resolved (${resolvedCount})` },
              { id: 'all', label: `All (${alerts.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              data-testid={`alerts-tab-${tab.id}`}
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-[2px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-ink text-surface'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Hairline 4-Cell Summary Strip */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-px bg-hairline border border-hairline">
        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Active Advisories
          </p>
          <p
            data-testid="alerts-active-count"
            className="mt-2 font-display text-3xl font-semibold text-ink tabular-nums"
          >
            {activeAlerts.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Open or acknowledged</p>
        </div>

        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Critical Severity
          </p>
          <p className="mt-2 font-display text-3xl font-semibold text-critical tabular-nums">
            {criticalCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Immediate field attention</p>
        </div>

        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Warning Advisories
          </p>
          <p className="mt-2 font-display text-3xl font-semibold text-warning tabular-nums">
            {warningCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Threshold &amp; maintenance watch</p>
        </div>

        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Resolved Log
          </p>
          <p className="mt-2 font-display text-3xl font-semibold text-success tabular-nums">
            {resolvedCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Closed in current snapshot</p>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {ALERT_CATEGORIES.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-[2px] border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-ink text-surface border-ink'
                    : 'bg-surface border-hairline text-ink-secondary hover:border-hairline-strong hover:text-ink'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter alerts or asset ID..."
              aria-label="Filter alerts or asset ID"
              className="w-56 rounded-[2px] border border-hairline bg-surface pl-8 pr-7 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear alert search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter alert severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'All' | AlertSeverity)}
            className="rounded-[2px] border border-hairline bg-surface px-3 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
          >
            <option value="All">All Severities</option>
            <option value="Critical">Critical</option>
            <option value="Warning">Warning</option>
            <option value="Info">Info</option>
          </select>
        </div>
      </section>

      {/* Editorial Alerts Ledger Table */}
      <section className="rounded-[2px] border border-hairline bg-surface overflow-hidden">
        {filteredAlerts.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Bell className="h-6 w-6 text-ink-muted mx-auto" />
            <p className="font-display text-base font-semibold text-ink">
              No matching advisories
            </p>
            <p className="text-xs text-ink-muted">
              Adjust the category, severity, or status filter to inspect other records.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-hairline bg-stone/60 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  <th className="py-3 px-4 font-medium">Severity</th>
                  <th className="py-3 px-4 font-medium">Advisory</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Asset ID</th>
                  <th className="py-3 px-4 font-medium">Updated</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline text-xs">
                {filteredAlerts.map((alert) => {
                  const linkedId = alert.relatedAssetCode
                    ? assetByCode.get(alert.relatedAssetCode)
                    : undefined;
                  const busy = updatingId === alert.id;
                  const sevClass =
                    alert.severity === 'Critical'
                      ? 'text-critical font-semibold'
                      : alert.severity === 'Warning'
                        ? 'text-warning font-semibold'
                        : 'text-blueprint font-medium';
                  return (
                    <tr
                      key={alert.id}
                      data-testid={`alert-row-${alert.id}`}
                      className="hover:bg-stone/40 transition-colors align-top"
                    >
                      <td className={`py-3.5 px-4 font-mono text-[11px] whitespace-nowrap ${sevClass}`}>
                        {alert.severity}
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        <p className="font-medium text-ink leading-snug">{alert.title}</p>
                        <p className="mt-1 text-ink-secondary leading-relaxed">
                          {alert.detail}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-ink-secondary whitespace-nowrap">
                        {alert.category}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {alert.relatedAssetCode ? (
                          linkedId ? (
                            <button
                              type="button"
                              onClick={() => onInspectAssetIn3D(linkedId)}
                              className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-accent hover:underline"
                            >
                              <Box className="h-3 w-3" />
                              {alert.relatedAssetCode}
                            </button>
                          ) : (
                            <span className="font-mono text-[11px] text-ink-secondary">
                              {alert.relatedAssetCode}
                            </span>
                          )
                        ) : (
                          <span className="font-mono text-[11px] text-ink-muted">Village-wide</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-ink-muted tabular-nums whitespace-nowrap">
                        {alert.updatedAt ? alert.updatedAt.slice(0, 16).replace('T', ' ') : '—'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`font-mono text-[11px] ${
                            alert.status === 'Resolved'
                              ? 'text-success'
                              : alert.status === 'Acknowledged'
                                ? 'text-blueprint'
                                : 'text-ink'
                          }`}
                        >
                          {alert.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {alert.status === 'Open' && (
                            <button
                              type="button"
                              disabled={busy}
                              data-testid={`alert-ack-${alert.id}`}
                              onClick={() => handleStatusChange(alert, 'Acknowledged')}
                              className="rounded-[2px] border border-hairline bg-surface hover:bg-stone px-2.5 py-1 text-[11px] font-medium text-ink transition-colors disabled:opacity-50"
                            >
                              Acknowledge
                            </button>
                          )}
                          {alert.status !== 'Resolved' ? (
                            <button
                              type="button"
                              disabled={busy}
                              data-testid={`alert-resolve-${alert.id}`}
                              onClick={() => handleStatusChange(alert, 'Resolved')}
                              className="inline-flex items-center gap-1 rounded-[2px] bg-accent hover:bg-accent-hover px-2.5 py-1 text-[11px] font-medium text-accent-ink transition-colors disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Resolve
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              data-testid={`alert-reopen-${alert.id}`}
                              onClick={() => handleStatusChange(alert, 'Open')}
                              className="inline-flex items-center gap-1 rounded-[2px] border border-hairline bg-surface hover:bg-stone px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink transition-colors disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Reopen
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
