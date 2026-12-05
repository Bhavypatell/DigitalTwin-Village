import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Box, Layers, MapPin, Search, X } from 'lucide-react';
import { useTheme, type ChartPalette } from '../lib/theme';
import type { AssetCategory, InfrastructureAsset, VillageSnapshot } from '../lib/types';

interface GeoMapViewProps {
  snapshot: VillageSnapshot;
  onInspectIn3D: (assetId: number) => void;
}

function getCategoryColor(category: string, p: ChartPalette): string {
  switch (category) {
    case 'water':
      return p.blueprint;
    case 'education':
      return p.accent;
    case 'healthcare':
      return p.critical;
    case 'energy':
      return p.warning;
    case 'roads':
      return p.inkMuted;
    case 'housing':
      return p.earth;
    case 'agriculture':
      return p.ok;
    case 'civic':
      return p.ink;
    case 'waste':
      return p.accentSecondary;
    default:
      return p.accent;
  }
}

function getConditionColor(condition: string, p: ChartPalette): string {
  switch (condition) {
    case 'Optimal':
      return p.ok;
    case 'Good':
      return p.blueprint;
    case 'Moderate':
      return p.warning;
    case 'Critical':
      return p.critical;
    default:
      return p.accent;
  }
}

function buildSafePopupElement(
  asset: InfrastructureAsset,
  palette: ChartPalette,
  onInspect: (id: number) => void,
): HTMLDivElement {
  const wrapper = document.createElement('div');
  wrapper.style.minWidth = '226px';
  wrapper.style.fontFamily = 'Inter, sans-serif';

  const kicker = document.createElement('div');
  kicker.textContent = `${asset.code} / ${asset.category.toUpperCase()}`;
  kicker.style.fontFamily = 'IBM Plex Mono, monospace';
  kicker.style.fontSize = '10.5px';
  kicker.style.color = palette.accent;
  kicker.style.fontWeight = '600';

  const title = document.createElement('div');
  title.textContent = asset.name;
  title.style.fontFamily = 'Manrope, sans-serif';
  title.style.fontSize = '14px';
  title.style.fontWeight = '600';
  title.style.color = palette.ink;
  title.style.marginTop = '3px';

  const meta = document.createElement('div');
  meta.textContent = `Condition: ${asset.condition} (${asset.conditionScore}/100) · ${asset.priority}`;
  meta.style.fontSize = '12px';
  meta.style.color = getConditionColor(asset.condition, palette);
  meta.style.fontWeight = '500';
  meta.style.marginTop = '6px';

  const cap = document.createElement('div');
  cap.textContent = `${asset.capacityLabel} · ${asset.status}`;
  cap.style.fontSize = '12px';
  cap.style.color = palette.inkSecondary;
  cap.style.marginTop = '3px';

  const util = document.createElement('div');
  util.textContent = `Water: ${asset.waterStatus} · Power: ${asset.electricityStatus}`;
  util.style.fontSize = '12px';
  util.style.fontWeight = '500';
  util.style.color =
    asset.waterStatus === 'Shortage' ||
    asset.waterStatus === 'Disconnected' ||
    asset.electricityStatus === 'Outage'
      ? palette.critical
      : asset.waterStatus === 'Low Pressure' || asset.electricityStatus === 'Voltage Drop'
        ? palette.warning
        : palette.ok;
  util.style.marginTop = '4px';

  const coords = document.createElement('div');
  coords.textContent = `${asset.latitude.toFixed(4)}°N, ${asset.longitude.toFixed(4)}°E`;
  coords.style.fontFamily = 'IBM Plex Mono, monospace';
  coords.style.fontSize = '10.5px';
  coords.style.color = palette.inkMuted;
  coords.style.marginTop = '6px';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Open in 3D Village →';
  btn.style.marginTop = '9px';
  btn.style.padding = '6px 11px';
  btn.style.borderRadius = '2px';
  btn.style.border = 'none';
  btn.style.background = palette.accent;
  btn.style.color = palette.accentInk;
  btn.style.fontFamily = 'Inter, sans-serif';
  btn.style.fontWeight = '500';
  btn.style.fontSize = '12px';
  btn.style.cursor = 'pointer';
  btn.addEventListener('click', () => onInspect(asset.id));

  wrapper.append(kicker, title, meta, cap, util, coords, btn);
  return wrapper;
}

export function GeoMapView({ snapshot, onInspectIn3D }: GeoMapViewProps) {
  const { chartPalette } = useTheme();
  const { village, infrastructure, waterResources, households } = snapshot;
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<number, L.CircleMarker>>(new Map());

  const [categoryFilter, setCategoryFilter] = useState<'all' | AssetCategory>('all');
  const [mapSearch, setMapSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(infrastructure[0]?.id ?? null);

  const visibleAssets = infrastructure.filter((a) => {
    if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
    const q = mapSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      a.name.toLowerCase().includes(q) ||
      a.code.toLowerCase().includes(q) ||
      a.category.toLowerCase().includes(q) ||
      a.condition.toLowerCase().includes(q)
    );
  });

  const selectedAsset =
    infrastructure.find((a) => a.id === selectedId) ?? visibleAssets[0] ?? null;

  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [village.latitude, village.longitude],
      zoom: 16,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    // Village master-plan perimeter boundary & corridors are rendered inside layerGroupRef so they re-tint on theme switch
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      markerMapRef.current.clear();
    };
  }, [village.latitude, village.longitude]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();
    markerMapRef.current.clear();

    // Theme-aware cadastral boundary
    L.polygon(
      [
        [village.latitude + 0.0033, village.longitude - 0.0039],
        [village.latitude + 0.0035, village.longitude + 0.0043],
        [village.latitude - 0.0032, village.longitude + 0.0042],
        [village.latitude - 0.0031, village.longitude - 0.004],
      ],
      {
        color: chartPalette.ink,
        weight: 1.5,
        dashArray: '7 5',
        fillColor: chartPalette.accent,
        fillOpacity: 0.07,
      },
    ).addTo(group);

    // Primary village road axes
    L.polyline(
      [
        [village.latitude - 0.0029, village.longitude - 0.0002],
        [village.latitude, village.longitude - 0.0001],
        [village.latitude + 0.0029, village.longitude + 0.0002],
      ],
      {
        color: chartPalette.ink,
        weight: 2.5,
        opacity: 0.55,
      },
    ).addTo(group);

    L.polyline(
      [
        [village.latitude + 0.0002, village.longitude - 0.0036],
        [village.latitude, village.longitude],
        [village.latitude + 0.0004, village.longitude + 0.0038],
      ],
      {
        color: chartPalette.accent,
        weight: 2.2,
        opacity: 0.65,
      },
    ).addTo(group);

    for (const asset of visibleAssets) {
      const isUtilityCritical =
        asset.condition === 'Critical' ||
        asset.waterStatus === 'Shortage' ||
        asset.waterStatus === 'Disconnected' ||
        asset.electricityStatus === 'Outage';
      const isUtilityWarning =
        !isUtilityCritical &&
        (asset.condition === 'Moderate' ||
          asset.waterStatus === 'Low Pressure' ||
          asset.electricityStatus === 'Voltage Drop');
      const ringColor = isUtilityCritical
        ? chartPalette.critical
        : isUtilityWarning
          ? chartPalette.warning
          : chartPalette.surface;
      const marker = L.circleMarker([asset.latitude, asset.longitude], {
        radius: isUtilityCritical ? 9 : 7,
        color: ringColor,
        weight: isUtilityCritical ? 2.8 : 2,
        fillColor: getCategoryColor(asset.category, chartPalette),
        fillOpacity: 0.94,
      });

      marker.bindPopup(() => buildSafePopupElement(asset, chartPalette, onInspectIn3D));
      marker.on('click', () => setSelectedId(asset.id));
      marker.addTo(group);
      markerMapRef.current.set(asset.id, marker);
    }

    if (categoryFilter === 'all' || categoryFilter === 'water') {
      for (const wr of waterResources) {
        const wMarker = L.circleMarker([wr.latitude + 0.00025, wr.longitude - 0.00025], {
          radius: 5.5,
          color: chartPalette.surface,
          weight: 2,
          fillColor: chartPalette.blueprint,
          fillOpacity: 0.92,
        });
        const div = document.createElement('div');
        div.style.fontFamily = 'Inter, sans-serif';
        const h = document.createElement('div');
        h.textContent = wr.name;
        h.style.fontFamily = 'Manrope, sans-serif';
        h.style.fontWeight = '600';
        h.style.color = chartPalette.ink;
        const p = document.createElement('div');
        p.textContent = `${wr.sourceType} · Daily Yield: ${wr.dailyYieldLiters.toLocaleString('en-IN')} L · ${wr.qualityStatus}`;
        p.style.fontSize = '12px';
        p.style.color = chartPalette.inkSecondary;
        p.style.marginTop = '4px';
        div.append(h, p);
        wMarker.bindPopup(div);
        wMarker.addTo(group);
      }
    }

    if (categoryFilter === 'all' || categoryFilter === 'housing') {
      households.forEach((ward, idx) => {
        const offsets: Array<[number, number]> = [
          [-0.0014, -0.0021],
          [0.0015, -0.0018],
          [0.0014, 0.0021],
          [-0.0016, 0.0019],
        ];
        const [dLat, dLng] = offsets[idx % offsets.length];
        const hMarker = L.circleMarker([village.latitude + dLat, village.longitude + dLng], {
          radius: 6.5,
          color: chartPalette.ink,
          weight: 1.5,
          fillColor: chartPalette.surface,
          fillOpacity: 0.92,
        });
        const div = document.createElement('div');
        div.style.fontFamily = 'Inter, sans-serif';
        const h = document.createElement('div');
        h.textContent = `${ward.wardName} (Residential Ward)`;
        h.style.fontFamily = 'Manrope, sans-serif';
        h.style.fontWeight = '600';
        h.style.color = chartPalette.ink;
        const estPop = Math.round(ward.householdCount * ward.avgMembers);
        const pipedPct = Math.round((ward.pipedWaterConnected / Math.max(1, ward.householdCount)) * 100);
        const solarPct = Math.round((ward.solarRooftopCount / Math.max(1, ward.householdCount)) * 100);
        const p = document.createElement('div');
        p.textContent = `${ward.householdCount} households · ~${estPop} residents · ${pipedPct}% piped · ${solarPct}% solar`;
        p.style.fontSize = '12px';
        p.style.color = chartPalette.inkSecondary;
        p.style.marginTop = '4px';
        div.append(h, p);
        hMarker.bindPopup(div);
        hMarker.addTo(group);
      });
    }
  }, [
    visibleAssets,
    waterResources,
    households,
    village.latitude,
    village.longitude,
    categoryFilter,
    chartPalette,
    onInspectIn3D,
  ]);

  const handleFocusAsset = (asset: InfrastructureAsset) => {
    setSelectedId(asset.id);
    const map = mapRef.current;
    const marker = markerMapRef.current.get(asset.id);
    if (map) {
      map.flyTo([asset.latitude, asset.longitude], 17, { duration: 0.5 });
    }
    if (marker) {
      marker.openPopup();
    }
  };

  const filterButtons: Array<{ id: 'all' | AssetCategory; label: string }> = [
    { id: 'all', label: 'All Layers' },
    { id: 'water', label: 'Water & Drains' },
    { id: 'energy', label: 'Electricity' },
    { id: 'education', label: 'Schools' },
    { id: 'healthcare', label: 'Health' },
    { id: 'housing', label: 'Housing' },
    { id: 'roads', label: 'Roads' },
    { id: 'waste', label: 'Waste' },
    { id: 'civic', label: 'Civic' },
  ];

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 border-b border-hairline pb-5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
              Cartographic Survey · {village.latitude.toFixed(4)}°N, {village.longitude.toFixed(4)}°E
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
              Geographic Map
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Cadastral perimeter, primary corridors, water infrastructure, residential wards, and
              civic facilities for {village.name}.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-[2px] bg-surface border border-hairline shrink-0 overflow-x-auto">
            {filterButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setCategoryFilter(btn.id)}
                className={`rounded-[2px] px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === btn.id
                    ? 'bg-ink text-surface'
                    : 'text-ink-secondary hover:bg-stone hover:text-ink'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 space-y-4">
          <div className="relative rounded-[2px] overflow-hidden border border-hairline-strong bg-stone">
            <div
              ref={mapContainerRef}
              data-testid="leaflet-map-container"
              className="h-[528px] w-full"
            />
          </div>

          {selectedAsset && (
            <div
              data-testid="gis-selected-card"
              className="rounded-[2px] bg-surface border border-hairline p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <p className="font-mono text-[11px] text-ink-muted">
                  <span className="font-semibold text-burgundy">{selectedAsset.code}</span>
                  {' / '}
                  <span className="uppercase">{selectedAsset.category}</span>
                  {' / '}
                  <span className="tabular-nums">
                    {selectedAsset.latitude.toFixed(4)}°N, {selectedAsset.longitude.toFixed(4)}°E
                  </span>
                </p>
                <h2 className="font-display text-lg font-semibold text-ink truncate">
                  {selectedAsset.name}
                </h2>
                <p className="text-xs text-ink-secondary">
                  Condition:{' '}
                  <span
                    className={
                      selectedAsset.condition === 'Critical'
                        ? 'text-critical font-semibold'
                        : selectedAsset.condition === 'Moderate'
                          ? 'text-warning font-semibold'
                          : 'text-arch-green font-semibold'
                    }
                  >
                    {selectedAsset.condition} ({selectedAsset.conditionScore}/100)
                  </span>{' '}
                  · {selectedAsset.status} · Water:{' '}
                  <span className="text-ink font-medium">{selectedAsset.waterStatus}</span> · Power:{' '}
                  <span className="text-ink font-medium">{selectedAsset.electricityStatus}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onInspectIn3D(selectedAsset.id)}
                className="inline-flex items-center gap-2 rounded-[2px] bg-burgundy hover:bg-burgundy-hover text-surface px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <Box className="h-3.5 w-3.5" />
                Open in 3D Village
              </button>
            </div>
          )}
        </div>

        <div className="xl:col-span-4 rounded-[2px] bg-surface border border-hairline p-5 flex flex-col h-[640px]">
          <div className="flex items-end justify-between pb-3.5 border-b border-hairline">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
                Asset Gazetteer
              </p>
              <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
                <Layers className="h-4 w-4 text-blueprint" />
                Mapped Facilities ({visibleAssets.length})
              </h2>
            </div>
            <span className="font-mono text-[10px] uppercase text-ink-muted">Select</span>
          </div>

          <div className="relative mt-3 mb-2">
            <Search className="h-3.5 w-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={mapSearch}
              onChange={(e) => setMapSearch(e.target.value)}
              placeholder="Filter by ID, name, or zone..."
              aria-label="Filter mapped facilities"
              className="w-full rounded-[2px] bg-stone/45 border border-hairline pl-8 pr-7 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
            />
            {mapSearch && (
              <button
                type="button"
                onClick={() => setMapSearch('')}
                aria-label="Clear map filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <ul className="flex-1 overflow-y-auto divide-y divide-hairline mt-1 pr-1">
            {visibleAssets.map((asset) => {
              const active = asset.id === selectedId;
              return (
                <li
                  key={asset.id}
                  data-testid={`gis-asset-${asset.code}`}
                  className={`py-3 px-2.5 -mx-2.5 transition-colors ${active ? 'bg-stone/70' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleFocusAsset(asset)}
                      className="text-left min-w-0 flex-1 group"
                    >
                      <p
                        className={`text-sm font-medium truncate ${
                          active ? 'text-burgundy' : 'text-ink group-hover:text-burgundy'
                        }`}
                      >
                        {asset.name}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        <span className="font-mono text-[11px]">{asset.code}</span> ·{' '}
                        <span
                          className={
                            asset.condition === 'Critical'
                              ? 'text-critical font-medium'
                              : asset.condition === 'Moderate'
                                ? 'text-warning font-medium'
                                : 'text-arch-green font-medium'
                          }
                        >
                          {asset.condition}
                        </span>{' '}
                        · {asset.status}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        Water:{' '}
                        <span
                          className={
                            asset.waterStatus === 'Shortage' ||
                            asset.waterStatus === 'Disconnected'
                              ? 'text-critical font-medium'
                              : asset.waterStatus === 'Low Pressure'
                                ? 'text-warning font-medium'
                                : 'text-blueprint'
                          }
                        >
                          {asset.waterStatus}
                        </span>{' '}
                        · Power:{' '}
                        <span
                          className={
                            asset.electricityStatus === 'Outage'
                              ? 'text-critical font-medium'
                              : asset.electricityStatus === 'Voltage Drop'
                                ? 'text-warning font-medium'
                                : 'text-arch-green'
                          }
                        >
                          {asset.electricityStatus}
                        </span>
                      </p>
                      <p className="mt-1 font-mono text-[10.5px] text-ink-muted tabular-nums">
                        <MapPin className="inline h-3 w-3 mr-1 text-blueprint" />
                        {asset.latitude.toFixed(4)}°N, {asset.longitude.toFixed(4)}°E
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectIn3D(asset.id)}
                      aria-label={`Inspect ${asset.name} in 3D`}
                      className="shrink-0 rounded-[2px] border border-hairline bg-surface p-1.5 text-ink-muted hover:border-burgundy hover:text-burgundy"
                      title="Open in 3D Village"
                    >
                      <Box className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </div>
  );
}
