import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Box, Layers, MapPin } from 'lucide-react';
import type { AssetCategory, InfrastructureAsset, VillageSnapshot } from '../lib/types';

interface GeoMapViewProps {
  snapshot: VillageSnapshot;
  onInspectIn3D: (assetId: number) => void;
}

const CATEGORY_COLORS: Record<string, string> = {
  water: '#647F91',
  education: '#5E6B7B',
  healthcare: '#A63A2B',
  energy: '#D87943',
  roads: '#687354',
  housing: '#827E72',
  agriculture: '#4D724B',
  civic: '#292E29',
  waste: '#687354',
};

const CONDITION_HEX: Record<string, string> = {
  Optimal: '#3B6247',
  Good: '#647F91',
  Moderate: '#D87943',
  Critical: '#A63A2B',
};

function buildSafePopupElement(
  asset: InfrastructureAsset,
  onInspect: (id: number) => void,
): HTMLDivElement {
  const wrapper = document.createElement('div');
  wrapper.style.minWidth = '220px';
  wrapper.style.fontFamily = 'DM Sans, sans-serif';

  const kicker = document.createElement('div');
  kicker.textContent = `DB #${asset.id} · ${asset.code} · ${asset.category.toUpperCase()}`;
  kicker.style.fontSize = '10px';
  kicker.style.color = '#D87943';
  kicker.style.fontFamily = 'IBM Plex Mono, monospace';
  kicker.style.letterSpacing = '0.06em';

  const title = document.createElement('div');
  title.textContent = asset.name;
  title.style.fontSize = '14px';
  title.style.fontWeight = '700';
  title.style.marginTop = '3px';

  const meta = document.createElement('div');
  meta.textContent = `Condition: ${asset.condition} (${asset.conditionScore}/100) · ${asset.priority}`;
  meta.style.fontSize = '11px';
  meta.style.color = CONDITION_HEX[asset.condition] ?? '#647F91';
  meta.style.fontFamily = 'IBM Plex Mono, monospace';
  meta.style.marginTop = '6px';

  const cap = document.createElement('div');
  cap.textContent = `${asset.capacityLabel} · ${asset.status}`;
  cap.style.fontSize = '12px';
  cap.style.opacity = '0.85';
  cap.style.marginTop = '4px';

  const util = document.createElement('div');
  util.textContent = `Water: ${asset.waterStatus} · Power: ${asset.electricityStatus}`;
  util.style.fontSize = '11px';
  util.style.fontFamily = 'IBM Plex Mono, monospace';
  util.style.color =
    asset.waterStatus === 'Shortage' ||
    asset.waterStatus === 'Disconnected' ||
    asset.electricityStatus === 'Outage'
      ? '#A63A2B'
      : asset.waterStatus === 'Low Pressure' || asset.electricityStatus === 'Voltage Drop'
        ? '#D87943'
        : '#3B6247';
  util.style.marginTop = '4px';

  const coords = document.createElement('div');
  coords.textContent = `WGS84 ${asset.latitude.toFixed(4)}°N, ${asset.longitude.toFixed(4)}°E`;
  coords.style.fontSize = '10px';
  coords.style.opacity = '0.7';
  coords.style.fontFamily = 'IBM Plex Mono, monospace';
  coords.style.marginTop = '6px';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Inspect in 3D Digital Twin →';
  btn.style.marginTop = '8px';
  btn.style.padding = '5px 10px';
  btn.style.borderRadius = '2px';
  btn.style.border = '1px solid #D87943';
  btn.style.background = '#D87943';
  btn.style.color = '#17251E';
  btn.style.fontFamily = 'IBM Plex Mono, monospace';
  btn.style.fontWeight = '600';
  btn.style.fontSize = '11px';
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
      attribution: '&copy; OpenStreetMap · TERRAFORM 2070 Survey Layer',
    }).addTo(map);

    // Cadastral village boundary polygon (Signal Orange engineering survey dash)
    L.polygon(
      [
        [village.latitude + 0.0033, village.longitude - 0.0039],
        [village.latitude + 0.0035, village.longitude + 0.0043],
        [village.latitude - 0.0032, village.longitude + 0.0042],
        [village.latitude - 0.0031, village.longitude - 0.004],
      ],
      {
        color: '#D87943',
        weight: 2,
        dashArray: '8 6',
        fillColor: '#687354',
        fillOpacity: 0.08,
      },
    ).addTo(map);

    // Primary village road axes
    L.polyline(
      [
        [village.latitude - 0.0029, village.longitude - 0.0002],
        [village.latitude, village.longitude - 0.0001],
        [village.latitude + 0.0029, village.longitude + 0.0002],
      ],
      {
        color: '#292E29',
        weight: 3.5,
        opacity: 0.72,
      },
    ).addTo(map);

    L.polyline(
      [
        [village.latitude + 0.0002, village.longitude - 0.0036],
        [village.latitude, village.longitude],
        [village.latitude + 0.0004, village.longitude + 0.0038],
      ],
      {
        color: '#687354',
        weight: 3,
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
        ? '#A63A2B'
        : isUtilityWarning
          ? '#D87943'
          : '#17251E';
      const marker = L.circleMarker([asset.latitude, asset.longitude], {
        radius: isUtilityCritical ? 9.5 : 7.5,
        color: ringColor,
        weight: isUtilityCritical ? 3 : 2,
        fillColor: CATEGORY_COLORS[asset.category] ?? '#687354',
        fillOpacity: 0.92,
      });

      marker.bindPopup(() => buildSafePopupElement(asset, onInspectIn3D));
      marker.on('click', () => setSelectedId(asset.id));
      marker.addTo(group);
      markerMapRef.current.set(asset.id, marker);
    }

    if (categoryFilter === 'all' || categoryFilter === 'water') {
      for (const wr of waterResources) {
        const wMarker = L.circleMarker([wr.latitude + 0.00025, wr.longitude - 0.00025], {
          radius: 6,
          color: '#17251E',
          weight: 1.5,
          fillColor: '#647F91',
          fillOpacity: 0.88,
        });
        const div = document.createElement('div');
        const h = document.createElement('div');
        h.textContent = wr.name;
        h.style.fontWeight = '700';
        const p = document.createElement('div');
        p.textContent = `${wr.sourceType} · Daily Yield: ${wr.dailyYieldLiters.toLocaleString('en-IN')} L · ${wr.qualityStatus}`;
        p.style.fontSize = '11px';
        p.style.fontFamily = 'IBM Plex Mono, monospace';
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
          radius: 7,
          color: '#292E29',
          weight: 1.5,
          fillColor: '#E9E5D8',
          fillOpacity: 0.85,
        });
        const div = document.createElement('div');
        const h = document.createElement('div');
        h.textContent = `${ward.wardName} (Residential Cluster)`;
        h.style.fontWeight = '700';
        const estPop = Math.round(ward.householdCount * ward.avgMembers);
        const pipedPct = Math.round((ward.pipedWaterConnected / Math.max(1, ward.householdCount)) * 100);
        const solarPct = Math.round((ward.solarRooftopCount / Math.max(1, ward.householdCount)) * 100);
        const p = document.createElement('div');
        p.textContent = `${ward.householdCount} households · ~${estPop} residents · ${pipedPct}% piped · ${solarPct}% solar`;
        p.style.fontSize = '11px';
        p.style.fontFamily = 'IBM Plex Mono, monospace';
        p.style.marginTop = '4px';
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
    { id: 'water', label: 'Water & Drains' },
    { id: 'energy', label: 'Electricity' },
    { id: 'education', label: 'Schools' },
    { id: 'healthcare', label: 'Hospital' },
    { id: 'housing', label: 'Housing' },
    { id: 'roads', label: 'Roads' },
    { id: 'waste', label: 'Waste' },
    { id: 'civic', label: 'Civic' },
  ];

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-4 border-b border-hairline pb-5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-olive">
              TOPOGRAPHIC GIS SURVEY · WGS84 {village.latitude.toFixed(4)}°N, {village.longitude.toFixed(4)}°E
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-ink">
              GIS Infrastructure &amp; Cadastral Map
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              Cadastral village boundary, residential ward clusters, hydraulic nodes, substations,
              and civic infrastructure synchronized with SQLite IDs.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-[2px] bg-surface border border-hairline shrink-0 overflow-x-auto">
            {filterButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setCategoryFilter(btn.id)}
                className={`rounded-[2px] px-2.5 py-1 text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === btn.id
                    ? 'bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest font-semibold'
                    : 'text-ink-secondary hover:bg-surface-alt hover:text-ink'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 space-y-4">
          <div className="relative rounded-[2px] overflow-hidden border border-hairline-strong/50 bg-surface-alt">
            <div
              ref={mapContainerRef}
              data-testid="leaflet-map-container"
              className="h-[520px] w-full"
            />
            {/* Top-Right Cartographic Coordinate Reference Plate */}
            <div className="pointer-events-none absolute top-3 right-3 z-[400] rounded-[2px] bg-surface/95 border border-hairline-strong/40 px-2.5 py-1.5 font-mono text-[10px] text-ink">
              <p className="text-olive uppercase tracking-wider">DATUM WGS84 · ZONE 43Q</p>
              <p className="tabular-nums">
                CTR {village.latitude.toFixed(4)}°N / {village.longitude.toFixed(4)}°E
              </p>
            </div>
          </div>

          {selectedAsset && (
            <div
              data-testid="gis-selected-card"
              className="rounded-[2px] bg-surface border border-hairline-strong/40 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <p className="font-mono text-[11px] uppercase tracking-wider text-signal">
                  DB #{selectedAsset.id} · {selectedAsset.code} · {selectedAsset.category}
                </p>
                <h2 className="font-display text-base font-bold text-ink truncate">
                  {selectedAsset.name}
                </h2>
                <p className="font-mono text-xs text-ink-muted">
                  Condition:{' '}
                  <span
                    className={
                      selectedAsset.condition === 'Critical'
                        ? 'text-critical font-semibold'
                        : selectedAsset.condition === 'Moderate'
                          ? 'text-signal font-semibold'
                          : 'text-ok font-semibold'
                    }
                  >
                    {selectedAsset.condition} ({selectedAsset.conditionScore}/100)
                  </span>{' '}
                  · {selectedAsset.status} · Water:{' '}
                  <span className="text-ink font-medium">{selectedAsset.waterStatus}</span> ·
                  Power:{' '}
                  <span className="text-ink font-medium">{selectedAsset.electricityStatus}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onInspectIn3D(selectedAsset.id)}
                className="inline-flex items-center gap-2 rounded-[2px] bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest px-4 py-2 text-xs font-mono font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                <Box className="h-3.5 w-3.5" />
                Inspect in 3D Twin
              </button>
            </div>
          )}
        </div>

        <div className="xl:col-span-4 rounded-[2px] bg-surface border border-hairline p-5 flex flex-col h-[628px]">
          <div className="flex items-center justify-between pb-3 border-b border-hairline">
            <h2 className="font-display text-base font-bold text-ink flex items-center gap-2">
              <Layers className="h-4 w-4 text-olive" />
              Cadastral Index ({visibleAssets.length})
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              Select node
            </span>
          </div>

          <ul className="flex-1 overflow-y-auto divide-y divide-hairline mt-1 pr-1">
            {visibleAssets.map((asset) => {
              const active = asset.id === selectedId;
              return (
                <li
                  key={asset.id}
                  data-testid={`gis-asset-${asset.code}`}
                  className={`py-3 px-2 -mx-2 transition-colors ${active ? 'bg-surface-alt' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleFocusAsset(asset)}
                      className="text-left min-w-0 flex-1 group"
                    >
                      <p
                        className={`text-sm font-semibold truncate ${
                          active ? 'text-signal' : 'text-ink group-hover:text-signal'
                        }`}
                      >
                        {asset.name}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                        <span>#{asset.id} · {asset.code}</span> ·{' '}
                        <span
                          className={
                            asset.condition === 'Critical'
                              ? 'text-critical'
                              : asset.condition === 'Moderate'
                                ? 'text-signal'
                                : 'text-ok'
                          }
                        >
                          {asset.condition}
                        </span>{' '}
                        · {asset.status}
                      </p>
                      <p className="mt-0.5 text-[11px] font-mono text-ink-muted">
                        Water:{' '}
                        <span
                          className={
                            asset.waterStatus === 'Shortage' ||
                            asset.waterStatus === 'Disconnected'
                              ? 'text-critical font-semibold'
                              : asset.waterStatus === 'Low Pressure'
                                ? 'text-signal'
                                : 'text-ok'
                          }
                        >
                          {asset.waterStatus}
                        </span>{' '}
                        · Power:{' '}
                        <span
                          className={
                            asset.electricityStatus === 'Outage'
                              ? 'text-critical font-semibold'
                              : asset.electricityStatus === 'Voltage Drop'
                                ? 'text-signal'
                                : 'text-ok'
                          }
                        >
                          {asset.electricityStatus}
                        </span>
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-ink-muted">
                        <MapPin className="inline h-3 w-3 mr-1 text-olive" />
                        {asset.latitude.toFixed(4)}°N, {asset.longitude.toFixed(4)}°E
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectIn3D(asset.id)}
                      aria-label={`Inspect ${asset.name} in 3D`}
                      className="shrink-0 rounded-[2px] border border-hairline p-1.5 text-olive hover:border-signal-fill hover:text-signal"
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
