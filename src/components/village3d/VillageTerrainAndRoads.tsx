import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  COMMUNITY_PARK_SPEC,
  DRAINAGE_CHANNELS,
  ELECTRICITY_POLES,
  ENTRANCE_GATE_SPEC,
  FARM_PLOTS,
  MASTER_PLAN_TREES,
  ROAD_SEGMENTS,
  ROUNDABOUT_SPEC,
  STREETLIGHTS,
  type RoadSegmentSpec,
} from '../../lib/villageMasterPlan';
import type { VillageTextureSet } from './proceduralTextures';

interface VillageTerrainAndRoadsProps {
  textures: VillageTextureSet;
  lightingMode: 'day' | 'dusk';
  outageSimulated: boolean;
  onSelectAssetCode: (code: string) => void;
  onHoverAssetCode: (code: string | null) => void;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function computeTerrainElevation(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  if (dist <= 78) return 0;
  const t = Math.min(1, (dist - 78) / 110);
  const hill =
    (Math.sin(x * 0.032) * Math.cos(z * 0.028) * 3.8 +
      Math.sin((x + z) * 0.02) * 2.2 +
      3.2) *
    t *
    t;
  const southCorridor = z > 50 && Math.abs(x) < 18 ? 0.15 : 1;
  return hill * southCorridor;
}

/** Procedural terrain mesh with flat master-plan plateau and gentle natural rolling hills outside radius 76m */
function NaturalTerrain({ textures }: { textures: VillageTextureSet }) {
  const geo = useMemo(() => {
    const plane = new THREE.PlaneGeometry(460, 460, 48, 48);
    plane.rotateX(-Math.PI / 2);
    const pos = plane.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, computeTerrainElevation(x, z));
    }
    plane.computeVertexNormals();
    return plane;
  }, []);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <mesh geometry={geo} receiveShadow name="village-terrain">
      <meshStandardMaterial
        map={textures.meadowGrass}
        roughness={0.94}
        metalness={0.0}
      />
    </mesh>
  );
}

/** Architectural geospatial topographic contour rings & perimeter survey boundary markers */
function TopographicSurveyOverlay({ lightingMode }: { lightingMode: 'day' | 'dusk' }) {
  const { contourGeo, boundaryGeo } = useMemo(() => {
    // Concentric terrain-hugging topographic survey rings around the village perimeter
    const contourPts: number[] = [];
    const radii = [74, 88, 104, 122, 142];
    const segments = 96;
    for (const r of radii) {
      for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        const x0 = Math.cos(a0) * r;
        const z0 = Math.sin(a0) * r;
        const x1 = Math.cos(a1) * r;
        const z1 = Math.sin(a1) * r;
        contourPts.push(
          x0,
          computeTerrainElevation(x0, z0) + 0.08,
          z0,
          x1,
          computeTerrainElevation(x1, z1) + 0.08,
          z1,
        );
      }
    }
    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute('position', new THREE.Float32BufferAttribute(contourPts, 3));

    // Cadastral master-plan boundary square (-70..70) + 10m survey datum ticks
    const bPts: number[] = [];
    const b = 70;
    const y = 0.09;
    bPts.push(-b, y, -b, b, y, -b);
    bPts.push(b, y, -b, b, y, b);
    bPts.push(b, y, b, -b, y, b);
    bPts.push(-b, y, b, -b, y, -b);

    for (let t = -60; t <= 60; t += 10) {
      const tick = t % 20 === 0 ? 2.4 : 1.2;
      // North & South ticks
      bPts.push(t, y, -b, t, y, -b - tick);
      bPts.push(t, y, b, t, y, b + tick);
      // West & East ticks
      bPts.push(-b, y, t, -b - tick, y, t);
      bPts.push(b, y, t, b + tick, y, t);
    }

    const boundGeo = new THREE.BufferGeometry();
    boundGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPts, 3));

    return { contourGeo: cGeo, boundaryGeo: boundGeo };
  }, []);

  useEffect(() => {
    return () => {
      contourGeo.dispose();
      boundaryGeo.dispose();
    };
  }, [contourGeo, boundaryGeo]);

  const contourColor = lightingMode === 'day' ? '#5A6748' : '#7E8F6B';
  const boundaryColor = lightingMode === 'day' ? '#D87943' : '#E28852';

  return (
    <group name="topographic-survey-overlay">
      <lineSegments geometry={contourGeo}>
        <lineBasicMaterial color={contourColor} transparent opacity={lightingMode === 'day' ? 0.34 : 0.42} />
      </lineSegments>
      <lineSegments geometry={boundaryGeo}>
        <lineBasicMaterial color={boundaryColor} transparent opacity={0.55} />
      </lineSegments>
    </group>
  );
}

/** Single road segment with raised concrete sidewalks and properly tiled asphalt markings */
function RoadSegmentMesh({
  seg,
  textures,
  onSelect,
  onHover,
}: {
  seg: RoadSegmentSpec;
  textures: VillageTextureSet;
  onSelect: () => void;
  onHover: (hovering: boolean) => void;
}) {
  const width = seg.maxX - seg.minX;
  const depth = seg.maxZ - seg.minZ;
  const cx = (seg.minX + seg.maxX) / 2;
  const cz = (seg.minZ + seg.maxZ) / 2;
  const length = seg.orientation === 'ns' ? depth : width;
  const isMain = seg.kind === 'main';

  const roadTex = useMemo(() => {
    const clone = (isMain ? textures.asphaltMain : textures.asphaltRes).clone();
    clone.needsUpdate = true;
    clone.wrapS = THREE.RepeatWrapping;
    clone.wrapT = THREE.RepeatWrapping;
    clone.repeat.set(1, Math.max(1, length / 12));
    return clone;
  }, [textures, isMain, length]);

  useEffect(() => () => roadTex.dispose(), [roadTex]);

  const ySidewalk = isMain ? 0.045 : 0.032;
  const yAsphalt = isMain ? 0.07 : 0.055;

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(true);
      }}
      onPointerOut={() => onHover(false)}
    >
      {/* Concrete sidewalk apron / curb base */}
      {seg.hasSidewalk && (
        <mesh position={[cx, ySidewalk / 2, cz]} receiveShadow>
          <boxGeometry args={[width, ySidewalk, depth]} />
          <meshStandardMaterial
            map={textures.concreteSidewalk}
            color="#D4D0C7"
            roughness={0.86}
            metalness={0.02}
          />
        </mesh>
      )}

      {/* Asphalt carriageway */}
      <mesh
        position={[cx, yAsphalt, cz]}
        rotation={[-Math.PI / 2, 0, seg.orientation === 'ew' ? Math.PI / 2 : 0]}
        receiveShadow
      >
        <planeGeometry args={[seg.roadWidth, length]} />
        <meshStandardMaterial
          map={roadTex}
          roughness={0.82}
          metalness={0.04}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>
    </group>
  );
}

/** Zebra crosswalk stripes at major roundabout approaches */
function Crosswalks() {
  const crossings: Array<{ x: number; z: number; rotY: number }> = [
    { x: 0, z: 10.6, rotY: 0 },
    { x: 0, z: -10.6, rotY: 0 },
    { x: 10.6, z: 0, rotY: Math.PI / 2 },
    { x: -10.6, z: 0, rotY: Math.PI / 2 },
    { x: 0, z: 43.2, rotY: 0 },
  ];

  return (
    <group>
      {crossings.map((c, idx) => (
        <group key={idx} position={[c.x, 0.088, c.z]} rotation={[0, c.rotY, 0]}>
          {[-2.2, -1.32, -0.44, 0.44, 1.32, 2.2].map((sx, sIdx) => (
            <mesh key={sIdx} position={[sx, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.46, 2.1]} />
              <meshStandardMaterial color="#F1F5F9" roughness={0.7} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** Central Landscaped Village Roundabout */
function CentralRoundabout({
  textures,
  onSelect,
}: {
  textures: VillageTextureSet;
  onSelect: () => void;
}) {
  return (
    <group
      position={[ROUNDABOUT_SPEC.x, 0, ROUNDABOUT_SPEC.z]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      {/* Outer concrete curb apron */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <cylinderGeometry args={[ROUNDABOUT_SPEC.outerRadius + 1.1, ROUNDABOUT_SPEC.outerRadius + 1.1, 0.08, 40]} />
        <meshStandardMaterial color="#D4D0C7" roughness={0.86} />
      </mesh>
      {/* Circular asphalt surface */}
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <cylinderGeometry args={[ROUNDABOUT_SPEC.outerRadius, ROUNDABOUT_SPEC.outerRadius, 0.04, 40]} />
        <meshStandardMaterial color="#3A4049" roughness={0.82} />
      </mesh>
      {/* Inner sandstone curb ring */}
      <mesh position={[0, 0.19, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[ROUNDABOUT_SPEC.islandRadius + 0.3, ROUNDABOUT_SPEC.islandRadius + 0.35, 0.32, 32]} />
        <meshStandardMaterial color="#D6C8B2" roughness={0.84} />
      </mesh>
      {/* Landscaped green island */}
      <mesh position={[0, 0.36, 0]} receiveShadow>
        <cylinderGeometry args={[ROUNDABOUT_SPEC.islandRadius - 0.1, ROUNDABOUT_SPEC.islandRadius, 0.12, 32]} />
        <meshStandardMaterial map={textures.meadowGrass} color="#5D8C4A" roughness={0.9} />
      </mesh>
      {/* Ornamental flower border ring (flat horizontal around island) */}
      <mesh position={[0, 0.44, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.55, 0.24, 10, 28]} />
        <meshStandardMaterial color="#C87A45" roughness={0.85} />
      </mesh>
      {/* Central village heritage plinth & ornamental banyan tree */}
      <mesh position={[0, 0.68, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.1, 1.35, 0.65, 16]} />
        <meshStandardMaterial color="#E6DCCB" roughness={0.78} />
      </mesh>
      <mesh position={[0, 2.0, 0]} castShadow>
        <cylinderGeometry args={[0.26, 0.42, 2.1, 10]} />
        <meshStandardMaterial color="#6A4E3A" roughness={0.9} />
      </mesh>
      <mesh position={[0, 3.65, 0]} castShadow>
        <dodecahedronGeometry args={[1.95, 1]} />
        <meshStandardMaterial color="#4A7A42" roughness={0.88} />
      </mesh>
      <mesh position={[0.9, 3.15, 0.5]} castShadow>
        <dodecahedronGeometry args={[1.15, 1]} />
        <meshStandardMaterial color="#598A4E" roughness={0.88} />
      </mesh>
      <mesh position={[-0.85, 3.2, -0.45]} castShadow>
        <dodecahedronGeometry args={[1.1, 1]} />
        <meshStandardMaterial color="#3F6E39" roughness={0.88} />
      </mesh>
    </group>
  );
}

/** Grand South Village Entrance Archway + Village Bus Shelter */
function VillageEntranceGateway({
  textures,
  onSelect,
  onHover,
}: {
  textures: VillageTextureSet;
  onSelect: () => void;
  onHover: (hovering: boolean) => void;
}) {
  const { z, leftPillarX, rightPillarX, archHeight, busShelterX, busShelterZ } = ENTRANCE_GATE_SPEC;
  const spanWidth = rightPillarX - leftPillarX + 2.2;

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(true);
      }}
      onPointerOut={() => onHover(false)}
    >
      {/* Left & Right Architectural Masonry Pillars */}
      {[leftPillarX, rightPillarX].map((px, idx) => (
        <group key={idx} position={[px, 0, z]}>
          {/* Stepped sandstone base */}
          <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.8, 0.9, 1.8]} />
            <meshStandardMaterial color="#CBB99E" roughness={0.86} />
          </mesh>
          {/* Main plastered column */}
          <mesh position={[0, 3.1, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.3, 4.6, 1.3]} />
            <meshStandardMaterial color="#EFE8DC" roughness={0.78} />
          </mesh>
          {/* Terracotta horizontal accent band */}
          <mesh position={[0, 4.9, 0]} castShadow>
            <boxGeometry args={[1.55, 0.35, 1.55]} />
            <meshStandardMaterial color="#B45A3C" roughness={0.72} />
          </mesh>
          {/* Finial cap */}
          <mesh position={[0, 5.75, 0]} castShadow>
            <boxGeometry args={[1.72, 0.5, 1.72]} />
            <meshStandardMaterial color="#D8C8AE" roughness={0.8} />
          </mesh>
          {/* Ornamental dome finial */}
          <mesh position={[0, 6.45, 0]} castShadow>
            <sphereGeometry args={[0.52, 16, 12]} />
            <meshStandardMaterial color="#B45A3C" roughness={0.6} metalness={0.08} />
          </mesh>
          {/* Flanking planter boxes */}
          <mesh position={[idx === 0 ? -1.45 : 1.45, 0.35, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.2, 0.7, 1.4]} />
            <meshStandardMaterial color="#C8B69B" roughness={0.85} />
          </mesh>
          <mesh position={[idx === 0 ? -1.45 : 1.45, 0.85, 0]} castShadow>
            <dodecahedronGeometry args={[0.55, 0]} />
            <meshStandardMaterial color="#4D7E43" roughness={0.88} />
          </mesh>
        </group>
      ))}

      {/* Overhead Archway Beam & Village Nameplate */}
      <group position={[0, archHeight + 0.15, z]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[spanWidth, 1.42, 1.16]} />
          <meshStandardMaterial color="#ECE5D8" roughness={0.76} />
        </mesh>
        {/* Terracotta coping roof ridge */}
        <mesh position={[0, 0.86, 0]} castShadow>
          <boxGeometry args={[spanWidth + 0.5, 0.34, 1.5]} />
          <meshStandardMaterial color="#B45A3C" roughness={0.72} />
        </mesh>
        {/* South-facing entrance sign */}
        <mesh position={[0, 0, 0.6]}>
          <planeGeometry args={[9.2, 1.2]} />
          <meshStandardMaterial map={textures.entranceSign} roughness={0.42} />
        </mesh>
        {/* North-facing sign */}
        <mesh position={[0, 0, -0.6]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[9.2, 1.2]} />
          <meshStandardMaterial map={textures.entranceSign} roughness={0.42} />
        </mesh>
      </group>

      {/* Village Solar Bus Shelter on East Sidewalk */}
      <group position={[busShelterX, 0, busShelterZ]}>
        <mesh position={[0, 0.1, 0]} receiveShadow>
          <boxGeometry args={[3.4, 0.2, 5.2]} />
          <meshStandardMaterial color="#D4D0C7" roughness={0.85} />
        </mesh>
        {/* Rear glass & steel panel */}
        <mesh position={[1.25, 1.45, 0]} castShadow>
          <boxGeometry args={[0.14, 2.5, 4.4]} />
          <meshStandardMaterial color="#6D8CA6" roughness={0.25} metalness={0.3} transparent opacity={0.75} />
        </mesh>
        {/* 4 Support columns */}
        {[
          [-1.1, -2.0],
          [-1.1, 2.0],
          [1.2, -2.0],
          [1.2, 2.0],
        ].map(([cx, cz], i) => (
          <mesh key={i} position={[cx, 1.45, cz]} castShadow>
            <cylinderGeometry args={[0.08, 0.08, 2.6, 8]} />
            <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.7} />
          </mesh>
        ))}
        {/* Sloped solar canopy roof */}
        <mesh position={[0, 2.85, 0]} rotation={[0, 0, -0.1]} castShadow>
          <boxGeometry args={[3.1, 0.14, 4.9]} />
          <meshStandardMaterial map={textures.solarPanel} roughness={0.32} metalness={0.35} />
        </mesh>
        {/* Passenger bench */}
        <mesh position={[0.65, 0.62, 0]} castShadow>
          <boxGeometry args={[0.65, 0.12, 3.2]} />
          <meshStandardMaterial color="#8B5E3C" roughness={0.78} />
        </mesh>
      </group>
    </group>
  );
}

/** SW Landscaped Community Park & Gazebo */
function CommunityGardenPark({ textures }: { textures: VillageTextureSet }) {
  const { x, z, width, depth } = COMMUNITY_PARK_SPEC;
  return (
    <group position={[x, 0, z]}>
      {/* Lush park lawn pad */}
      <mesh position={[0, 0.05, 0]} receiveShadow>
        <boxGeometry args={[width, 0.1, depth]} />
        <meshStandardMaterial map={textures.meadowGrass} color="#61914C" roughness={0.92} />
      </mesh>
      {/* Stone walking paths (N-S & E-W) */}
      <mesh position={[0, 0.11, 0]} receiveShadow>
        <boxGeometry args={[1.9, 0.04, depth - 0.8]} />
        <meshStandardMaterial color="#D7CFC2" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.11, 0]} receiveShadow>
        <boxGeometry args={[width - 0.8, 0.04, 1.9]} />
        <meshStandardMaterial color="#D7CFC2" roughness={0.85} />
      </mesh>
      {/* Central Octagonal Garden Gazebo */}
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2.5, 2.7, 0.24, 8]} />
        <meshStandardMaterial color="#D5C8B3" roughness={0.82} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 1.9, 1.45, Math.sin(a) * 1.9]} castShadow>
            <cylinderGeometry args={[0.1, 0.1, 2.3, 8]} />
            <meshStandardMaterial color="#7C5438" roughness={0.78} />
          </mesh>
        );
      })}
      <mesh position={[0, 3.1, 0]} castShadow>
        <coneGeometry args={[2.9, 1.3, 8]} />
        <meshStandardMaterial map={textures.terracottaRoof} color="#B45A3C" roughness={0.75} />
      </mesh>
      {/* Corner landscaped flower beds */}
      {[
        [-4.2, -3.6],
        [4.2, -3.6],
        [-4.2, 3.6],
        [4.2, 3.6],
      ].map(([fx, fz], idx) => (
        <group key={idx} position={[fx, 0.16, fz]}>
          <mesh castShadow>
            <boxGeometry args={[3.2, 0.18, 2.6]} />
            <meshStandardMaterial color="#6D5742" roughness={0.92} />
          </mesh>
          <mesh position={[0, 0.18, 0]}>
            <boxGeometry args={[2.7, 0.2, 2.1]} />
            <meshStandardMaterial color={idx % 2 === 0 ? '#D48A47' : '#C96857'} roughness={0.88} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Organized Terraced Agricultural Fields + Drip-Irrigation Pump Shed */
function AgriculturalFields({
  textures,
  onSelect,
  onHover,
}: {
  textures: VillageTextureSet;
  onSelect: () => void;
  onHover: (hovering: boolean) => void;
}) {
  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(true);
      }}
      onPointerOut={() => onHover(false)}
    >
      {FARM_PLOTS.map((plot) => {
        const tex =
          plot.cropTone === 'emerald'
            ? textures.farmEmerald
            : plot.cropTone === 'lime'
              ? textures.farmLime
              : plot.cropTone === 'wheat'
                ? textures.farmWheat
                : textures.farmOrchard;
        return (
          <group key={plot.id} position={[plot.x, 0, plot.z]}>
            {/* Raised earthen field bund */}
            <mesh position={[0, 0.1, 0]} receiveShadow>
              <boxGeometry args={[plot.width + 0.9, 0.2, plot.depth + 0.9]} />
              <meshStandardMaterial color="#8A7656" roughness={0.95} />
            </mesh>
            {/* Cultivated furrowed crop surface */}
            <mesh
              position={[0, 0.22, 0]}
              rotation={[-Math.PI / 2, 0, plot.furrowAxis === 'z' ? Math.PI / 2 : 0]}
              receiveShadow
            >
              <planeGeometry args={[plot.furrowAxis === 'z' ? plot.depth : plot.width, plot.furrowAxis === 'z' ? plot.width : plot.depth]} />
              <meshStandardMaterial map={tex} roughness={0.92} />
            </mesh>
            {/* Narrow irrigation water channel along south edge */}
            <mesh position={[0, 0.16, plot.depth / 2 + 0.2]}>
              <boxGeometry args={[plot.width, 0.08, 0.35]} />
              <meshStandardMaterial map={textures.waterSurface} roughness={0.22} metalness={0.1} />
            </mesh>
          </group>
        );
      })}

      {/* Cooperative Drip-Irrigation Pump Shed */}
      <group position={[9.5, 0, -48.5]}>
        <mesh position={[0, 1.3, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.4, 2.6, 2.8]} />
          <meshStandardMaterial color="#E6DDD0" roughness={0.82} />
        </mesh>
        <mesh position={[0, 2.95, 0]} rotation={[0, 0, 0.12]} castShadow>
          <boxGeometry args={[3.9, 0.18, 3.2]} />
          <meshStandardMaterial map={textures.solarPanel} roughness={0.35} metalness={0.3} />
        </mesh>
        <mesh position={[0, 0.9, 1.42]}>
          <boxGeometry args={[1.0, 1.8, 0.08]} />
          <meshStandardMaterial color="#5B6B7C" roughness={0.55} metalness={0.3} />
        </mesh>
      </group>
    </group>
  );
}

/** High-performance InstancedMesh multi-part trees (trunk + layered crowns with subtle tint/scale variance) */
function InstancedVillageTrees() {
  const trunkRef = useRef<THREE.InstancedMesh | null>(null);
  const crownLowRef = useRef<THREE.InstancedMesh | null>(null);
  const crownHighRef = useRef<THREE.InstancedMesh | null>(null);
  const count = MASTER_PLAN_TREES.length;

  useEffect(() => {
    if (!trunkRef.current || !crownLowRef.current || !crownHighRef.current) return;

    MASTER_PLAN_TREES.forEach((tree, i) => {
      const s = tree.scale;
      const isCypress = tree.variant === 'cypress';

      // Trunk
      _dummy.position.set(tree.x, 1.15 * s, tree.z);
      _dummy.rotation.set(0, (i * 1.17) % (Math.PI * 2), 0);
      _dummy.scale.set(s * (isCypress ? 0.65 : 0.9), s * (isCypress ? 1.0 : 1.05), s * (isCypress ? 0.65 : 0.9));
      _dummy.updateMatrix();
      trunkRef.current!.setMatrixAt(i, _dummy.matrix);

      // Lower / main foliage crown
      _dummy.position.set(tree.x, (isCypress ? 2.75 : 2.95) * s, tree.z);
      _dummy.scale.set(
        s * (isCypress ? 0.65 : tree.variant === 'banyan' ? 1.55 : 1.25),
        s * (isCypress ? 1.75 : 1.1),
        s * (isCypress ? 0.65 : tree.variant === 'banyan' ? 1.55 : 1.25),
      );
      _dummy.updateMatrix();
      crownLowRef.current!.setMatrixAt(i, _dummy.matrix);
      _color.set(tree.tintHex);
      crownLowRef.current!.setColorAt(i, _color);

      // Upper offset crown tuft for natural architectural silhouette
      _dummy.position.set(
        tree.x + (isCypress ? 0 : Math.cos(i) * 0.45 * s),
        (isCypress ? 4.2 : 3.95) * s,
        tree.z + (isCypress ? 0 : Math.sin(i) * 0.45 * s),
      );
      _dummy.scale.set(
        s * (isCypress ? 0.44 : 0.9),
        s * (isCypress ? 1.2 : 0.82),
        s * (isCypress ? 0.44 : 0.9),
      );
      _dummy.updateMatrix();
      crownHighRef.current!.setMatrixAt(i, _dummy.matrix);
      _color.set(tree.tintHex).offsetHSL(0.01, 0.03, 0.04);
      crownHighRef.current!.setColorAt(i, _color);
    });

    trunkRef.current.instanceMatrix.needsUpdate = true;
    crownLowRef.current.instanceMatrix.needsUpdate = true;
    crownHighRef.current.instanceMatrix.needsUpdate = true;
    if (crownLowRef.current.instanceColor) crownLowRef.current.instanceColor.needsUpdate = true;
    if (crownHighRef.current.instanceColor) crownHighRef.current.instanceColor.needsUpdate = true;
    trunkRef.current.computeBoundingSphere();
    crownLowRef.current.computeBoundingSphere();
    crownHighRef.current.computeBoundingSphere();
  }, [count]);

  return (
    <group name="village-trees">
      <instancedMesh ref={trunkRef} args={[undefined, undefined, count]} castShadow receiveShadow frustumCulled={false}>
        <cylinderGeometry args={[0.18, 0.3, 2.3, 7]} />
        <meshStandardMaterial color="#6A4F3B" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={crownLowRef} args={[undefined, undefined, count]} castShadow receiveShadow frustumCulled={false}>
        <dodecahedronGeometry args={[1.35, 1]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={crownHighRef} args={[undefined, undefined, count]} castShadow frustumCulled={false}>
        <dodecahedronGeometry args={[1.05, 1]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.84} />
      </instancedMesh>
    </group>
  );
}

/** Instanced Solar LED Streetlights along Main Avenue, Collector & Residential Streets */
function InstancedStreetlights({
  lightingMode,
  outageSimulated,
  onSelect,
  onHover,
}: {
  lightingMode: 'day' | 'dusk';
  outageSimulated: boolean;
  onSelect: () => void;
  onHover: (hovering: boolean) => void;
}) {
  const poleRef = useRef<THREE.InstancedMesh | null>(null);
  const armRef = useRef<THREE.InstancedMesh | null>(null);
  const lampRef = useRef<THREE.InstancedMesh | null>(null);
  const panelRef = useRef<THREE.InstancedMesh | null>(null);
  const count = STREETLIGHTS.length;

  useEffect(() => {
    if (!poleRef.current || !armRef.current || !lampRef.current || !panelRef.current) return;

    STREETLIGHTS.forEach((sl, i) => {
      const dirX = Math.sin(sl.rotationY);
      const dirZ = Math.cos(sl.rotationY);

      _dummy.position.set(sl.x, 2.75, sl.z);
      _dummy.rotation.set(0, sl.rotationY, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      poleRef.current!.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(sl.x + dirX * 0.65, 5.45, sl.z + dirZ * 0.65);
      _dummy.rotation.set(0, sl.rotationY, 0);
      _dummy.updateMatrix();
      armRef.current!.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(sl.x + dirX * 1.15, 5.38, sl.z + dirZ * 1.15);
      _dummy.rotation.set(0, sl.rotationY, 0);
      _dummy.updateMatrix();
      lampRef.current!.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(sl.x, 5.75, sl.z);
      _dummy.rotation.set(0.25, sl.rotationY, 0);
      _dummy.updateMatrix();
      panelRef.current!.setMatrixAt(i, _dummy.matrix);
    });

    poleRef.current.instanceMatrix.needsUpdate = true;
    armRef.current.instanceMatrix.needsUpdate = true;
    lampRef.current.instanceMatrix.needsUpdate = true;
    panelRef.current.instanceMatrix.needsUpdate = true;
    poleRef.current.computeBoundingSphere();
    armRef.current.computeBoundingSphere();
    lampRef.current.computeBoundingSphere();
    panelRef.current.computeBoundingSphere();
  }, [count]);

  const isDusk = lightingMode === 'dusk';
  const lampColor = outageSimulated ? '#94A3B8' : isDusk ? '#FEF08A' : '#E2E8F0';
  const lampEmissive = outageSimulated ? '#EF4444' : isDusk ? '#FDE047' : '#94A3B8';
  const lampIntensity = outageSimulated ? 0.25 : isDusk ? 2.4 : 0.25;

  return (
    <group
      name="village-streetlights"
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(true);
      }}
      onPointerOut={() => onHover(false)}
    >
      <instancedMesh ref={poleRef} args={[undefined, undefined, count]} castShadow frustumCulled={false}>
        <cylinderGeometry args={[0.06, 0.11, 5.5, 8]} />
        <meshStandardMaterial color="#64748B" roughness={0.38} metalness={0.72} />
      </instancedMesh>
      <instancedMesh ref={armRef} args={[undefined, undefined, count]} frustumCulled={false}>
        <boxGeometry args={[0.1, 0.08, 1.35]} />
        <meshStandardMaterial color="#64748B" roughness={0.38} metalness={0.72} />
      </instancedMesh>
      <instancedMesh ref={lampRef} args={[undefined, undefined, count]} frustumCulled={false}>
        <boxGeometry args={[0.32, 0.1, 0.56]} />
        <meshStandardMaterial
          color={lampColor}
          emissive={lampEmissive}
          emissiveIntensity={lampIntensity}
          roughness={0.3}
        />
      </instancedMesh>
      <instancedMesh ref={panelRef} args={[undefined, undefined, count]} frustumCulled={false}>
        <boxGeometry args={[0.58, 0.06, 0.42]} />
        <meshStandardMaterial color="#1B3A6B" roughness={0.32} metalness={0.4} />
      </instancedMesh>
    </group>
  );
}

/** 11kV Distribution Electricity Utility Poles with Steel Crossarms & Ceramic Insulators */
function UtilityElectricityPoles({
  outageSimulated,
  onSelect,
  onHover,
}: {
  outageSimulated: boolean;
  onSelect: () => void;
  onHover: (hovering: boolean) => void;
}) {
  return (
    <group
      name="electricity-utility-poles"
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(true);
      }}
      onPointerOut={() => onHover(false)}
    >
      {ELECTRICITY_POLES.map((pole) => (
        <group key={pole.id} position={[pole.x, 0, pole.z]} rotation={[0, pole.rotationY, 0]}>
          {/* Tapered spun concrete utility mast */}
          <mesh position={[0, 3.6, 0]} castShadow>
            <cylinderGeometry args={[0.1, 0.16, 7.2, 8]} />
            <meshStandardMaterial color="#94A3B8" roughness={0.82} />
          </mesh>
          {/* Steel crossarm */}
          <mesh position={[0, 6.75, 0]} castShadow>
            <boxGeometry args={[1.65, 0.12, 0.14]} />
            <meshStandardMaterial color="#475569" roughness={0.4} metalness={0.7} />
          </mesh>
          {/* 3 Porcelain HV insulators */}
          {[-0.65, 0, 0.65].map((ix, idx) => (
            <mesh key={idx} position={[ix, 6.95, 0]}>
              <cylinderGeometry args={[0.07, 0.09, 0.24, 8]} />
              <meshStandardMaterial
                color={outageSimulated ? '#EF4444' : '#B45309'}
                emissive={outageSimulated ? '#EF4444' : '#000000'}
                emissiveIntensity={outageSimulated ? 0.7 : 0}
                roughness={0.35}
              />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** Roadside Precast Concrete Stormwater Drainage Channels & Cast-Iron Grates */
function RoadsideDrainageChannels({
  textures,
  onSelect,
  onHover,
}: {
  textures: VillageTextureSet;
  onSelect: () => void;
  onHover: (hovering: boolean) => void;
}) {
  return (
    <group
      name="stormwater-drainage-channels"
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(true);
      }}
      onPointerOut={() => onHover(false)}
    >
      {DRAINAGE_CHANNELS.map((ch) => {
        const sx = ch.orientation === 'ns' ? ch.width : ch.length;
        const sz = ch.orientation === 'ns' ? ch.length : ch.width;
        return (
          <group key={ch.id} position={[ch.x, 0.05, ch.z]}>
            {/* Concrete channel surround */}
            <mesh receiveShadow>
              <boxGeometry args={[sx, 0.09, sz]} />
              <meshStandardMaterial color="#8F979E" roughness={0.85} />
            </mesh>
            {/* Water flow trough inset */}
            <mesh position={[0, 0.055, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[ch.orientation === 'ns' ? ch.width * 0.56 : ch.length - 0.8, ch.orientation === 'ns' ? ch.length - 0.8 : ch.width * 0.56]} />
              <meshStandardMaterial map={textures.waterSurface} color="#3B82A6" roughness={0.28} metalness={0.12} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

export function VillageTerrainAndRoads({
  textures,
  lightingMode,
  outageSimulated,
  onSelectAssetCode,
  onHoverAssetCode,
}: VillageTerrainAndRoadsProps) {
  return (
    <group name="terrain-and-infrastructure">
      <NaturalTerrain textures={textures} />
      <TopographicSurveyOverlay lightingMode={lightingMode} />

      {/* Connected Road Network */}
      {ROAD_SEGMENTS.map((seg) => (
        <RoadSegmentMesh
          key={seg.id}
          seg={seg}
          textures={textures}
          onSelect={() => onSelectAssetCode('ROAD-001')}
          onHover={(h) => onHoverAssetCode(h ? 'ROAD-001' : null)}
        />
      ))}

      <RoadsideDrainageChannels
        textures={textures}
        onSelect={() => onSelectAssetCode('DRAINAGE-001')}
        onHover={(h) => onHoverAssetCode(h ? 'DRAINAGE-001' : null)}
      />

      <Crosswalks />
      <CentralRoundabout textures={textures} onSelect={() => onSelectAssetCode('ROAD-001')} />

      <VillageEntranceGateway
        textures={textures}
        onSelect={() => onSelectAssetCode('ROAD-001')}
        onHover={(h) => onHoverAssetCode(h ? 'ROAD-001' : null)}
      />

      <CommunityGardenPark textures={textures} />

      <AgriculturalFields
        textures={textures}
        onSelect={() => onSelectAssetCode('FARM-001')}
        onHover={(h) => onHoverAssetCode(h ? 'FARM-001' : null)}
      />

      <InstancedVillageTrees />

      <InstancedStreetlights
        lightingMode={lightingMode}
        outageSimulated={outageSimulated}
        onSelect={() => onSelectAssetCode('STREETLIGHT-001')}
        onHover={(h) => onHoverAssetCode(h ? 'STREETLIGHT-001' : null)}
      />

      <UtilityElectricityPoles
        outageSimulated={outageSimulated}
        onSelect={() => onSelectAssetCode('TRANSFORMER-001')}
        onHover={(h) => onHoverAssetCode(h ? 'TRANSFORMER-001' : null)}
      />
    </group>
  );
}
