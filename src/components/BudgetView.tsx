import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BudgetPayload } from '../lib/api';
import {
  calculateBudgetSummary,
  compareScenarios,
  formatInr,
} from '../lib/simulation';
import { useTheme } from '../lib/theme';
import type { BudgetItem, VillageSnapshot } from '../lib/types';

interface BudgetViewProps {
  snapshot: VillageSnapshot;
  onAddBudgetItem: (payload: BudgetPayload) => Promise<void>;
  onDeleteBudgetItem: (id: number) => Promise<void>;
}

const SECTORS: BudgetItem['sector'][] = [
  'Water Supply',
  'Energy & Solar',
  'Roads & Drainage',
  'Education & Health',
  'Digital & Civic',
];

export function BudgetView({
  snapshot,
  onAddBudgetItem,
  onDeleteBudgetItem,
}: BudgetViewProps) {
  const { chartPalette } = useTheme();
  const [scenarioFilter, setScenarioFilter] = useState<string>('all');
  const [form, setForm] = useState<BudgetPayload>({
    scenarioName: 'Resilient Smart Village',
    sector: 'Water Supply',
    itemName: '',
    unit: 'unit',
    quantity: 1,
    unitPriceInr: 150000,
    expectedBenefitScore: 85,
    notes: 'Planning estimate',
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const visibleItems =
    scenarioFilter === 'all'
      ? snapshot.budgetItems
      : snapshot.budgetItems.filter((i) => i.scenarioName === scenarioFilter);

  const summary = calculateBudgetSummary(visibleItems, snapshot.village.totalPopulation);
  const allSummary = calculateBudgetSummary(
    snapshot.budgetItems,
    snapshot.village.totalPopulation,
  );
  const scenarioMatrix = compareScenarios(snapshot.scenarios);
  const uniqueScenarios = Array.from(new Set(snapshot.budgetItems.map((i) => i.scenarioName)));

  const chartData = summary.sectorBreakdown.map((s) => ({
    sector: s.sector,
    lakhs: Number((s.totalInr / 100000).toFixed(2)),
    benefit: s.avgBenefitScore,
  }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!form.itemName.trim()) {
      setErrorMsg('Enter an item description.');
      return;
    }
    if (form.quantity <= 0 || form.unitPriceInr < 0) {
      setErrorMsg('Quantity must be positive and unit price non-negative.');
      return;
    }
    setSubmitting(true);
    try {
      await onAddBudgetItem(form);
      setForm({ ...form, itemName: '', quantity: 1 });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add budget item.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-olive">
            CAPITAL WORKS &amp; BOQ ESTIMATES (INR) · SAMPLE PLANNING RATES
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-ink">
            Budget Planning &amp; Cost-Benefit Matrix
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            Compute itemized BOQ budgets (Quantity × Unit Price), evaluate sector allocations, and
            compare infrastructure scenarios by capital efficiency.
          </p>
        </div>

        <select
          aria-label="Filter budget by scenario"
          value={scenarioFilter}
          onChange={(e) => setScenarioFilter(e.target.value)}
          className="rounded-[2px] bg-surface border border-hairline px-3.5 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
        >
          <option value="all">All Budget Scenarios</option>
          {uniqueScenarios.map((sc) => (
            <option key={sc} value={sc}>
              {sc}
            </option>
          ))}
        </select>
      </section>

      {/* Ruled 4-Cell Fiscal Ledger */}
      <section className="rounded-[2px] border border-hairline bg-hairline grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px">
        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Total Estimated CAPEX</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-signal tabular-nums">
            {formatInr(summary.totalBudgetInr)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted">
            ₹{summary.totalBudgetInr.toLocaleString('en-IN')} · {visibleItems.length} items
          </p>
        </div>
        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Cost per Resident</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
            ₹{summary.costPerBeneficiaryInr.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted">
            {snapshot.village.totalPopulation.toLocaleString('en-IN')} residents
          </p>
        </div>
        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Weighted Impact</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-ok tabular-nums">
            {summary.weightedBenefitScore}/100
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted">Budget-weighted community benefit</p>
        </div>
        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Scenarios Tracked</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-blueprint tabular-nums">
            {allSummary.scenarioTotals.length}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted">
            + {snapshot.scenarios.length} water scenarios
          </p>
        </div>
      </section>

      {/* Allocation Chart + Add Line Item Form */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 rounded-[2px] bg-surface border border-hairline p-6">
          <h2 className="font-display text-base font-bold text-ink mb-1">
            Sector Budget Allocation (₹ Lakhs)
          </h2>
          <p className="text-xs text-ink-muted mb-5">
            Direct sum of itemized quantity × unit price per sector
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 6, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} />
                <XAxis dataKey="sector" stroke={chartPalette.axisText} fontSize={11} />
                <YAxis stroke={chartPalette.axisText} fontSize={11} unit=" L" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: chartPalette.tooltipBg,
                    border: `1px solid ${chartPalette.tooltipBorder}`,
                    borderRadius: '2px',
                    fontSize: '12px',
                    color: chartPalette.tooltipText,
                  }}
                />
                <Bar
                  dataKey="lakhs"
                  name="Estimated Cost (₹ Lakhs)"
                  fill={chartPalette.olive}
                  radius={[2, 2, 0, 0]}
                  barSize={34}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 rounded-[2px] bg-surface border border-hairline p-6 space-y-3.5"
        >
          <h2 className="font-display text-base font-bold text-ink border-b border-hairline pb-3">
            Add Estimated BOQ Item
          </h2>
          {errorMsg && (
            <p className="rounded-[2px] bg-critical/10 border border-critical px-3 py-2 text-xs font-mono text-critical">
              {errorMsg}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="bud-scen" className="block font-mono text-[10px] uppercase text-ink-muted mb-1">
                Scenario Group
              </label>
              <input
                id="bud-scen"
                type="text"
                required
                value={form.scenarioName}
                onChange={(e) => setForm({ ...form, scenarioName: e.target.value })}
                className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs text-ink focus:border-signal-fill focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="bud-sec" className="block font-mono text-[10px] uppercase text-ink-muted mb-1">
                Sector
              </label>
              <select
                id="bud-sec"
                value={form.sector}
                onChange={(e) =>
                  setForm({ ...form, sector: e.target.value as BudgetItem['sector'] })
                }
                className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
              >
                {SECTORS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="bud-item" className="block font-mono text-[10px] uppercase text-ink-muted mb-1">
              Line Item Description
            </label>
            <input
              id="bud-item"
              type="text"
              required
              placeholder="e.g., Rainwater Recharge Percolation Pit"
              value={form.itemName}
              onChange={(e) => setForm({ ...form, itemName: e.target.value })}
              className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs text-ink placeholder-ink-muted focus:border-signal-fill focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="bud-qty" className="block font-mono text-[10px] uppercase text-ink-muted mb-1">
                Quantity
              </label>
              <input
                id="bud-qty"
                type="number"
                min={0.5}
                step={0.5}
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="bud-unit" className="block font-mono text-[10px] uppercase text-ink-muted mb-1">
                Unit
              </label>
              <input
                id="bud-unit"
                type="text"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="bud-price" className="block font-mono text-[10px] uppercase text-ink-muted mb-1">
                Unit Price (₹)
              </label>
              <input
                id="bud-price"
                type="number"
                min={0}
                step={5000}
                value={form.unitPriceInr}
                onChange={(e) => setForm({ ...form, unitPriceInr: Number(e.target.value) })}
                className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1 font-mono text-xs text-ink-muted">
            <span>Calculated Line Total:</span>
            <span className="text-sm font-semibold text-signal tabular-nums">
              {formatInr(form.quantity * form.unitPriceInr)}
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-[2px] bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest px-4 py-2 text-xs font-mono font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity"
          >
            <Plus className="h-3.5 w-3.5" />
            {submitting ? 'Saving...' : 'Add Budget Estimate'}
          </button>
        </form>
      </section>

      {/* Itemized Cost Table */}
      <section className="rounded-[2px] bg-surface border border-hairline p-6 overflow-x-auto">
        <h2 className="font-display text-base font-bold text-ink border-b border-hairline pb-3 mb-4">
          Itemized Budget Schedule (Planning Estimates)
        </h2>
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-hairline font-mono text-[11px] uppercase text-ink-muted">
              <th className="py-2.5 pr-4 font-medium">Item</th>
              <th className="py-2.5 px-3 font-medium">Scenario</th>
              <th className="py-2.5 px-3 font-medium">Sector</th>
              <th className="py-2.5 px-3 font-medium text-right">Qty</th>
              <th className="py-2.5 px-3 font-medium text-right">Unit Price</th>
              <th className="py-2.5 px-3 font-medium text-right">Line Total</th>
              <th className="py-2.5 px-3 font-medium text-right">Impact</th>
              <th className="py-2.5 pl-3 font-medium text-right">Remove</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {visibleItems.map((item) => {
              const total = item.quantity * item.unitPriceInr;
              return (
                <tr key={item.id} className="hover:bg-surface-alt">
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-ink">{item.itemName}</p>
                    <p className="text-xs text-ink-muted">{item.notes}</p>
                  </td>
                  <td className="py-3 px-3 text-xs text-ink-secondary">{item.scenarioName}</td>
                  <td className="py-3 px-3 font-mono text-xs text-ink-secondary">{item.sector}</td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-ink">
                    {item.quantity} {item.unit}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-ink-secondary">
                    ₹{item.unitPriceInr.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs font-semibold tabular-nums text-signal">
                    {formatInr(total)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-ok">
                    {item.expectedBenefitScore}/100
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteBudgetItem(item.id)}
                      aria-label={`Delete budget item ${item.itemName}`}
                      className="rounded-[2px] p-1.5 text-ink-muted hover:text-critical"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Scenario Cost-Benefit Comparison Matrix */}
      <section className="rounded-[2px] bg-surface border border-hairline p-6 overflow-x-auto">
        <h2 className="font-display text-base font-bold text-ink mb-1">
          Scenario Cost-Benefit Comparison Matrix
        </h2>
        <p className="text-xs text-ink-muted mb-4">
          Saved hydrological simulation scenarios ranked by water availability gained per ₹ Lakh
        </p>
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-hairline font-mono text-[11px] uppercase text-ink-muted">
              <th className="py-2.5 pr-4 font-medium">Scenario</th>
              <th className="py-2.5 px-3 font-medium text-right">Water Avail.</th>
              <th className="py-2.5 px-3 font-medium text-right">Daily Shortage</th>
              <th className="py-2.5 px-3 font-medium text-right">Estimated CAPEX</th>
              <th className="py-2.5 pl-3 font-medium text-right">Avail. / ₹L Index</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline font-mono text-xs tabular-nums">
            {scenarioMatrix.map((row) => (
              <tr key={row.name} className="hover:bg-surface-alt">
                <td className="py-3 pr-4 font-sans font-semibold text-ink">{row.name}</td>
                <td className="py-3 px-3 text-right text-blueprint font-semibold">{row.availabilityPct}%</td>
                <td className="py-3 px-3 text-right text-critical">
                  {row.dailyShortageLpd > 0
                    ? `${(row.dailyShortageLpd / 1000).toFixed(1)} kL/d`
                    : '0.0 kL/d (Resolved)'}
                </td>
                <td className="py-3 px-3 text-right text-ink">
                  {formatInr(row.estimatedCapexInr)}
                </td>
                <td className="py-3 pl-3 text-right text-ok font-semibold">{row.efficiencyIndex}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
