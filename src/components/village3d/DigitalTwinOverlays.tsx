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
import type { DevelopmentProject, InfrastructureAsset } from '../../lib/types';

interface DigitalTwinOverlaysProps {
  mode: DigitalTwinMode;
  assets: InfrastructureAsset[];
  projects: DevelopmentProject[];
  selectedAssetCode: string | null;
  hoveredAssetCode: string | null;
  onSelectAssetCode: (code: string) => void;
}

/** Crisp architectural perimeter frame around a rectangular site footprint */
function SitePerimeterFrame({
  x,
  z,
  width,
  depth,
  color,
  y = 0.16,
  thickness = 0.28,
  opacity = 0.92,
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
      {/* North & South edges */}
      <mesh position={[0, 0, -hd]}>
        <boxGeometry args={[hw * 2 + thickness, barH, thickness]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.45}
          transparent
          opacity={opacity}
          roughness={0.3}
        />
      </mesh>
      <mesh position={[0, 0, hd]}>
        <boxGeometry args={[hw * 2 + thickness, barH, thickness]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.45}
          transparent
          opacity={opacity}
          roughness={0.3}
        />
      </mesh>
      {/* West & East edges */}
      <mesh position={[-hw, 0, 0]}>
        <boxGeometry args={[thickness, barH, hd * 2]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.45}
          transparent
          opacity={opacity}
          roughness={0.3}
        />
      </mesh>
      <mesh position={[hw, 0, 0]}>
        <boxGeometry args={[thickness, barH, hd * 2]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.45}
          transparent
          opacity={opacity}
          roughness={0.3}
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
  emissiveIntensity = 0.55,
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
          roughness={0.25}
          metalness={0.2}
        />
      </mesh>
      {/* Valve / Junction Nodes at Waypoints */}
      {points.map((pt, idx) => (
        <mesh key={idx} position={pt} renderOrder={5}>
          <sphereGeometry args={[radius * 1.48, 12, 10]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={emissiveIntensity + 0.2}
            roughness={0.2}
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
      {/* Subtle Selection & Hover Perimeter Frames (Active in All Modes) */}
      {selectedAsset && (() => {
        const anchor = resolveAssetAnchor(selectedAsset, customIndexMap.get(selectedAsset.code) ?? 0);
        return (
          <SitePerimeterFrame
            x={anchor.x}
            z={anchor.z}
            width={anchor.width}
            depth={anchor.depth}
            color="#0EA5E9"
            y={0.22}
            thickness={0.38}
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
            color="#F8FAFC"
            y={0.2}
            thickness={0.22}
            opacity={0.78}
          />
        );
      })()}

      {/* MODE 2: INFRASTRUCTURE HEALTH VIEW */}
      {mode === 'health' && (
        <group name="overlay-health">
          {assets.map((asset) => {
            const anchor = resolveAssetAnchor(asset, customIndexMap.get(asset.code) ?? 0);
            const hex = conditionToHex(asset.condition);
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
                  thickness={isCritical ? 0.45 : 0.3}
                />
                {/* Vertical Condition Telemetry Beacon */}
                <group position={[anchor.x, beaconBaseY, anchor.z]}>
                  {/* Thin tether pin */}
                  <mesh position={[0, -0.7, 0]}>
                    <cylinderGeometry args={[0.08, 0.08, 1.4, 8]} />
                    <meshStandardMaterial color={hex} emissive={hex} emissiveIntensity={0.5} />
                  </mesh>
                  {/* Score-scaled condition pillar */}
                  <mesh position={[0, barHeight / 2, 0]}>
                    <cylinderGeometry args={[0.55, 0.55, barHeight, 12]} />
                    <meshStandardMaterial
                      color={hex}
                      emissive={hex}
                      emissiveIntensity={isCritical ? 0.9 : 0.45}
                      roughness={0.25}
                    />
                  </mesh>
                  {/* Critical Alert Diamond Crown */}
                  {isCritical && (
                    <mesh position={[0, barHeight + 1.25, 0]} rotation={[0, Math.PI / 4, 0]}>
                      <octahedronGeometry args={[1.05, 0]} />
                      <meshStandardMaterial
                        color="#EF4444"
                        emissive="#EF4444"
                        emissiveIntensity={1.1}
                        roughness={0.2}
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
              radius={pipe.leaking ? 0.34 : pipe.kind === 'raw' ? 0.28 : 0.24}
              color={
                pipe.leaking
                  ? '#EF4444'
                  : pipe.kind === 'raw'
                    ? '#2563EB'
                    : '#0EA5E9'
              }
              emissiveIntensity={pipe.leaking ? 0.95 : 0.62}
            />
          ))}
          {/* Highlight Water Tank & Water Treatment sites */}
          {assets
            .filter((a) => a.category === 'water')
            .map((a) => {
              const anchor = resolveAssetAnchor(a);
              return (
                <SitePerimeterFrame
                  key={a.id}
                  x={anchor.x}
                  z={anchor.z}
                  width={anchor.width}
                  depth={anchor.depth}
                  color={a.code === 'WTR-01' ? '#EF4444' : '#0EA5E9'}
                  y={0.24}
                  thickness={0.42}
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
                feeder.kind === 'solar-trunk'
                  ? '#F59E0B'
                  : feeder.kind === 'civic-feed'
                    ? '#10B981'
                    : '#FBBF24'
              }
              emissiveIntensity={0.75}
            />
          ))}
          {/* Illuminated Substation Junction Pylons */}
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
                <meshStandardMaterial color="#475569" roughness={0.4} metalness={0.7} />
              </mesh>
              <mesh position={[0, 5.25, 0]}>
                <octahedronGeometry args={[0.45, 0]} />
                <meshStandardMaterial color="#F59E0B" emissive="#F59E0B" emissiveIntensity={0.95} />
              </mesh>
            </group>
          ))}
          {/* Highlight Solar Plant & Streetlight Zones */}
          {assets
            .filter((a) => a.category === 'energy')
            .map((a) => {
              const anchor = resolveAssetAnchor(a);
              return (
                <SitePerimeterFrame
                  key={a.id}
                  x={anchor.x}
                  z={anchor.z}
                  width={anchor.width}
                  depth={anchor.depth}
                  color="#F59E0B"
                  y={0.24}
                  thickness={0.4}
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
                ? '#10B981'
                : project.status === 'In Progress'
                  ? '#F59E0B'
                  : '#38BDF8';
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
                  thickness={0.44}
                />
                {/* 4 Corner Survey Pylons */}
                {[
                  [-site.width / 2 - 0.5, -site.depth / 2 - 0.5],
                  [site.width / 2 + 0.5, -site.depth / 2 - 0.5],
                  [-site.width / 2 - 0.5, site.depth / 2 + 0.5],
                  [site.width / 2 + 0.5, site.depth / 2 + 0.5],
                ].map(([cx, cz], i) => (
                  <mesh key={i} position={[site.x + cx, 1.5, site.z + cz]}>
                    <cylinderGeometry args={[0.14, 0.14, 3.0, 8]} />
                    <meshStandardMaterial color={siteColor} emissive={siteColor} emissiveIntensity={0.5} />
                  </mesh>
                ))}
                {/* 3D Vertical Progress Monument beside site */}
                <group position={[site.x + site.width / 2 + 1.2, 0.2, site.z]}>
                  {/* Translucent 100% Track */}
                  <mesh position={[0, totalH / 2, 0]}>
                    <boxGeometry args={[0.85, totalH, 0.85]} />
                    <meshStandardMaterial
                      color="#1E293B"
                      transparent
                      opacity={0.35}
                      roughness={0.4}
                    />
                  </mesh>
                  {/* Solid Progress Fill Column */}
                  <mesh position={[0, filledH / 2, 0]}>
                    <boxGeometry args={[0.92, filledH, 0.92]} />
                    <meshStandardMaterial
                      color={siteColor}
                      emissive={siteColor}
                      emissiveIntensity={0.65}
                      roughness={0.25}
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
