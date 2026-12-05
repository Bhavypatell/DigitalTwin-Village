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
    if (condition === 'Moderate') return 'text-warning font-semibold';
    if (condition === 'Optimal') return 'text-arch-green font-semibold';
    return 'text-blueprint font-semibold';
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
            Authoritative Asset Register · {snapshot.infrastructure.length} SQLite Records
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
            Infrastructure
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
            Manage village buildings, utilities, and public facilities. Changes synchronize live
            across Overview, 3D Village, Geographic Map, and Alerts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="btn-add-house"
            onClick={openAddHouseModal}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-surface border border-hairline hover:bg-stone px-3.5 py-2 text-xs font-medium text-ink transition-colors whitespace-nowrap"
          >
            <Home className="h-3.5 w-3.5 text-arch-green" />
            Add House
          </button>
          <button
            type="button"
            data-testid="btn-add-infra"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-burgundy hover:bg-burgundy-hover text-surface px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap"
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
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search infrastructure assets"
            placeholder="Search by facility name, asset ID, or notes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-[2px] bg-surface border border-hairline pl-9 pr-3 py-2 text-sm text-ink placeholder-ink-muted focus:border-ink focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | AssetCategory)}
            className="rounded-[2px] bg-surface border border-hairline px-3 py-2 text-xs font-medium text-ink focus:border-ink focus:outline-none"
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
            className="rounded-[2px] bg-surface border border-hairline px-3 py-2 text-xs font-medium text-ink focus:border-ink focus:outline-none"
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

      {/* Assets Registry Table */}
      <section className="rounded-[2px] bg-surface border border-hairline overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-ink-secondary">
              No infrastructure records match your current filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('all');
                setConditionFilter('all');
              }}
              className="text-xs font-medium text-burgundy hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-hairline bg-stone/60 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                <th className="py-3 px-4 font-medium">Facility</th>
                <th className="py-3 px-3 font-medium">Category</th>
                <th className="py-3 px-3 font-medium">Condition</th>
                <th className="py-3 px-3 font-medium">Water</th>
                <th className="py-3 px-3 font-medium">Electricity</th>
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
                  className="hover:bg-stone/35 transition-colors"
                >
                  <td className="py-3 px-4">
                    <p className="font-medium text-ink">{asset.name}</p>
                    <p className="text-xs text-ink-muted">
                      <span className="font-mono text-[11px] text-burgundy font-medium">
                        {asset.code}
                      </span>{' '}
                      · {asset.capacityLabel}
                    </p>
                  </td>
                  <td className="py-3 px-3 text-xs text-ink-secondary capitalize">
                    {asset.category}
                  </td>
                  <td className={`py-3 px-3 text-xs ${conditionTextClass(asset.condition)}`}>
                    {asset.condition}
                  </td>
                  <td
                    data-testid={`infra-water-${asset.code}`}
                    className={`py-3 px-3 text-xs font-medium ${
                      asset.waterStatus === 'Disconnected' || asset.waterStatus === 'Shortage'
                        ? 'text-critical'
                        : asset.waterStatus === 'Low Pressure'
                          ? 'text-warning'
                          : 'text-blueprint'
                    }`}
                  >
                    {asset.waterStatus}
                  </td>
                  <td
                    data-testid={`infra-elec-${asset.code}`}
                    className={`py-3 px-3 text-xs font-medium ${
                      asset.electricityStatus === 'Outage'
                        ? 'text-critical'
                        : asset.electricityStatus === 'Voltage Drop'
                          ? 'text-warning'
                          : 'text-arch-green'
                    }`}
                  >
                    {asset.electricityStatus}
                  </td>
                  <td className="py-3 px-3 text-xs text-ink-secondary">{asset.status}</td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums font-medium text-ink">
                    {asset.conditionScore}/100
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`inspect-3d-${asset.code}`}
                        onClick={() => onInspectIn3D(asset.id)}
                        aria-label={`Inspect ${asset.name} in 3D`}
                        className="rounded-[2px] border border-hairline bg-surface p-1.5 text-ink-muted hover:border-burgundy hover:text-burgundy"
                        title="Open in 3D Village"
                      >
                        <Box className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        data-testid={`edit-asset-${asset.code}`}
                        onClick={() => openEditModal(asset)}
                        aria-label={`Edit ${asset.name}`}
                        className="rounded-[2px] border border-hairline bg-surface p-1.5 text-ink-secondary hover:border-ink hover:text-ink"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        data-testid={`delete-asset-${asset.code}`}
                        onClick={() => onDelete(asset.id)}
                        aria-label={`Delete ${asset.name}`}
                        className="rounded-[2px] border border-hairline bg-surface p-1.5 text-ink-muted hover:border-critical hover:text-critical"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="infra-modal-title"
        >
          <div className="w-full max-w-xl rounded-[2px] bg-surface border border-hairline-strong p-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-hairline">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                  SQLite Registry Entry
                </p>
                <h2 id="infra-modal-title" className="font-display text-lg font-semibold text-ink">
                  {editingId !== null ? 'Edit Infrastructure Record' : 'Add Infrastructure Record'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="rounded-[2px] p-1 text-ink-muted hover:bg-stone hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="mb-4 rounded-[2px] bg-critical/8 border border-critical/40 px-3 py-2 text-xs font-medium text-critical">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label htmlFor="inf-code" className="block text-xs font-medium text-ink-secondary mb-1">
                    Asset ID {editingId === null && '(Auto)'}
                  </label>
                  <input
                    id="inf-code"
                    type="text"
                    placeholder={form.category === 'housing' ? 'HOUSE-017' : 'Auto'}
                    value={form.code ?? ''}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-xs font-mono text-ink placeholder-ink-muted focus:border-ink focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="inf-name" className="block text-xs font-medium text-ink-secondary mb-1">
                    Facility Name
                  </label>
                  <input
                    id="inf-name"
                    type="text"
                    required
                    placeholder="e.g., South Solar Water Pump House"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label htmlFor="inf-cat" className="block text-xs font-medium text-ink-secondary mb-1">
                    Category
                  </label>
                  <select
                    id="inf-cat"
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as AssetCategory })
                    }
                    className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-xs text-ink focus:border-ink focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c.charAt(0).toUpperCase() + c.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="inf-cond" className="block text-xs font-medium text-ink-secondary mb-1">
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
                    className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-xs text-ink focus:border-ink focus:outline-none"
                  >
                    {CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="inf-score" className="block text-xs font-medium text-ink-secondary mb-1">
                    Score (0–100)
                  </label>
                  <input
                    id="inf-score"
                    type="number"
                    min={0}
                    max={100}
                    value={form.conditionScore}
                    onChange={(e) => setForm({ ...form, conditionScore: Number(e.target.value) })}
                    className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-xs font-mono tabular-nums text-ink focus:border-ink focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label htmlFor="inf-prio" className="block text-xs font-medium text-ink-secondary mb-1">
                    Priority
                  </label>
                  <select
                    id="inf-prio"
                    value={form.priority}
                    onChange={(e) =>
                      setForm({ ...form, priority: e.target.value as PriorityLevel })
                    }
                    className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-xs text-ink focus:border-ink focus:outline-none"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="inf-stat" className="block text-xs font-medium text-ink-secondary mb-1">
                    Status
                  </label>
                  <select
                    id="inf-stat"
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as ProjectStatus })
                    }
                    className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-xs text-ink focus:border-ink focus:outline-none"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="inf-util" className="block text-xs font-medium text-ink-secondary mb-1">
                    Utilization (%)
                  </label>
                  <input
                    id="inf-util"
                    type="number"
                    min={0}
                    max={120}
                    value={form.utilizationPct}
                    onChange={(e) => setForm({ ...form, utilizationPct: Number(e.target.value) })}
                    className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-xs font-mono tabular-nums text-ink focus:border-ink focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="inf-water-status" className="block text-xs font-medium text-ink-secondary mb-1">
                    Water Supply Status
                  </label>
                  <select
                    id="inf-water-status"
                    data-testid="inf-water-status"
                    value={form.waterStatus ?? 'Available'}
                    onChange={(e) =>
                      setForm({ ...form, waterStatus: e.target.value as WaterSupplyStatus })
                    }
                    className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-xs text-ink focus:border-ink focus:outline-none"
                  >
                    {WATER_STATUSES.map((ws) => (
                      <option key={ws} value={ws}>
                        {ws}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="inf-elec-status" className="block text-xs font-medium text-ink-secondary mb-1">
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
                    className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-xs text-ink focus:border-ink focus:outline-none"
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
                    <label htmlFor="inf-ward" className="block text-xs font-medium text-ink-secondary mb-1">
                      Ward Name
                    </label>
                    <input
                      id="inf-ward"
                      type="text"
                      value={form.wardName ?? 'Ward 1 (North)'}
                      onChange={(e) => setForm({ ...form, wardName: e.target.value })}
                      className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-xs text-ink focus:border-ink focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="inf-occupants" className="block text-xs font-medium text-ink-secondary mb-1">
                      Residents
                    </label>
                    <input
                      id="inf-occupants"
                      type="number"
                      min={1}
                      max={25}
                      value={form.occupants ?? 4}
                      onChange={(e) => setForm({ ...form, occupants: Number(e.target.value) })}
                      className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-xs font-mono tabular-nums text-ink focus:border-ink focus:outline-none"
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(form.hasSolarRoof)}
                        onChange={(e) => setForm({ ...form, hasSolarRoof: e.target.checked })}
                        className="rounded-[2px] border-hairline bg-stone accent-burgundy"
                      />
                      Rooftop Solar PV
                    </label>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="inf-cap" className="block text-xs font-medium text-ink-secondary mb-1">
                  Capacity Specification
                </label>
                <input
                  id="inf-cap"
                  type="text"
                  placeholder="e.g., 80,000 L Storage / 45 kW Solar"
                  value={form.capacityLabel}
                  onChange={(e) => setForm({ ...form, capacityLabel: e.target.value })}
                  className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="inf-notes" className="block text-xs font-medium text-ink-secondary mb-1">
                  Inspection Notes
                </label>
                <textarea
                  id="inf-notes"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-[2px] border border-hairline px-4 py-2 text-xs font-medium text-ink-secondary hover:bg-stone hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="btn-save-asset"
                  disabled={submitting}
                  className="rounded-[2px] bg-burgundy hover:bg-burgundy-hover text-surface px-4 py-2 text-xs font-medium disabled:opacity-60 transition-colors"
                >
                  {submitting ? 'Saving...' : editingId !== null ? 'Save Changes' : 'Create Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
