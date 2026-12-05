import { useState } from 'react';
import {
  Box,
  Edit3,
  Home,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { InfrastructurePayload } from '../lib/api';
import type {
  AssetCategory,
  ConditionLevel,
  ElectricitySupplyStatus,
  InfrastructureAsset,
  PriorityLevel,
  ProjectStatus,
  VillageSnapshot,
  WaterSupplyStatus,
} from '../lib/types';

interface InfrastructureViewProps {
  snapshot: VillageSnapshot;
  onCreate: (payload: InfrastructurePayload) => Promise<void>;
  onUpdate: (id: number, payload: Partial<InfrastructurePayload>) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onInspectIn3D: (assetId: number) => void;
}

const CATEGORIES: AssetCategory[] = [
  'water',
  'energy',
  'education',
  'healthcare',
  'roads',
  'housing',
  'agriculture',
  'civic',
  'waste',
];
const CONDITIONS: ConditionLevel[] = ['Optimal', 'Good', 'Moderate', 'Critical'];
const PRIORITIES: PriorityLevel[] = ['Low', 'Medium', 'High', 'Urgent'];
const STATUSES: ProjectStatus[] = [
  'Operational',
  'In Progress',
  'Planned',
  'Maintenance Required',
];
const WATER_STATUSES: WaterSupplyStatus[] = ['Available', 'Low Pressure', 'Shortage', 'Disconnected'];
const ELECTRICITY_STATUSES: ElectricitySupplyStatus[] = ['Connected', 'Solar Backup', 'Voltage Drop', 'Outage'];

const EMPTY_FORM: InfrastructurePayload = {
  code: '',
  name: '',
  category: 'water',
  condition: 'Good',
  conditionScore: 80,
  priority: 'Medium',
  status: 'Operational',
  waterStatus: 'Available',
  electricityStatus: 'Connected',
  wardName: 'Ward 1 (North)',
  occupants: 0,
  hasSolarRoof: false,
  capacityLabel: '',
  utilizationPct: 75,
  notes: '',
};

export function InfrastructureView({
  snapshot,
  onCreate,
  onUpdate,
  onDelete,
  onInspectIn3D,
}: InfrastructureViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AssetCategory>('all');
  const [conditionFilter, setConditionFilter] = useState<'all' | ConditionLevel>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<InfrastructurePayload>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = snapshot.infrastructure.filter((item) => {
    if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
    if (conditionFilter !== 'all' && item.condition !== conditionFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openAddModal = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, code: '' });
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openAddHouseModal = () => {
    const nextHouseNum =
      snapshot.infrastructure.filter((a) => a.category === 'housing').length + 1;
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      code: '',
      name: `Expansion Residence #${nextHouseNum}`,
      category: 'housing',
      condition: 'Good',
      conditionScore: 84,
      priority: 'Low',
      status: 'Operational',
      waterStatus: 'Available',
      electricityStatus: 'Connected',
      wardName: 'Ward 1 (North)',
      occupants: 4,
      hasSolarRoof: true,
      capacityLabel: '4 residents · Ward 1 (North)',
      utilizationPct: 80,
      notes: 'Newly registered residential household synced to 3D village & GIS.',
    });
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (asset: InfrastructureAsset) => {
    setEditingId(asset.id);
    setForm({
      code: asset.code,
      name: asset.name,
      category: asset.category,
      condition: asset.condition,
      conditionScore: asset.conditionScore,
      priority: asset.priority,
      status: asset.status,
      waterStatus: asset.waterStatus,
      electricityStatus: asset.electricityStatus,
      wardName: asset.wardName,
      occupants: asset.occupants,
      hasSolarRoof: asset.hasSolarRoof,
      capacityLabel: asset.capacityLabel,
      utilizationPct: asset.utilizationPct,
      notes: asset.notes,
    });
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!form.name.trim()) {
      setErrorMsg('Asset name is required.');
      return;
    }
    setSubmitting(true);
    try {
      if (editingId !== null) {
        await onUpdate(editingId, form);
      } else {
        await onCreate(form);
      }
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save asset.');
    } finally {
      setSubmitting(false);
    }
  };

  const conditionTextClass = (condition: ConditionLevel) => {
    if (condition === 'Critical') return 'text-critical font-semibold';
    if (condition === 'Moderate') return 'text-signal font-semibold';
    if (condition === 'Optimal') return 'text-ok font-semibold';
    return 'text-blueprint font-semibold';
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-olive">
            SQLITE ASSET REGISTRY · SYNCED WITH 3D TWIN &amp; GIS MAP
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-ink">
            Infrastructure Registry
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            Register, audit, and update persistent infrastructure assets. Edits broadcast instantly
            to KPIs, 3D indicators, alerts, and GIS markers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="btn-add-house"
            onClick={openAddHouseModal}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-surface border border-hairline-strong/50 hover:border-signal-fill px-3.5 py-2 text-xs font-mono font-semibold text-ink transition-colors whitespace-nowrap"
          >
            <Home className="h-3.5 w-3.5 text-olive" />
            Add House
          </button>
          <button
            type="button"
            data-testid="btn-add-infra"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest px-4 py-2 text-xs font-mono font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Infrastructure
          </button>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search infrastructure assets"
            placeholder="Search by asset name, ID code, or inspection notes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-[2px] bg-surface border border-hairline pl-9 pr-3 py-2 text-xs font-mono text-ink placeholder-ink-muted focus:border-signal-fill focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | AssetCategory)}
            className="rounded-[2px] bg-surface border border-hairline px-3 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
          >
            <option value="all">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.charAt(0).toUpperCase() + c.slice(1)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by condition"
            value={conditionFilter}
            onChange={(e) => setConditionFilter(e.target.value as 'all' | ConditionLevel)}
            className="rounded-[2px] bg-surface border border-hairline px-3 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
          >
            <option value="all">All Conditions</option>
            {CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Assets Ledger Table */}
      <section className="rounded-[2px] bg-surface border border-hairline overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-ink-secondary">
              No infrastructure assets match the active filter criteria.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('all');
                setConditionFilter('all');
              }}
              className="font-mono text-xs font-semibold text-signal hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-hairline bg-surface-alt font-mono text-[11px] uppercase text-ink-muted">
                <th className="py-3 px-4 font-medium">Asset</th>
                <th className="py-3 px-3 font-medium">Sector</th>
                <th className="py-3 px-3 font-medium">Condition</th>
                <th className="py-3 px-3 font-medium">Water</th>
                <th className="py-3 px-3 font-medium">Power</th>
                <th className="py-3 px-3 font-medium">Status</th>
                <th className="py-3 px-3 font-medium text-right">Score</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {filtered.map((asset) => (
                <tr
                  key={asset.id}
                  data-testid={`infra-row-${asset.code}`}
                  className="hover:bg-surface-alt"
                >
                  <td className="py-3 px-4">
                    <p className="font-semibold text-ink">{asset.name}</p>
                    <p className="font-mono text-[11px] text-ink-muted">
                      <span className="text-blueprint font-medium">{asset.code}</span> · {asset.capacityLabel}
                    </p>
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-ink-secondary capitalize">
                    {asset.category}
                  </td>
                  <td className={`py-3 px-3 font-mono text-xs ${conditionTextClass(asset.condition)}`}>
                    {asset.condition}
                  </td>
                  <td
                    data-testid={`infra-water-${asset.code}`}
                    className={`py-3 px-3 font-mono text-xs font-medium ${
                      asset.waterStatus === 'Disconnected' || asset.waterStatus === 'Shortage'
                        ? 'text-critical'
                        : asset.waterStatus === 'Low Pressure'
                          ? 'text-signal'
                          : 'text-ok'
                    }`}
                  >
                    {asset.waterStatus}
                  </td>
                  <td
                    data-testid={`infra-elec-${asset.code}`}
                    className={`py-3 px-3 font-mono text-xs font-medium ${
                      asset.electricityStatus === 'Outage'
                        ? 'text-critical'
                        : asset.electricityStatus === 'Voltage Drop'
                          ? 'text-signal'
                          : 'text-ok'
                    }`}
                  >
                    {asset.electricityStatus}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-ink-secondary">{asset.status}</td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-ink">
                    {asset.conditionScore}/100
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`inspect-3d-${asset.code}`}
                        onClick={() => onInspectIn3D(asset.id)}
                        aria-label={`Inspect ${asset.name} in 3D`}
                        className="rounded-[2px] border border-hairline p-1.5 text-olive hover:border-signal-fill hover:text-signal"
                        title="Inspect in 3D Village"
                      >
                        <Box className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        data-testid={`edit-asset-${asset.code}`}
                        onClick={() => openEditModal(asset)}
                        aria-label={`Edit ${asset.name}`}
                        className="rounded-[2px] border border-hairline p-1.5 text-ink-secondary hover:border-hairline-strong hover:text-ink"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        data-testid={`delete-asset-${asset.code}`}
                        onClick={() => onDelete(asset.id)}
                        aria-label={`Delete ${asset.name}`}
                        className="rounded-[2px] border border-hairline p-1.5 text-ink-muted hover:border-critical hover:text-critical"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-forest/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="infra-modal-title"
        >
          <div className="w-full max-w-xl rounded-[2px] bg-surface border border-hairline-strong p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-hairline">
              <h2 id="infra-modal-title" className="font-display text-lg font-bold text-ink">
                {editingId !== null ? 'Edit Infrastructure Asset' : 'Register Infrastructure Asset'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="rounded-[2px] p-1 text-ink-muted hover:bg-surface-alt hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="mb-4 rounded-[2px] bg-critical/10 border border-critical px-3 py-2 text-xs font-mono text-critical">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label htmlFor="inf-code" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
                    Persistent ID {editingId === null && '(Auto)'}
                  </label>
                  <input
                    id="inf-code"
                    type="text"
                    placeholder={form.category === 'housing' ? 'HOUSE-017' : 'Auto'}
                    value={form.code ?? ''}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs font-mono text-ink placeholder-ink-muted focus:border-signal-fill focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="inf-name" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
                    Asset Name
                  </label>
                  <input
                    id="inf-name"
                    type="text"
                    required
                    placeholder="e.g., South Solar Water Pump House"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-sm text-ink focus:border-signal-fill focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label htmlFor="inf-cat" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
                    Category
                  </label>
                  <select
                    id="inf-cat"
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as AssetCategory })
                    }
                    className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c.charAt(0).toUpperCase() + c.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="inf-cond" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
                    Condition
                  </label>
                  <select
                    id="inf-cond"
                    value={form.condition}
                    onChange={(e) => {
                      const nextCond = e.target.value as ConditionLevel;
                      const defaultScore =
                        nextCond === 'Optimal'
                          ? 92
                          : nextCond === 'Good'
                            ? 80
                            : nextCond === 'Moderate'
                              ? 64
                              : 40;
                      setForm({ ...form, condition: nextCond, conditionScore: defaultScore });
                    }}
                    className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
                  >
                    {CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="inf-score" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
                    Score (0–100)
                  </label>
                  <input
                    id="inf-score"
                    type="number"
                    min={0}
                    max={100}
                    value={form.conditionScore}
                    onChange={(e) => setForm({ ...form, conditionScore: Number(e.target.value) })}
                    className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label htmlFor="inf-prio" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
                    Priority
                  </label>
                  <select
                    id="inf-prio"
                    value={form.priority}
                    onChange={(e) =>
                      setForm({ ...form, priority: e.target.value as PriorityLevel })
                    }
                    className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="inf-stat" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
                    Status
                  </label>
                  <select
                    id="inf-stat"
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as ProjectStatus })
                    }
                    className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="inf-util" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
                    Utilization (%)
                  </label>
                  <input
                    id="inf-util"
                    type="number"
                    min={0}
                    max={120}
                    value={form.utilizationPct}
                    onChange={(e) => setForm({ ...form, utilizationPct: Number(e.target.value) })}
                    className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="inf-water-status" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
                    Water Supply Status
                  </label>
                  <select
                    id="inf-water-status"
                    data-testid="inf-water-status"
                    value={form.waterStatus ?? 'Available'}
                    onChange={(e) =>
                      setForm({ ...form, waterStatus: e.target.value as WaterSupplyStatus })
                    }
                    className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
                  >
                    {WATER_STATUSES.map((ws) => (
                      <option key={ws} value={ws}>
                        {ws}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="inf-elec-status" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
                    Electricity Supply Status
                  </label>
                  <select
                    id="inf-elec-status"
                    data-testid="inf-elec-status"
                    value={form.electricityStatus ?? 'Connected'}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        electricityStatus: e.target.value as ElectricitySupplyStatus,
                      })
                    }
                    className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
                  >
                    {ELECTRICITY_STATUSES.map((es) => (
                      <option key={es} value={es}>
                        {es}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {form.category === 'housing' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label htmlFor="inf-ward" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
                      Ward Name
                    </label>
                    <input
                      id="inf-ward"
                      type="text"
                      value={form.wardName ?? 'Ward 1 (North)'}
                      onChange={(e) => setForm({ ...form, wardName: e.target.value })}
                      className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs text-ink focus:border-signal-fill focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="inf-occupants" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
                      Residents
                    </label>
                    <input
                      id="inf-occupants"
                      type="number"
                      min={1}
                      max={25}
                      value={form.occupants ?? 4}
                      onChange={(e) => setForm({ ...form, occupants: Number(e.target.value) })}
                      className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs font-mono text-ink focus:border-signal-fill focus:outline-none"
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(form.hasSolarRoof)}
                        onChange={(e) => setForm({ ...form, hasSolarRoof: e.target.checked })}
                        className="rounded-[2px] border-hairline bg-surface-alt accent-signal-fill"
                      />
                      Rooftop Solar PV
                    </label>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="inf-cap" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
                  Capacity Specification
                </label>
                <input
                  id="inf-cap"
                  type="text"
                  placeholder="e.g., 80,000 L Storage / 45 kW Solar"
                  value={form.capacityLabel}
                  onChange={(e) => setForm({ ...form, capacityLabel: e.target.value })}
                  className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-sm text-ink focus:border-signal-fill focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="inf-notes" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
                  Field Inspection Notes
                </label>
                <textarea
                  id="inf-notes"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-sm text-ink focus:border-signal-fill focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-[2px] border border-hairline px-4 py-2 text-xs font-mono text-ink-secondary hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="btn-save-asset"
                  disabled={submitting}
                  className="rounded-[2px] bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest px-4 py-2 text-xs font-mono font-semibold hover:opacity-90 disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : editingId !== null ? 'Save Changes' : 'Create Asset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
