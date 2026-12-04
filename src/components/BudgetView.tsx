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

  const uniqueScenarios = Array.from(
    new Set(snapshot.budgetItems.map((i) => i.scenarioName)),
  );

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
    <div className="space-y-8">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-slate-800/80 pb-6">
        <div>
          <p className="text-xs font-medium text-amber-300/90">
            Planning Cost Estimates (INR) · Sample Rates Clearly Marked as Estimates
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-white">
            Budget Planning & Cost-Benefit Analysis
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Calculate itemized project budgets (Quantity × Unit Price), evaluate sector allocations,
            and compare water & infrastructure scenarios by cost-effectiveness.
          </p>
        </div>

        <select
          aria-label="Filter budget by scenario"
          value={scenarioFilter}
          onChange={(e) => setScenarioFilter(e.target.value)}
          className="rounded-lg bg-[#0E1A2E] border border-slate-700 px-3.5 py-2 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
        >
          <option value="all">All Budget Scenarios</option>
          {uniqueScenarios.map((sc) => (
            <option key={sc} value={sc}>
              {sc}
            </option>
          ))}
        </select>
      </section>

      {/* Budget KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5">
          <p className="text-xs text-slate-400">Total Estimated Budget</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-cyan-300 tabular-nums">
            {formatInr(summary.totalBudgetInr)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            ₹{summary.totalBudgetInr.toLocaleString('en-IN')} across {visibleItems.length} estimates
          </p>
        </div>
        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5">
          <p className="text-xs text-slate-400">Estimated Cost per Resident</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            ₹{summary.costPerBeneficiaryInr.toLocaleString('en-IN')}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Based on {snapshot.village.totalPopulation.toLocaleString('en-IN')} residents
          </p>
        </div>
        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5">
          <p className="text-xs text-slate-400">Weighted Impact Score</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-300 tabular-nums">
            {summary.weightedBenefitScore}/100
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Budget-weighted expected community benefit</p>
        </div>
        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5">
          <p className="text-xs text-slate-400">Budget Scenarios Compared</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            {allSummary.scenarioTotals.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Plus {snapshot.scenarios.length} hydrological scenarios
          </p>
        </div>
      </section>

      {/* Allocation Chart + Add Line Item Form */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6">
          <h2 className="font-display text-lg font-semibold text-white mb-1">
            Sector Budget Allocation (₹ Lakhs · Estimates)
          </h2>
          <p className="text-xs text-slate-400 mb-5">
            Direct sum of itemized quantity × unit price per sector
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 6, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="sector" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={12} unit=" L" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1526',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="lakhs"
                  name="Estimated Cost (₹ Lakhs)"
                  fill="#06b6d4"
                  radius={[5, 5, 0, 0]}
                  barSize={36}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 space-y-3.5"
        >
          <h2 className="font-display text-lg font-semibold text-white">Add Estimated Cost Item</h2>
          {errorMsg && (
            <p className="rounded bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-200">
              {errorMsg}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="bud-scen" className="block text-xs text-slate-300 mb-1">
                Scenario Group
              </label>
              <input
                id="bud-scen"
                type="text"
                required
                value={form.scenarioName}
                onChange={(e) => setForm({ ...form, scenarioName: e.target.value })}
                className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="bud-sec" className="block text-xs text-slate-300 mb-1">
                Sector
              </label>
              <select
                id="bud-sec"
                value={form.sector}
                onChange={(e) =>
                  setForm({ ...form, sector: e.target.value as BudgetItem['sector'] })
                }
                className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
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
            <label htmlFor="bud-item" className="block text-xs text-slate-300 mb-1">
              Line Item Description
            </label>
            <input
              id="bud-item"
              type="text"
              required
              placeholder="e.g., Rainwater Recharge Percolation Pit"
              value={form.itemName}
              onChange={(e) => setForm({ ...form, itemName: e.target.value })}
              className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="bud-qty" className="block text-xs text-slate-300 mb-1">
                Quantity
              </label>
              <input
                id="bud-qty"
                type="number"
                min={0.5}
                step={0.5}
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-xs font-mono text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="bud-unit" className="block text-xs text-slate-300 mb-1">
                Unit
              </label>
              <input
                id="bud-unit"
                type="text"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="bud-price" className="block text-xs text-slate-300 mb-1">
                Unit Price (₹)
              </label>
              <input
                id="bud-price"
                type="number"
                min={0}
                step={5000}
                value={form.unitPriceInr}
                onChange={(e) => setForm({ ...form, unitPriceInr: Number(e.target.value) })}
                className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-xs font-mono text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1 text-xs text-slate-300">
            <span>Calculated Line Total (Estimate):</span>
            <span className="font-mono text-sm font-semibold text-cyan-300 tabular-nums">
              {formatInr(form.quantity * form.unitPriceInr)}
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-colors"
          >
            <Plus className="h-4 w-4" />
            {submitting ? 'Saving...' : 'Add Budget Estimate'}
          </button>
        </form>
      </section>

      {/* Itemized Cost Table */}
      <section className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 overflow-x-auto">
        <h2 className="font-display text-lg font-semibold text-white mb-4">
          Itemized Budget Schedule (Planning Estimates)
        </h2>
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-xs text-slate-400">
              <th className="py-2.5 pr-4 font-medium">Item</th>
              <th className="py-2.5 px-3 font-medium">Scenario</th>
              <th className="py-2.5 px-3 font-medium">Sector</th>
              <th className="py-2.5 px-3 font-medium text-right">Qty</th>
              <th className="py-2.5 px-3 font-medium text-right">Unit Price (Est.)</th>
              <th className="py-2.5 px-3 font-medium text-right">Line Total (Est.)</th>
              <th className="py-2.5 px-3 font-medium text-right">Impact</th>
              <th className="py-2.5 pl-3 font-medium text-right">Remove</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {visibleItems.map((item) => {
              const total = item.quantity * item.unitPriceInr;
              return (
                <tr key={item.id} className="hover:bg-slate-800/35">
                  <td className="py-3 pr-4">
                    <p className="font-medium text-white">{item.itemName}</p>
                    <p className="text-xs text-slate-400">{item.notes}</p>
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-300">{item.scenarioName}</td>
                  <td className="py-3 px-3 text-xs text-slate-300">{item.sector}</td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-200">
                    {item.quantity} {item.unit}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-300">
                    ₹{item.unitPriceInr.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs font-semibold tabular-nums text-cyan-300">
                    {formatInr(total)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-teal-300">
                    {item.expectedBenefitScore}/100
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteBudgetItem(item.id)}
                      aria-label={`Delete budget item ${item.itemName}`}
                      className="rounded p-1.5 text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Scenario Cost-Benefit Comparison Matrix */}
      <section className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 overflow-x-auto">
        <h2 className="font-display text-lg font-semibold text-white mb-1">
          Scenario Comparison & Cost-Benefit Matrix
        </h2>
        <p className="text-xs text-slate-400 mb-4">
          Compares saved hydrological simulation scenarios by water availability gained per ₹ Lakh
          estimated capital expenditure
        </p>
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-xs text-slate-400">
              <th className="py-2.5 pr-4 font-medium">Scenario</th>
              <th className="py-2.5 px-3 font-medium text-right">Water Availability</th>
              <th className="py-2.5 px-3 font-medium text-right">Daily Shortage</th>
              <th className="py-2.5 px-3 font-medium text-right">Estimated CAPEX</th>
              <th className="py-2.5 pl-3 font-medium text-right">Availability / ₹L Index</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 font-mono text-xs tabular-nums">
            {scenarioMatrix.map((row) => (
              <tr key={row.name} className="hover:bg-slate-800/35">
                <td className="py-3 pr-4 font-sans font-medium text-white">{row.name}</td>
                <td className="py-3 px-3 text-right text-cyan-300">{row.availabilityPct}%</td>
                <td className="py-3 px-3 text-right text-rose-300">
                  {row.dailyShortageLpd > 0
                    ? `${(row.dailyShortageLpd / 1000).toFixed(1)} kL/d`
                    : '0.0 kL/d (Resolved)'}
                </td>
                <td className="py-3 px-3 text-right text-slate-200">
                  {formatInr(row.estimatedCapexInr)}
                </td>
                <td className="py-3 pl-3 text-right text-teal-300">{row.efficiencyIndex}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
