import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Box, Layers, MapPin } from 'lucide-react';
import type { AssetCategory, InfrastructureAsset, VillageSnapshot } from '../lib/types';

interface GeoMapViewProps {
  snapshot: VillageSnapshot;
  onInspectIn3D: (assetId: number) => void;
}

const CATEGORY_COLORS: Record<string, string> = {
  water: '#38bdf8',
  education: '#a78bfa',
  healthcare: '#f43f5e',
  energy: '#14b8a6',
  roads: '#f59e0b',
  housing: '#94a3b8',
  agriculture: '#4ade80',
  civic: '#22d3ee',
  waste: '#10b981',
};

const CONDITION_HEX: Record<string, string> = {
  Optimal: '#10b981',
  Good: '#14b8a6',
  Moderate: '#f59e0b',
  Critical: '#f43f5e',
};

function buildSafePopupElement(
  asset: InfrastructureAsset,
  onInspect: (id: number) => void,
): HTMLDivElement {
  const wrapper = document.createElement('div');
  wrapper.style.minWidth = '210px';
  wrapper.style.fontFamily = 'DM Sans, sans-serif';

  const kicker = document.createElement('div');
  kicker.textContent = `DB #${asset.id} · ${asset.code} · ${asset.category.toUpperCase()}`;
  kicker.style.fontSize = '11px';
  kicker.style.color = '#2dd4bf';
  kicker.style.fontFamily = 'IBM Plex Mono, monospace';

  const title = document.createElement('div');
  title.textContent = asset.name;
  title.style.fontSize = '14px';
  title.style.fontWeight = '600';
  title.style.color = '#ffffff';
  title.style.marginTop = '2px';

  const meta = document.createElement('div');
  meta.textContent = `Condition: ${asset.condition} (${asset.conditionScore}/100) · Priority: ${asset.priority}`;
  meta.style.fontSize = '12px';
  meta.style.color = CONDITION_HEX[asset.condition] ?? '#cbd5e1';
  meta.style.marginTop = '6px';

  const cap = document.createElement('div');
  cap.textContent = `${asset.capacityLabel} · Status: ${asset.status}`;
  cap.style.fontSize = '12px';
  cap.style.color = '#cbd5e1';
  cap.style.marginTop = '4px';

  const util = document.createElement('div');
  util.textContent = `Water: ${asset.waterStatus} · Power: ${asset.electricityStatus}`;
  util.style.fontSize = '12px';
  util.style.color =
    asset.waterStatus === 'Shortage' ||
    asset.waterStatus === 'Disconnected' ||
    asset.electricityStatus === 'Outage'
      ? '#fb7185'
      : asset.waterStatus === 'Low Pressure' || asset.electricityStatus === 'Voltage Drop'
        ? '#fcd34d'
        : '#34d399';
  util.style.marginTop = '4px';

  const coords = document.createElement('div');
  coords.textContent = `Simulated GPS: ${asset.latitude.toFixed(4)}°N, ${asset.longitude.toFixed(4)}°E`;
  coords.style.fontSize = '11px';
  coords.style.color = '#94a3b8';
  coords.style.fontFamily = 'IBM Plex Mono, monospace';
  coords.style.marginTop = '6px';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Inspect in 3D Village';
  btn.style.marginTop = '8px';
  btn.style.padding = '5px 10px';
  btn.style.borderRadius = '6px';
  btn.style.border = '1px solid rgba(45,212,191,0.5)';
  btn.style.background = 'rgba(20,184,166,0.18)';
  btn.style.color = '#5eead4';
  btn.style.fontSize = '12px';
  btn.style.cursor = 'pointer';
  btn.addEventListener('click', () => onInspect(asset.id));

  wrapper.append(kicker, title, meta, cap, util, coords, btn);
  return wrapper;
}

export function GeoMapView({ snapshot, onInspectIn3D }: GeoMapViewProps) {
  const { village, infrastructure, waterResources, households } = snapshot;
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<number, L.CircleMarker>>(new Map());

  const [categoryFilter, setCategoryFilter] = useState<'all' | AssetCategory>('all');
  const [selectedId, setSelectedId] = useState<number | null>(infrastructure[0]?.id ?? null);

  const visibleAssets =
    categoryFilter === 'all'
      ? infrastructure
      : infrastructure.filter((a) => a.category === categoryFilter);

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
      attribution: '&copy; OpenStreetMap contributors · Simulated Village Overlay',
    }).addTo(map);

    // Simulated village boundary polygon
    L.polygon(
      [
        [village.latitude + 0.0033, village.longitude - 0.0039],
        [village.latitude + 0.0035, village.longitude + 0.0043],
        [village.latitude - 0.0032, village.longitude + 0.0042],
        [village.latitude - 0.0031, village.longitude - 0.0040],
      ],
      {
        color: '#14b8a6',
        weight: 2,
        dashArray: '6 6',
        fillColor: '#0d9488',
        fillOpacity: 0.07,
      },
    ).addTo(map);

    // Main village road corridor polylines
    L.polyline(
      [
        [village.latitude - 0.0029, village.longitude - 0.0002],
        [village.latitude, village.longitude - 0.0001],
        [village.latitude + 0.0029, village.longitude + 0.0002],
      ],
      {
        color: '#f59e0b',
        weight: 4,
        opacity: 0.78,
      },
    ).addTo(map);

    L.polyline(
      [
        [village.latitude + 0.0002, village.longitude - 0.0036],
        [village.latitude, village.longitude],
        [village.latitude + 0.0004, village.longitude + 0.0038],
      ],
      {
        color: '#f59e0b',
        weight: 3.5,
        opacity: 0.72,
      },
    ).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      markerMapRef.current.clear();
    };
  }, [village.latitude, village.longitude]);

  // Populate / filter markers safely
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();
    markerMapRef.current.clear();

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
        ? '#f43f5e'
        : isUtilityWarning
          ? '#f59e0b'
          : CONDITION_HEX[asset.condition] ?? '#14b8a6';
      const marker = L.circleMarker([asset.latitude, asset.longitude], {
        radius: isUtilityCritical ? 10 : 8,
        color: ringColor,
        weight: 2.5,
        fillColor: CATEGORY_COLORS[asset.category] ?? '#14b8a6',
        fillOpacity: 0.9,
      });

      marker.bindPopup(() => buildSafePopupElement(asset, onInspectIn3D));
      marker.on('click', () => setSelectedId(asset.id));
      marker.addTo(group);
      markerMapRef.current.set(asset.id, marker);
    }

    // Water source markers
    if (categoryFilter === 'all' || categoryFilter === 'water') {
      for (const wr of waterResources) {
        const wMarker = L.circleMarker([wr.latitude + 0.00025, wr.longitude - 0.00025], {
          radius: 6,
          color: '#7dd3fc',
          weight: 2,
          fillColor: '#0284c7',
          fillOpacity: 0.85,
        });
        const div = document.createElement('div');
        const h = document.createElement('div');
        h.textContent = wr.name;
        h.style.fontWeight = '600';
        h.style.color = '#ffffff';
        const p = document.createElement('div');
        p.textContent = `${wr.sourceType} · Daily Yield: ${wr.dailyYieldLiters.toLocaleString('en-IN')} L · ${wr.qualityStatus}`;
        p.style.fontSize = '12px';
        p.style.color = '#bae6fd';
        div.append(h, p);
        wMarker.bindPopup(div);
        wMarker.addTo(group);
      }
    }

    // Ward household cluster markers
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
          radius: 7,
          color: '#cbd5e1',
          weight: 1.8,
          fillColor: '#64748b',
          fillOpacity: 0.72,
        });
        const div = document.createElement('div');
        const h = document.createElement('div');
        h.textContent = `${ward.wardName} (Residential Cluster)`;
        h.style.fontWeight = '600';
        h.style.color = '#ffffff';
        const estPop = Math.round(ward.householdCount * ward.avgMembers);
        const pipedPct = Math.round((ward.pipedWaterConnected / Math.max(1, ward.householdCount)) * 100);
        const solarPct = Math.round((ward.solarRooftopCount / Math.max(1, ward.householdCount)) * 100);
        const p = document.createElement('div');
        p.textContent = `${ward.householdCount} households · ~${estPop} residents · ${pipedPct}% piped water · ${solarPct}% solar roofs`;
        p.style.fontSize = '12px';
        p.style.color = '#cbd5e1';
        div.append(h, p);
        hMarker.bindPopup(div);
        hMarker.addTo(group);
      });
    }
  }, [visibleAssets, waterResources, households, village.latitude, village.longitude, categoryFilter, onInspectIn3D]);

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
    { id: 'water', label: 'Water & Drainage' },
    { id: 'energy', label: 'Electricity' },
    { id: 'education', label: 'Schools' },
    { id: 'healthcare', label: 'Hospital' },
    { id: 'housing', label: 'Housing' },
    { id: 'roads', label: 'Roads' },
    { id: 'waste', label: 'Waste' },
    { id: 'civic', label: 'Civic' },
  ];

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 border-b border-slate-800/80 pb-5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="text-xs font-medium text-teal-300/90">
              OpenStreetMap GIS Layer · Simulated Village Coordinates ({village.latitude.toFixed(4)}°N,{' '}
              {village.longitude.toFixed(4)}°E)
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-white">
              GIS Infrastructure & Ward Map
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Explore village boundary, residential ward clusters, water tanks, transformers,
              drainage, composting center, and civic buildings synced to SQLite IDs.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0E1A2E] border border-slate-800 shrink-0 overflow-x-auto">
            {filterButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setCategoryFilter(btn.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === btn.id
                    ? 'bg-teal-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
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
          <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#0B1526]">
            <div
              ref={mapContainerRef}
              data-testid="leaflet-map-container"
              className="h-[520px] w-full"
            />
          </div>

          {selectedAsset && (
            <div
              data-testid="gis-selected-card"
              className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <p className="font-mono text-xs text-teal-300">
                  DB #{selectedAsset.id} · {selectedAsset.code} · {selectedAsset.category.toUpperCase()}
                </p>
                <h2 className="font-display text-base font-semibold text-white truncate">
                  {selectedAsset.name}
                </h2>
                <p className="text-xs text-slate-400">
                  Condition:{' '}
                  <span style={{ color: CONDITION_HEX[selectedAsset.condition] ?? '#cbd5e1' }}>
                    {selectedAsset.condition} ({selectedAsset.conditionScore}/100)
                  </span>{' '}
                  · Status: {selectedAsset.status} · Water:{' '}
                  <span className="font-mono text-slate-200">{selectedAsset.waterStatus}</span> ·
                  Power:{' '}
                  <span className="font-mono text-slate-200">{selectedAsset.electricityStatus}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onInspectIn3D(selectedAsset.id)}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-teal-400 transition-colors whitespace-nowrap shrink-0"
              >
                <Box className="h-4 w-4" />
                Inspect in 3D Digital Twin
              </button>
            </div>
          )}
        </div>

        <div className="xl:col-span-4 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5 flex flex-col h-[628px]">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <Layers className="h-4 w-4 text-teal-400" />
              Mapped Assets ({visibleAssets.length})
            </h2>
            <span className="text-[11px] text-slate-400">Click to locate</span>
          </div>

          <ul className="flex-1 overflow-y-auto divide-y divide-slate-800/70 mt-2 pr-1">
            {visibleAssets.map((asset) => {
              const active = asset.id === selectedId;
              return (
                <li key={asset.id} data-testid={`gis-asset-${asset.code}`} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleFocusAsset(asset)}
                      className="text-left min-w-0 flex-1 group"
                    >
                      <p
                        className={`text-sm font-medium truncate ${
                          active ? 'text-teal-300' : 'text-white group-hover:text-teal-200'
                        }`}
                      >
                        {asset.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        <span className="font-mono">#{asset.id} · {asset.code}</span> ·{' '}
                        <span
                          style={{ color: CONDITION_HEX[asset.condition] ?? '#94a3b8' }}
                        >
                          {asset.condition}
                        </span>{' '}
                        · {asset.status}
                      </p>
                      <p className="mt-0.5 text-[11px] font-mono text-slate-400">
                        Water:{' '}
                        <span
                          className={
                            asset.waterStatus === 'Shortage' ||
                            asset.waterStatus === 'Disconnected'
                              ? 'text-rose-400'
                              : asset.waterStatus === 'Low Pressure'
                                ? 'text-amber-300'
                                : 'text-emerald-300'
                          }
                        >
                          {asset.waterStatus}
                        </span>{' '}
                        · Power:{' '}
                        <span
                          className={
                            asset.electricityStatus === 'Outage'
                              ? 'text-rose-400'
                              : asset.electricityStatus === 'Voltage Drop'
                                ? 'text-amber-300'
                                : 'text-emerald-300'
                          }
                        >
                          {asset.electricityStatus}
                        </span>
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        <MapPin className="inline h-3 w-3 mr-1" />
                        {asset.latitude.toFixed(4)}°N, {asset.longitude.toFixed(4)}°E
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectIn3D(asset.id)}
                      aria-label={`Inspect ${asset.name} in 3D`}
                      className="shrink-0 rounded p-1.5 text-teal-300 hover:bg-slate-800"
                      title="Open in 3D Village"
                    >
                      <Box className="h-4 w-4" />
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
