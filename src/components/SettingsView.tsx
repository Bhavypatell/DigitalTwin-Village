import { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import type { VillageProfile, VillageSnapshot } from '../lib/types';

interface SettingsViewProps {
  snapshot: VillageSnapshot;
  onUpdateVillageSettings: (
    payload: Partial<
      Pick<
        VillageProfile,
        | 'name'
        | 'district'
        | 'state'
        | 'waterStorageCapacityLiters'
        | 'allocatedBudgetInr'
        | 'gridSupplyKwh'
        | 'solarGenerationKwh'
        | 'dailyWasteKg'
      >
    >,
  ) => Promise<void>;
  onResetDemoData: () => Promise<void>;
}

export function SettingsView({
  snapshot,
  onUpdateVillageSettings,
  onResetDemoData,
}: SettingsViewProps) {
  const { village, runtime } = snapshot;

  const [name, setName] = useState(village.name);
  const [district, setDistrict] = useState(village.district);
  const [stateName, setStateName] = useState(village.state);
  const [tankCapacity, setTankCapacity] = useState(village.waterStorageCapacityLiters);
  const [budgetInr, setBudgetInr] = useState(village.allocatedBudgetInr);
  const [gridSupply, setGridSupply] = useState(village.gridSupplyKwh);
  const [solarGen, setSolarGen] = useState(village.solarGenerationKwh);

  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await onUpdateVillageSettings({
        name: name.trim() || village.name,
        district: district.trim() || village.district,
        state: stateName.trim() || village.state,
        waterStorageCapacityLiters: Math.max(50000, Number(tankCapacity) || 240000),
        allocatedBudgetInr: Math.max(1000000, Number(budgetInr) || 11000000),
        gridSupplyKwh: Math.max(200, Number(gridSupply) || 1840),
        solarGenerationKwh: Math.max(0, Number(solarGen) || 1120),
      });
      setFeedback('Village profile, fiscal allocation, and utility capacities saved to SQLite.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `digitaltwin_village_snapshot_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback('Exported full SQLite digital twin snapshot as JSON.');
  };

  const handleReset = async () => {
    setResetting(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await onResetDemoData();
      setConfirmReset(false);
      setFeedback('Demonstration SQLite database restored to default Sundarpur Model Village state.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reset demonstration dataset.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-slate-800/80 pb-6">
        <div>
          <p className="text-xs font-medium text-teal-300/90">
            Platform Configuration · SQLite Persistence & Runtime Diagnostics
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-white">
            Settings & System Configuration
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Manage village master-plan identity, fiscal budget ceilings, tank & power baseline
            capacities, JSON snapshot backups, and demonstration dataset resets.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportJson}
          className="inline-flex items-center gap-2 rounded-lg bg-[#111F35] border border-slate-700/80 px-4 py-2.5 text-xs font-medium text-slate-200 hover:border-teal-400/50 transition-colors whitespace-nowrap"
        >
          <Download className="h-4 w-4 text-teal-300" />
          Export JSON Snapshot
        </button>
      </section>

      {feedback && (
        <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <form
          onSubmit={handleSave}
          className="xl:col-span-7 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
              <Sliders className="h-4 w-4 text-teal-400" />
              Village Baseline & Capacity Controls
            </h2>
            <span className="font-mono text-xs text-slate-400">SQLite Table: villages</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-3">
              <label htmlFor="set-name" className="block text-xs font-medium text-slate-300 mb-1">
                Village Name
              </label>
              <input
                id="set-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm text-white focus:border-teal-400 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="set-dist" className="block text-xs font-medium text-slate-300 mb-1">
                District
              </label>
              <input
                id="set-dist"
                type="text"
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm text-white focus:border-teal-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="set-state" className="block text-xs font-medium text-slate-300 mb-1">
                State
              </label>
              <input
                id="set-state"
                type="text"
                required
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm text-white focus:border-teal-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-tank" className="block text-xs font-medium text-slate-300 mb-1">
                Water Tank Capacity (Liters)
              </label>
              <input
                id="set-tank"
                type="number"
                min={50000}
                max={2000000}
                step={10000}
                value={tankCapacity}
                onChange={(e) => setTankCapacity(Number(e.target.value))}
                className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm font-mono text-white focus:border-teal-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="set-budget" className="block text-xs font-medium text-slate-300 mb-1">
                Allocated Development Budget (INR)
              </label>
              <input
                id="set-budget"
                type="number"
                min={1000000}
                max={250000000}
                step={250000}
                value={budgetInr}
                onChange={(e) => setBudgetInr(Number(e.target.value))}
                className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm font-mono text-white focus:border-teal-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="set-grid" className="block text-xs font-medium text-slate-300 mb-1">
                11kV Grid Supply Capacity (kWh/day)
              </label>
              <input
                id="set-grid"
                type="number"
                min={200}
                max={15000}
                step={50}
                value={gridSupply}
                onChange={(e) => setGridSupply(Number(e.target.value))}
                className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm font-mono text-white focus:border-teal-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="set-solar" className="block text-xs font-medium text-slate-300 mb-1">
                Solar Microgrid Generation (kWh/day)
              </label>
              <input
                id="set-solar"
                type="number"
                min={0}
                max={10000}
                step={20}
                value={solarGen}
                onChange={(e) => setSolarGen(Number(e.target.value))}
                className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm font-mono text-white focus:border-teal-400 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-60 transition-colors"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving to SQLite...' : 'Save Village Configuration'}
          </button>
        </form>

        <div className="xl:col-span-5 space-y-6">
          {/* Read-Only Runtime Diagnostics (No API Key Inputs) */}
          <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Runtime & Security Diagnostics
            </h2>
            <dl className="divide-y divide-slate-800/70 text-xs">
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-slate-400">Database Engine</dt>
                <dd className="font-mono text-white">{runtime.databaseEngine}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-slate-400">AI Advisory Backend</dt>
                <dd className="font-mono text-teal-300">
                  {runtime.geminiConfigured
                    ? 'Server Gemini + Rule Fallback'
                    : 'Deterministic Rule Engine'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-slate-400">API Key Isolation</dt>
                <dd className="font-mono text-emerald-300">Server-Side Only (.env)</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-slate-400">Synced DB Records</dt>
                <dd className="font-mono text-slate-200 tabular-nums">
                  {snapshot.infrastructure.length} assets · {snapshot.transformers.length} tx ·{' '}
                  {snapshot.alerts.length} alerts
                </dd>
              </div>
            </dl>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Gemini API credentials are managed strictly through server environment variables
              (`GEMINI_API_KEY`) and are never exposed to or stored in browser storage.
            </p>
          </div>

          {/* Reset Demo Dataset Card */}
          <div className="rounded-xl bg-[#0E1A2E] border border-amber-500/25 p-6 space-y-3">
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <Database className="h-4 w-4 text-amber-400" />
              Demonstration Dataset Controls
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Restore Sundarpur Model Village to its original seeded state before live competition
              presentations (resets assets, tank level, outage toggle, waste records, and alerts).
            </p>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#08101E] border border-amber-500/40 px-4 py-2 text-xs font-medium text-amber-300 hover:bg-amber-500/15 transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demonstration Database
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={resetting}
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-60"
                >
                  {resetting ? 'Restoring...' : 'Confirm Full Demo Reset'}
                </button>
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
