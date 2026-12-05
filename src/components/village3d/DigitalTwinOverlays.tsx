import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import {
  conditionToHex,
  ENERGY_FEEDER_SEGMENTS,
  mapProjectToSite,
  resolveAssetAnchor,
  WATER_PIPE_SEGMENTS,
  type DigitalTwinMode,
} from '../../lib/villageMasterPlan';
import type { AssetCategory, DevelopmentProject, InfrastructureAsset } from '../../lib/types';

interface DigitalTwinOverlaysProps {
  mode: DigitalTwinMode;
  assets: InfrastructureAsset[];
  projects: DevelopmentProject[];
  selectedAssetCode: string | null;
  hoveredAssetCode: string | null;
  activeCategoryFilter: 'all' | AssetCategory;
  outageSimulated: boolean;
  waterShortageSimulated?: boolean;
  onSelectAssetCode: (code: string) => void;
}

/** Clean perimeter outline around a building or site footprint */
function SitePerimeterFrame({
  x,
  z,
  width,
  depth,
  color,
  y = 0.16,
  thickness = 0.28,
  opacity = 0.9,
}: {
  x: number;
  z: number;
  width: number;
  depth: number;
  color: string;
  y?: number;
  thickness?: number;
  opacity?: number;
}) {
  const hw = width / 2 + 0.65;
  const hd = depth / 2 + 0.65;
  const barH = 0.14;
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0, -hd]}>
        <boxGeometry args={[hw * 2 + thickness, barH, thickness]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.28}
          transparent
          opacity={opacity}
          roughness={0.4}
        />
      </mesh>
      <mesh position={[0, 0, hd]}>
        <boxGeometry args={[hw * 2 + thickness, barH, thickness]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.28}
          transparent
          opacity={opacity}
          roughness={0.4}
        />
      </mesh>
      <mesh position={[-hw, 0, 0]}>
        <boxGeometry args={[thickness, barH, hd * 2]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.28}
          transparent
          opacity={opacity}
          roughness={0.4}
        />
      </mesh>
      <mesh position={[hw, 0, 0]}>
        <boxGeometry args={[thickness, barH, hd * 2]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.28}
          transparent
          opacity={opacity}
          roughness={0.4}
        />
      </mesh>
    </group>
  );
}

/** Smooth 3D pipeline / feeder tube rendered from polyline waypoints */
function NetworkTube({
  points,
  radius,
  color,
  emissiveIntensity = 0.34,
}: {
  points: Array<[number, number, number]>;
  radius: number;
  color: string;
  emissiveIntensity?: number;
}) {
  const geo = useMemo(() => {
    const curve = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 0; i < points.length - 1; i++) {
      const a = new THREE.Vector3(...points[i]);
      const b = new THREE.Vector3(...points[i + 1]);
      curve.add(new THREE.LineCurve3(a, b));
    }
    return new THREE.TubeGeometry(curve, Math.max(12, points.length * 8), radius, 10, false);
  }, [points, radius]);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <group>
      <mesh geometry={geo} renderOrder={4}>
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={emissiveIntensity}
          roughness={0.32}
          metalness={0.18}
        />
      </mesh>
      {points.map((pt, idx) => (
        <mesh key={idx} position={pt} renderOrder={5}>
          <sphereGeometry args={[radius * 1.45, 12, 10]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={emissiveIntensity + 0.12}
            roughness={0.28}
          />
        </mesh>
      ))}
    </group>
  );
}

export function DigitalTwinOverlays({
  mode,
  assets,
  projects,
  selectedAssetCode,
  hoveredAssetCode,
  activeCategoryFilter,
  outageSimulated,
  waterShortageSimulated = false,
  onSelectAssetCode,
}: DigitalTwinOverlaysProps) {
  const customIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    let idx = 0;
    assets.forEach((a) => {
      map.set(a.code, idx++);
    });
    return map;
  }, [assets]);

  const selectedAsset = assets.find((a) => a.code === selectedAssetCode) ?? null;
  const hoveredAsset = assets.find((a) => a.code === hoveredAssetCode) ?? null;

  return (
    <group name="digital-twin-overlays">
      {/* Subtle Selection & Hover Perimeter Frames */}
      {selectedAsset && (() => {
        const anchor = resolveAssetAnchor(selectedAsset, customIndexMap.get(selectedAsset.code) ?? 0);
        return (
          <SitePerimeterFrame
            x={anchor.x}
            z={anchor.z}
            width={anchor.width}
            depth={anchor.depth}
            color="#A34F42"
            y={0.22}
            thickness={0.42}
            opacity={1}
          />
        );
      })()}

      {hoveredAsset && hoveredAsset.code !== selectedAssetCode && (() => {
        const anchor = resolveAssetAnchor(hoveredAsset, customIndexMap.get(hoveredAsset.code) ?? 0);
        return (
          <SitePerimeterFrame
            x={anchor.x}
            z={anchor.z}
            width={anchor.width}
            depth={anchor.depth}
            color="#FAF9F5"
            y={0.2}
            thickness={0.24}
            opacity={0.85}
          />
        );
      })()}

      {/* Meaningful Warning / Critical Status Markers synced with SQLite */}
      {mode === 'normal' && (
        <group name="normal-status-indicators">
          {assets.map((asset) => {
            const matchesFilter =
              activeCategoryFilter === 'all' || asset.category === activeCategoryFilter;
            if (!matchesFilter) return null;
            const anchor = resolveAssetAnchor(asset, customIndexMap.get(asset.code) ?? 0);
            const isCritical =
              asset.condition === 'Critical' ||
              asset.waterStatus === 'Disconnected' ||
              asset.waterStatus === 'Shortage' ||
              asset.electricityStatus === 'Outage' ||
              (outageSimulated && asset.code === 'TRANSFORMER-001') ||
              (waterShortageSimulated && asset.code === 'WATER-TANK-001');
            const isWarning =
              !isCritical &&
              (asset.condition === 'Moderate' ||
                asset.status === 'Maintenance Required' ||
                asset.waterStatus === 'Low Pressure' ||
                asset.electricityStatus === 'Voltage Drop');
            const hex = isCritical ? '#B64F45' : isWarning ? '#C18B43' : '#687B65';

            return (
              <group
                key={asset.code}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectAssetCode(asset.code);
                }}
              >
                {(activeCategoryFilter !== 'all' || isCritical || isWarning) && (
                  <SitePerimeterFrame
                    x={anchor.x}
                    z={anchor.z}
                    width={anchor.width}
                    depth={anchor.depth}
                    color={hex}
                    y={0.18}
                    thickness={isCritical ? 0.34 : 0.24}
                    opacity={isCritical ? 0.92 : 0.72}
                  />
                )}
                {(isCritical || isWarning || activeCategoryFilter !== 'all') && (
                  <mesh
                    position={[anchor.x, anchor.height + 1.35, anchor.z]}
                    rotation={[0, Math.PI / 4, 0]}
                  >
                    <octahedronGeometry args={[isCritical ? 0.76 : 0.5, 0]} />
                    <meshStandardMaterial
                      color={hex}
                      emissive={hex}
                      emissiveIntensity={isCritical ? 0.52 : 0.28}
                      roughness={0.32}
                    />
                  </mesh>
                )}
              </group>
            );
          })}
        </group>
      )}

      {/* Active Power Outage Grid Alert Indicator */}
      {outageSimulated && (
        <group name="outage-alert-ring">
          {assets
            .filter((a) => a.code === 'TRANSFORMER-001' || a.code === 'SOLAR-001')
            .map((a) => {
              const anchor = resolveAssetAnchor(a, customIndexMap.get(a.code) ?? 0);
              return (
                <SitePerimeterFrame
                  key={`outage-${a.code}`}
                  x={anchor.x}
                  z={anchor.z}
                  width={anchor.width + 1.2}
                  depth={anchor.depth + 1.2}
                  color={a.code === 'TRANSFORMER-001' ? '#B64F45' : '#C18B43'}
                  y={0.3}
                  thickness={0.44}
                  opacity={1}
                />
              );
            })}
        </group>
      )}

      {/* Active Water Shortage Simulation Ring on Water Tank & Treatment Facility */}
      {waterShortageSimulated && (
        <group name="water-shortage-sim-ring">
          {assets
            .filter((a) => a.code === 'WATER-TANK-001' || a.code === 'TREATMENT-001')
            .map((a) => {
              const anchor = resolveAssetAnchor(a, customIndexMap.get(a.code) ?? 0);
              return (
                <SitePerimeterFrame
                  key={`wsim-${a.code}`}
                  x={anchor.x}
                  z={anchor.z}
                  width={anchor.width + 1.4}
                  depth={anchor.depth + 1.4}
                  color="#A34F42"
                  y={0.32}
                  thickness={0.44}
                  opacity={1}
                />
              );
            })}
        </group>
      )}

      {/* MODE 2: INFRASTRUCTURE HEALTH VIEW */}
      {mode === 'health' && (
        <group name="overlay-health">
          {assets
            .filter((a) => activeCategoryFilter === 'all' || a.category === activeCategoryFilter)
            .map((asset) => {
              const anchor = resolveAssetAnchor(asset, customIndexMap.get(asset.code) ?? 0);
              const hex =
                asset.condition === 'Critical'
                  ? '#B64F45'
                  : asset.condition === 'Moderate'
                    ? '#C18B43'
                    : asset.condition === 'Optimal'
                      ? '#687B65'
                      : conditionToHex(asset.condition);
              const isCritical = asset.condition === 'Critical';
              const beaconBaseY = anchor.height + 1.4;
              const barHeight = Math.max(1.2, (asset.conditionScore / 100) * 4.5);

              return (
                <group
                  key={asset.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAssetCode(asset.code);
                  }}
                >
                  <SitePerimeterFrame
                    x={anchor.x}
                    z={anchor.z}
                    width={anchor.width}
                    depth={anchor.depth}
                    color={hex}
                    y={0.2}
                    thickness={isCritical ? 0.42 : 0.28}
                  />
                  <group position={[anchor.x, beaconBaseY, anchor.z]}>
                    <mesh position={[0, -0.7, 0]}>
                      <cylinderGeometry args={[0.08, 0.08, 1.4, 8]} />
                      <meshStandardMaterial color={hex} emissive={hex} emissiveIntensity={0.28} />
                    </mesh>
                    <mesh position={[0, barHeight / 2, 0]}>
                      <cylinderGeometry args={[0.52, 0.52, barHeight, 12]} />
                      <meshStandardMaterial
                        color={hex}
                        emissive={hex}
                        emissiveIntensity={isCritical ? 0.45 : 0.25}
                        roughness={0.35}
                      />
                    </mesh>
                    {isCritical && (
                      <mesh position={[0, barHeight + 1.2, 0]} rotation={[0, Math.PI / 4, 0]}>
                        <octahedronGeometry args={[0.92, 0]} />
                        <meshStandardMaterial
                          color="#B64F45"
                          emissive="#B64F45"
                          emissiveIntensity={0.5}
                          roughness={0.3}
                        />
                      </mesh>
                    )}
                  </group>
                </group>
              );
            })}
        </group>
      )}

      {/* MODE 3: WATER NETWORK VIEW */}
      {mode === 'water' && (
        <group name="overlay-water">
          {WATER_PIPE_SEGMENTS.map((pipe) => (
            <NetworkTube
              key={pipe.id}
              points={pipe.points}
              radius={pipe.leaking ? 0.32 : pipe.kind === 'raw' ? 0.26 : 0.23}
              color={
                pipe.leaking
                  ? '#A34F42'
                  : pipe.kind === 'raw'
                    ? '#3E5766'
                    : '#526B7A'
              }
              emissiveIntensity={pipe.leaking ? 0.44 : 0.24}
            />
          ))}
          {assets
            .filter(
              (a) =>
                a.category === 'water' ||
                a.code === 'DRAINAGE-001' ||
                a.waterStatus !== 'Available',
            )
            .map((a) => {
              const anchor = resolveAssetAnchor(a, customIndexMap.get(a.code) ?? 0);
              const isSevere =
                a.condition === 'Critical' ||
                a.waterStatus === 'Disconnected' ||
                a.waterStatus === 'Shortage' ||
                (waterShortageSimulated && a.code === 'WATER-TANK-001');
              const isWarn = !isSevere && a.waterStatus === 'Low Pressure';
              return (
                <SitePerimeterFrame
                  key={a.code}
                  x={anchor.x}
                  z={anchor.z}
                  width={anchor.width}
                  depth={anchor.depth}
                  color={isSevere ? '#A34F42' : isWarn ? '#C18B43' : '#526B7A'}
                  y={0.24}
                  thickness={0.4}
                />
              );
            })}
        </group>
      )}

      {/* MODE 4: ENERGY NETWORK VIEW */}
      {mode === 'energy' && (
        <group name="overlay-energy">
          {ENERGY_FEEDER_SEGMENTS.map((feeder) => (
            <NetworkTube
              key={feeder.id}
              points={feeder.points}
              radius={feeder.kind === 'solar-trunk' ? 0.24 : 0.19}
              color={
                outageSimulated
                  ? feeder.kind === 'solar-trunk'
                    ? '#C18B43'
                    : '#B64F45'
                  : feeder.kind === 'solar-trunk'
                    ? '#A34F42'
                    : feeder.kind === 'civic-feed'
                      ? '#687B65'
                      : '#C18B43'
              }
              emissiveIntensity={outageSimulated ? 0.44 : 0.28}
            />
          ))}
          {[
            [6.2, 26.5],
            [6.2, 6.2],
            [6.2, -11.5],
            [6.2, -29.0],
            [35.8, 26.5],
            [-23.5, 6.2],
          ].map(([px, pz], idx) => (
            <group key={idx} position={[px, 0, pz]}>
              <mesh position={[0, 2.6, 0]}>
                <cylinderGeometry args={[0.12, 0.18, 5.2, 8]} />
                <meshStandardMaterial color="#58635A" roughness={0.55} metalness={0.45} />
              </mesh>
              <mesh position={[0, 5.25, 0]}>
                <octahedronGeometry args={[0.42, 0]} />
                <meshStandardMaterial
                  color={outageSimulated ? '#B64F45' : '#A34F42'}
                  emissive={outageSimulated ? '#B64F45' : '#A34F42'}
                  emissiveIntensity={0.38}
                />
              </mesh>
            </group>
          ))}
          {assets
            .filter(
              (a) =>
                a.category === 'energy' ||
                (a.electricityStatus !== 'Connected' && a.electricityStatus !== 'Solar Backup'),
            )
            .map((a) => {
              const anchor = resolveAssetAnchor(a, customIndexMap.get(a.code) ?? 0);
              const isOutage =
                a.electricityStatus === 'Outage' ||
                (outageSimulated && a.code === 'TRANSFORMER-001');
              return (
                <SitePerimeterFrame
                  key={a.code}
                  x={anchor.x}
                  z={anchor.z}
                  width={anchor.width}
                  depth={anchor.depth}
                  color={isOutage ? '#B64F45' : '#A34F42'}
                  y={0.24}
                  thickness={0.38}
                />
              );
            })}
        </group>
      )}

      {/* MODE 5: DEVELOPMENT PROJECTS VIEW */}
      {mode === 'projects' && (
        <group name="overlay-projects">
          {projects.map((project) => {
            const site = mapProjectToSite(project);
            const siteColor =
              project.status === 'Completed'
                ? '#687B65'
                : project.status === 'In Progress'
                  ? '#A34F42'
                  : '#526B7A';
            const totalH = 5.0;
            const filledH = Math.max(0.4, (project.progressPct / 100) * totalH);

            return (
              <group
                key={project.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectAssetCode(site.assetCode);
                }}
              >
                <SitePerimeterFrame
                  x={site.x}
                  z={site.z}
                  width={site.width}
                  depth={site.depth}
                  color={siteColor}
                  y={0.25}
                  thickness={0.4}
                />
                {[
                  [-site.width / 2 - 0.5, -site.depth / 2 - 0.5],
                  [site.width / 2 + 0.5, -site.depth / 2 - 0.5],
                  [-site.width / 2 - 0.5, site.depth / 2 + 0.5],
                  [site.width / 2 + 0.5, site.depth / 2 + 0.5],
                ].map(([cx, cz], i) => (
                  <mesh key={i} position={[site.x + cx, 1.5, site.z + cz]}>
                    <cylinderGeometry args={[0.14, 0.14, 3.0, 8]} />
                    <meshStandardMaterial color={siteColor} emissive={siteColor} emissiveIntensity={0.32} />
                  </mesh>
                ))}
                <group position={[site.x + site.width / 2 + 1.2, 0.2, site.z]}>
                  <mesh position={[0, totalH / 2, 0]}>
                    <boxGeometry args={[0.85, totalH, 0.85]} />
                    <meshStandardMaterial color="#3F4B43" transparent opacity={0.3} roughness={0.45} />
                  </mesh>
                  <mesh position={[0, filledH / 2, 0]}>
                    <boxGeometry args={[0.92, filledH, 0.92]} />
                    <meshStandardMaterial
                      color={siteColor}
                      emissive={siteColor}
                      emissiveIntensity={0.38}
                      roughness={0.3}
                    />
                  </mesh>
                </group>
              </group>
            );
          })}
        </group>
      )}
    </group>
  );
}
