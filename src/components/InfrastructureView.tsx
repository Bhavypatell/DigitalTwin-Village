import { useState } from 'react';
import {
  Box,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { InfrastructurePayload } from '../lib/api';
import type {
  AssetCategory,
  ConditionLevel,
  InfrastructureAsset,
  PriorityLevel,
  ProjectStatus,
  VillageSnapshot,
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

const EMPTY_FORM: InfrastructurePayload = {
  code: '',
  name: '',
  category: 'water',
  condition: 'Good',
  conditionScore: 80,
  priority: 'Medium',
  status: 'Operational',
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
    setForm({
      ...EMPTY_FORM,
      code: `AST-${String(snapshot.infrastructure.length + 1).padStart(2, '0')}`,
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
    if (condition === 'Critical') return 'text-rose-400 font-medium';
    if (condition === 'Moderate') return 'text-amber-300 font-medium';
    if (condition === 'Optimal') return 'text-teal-300 font-medium';
    return 'text-cyan-300 font-medium';
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-slate-800/80 pb-6">
        <div>
          <p className="text-xs font-medium text-cyan-300/90">
            SQLite Asset Registry · Synced with 3D Digital Twin & GIS Map
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-white">
            Infrastructure Management
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Add, edit, prioritize, and audit village assets. Changes immediately update KPIs, 3D
            building indicators, and GIS markers.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Add Infrastructure
        </button>
      </section>

      {/* Filter Toolbar */}
      <section className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search infrastructure assets"
            placeholder="Search by asset name, code, or inspection notes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg bg-[#0E1A2E] border border-slate-800 pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | AssetCategory)}
            className="rounded-lg bg-[#0E1A2E] border border-slate-800 px-3 py-2 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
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
            className="rounded-lg bg-[#0E1A2E] border border-slate-800 px-3 py-2 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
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

      {/* Assets Table */}
      <section className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-slate-300">
              No infrastructure assets match the active filter criteria.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('all');
                setConditionFilter('all');
              }}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-3 px-4 font-medium">Asset</th>
                <th className="py-3 px-3 font-medium">Category</th>
                <th className="py-3 px-3 font-medium">Condition</th>
                <th className="py-3 px-3 font-medium text-right">Score</th>
                <th className="py-3 px-3 font-medium">Priority</th>
                <th className="py-3 px-3 font-medium">Status</th>
                <th className="py-3 px-3 font-medium text-right">Utilization</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((asset) => (
                <tr key={asset.id} className="hover:bg-slate-800/35">
                  <td className="py-3.5 px-4">
                    <p className="font-medium text-white">{asset.name}</p>
                    <p className="text-xs text-slate-400">
                      <span className="font-mono">{asset.code}</span> · {asset.capacityLabel}
                    </p>
                  </td>
                  <td className="py-3.5 px-3 text-xs text-slate-300 capitalize">
                    {asset.category}
                  </td>
                  <td className={`py-3.5 px-3 text-xs ${conditionTextClass(asset.condition)}`}>
                    {asset.condition}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-slate-200">
                    {asset.conditionScore}/100
                  </td>
                  <td className="py-3.5 px-3 text-xs text-slate-300">{asset.priority}</td>
                  <td className="py-3.5 px-3 text-xs text-slate-300">{asset.status}</td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-slate-200">
                    {asset.utilizationPct}%
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onInspectIn3D(asset.id)}
                        aria-label={`Inspect ${asset.name} in 3D`}
                        className="rounded p-1.5 text-cyan-300 hover:bg-slate-800"
                        title="Inspect in 3D Village"
                      >
                        <Box className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(asset)}
                        aria-label={`Edit ${asset.name}`}
                        className="rounded p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(asset.id)}
                        aria-label={`Delete ${asset.name}`}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="infra-modal-title"
        >
          <div className="w-full max-w-xl rounded-xl bg-[#0E1A2E] border border-slate-700/80 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 id="infra-modal-title" className="font-display text-lg font-semibold text-white">
                {editingId !== null ? 'Edit Infrastructure Asset' : 'Add Infrastructure Asset'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="rounded p-1 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="mb-4 rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="inf-code" className="block text-xs font-medium text-slate-300 mb-1">
                    Asset Code
                  </label>
                  <input
                    id="inf-code"
                    type="text"
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm font-mono text-white focus:border-cyan-400 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="inf-name" className="block text-xs font-medium text-slate-300 mb-1">
                    Asset Name
                  </label>
                  <input
                    id="inf-name"
                    type="text"
                    required
                    placeholder="e.g., South Solar Water Pump House"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="inf-cat" className="block text-xs font-medium text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    id="inf-cat"
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as AssetCategory })
                    }
                    className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c.charAt(0).toUpperCase() + c.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="inf-cond" className="block text-xs font-medium text-slate-300 mb-1">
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
                    className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                  >
                    {CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="inf-score" className="block text-xs font-medium text-slate-300 mb-1">
                    Condition Score (0–100)
                  </label>
                  <input
                    id="inf-score"
                    type="number"
                    min={0}
                    max={100}
                    value={form.conditionScore}
                    onChange={(e) => setForm({ ...form, conditionScore: Number(e.target.value) })}
                    className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm font-mono text-white focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="inf-prio" className="block text-xs font-medium text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    id="inf-prio"
                    value={form.priority}
                    onChange={(e) =>
                      setForm({ ...form, priority: e.target.value as PriorityLevel })
                    }
                    className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="inf-stat" className="block text-xs font-medium text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    id="inf-stat"
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as ProjectStatus })
                    }
                    className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="inf-util" className="block text-xs font-medium text-slate-300 mb-1">
                    Utilization (%)
                  </label>
                  <input
                    id="inf-util"
                    type="number"
                    min={0}
                    max={120}
                    value={form.utilizationPct}
                    onChange={(e) => setForm({ ...form, utilizationPct: Number(e.target.value) })}
                    className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm font-mono text-white focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="inf-cap" className="block text-xs font-medium text-slate-300 mb-1">
                  Capacity Specification
                </label>
                <input
                  id="inf-cap"
                  type="text"
                  placeholder="e.g., 80,000 L Storage / 45 kW Solar"
                  value={form.capacityLabel}
                  onChange={(e) => setForm({ ...form, capacityLabel: e.target.value })}
                  className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="inf-notes" className="block text-xs font-medium text-slate-300 mb-1">
                  Field Inspection Notes
                </label>
                <textarea
                  id="inf-notes"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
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
