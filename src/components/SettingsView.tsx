import { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  Monitor,
  Moon,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Sun,
} from 'lucide-react';
import { useTheme, type ThemePreference } from '../lib/theme';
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
  const { preference, theme, setTheme } = useTheme();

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
    <div className="space-y-6">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
            System Parameters · SQLite Source of Truth
          </p>
          <h1 className="font-serif text-3xl sm:text-[34px] font-normal tracking-tight text-ink">
            Settings
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
            Configure interface appearance, village profile parameters, utility capacities, JSON
            snapshot exports, and demonstration dataset resets.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportJson}
          className="inline-flex items-center gap-2 rounded-[2px] bg-surface border border-hairline hover:bg-stone hover:border-hairline-strong px-4 py-2 text-xs font-medium text-ink transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 text-blueprint" />
          Export JSON Snapshot
        </button>
      </section>

      {feedback && (
        <div className="rounded-[2px] bg-arch-green/10 border border-arch-green/35 px-4 py-3 text-xs text-arch-green flex items-center gap-2 font-medium">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-[2px] bg-critical/8 border border-critical/40 px-4 py-3 text-xs text-critical font-medium">
          {errorMsg}
        </div>
      )}

      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <form
          onSubmit={handleSave}
          className="xl:col-span-7 rounded-[2px] bg-surface border border-hairline p-6 space-y-5"
        >
          <div className="border-b border-hairline pb-3.5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
              Baseline Record
            </p>
            <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
              <Sliders className="h-4 w-4 text-burgundy" />
              Village Profile &amp; Capacity Defaults
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-3">
              <label
                htmlFor="set-name"
                className="block text-xs font-medium text-ink-secondary mb-1.5"
              >
                Village Name
              </label>
              <input
                id="set-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="set-dist"
                className="block text-xs font-medium text-ink-secondary mb-1.5"
              >
                District
              </label>
              <input
                id="set-dist"
                type="text"
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="set-state"
                className="block text-xs font-medium text-ink-secondary mb-1.5"
              >
                State
              </label>
              <input
                id="set-state"
                type="text"
                required
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="set-tank"
                className="block text-xs font-medium text-ink-secondary mb-1.5"
              >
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
                className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-xs font-mono tabular-nums text-ink focus:border-ink focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="set-budget"
                className="block text-xs font-medium text-ink-secondary mb-1.5"
              >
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
                className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-xs font-mono tabular-nums text-ink focus:border-ink focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="set-grid"
                className="block text-xs font-medium text-ink-secondary mb-1.5"
              >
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
                className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-xs font-mono tabular-nums text-ink focus:border-ink focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="set-solar"
                className="block text-xs font-medium text-ink-secondary mb-1.5"
              >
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
                className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-xs font-mono tabular-nums text-ink focus:border-ink focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-[2px] bg-burgundy hover:bg-burgundy-hover text-surface px-5 py-2.5 text-xs font-medium disabled:opacity-60 transition-colors"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Village Configuration'}
          </button>
        </form>

        <div className="xl:col-span-5 space-y-6">
          <div className="rounded-[2px] bg-surface border border-hairline p-6 space-y-4">
            <div className="border-b border-hairline pb-3.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
                Visual Environment
              </p>
              <h2 className="font-display text-lg font-semibold text-ink">
                Appearance
              </h2>
            </div>
            <p className="text-xs text-ink-secondary leading-relaxed">
              Switch between architectural daylight and dark control-room modes. Active resolved
              mode: <span className="font-mono font-semibold text-ink uppercase">{theme}</span>.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'system', label: 'System', icon: Monitor },
                ] as { id: ThemePreference; label: string; icon: typeof Sun }[]
              ).map((opt) => {
                const Icon = opt.icon;
                const active = preference === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`settings-theme-${opt.id}`}
                    onClick={() => setTheme(opt.id)}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-[2px] border py-3 px-2 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-accent text-accent-ink border-accent'
                        : 'bg-stone/40 text-ink-secondary border-hairline hover:bg-stone hover:text-ink'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-[2px] bg-surface border border-hairline p-6 space-y-4">
            <div className="border-b border-hairline pb-3.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
                Runtime Architecture
              </p>
              <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-arch-green" />
                Platform Configuration
              </h2>
            </div>
            <dl className="divide-y divide-hairline text-xs">
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-ink-secondary">Database Engine</dt>
                <dd className="font-mono font-medium text-ink">{runtime.databaseEngine}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-ink-secondary">AI Advisory Backend</dt>
                <dd className="font-mono font-medium text-arch-green">
                  {runtime.geminiConfigured
                    ? 'Server AI + Rule Fallback'
                    : 'Deterministic Rule Engine'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-ink-secondary">Credential Handling</dt>
                <dd className="font-mono font-medium text-blueprint">Server-Side (.env)</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-ink-secondary">Synced Records</dt>
                <dd className="font-mono font-medium text-ink tabular-nums">
                  {snapshot.infrastructure.length} assets · {snapshot.transformers.length} tx ·{' '}
                  {snapshot.alerts.length} alerts
                </dd>
              </div>
            </dl>
            <p className="text-xs text-ink-muted leading-relaxed">
              API credentials are managed exclusively through server environment variables and are
              never stored in browser storage.
            </p>
          </div>

          <div className="rounded-[2px] bg-surface border border-hairline p-6 space-y-3.5">
            <div className="border-b border-hairline pb-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
                Seeded State
              </p>
              <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
                <Database className="h-4 w-4 text-burgundy" />
                Demonstration Dataset
              </h2>
            </div>
            <p className="text-xs text-ink-secondary leading-relaxed">
              Restore Sundarpur Model Village to its default seeded state before presentations
              (resets assets, tank level, outage state, waste records, and alerts).
            </p>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-2 rounded-[2px] bg-stone/60 border border-burgundy/45 px-4 py-2 text-xs font-medium text-burgundy hover:bg-burgundy/10 transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demonstration Database
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={resetting}
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-[2px] bg-critical hover:opacity-90 px-4 py-2 text-xs font-medium text-surface disabled:opacity-60 transition-opacity"
                >
                  {resetting ? 'Restoring...' : 'Confirm Full Reset'}
                </button>
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => setConfirmReset(false)}
                  className="rounded-[2px] border border-hairline bg-surface hover:bg-stone px-3.5 py-2 text-xs text-ink-secondary hover:text-ink transition-colors"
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
