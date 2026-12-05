import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import {
  LANDMARK_ANCHORS,
  PLAYGROUND_SPEC,
  resolveAssetAnchor,
  resolveHouseVisualSpec,
  type HousePlotSpec,
} from '../../lib/villageMasterPlan';
import type {
  ConditionLevel,
  ElectricitySupplyStatus,
  InfrastructureAsset,
  WaterSupplyStatus,
} from '../../lib/types';
import type { VillageTextureSet } from './proceduralTextures';

interface VillageBuildingsProps {
  assets: InfrastructureAsset[];
  textures: VillageTextureSet;
  lightingMode: 'day' | 'dusk';
  waterLevelPct: number;
  outageSimulated: boolean;
  onSelectAssetCode: (code: string) => void;
  onHoverAssetCode: (code: string | null) => void;
}

/** Soft contact shadow plane directly beneath any building so nothing ever appears floating */
function ContactShadowPad({
  width,
  depth,
  texture,
}: {
  width: number;
  depth: number;
  texture: THREE.CanvasTexture;
}) {
  return (
    <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
      <planeGeometry args={[width * 1.18, depth * 1.18]} />
      <meshBasicMaterial
        map={texture}
        transparent
        depthWrite={false}
        opacity={0.86}
      />
    </mesh>
  );
}

/** Reusable extruded gable roof geometry */
function useGableRoofGeometry(width: number, depth: number, ridgeHeight: number) {
  const geo = useMemo(() => {
    const hw = width / 2 + 0.35;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, 0);
    shape.lineTo(0, ridgeHeight);
    shape.lineTo(hw, 0);
    shape.closePath();
    const extruded = new THREE.ExtrudeGeometry(shape, {
      depth: depth + 0.65,
      bevelEnabled: false,
    });
    extruded.translate(0, 0, -(depth + 0.65) / 2);
    extruded.computeVertexNormals();
    return extruded;
  }, [width, depth, ridgeHeight]);

  useEffect(() => () => geo.dispose(), [geo]);
  return geo;
}

/** Individual Architectural Village House synced to a unique SQLite HOUSE-XXX record */
const VillageHouse = memo(function VillageHouse({
  spec,
  textures,
  lightingMode,
  outageSimulated,
  condition,
  waterStatus,
  electricityStatus,
  onSelect,
  onHover,
}: {
  spec: HousePlotSpec;
  textures: VillageTextureSet;
  lightingMode: 'day' | 'dusk';
  outageSimulated: boolean;
  condition: ConditionLevel;
  waterStatus: WaterSupplyStatus;
  electricityStatus: ElectricitySupplyStatus;
  onSelect: () => void;
  onHover: (h: boolean) => void;
}) {
  const gableGeo = useGableRoofGeometry(spec.width, spec.depth, 1.45);
  const isDusk = lightingMode === 'dusk';
  const roofTex = spec.roofColor.startsWith('#4') || spec.roofColor.startsWith('#5')
    ? textures.slateRoof
    : textures.terracottaRoof;
  const wallH = spec.height - 1.25;
  const hasPowerOutage = electricityStatus === 'Outage' || (outageSimulated && !spec.hasSolarRoof);
  const hasVoltageDrop = electricityStatus === 'Voltage Drop';
  const litInDusk = isDusk && !hasPowerOutage;
  const winColor = hasPowerOutage
    ? '#1E293B'
    : litInDusk
      ? hasVoltageDrop
        ? '#FCD34D'
        : '#FDE68A'
      : isDusk
        ? '#263344'
        : '#5E85A8';
  const winEmissive = hasPowerOutage ? '#000000' : litInDusk ? '#F59E0B' : '#1E3A5F';
  const winIntensity = hasPowerOutage ? 0 : litInDusk ? (hasVoltageDrop ? 0.45 : 0.95) : 0.1;
  const waterBadgeColor =
    waterStatus === 'Disconnected' || waterStatus === 'Shortage'
      ? '#EF4444'
      : waterStatus === 'Low Pressure'
        ? '#F59E0B'
        : '#38BDF8';
  const elecBadgeColor =
    hasPowerOutage
      ? '#EF4444'
      : hasVoltageDrop
        ? '#F59E0B'
        : condition === 'Critical'
          ? '#EF4444'
          : '#10B981';

  return (
    <group
      position={[spec.x, 0, spec.z]}
      rotation={[0, spec.rotationY, 0]}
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
      <ContactShadowPad width={spec.width + 1.2} depth={spec.depth + 1.4} texture={textures.contactShadow} />

      {/* Residential plot yard pad & low compound garden border */}
      <mesh position={[0, 0.04, 0.35]} receiveShadow>
        <boxGeometry args={[spec.width + 1.2, 0.08, spec.depth + 1.7]} />
        <meshStandardMaterial color="#7B9B61" roughness={0.93} />
      </mesh>
      {/* Low compound side & back walls */}
      <mesh position={[0, 0.32, -(spec.depth / 2 + 0.45)]} castShadow receiveShadow>
        <boxGeometry args={[spec.width + 1.2, 0.56, 0.16]} />
        <meshStandardMaterial color="#D5CCB8" roughness={0.85} />
      </mesh>
      <mesh position={[-(spec.width / 2 + 0.54), 0.32, 0.35]} castShadow receiveShadow>
        <boxGeometry args={[0.16, 0.56, spec.depth + 1.7]} />
        <meshStandardMaterial color="#D5CCB8" roughness={0.85} />
      </mesh>
      <mesh position={[spec.width / 2 + 0.54, 0.32, 0.35]} castShadow receiveShadow>
        <boxGeometry args={[0.16, 0.56, spec.depth + 1.7]} />
        <meshStandardMaterial color="#D5CCB8" roughness={0.85} />
      </mesh>

      {/* Raised stone foundation plinth */}
      <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[spec.width + 0.24, 0.36, spec.depth + 0.24]} />
        <meshStandardMaterial color="#B9B0A0" roughness={0.88} />
      </mesh>

      {/* Main plastered house walls */}
      <mesh position={[0, 0.38 + wallH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[spec.width, wallH, spec.depth]} />
        <meshStandardMaterial color={spec.wallColor} roughness={0.82} metalness={0.02} />
      </mesh>

      {/* Front paneled wood door + entry step */}
      <mesh position={[0, 0.16, spec.depth / 2 + 0.35]} receiveShadow>
        <boxGeometry args={[1.5, 0.22, 0.65]} />
        <meshStandardMaterial color="#C8C1B4" roughness={0.84} />
      </mesh>
      <mesh position={[0, 1.22, spec.depth / 2 + 0.04]}>
        <boxGeometry args={[0.96, 1.68, 0.08]} />
        <meshStandardMaterial color="#73482D" roughness={0.72} />
      </mesh>

      {/* Framed Front & Side Glass Windows */}
      {[-spec.width * 0.3, spec.width * 0.3].map((wx, idx) => (
        <group key={idx} position={[wx, 1.55, spec.depth / 2 + 0.04]}>
          <mesh>
            <boxGeometry args={[1.05, 0.92, 0.08]} />
            <meshStandardMaterial color="#D6CFC2" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0, 0.03]}>
            <boxGeometry args={[0.88, 0.74, 0.05]} />
            <meshStandardMaterial
              color={winColor}
              emissive={winEmissive}
              emissiveIntensity={winIntensity}
              roughness={0.22}
              metalness={0.35}
            />
          </mesh>
        </group>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (spec.width / 2 + 0.03), 1.55, 0]}>
          <boxGeometry args={[0.06, 0.78, 1.1]} />
          <meshStandardMaterial
            color={winColor}
            emissive={winEmissive}
            emissiveIntensity={winIntensity}
            roughness={0.24}
            metalness={0.32}
          />
        </mesh>
      ))}

      {/* Optional Front Veranda Porch */}
      {spec.hasVeranda && (
        <group position={[0, 0, spec.depth / 2 + 0.55]}>
          <mesh position={[0, 2.28, 0]} rotation={[0.14, 0, 0]} castShadow>
            <boxGeometry args={[spec.width - 0.6, 0.1, 1.15]} />
            <meshStandardMaterial map={roofTex} color={spec.roofColor} roughness={0.72} />
          </mesh>
          {[-spec.width * 0.38, spec.width * 0.38].map((px, i) => (
            <mesh key={i} position={[px, 1.2, 0.42]} castShadow>
              <cylinderGeometry args={[0.08, 0.09, 2.1, 8]} />
              <meshStandardMaterial color="#E6DFD2" roughness={0.78} />
            </mesh>
          ))}
        </group>
      )}

      {/* Pitched Architectural Roof (Gable or Hip) */}
      {spec.roofStyle === 'gable' ? (
        <mesh
          geometry={gableGeo}
          position={[0, 0.38 + wallH, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial map={roofTex} color={spec.roofColor} roughness={0.74} />
        </mesh>
      ) : (
        <mesh
          position={[0, 0.38 + wallH + 0.78, 0]}
          rotation={[0, Math.PI / 4, 0]}
          castShadow
          receiveShadow
        >
          <coneGeometry args={[Math.max(spec.width, spec.depth) * 0.76, 1.58, 4]} />
          <meshStandardMaterial map={roofTex} color={spec.roofColor} roughness={0.74} />
        </mesh>
      )}

      {/* Rooftop Net-Metered Solar Array on select homes */}
      {spec.hasSolarRoof && (
        <mesh
          position={[0, 0.38 + wallH + 0.86, 0.75]}
          rotation={[0.38, 0, 0]}
          castShadow
        >
          <boxGeometry args={[2.4, 0.08, 1.35]} />
          <meshStandardMaterial map={textures.solarPanel} roughness={0.28} metalness={0.42} />
        </mesh>
      )}

      {/* Compact Rooftop Utility Status Telemetry Nodes (Water tanklet + Power indicator) */}
      {(waterStatus !== 'Available' || hasPowerOutage || hasVoltageDrop) && (
        <group position={[0, 0.38 + wallH + 1.85, 0]}>
          {waterStatus !== 'Available' && (
            <mesh position={[-0.55, 0, 0]}>
              <cylinderGeometry args={[0.24, 0.24, 0.44, 10]} />
              <meshStandardMaterial
                color={waterBadgeColor}
                emissive={waterBadgeColor}
                emissiveIntensity={0.85}
                roughness={0.25}
              />
            </mesh>
          )}
          {(hasPowerOutage || hasVoltageDrop) && (
            <mesh position={[0.55, 0, 0]}>
              <sphereGeometry args={[0.26, 10, 10]} />
              <meshStandardMaterial
                color={elecBadgeColor}
                emissive={elecBadgeColor}
                emissiveIntensity={1.0}
                roughness={0.25}
              />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
});

/** Smart Village School + Adjacent Fenced Sports Playground (EDU-01) */
function SmartSchoolCampus({
  textures,
  lightingMode,
  onSelect,
  onHover,
}: {
  textures: VillageTextureSet;
  lightingMode: 'day' | 'dusk';
  onSelect: () => void;
  onHover: (h: boolean) => void;
}) {
  const anchor = LANDMARK_ANCHORS.find((a) => a.assetCode === 'SCHOOL-001')!;
  const roofMain = useGableRoofGeometry(17.6, 7.6, 2.0);
  const roofWing = useGableRoofGeometry(6.8, 7.4, 1.7);
  const isDusk = lightingMode === 'dusk';
  const winColor = isDusk ? '#FDE68A' : '#5882A8';
  const winEmissive = isDusk ? '#F59E0B' : '#1E3A5F';
  const winIntensity = isDusk ? 0.85 : 0.16;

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
      {/* Main School Building Campus */}
      <group position={[anchor.x, 0, anchor.z]}>
        <ContactShadowPad width={19.5} depth={15.2} texture={textures.contactShadow} />

        {/* Campus courtyard plaza */}
        <mesh position={[0, 0.06, 0]} receiveShadow>
          <boxGeometry args={[19.2, 0.12, 15.0]} />
          <meshStandardMaterial color="#D6CFC2" roughness={0.88} />
        </mesh>

        {/* Primary 2-Story Academic Wing (North block) */}
        <group position={[0, 0, -2.8]}>
          <mesh position={[0, 2.95, 0]} castShadow receiveShadow>
            <boxGeometry args={[17.2, 5.7, 7.2]} />
            <meshStandardMaterial color="#F1EAD9" roughness={0.78} />
          </mesh>
          {/* Terracotta horizontal floor belt */}
          <mesh position={[0, 2.95, 0]}>
            <boxGeometry args={[17.45, 0.28, 7.45]} />
            <meshStandardMaterial color="#B45A3C" roughness={0.74} />
          </mesh>
          {/* Classroom windows (2 stories × 5 bays) */}
          {[-6.2, -3.1, 0, 3.1, 6.2].map((wx, idx) => (
            <group key={idx}>
              {[1.6, 4.3].map((wy, fIdx) => (
                <mesh key={fIdx} position={[wx, wy, 3.64]}>
                  <boxGeometry args={[1.85, 1.15, 0.08]} />
                  <meshStandardMaterial
                    color={winColor}
                    emissive={winEmissive}
                    emissiveIntensity={winIntensity}
                    roughness={0.22}
                    metalness={0.35}
                  />
                </mesh>
              ))}
            </group>
          ))}
          {/* Main pitched terracotta roof */}
          <mesh geometry={roofMain} position={[0, 5.8, 0]} castShadow receiveShadow>
            <meshStandardMaterial map={textures.terracottaRoof} color="#B45A3C" roughness={0.72} />
          </mesh>
          {/* Entrance portico + School signboard */}
          <mesh position={[0, 3.25, 4.35]} castShadow>
            <boxGeometry args={[5.4, 0.72, 1.8]} />
            <meshStandardMaterial color="#E5DCC9" roughness={0.78} />
          </mesh>
          {[-2.2, 2.2].map((px, i) => (
            <mesh key={i} position={[px, 1.55, 5.05]} castShadow>
              <cylinderGeometry args={[0.18, 0.2, 2.9, 10]} />
              <meshStandardMaterial color="#EFE8DC" roughness={0.76} />
            </mesh>
          ))}
          <mesh position={[0, 3.28, 5.27]}>
            <planeGeometry args={[4.8, 0.82]} />
            <meshStandardMaterial map={textures.schoolSign} roughness={0.42} />
          </mesh>
        </group>

        {/* East Science & Computer Lab Wing (forming L-shape) */}
        <group position={[5.2, 0, 3.3]}>
          <mesh position={[0, 2.0, 0]} castShadow receiveShadow>
            <boxGeometry args={[6.6, 3.8, 6.8]} />
            <meshStandardMaterial color="#EAE1CE" roughness={0.8} />
          </mesh>
          <mesh geometry={roofWing} position={[0, 3.9, 0]} castShadow receiveShadow>
            <meshStandardMaterial map={textures.terracottaRoof} color="#A85237" roughness={0.74} />
          </mesh>
          {/* Rooftop rainwater harvesting cistern */}
          <mesh position={[-1.4, 4.65, 0.8]} castShadow>
            <cylinderGeometry args={[0.85, 0.85, 1.35, 14]} />
            <meshStandardMaterial color="#3882B0" roughness={0.45} metalness={0.2} />
          </mesh>
        </group>

        {/* Courtyard Assembly Lawn & Flagpole */}
        <mesh position={[-3.6, 0.14, 3.4]} receiveShadow>
          <boxGeometry args={[9.2, 0.06, 5.6]} />
          <meshStandardMaterial map={textures.meadowGrass} color="#63904D" roughness={0.92} />
        </mesh>
      </group>

      {/* Adjacent Fenced School Sports Playground */}
      <group position={[PLAYGROUND_SPEC.x, 0, PLAYGROUND_SPEC.z]}>
        {/* Concrete base apron */}
        <mesh position={[0, 0.06, 0]} receiveShadow>
          <boxGeometry args={[PLAYGROUND_SPEC.width, 0.12, PLAYGROUND_SPEC.depth]} />
          <meshStandardMaterial color="#CFC9BD" roughness={0.86} />
        </mesh>
        {/* Multi-sport painted court */}
        <mesh position={[0, 0.14, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[PLAYGROUND_SPEC.width - 1.4, PLAYGROUND_SPEC.depth - 1.6]} />
          <meshStandardMaterial map={textures.sportsCourt} roughness={0.78} />
        </mesh>
        {/* Twin Basketball Hoop Standards */}
        {[-6.8, 6.8].map((hz, i) => (
          <group key={i} position={[0, 0.12, hz]} rotation={[0, i === 0 ? 0 : Math.PI, 0]}>
            <mesh position={[0, 1.7, 0]} castShadow>
              <cylinderGeometry args={[0.09, 0.11, 3.4, 8]} />
              <meshStandardMaterial color="#475569" roughness={0.4} metalness={0.7} />
            </mesh>
            <mesh position={[0, 3.15, 0.35]} castShadow>
              <boxGeometry args={[1.5, 0.95, 0.08]} />
              <meshStandardMaterial color="#F8FAFC" roughness={0.4} />
            </mesh>
            <mesh position={[0, 2.88, 0.68]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.26, 0.04, 8, 16]} />
              <meshStandardMaterial color="#EA580C" roughness={0.35} metalness={0.5} />
            </mesh>
          </group>
        ))}
        {/* Perimeter Sports Fence Posts & Top Rail */}
        {[-PLAYGROUND_SPEC.width / 2, PLAYGROUND_SPEC.width / 2].map((fx, i) => (
          <group key={i}>
            <mesh position={[fx, 1.4, 0]}>
              <boxGeometry args={[0.08, 0.08, PLAYGROUND_SPEC.depth]} />
              <meshStandardMaterial color="#475569" roughness={0.45} metalness={0.6} />
            </mesh>
            {[-8, -4, 0, 4, 8].map((fz, j) => (
              <mesh key={j} position={[fx, 0.85, fz]} castShadow>
                <cylinderGeometry args={[0.06, 0.06, 1.7, 6]} />
                <meshStandardMaterial color="#64748B" roughness={0.45} metalness={0.65} />
              </mesh>
            ))}
          </group>
        ))}
        {/* Spectator Benches on West Sideline */}
        {[-3.2, 3.2].map((bz, idx) => (
          <mesh key={idx} position={[-PLAYGROUND_SPEC.width / 2 + 0.55, 0.42, bz]} castShadow>
            <boxGeometry args={[0.55, 0.44, 2.8]} />
            <meshStandardMaterial color="#8B5E3C" roughness={0.78} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Primary Health & Telemedicine Center — Hospital with Medical Signage & 3D Ambulance (HLT-01) */
function PrimaryHealthCenter({
  textures,
  lightingMode,
  onSelect,
  onHover,
}: {
  textures: VillageTextureSet;
  lightingMode: 'day' | 'dusk';
  onSelect: () => void;
  onHover: (h: boolean) => void;
}) {
  const anchor = LANDMARK_ANCHORS.find((a) => a.assetCode === 'HOSPITAL-001')!;
  const isDusk = lightingMode === 'dusk';
  const winColor = isDusk ? '#E0F2FE' : '#5A89AD';
  const winEmissive = isDusk ? '#38BDF8' : '#0E4A6E';

  return (
    <group
      position={[anchor.x, 0, anchor.z]}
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
      <ContactShadowPad width={18.4} depth={12.8} texture={textures.contactShadow} />

      {/* Paved Medical Campus Apron */}
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <boxGeometry args={[18.2, 0.12, 12.6]} />
        <meshStandardMaterial color="#CFD5DC" roughness={0.84} />
      </mesh>

      {/* Main 2-Story Clinical Wing */}
      <mesh position={[1.4, 3.1, 0.4]} castShadow receiveShadow>
        <boxGeometry args={[13.6, 6.0, 8.8]} />
        <meshStandardMaterial color="#F3F6F9" roughness={0.72} />
      </mesh>
      {/* Clinical Teal Architectural Accent Band & Parapet */}
      <mesh position={[1.4, 6.25, 0.4]} castShadow>
        <boxGeometry args={[14.0, 0.42, 9.2]} />
        <meshStandardMaterial color="#0F766E" roughness={0.55} />
      </mesh>
      <mesh position={[1.4, 3.15, 0.4]}>
        <boxGeometry args={[13.85, 0.25, 9.05]} />
        <meshStandardMaterial color="#148078" roughness={0.58} />
      </mesh>

      {/* Ribbon Hospital Windows (North & South facades) */}
      {[-3.4, -0.4, 2.6, 5.6].map((wx, idx) => (
        <group key={idx}>
          {[1.65, 4.45].map((wy, f) => (
            <group key={f}>
              <mesh position={[wx, wy, -4.04]}>
                <boxGeometry args={[2.1, 1.15, 0.08]} />
                <meshStandardMaterial
                  color={winColor}
                  emissive={winEmissive}
                  emissiveIntensity={isDusk ? 0.9 : 0.18}
                  roughness={0.2}
                  metalness={0.35}
                />
              </mesh>
              <mesh position={[wx, wy, 4.84]}>
                <boxGeometry args={[2.1, 1.15, 0.08]} />
                <meshStandardMaterial
                  color={winColor}
                  emissive={winEmissive}
                  emissiveIntensity={isDusk ? 0.9 : 0.18}
                  roughness={0.2}
                  metalness={0.35}
                />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* East facade clinical windows */}
      {[-1.4, 2.2].map((wz, idx) => (
        <group key={idx}>
          {[1.65, 4.45].map((wy, f) => (
            <mesh key={f} position={[8.24, wy, wz]}>
              <boxGeometry args={[0.08, 1.15, 2.2]} />
              <meshStandardMaterial
                color={winColor}
                emissive={winEmissive}
                emissiveIntensity={isDusk ? 0.9 : 0.18}
                roughness={0.2}
                metalness={0.35}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* Prominent Architectural Hospital Signboard (North & South facades) */}
      <mesh position={[1.4, 5.55, -4.16]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[6.8, 1.4]} />
        <meshStandardMaterial map={textures.hospitalSign} roughness={0.4} />
      </mesh>
      <mesh position={[1.4, 5.55, 4.92]}>
        <planeGeometry args={[6.8, 1.4]} />
        <meshStandardMaterial map={textures.hospitalSign} roughness={0.4} />
      </mesh>

      {/* Sculpted 3D Red Medical Cross Emblem atop the Roofline */}
      <group position={[1.4, 7.65, -3.5]}>
        <mesh castShadow>
          <boxGeometry args={[2.2, 2.2, 0.3]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.18]}>
          <boxGeometry args={[1.45, 0.48, 0.14]} />
          <meshStandardMaterial color="#DC2626" emissive="#DC2626" emissiveIntensity={isDusk ? 0.7 : 0.12} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.18]}>
          <boxGeometry args={[0.48, 1.45, 0.14]} />
          <meshStandardMaterial color="#DC2626" emissive="#DC2626" emissiveIntensity={isDusk ? 0.7 : 0.12} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0, -0.18]}>
          <boxGeometry args={[1.45, 0.48, 0.14]} />
          <meshStandardMaterial color="#DC2626" emissive="#DC2626" emissiveIntensity={isDusk ? 0.7 : 0.12} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0, -0.18]}>
          <boxGeometry args={[0.48, 1.45, 0.14]} />
          <meshStandardMaterial color="#DC2626" emissive="#DC2626" emissiveIntensity={isDusk ? 0.7 : 0.12} roughness={0.4} />
        </mesh>
      </group>

      {/* Covered Ambulance Drop-Off Canopy on West Entrance */}
      <group position={[-6.8, 0, 0.4]}>
        <mesh position={[0, 3.15, 0]} castShadow>
          <boxGeometry args={[4.4, 0.32, 6.2]} />
          <meshStandardMaterial color="#0F766E" roughness={0.5} />
        </mesh>
        {[
          [-1.8, -2.6],
          [-1.8, 2.6],
        ].map(([cx, cz], i) => (
          <mesh key={i} position={[cx, 1.55, cz]} castShadow>
            <cylinderGeometry args={[0.16, 0.18, 3.0, 10]} />
            <meshStandardMaterial color="#E2E8F0" roughness={0.45} metalness={0.4} />
          </mesh>
        ))}

        {/* Detailed Multi-Part 3D Emergency Ambulance parked under canopy */}
        <group position={[0.1, 0.12, 0.2]}>
          <mesh position={[0, 0.9, 0.25]} castShadow>
            <boxGeometry args={[1.85, 1.35, 3.1]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.35} metalness={0.12} />
          </mesh>
          <mesh position={[0, 0.7, -1.65]} castShadow>
            <boxGeometry args={[1.75, 0.95, 1.1]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.35} />
          </mesh>
          {/* Red emergency stripe */}
          <mesh position={[0, 0.78, 0.1]}>
            <boxGeometry args={[1.9, 0.22, 3.5]} />
            <meshStandardMaterial color="#DC2626" roughness={0.4} />
          </mesh>
          {/* Windshield */}
          <mesh position={[0, 0.98, -1.35]} rotation={[0.25, 0, 0]}>
            <boxGeometry args={[1.55, 0.52, 0.5]} />
            <meshStandardMaterial color="#334155" roughness={0.15} metalness={0.5} />
          </mesh>
          {/* Roof emergency light bar */}
          <mesh position={[0, 1.66, -0.7]}>
            <boxGeometry args={[0.9, 0.16, 0.26]} />
            <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={0.6} />
          </mesh>
          {/* 4 Wheels */}
          {[
            [-0.92, -1.4],
            [0.92, -1.4],
            [-0.92, 1.1],
            [0.92, 1.1],
          ].map(([wx, wz], wIdx) => (
            <mesh key={wIdx} position={[wx, 0.32, wz]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.32, 0.32, 0.22, 12]} />
              <meshStandardMaterial color="#1E293B" roughness={0.8} />
            </mesh>
          ))}
        </group>
      </group>

      {/* Rooftop Solar Cold-Chain Battery Unit & HVAC */}
      <mesh position={[4.5, 6.85, 1.2]} castShadow>
        <boxGeometry args={[3.2, 1.0, 2.2]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.55} metalness={0.3} />
      </mesh>
      <mesh position={[0.2, 6.65, 2.1]} rotation={[0.22, 0, 0]} castShadow>
        <boxGeometry args={[4.4, 0.1, 2.1]} />
        <meshStandardMaterial map={textures.solarPanel} roughness={0.3} metalness={0.4} />
      </mesh>
    </group>
  );
}

/** Gram Panchayat & Digital Twin Civic Hub (CIV-01) */
function GramPanchayatHub({
  textures,
  lightingMode,
  onSelect,
  onHover,
}: {
  textures: VillageTextureSet;
  lightingMode: 'day' | 'dusk';
  onSelect: () => void;
  onHover: (h: boolean) => void;
}) {
  const anchor = LANDMARK_ANCHORS.find((a) => a.assetCode === 'PANCHAYAT-001')!;
  const isDusk = lightingMode === 'dusk';

  return (
    <group
      position={[anchor.x, 0, anchor.z]}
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
      <ContactShadowPad width={14.0} depth={10.0} texture={textures.contactShadow} />

      {/* Elevated Sandstone Civic Plaza & Front Steps */}
      <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
        <boxGeometry args={[13.4, 0.48, 9.2]} />
        <meshStandardMaterial color="#D7C7AE" roughness={0.84} />
      </mesh>
      <mesh position={[0, 0.14, 4.9]} receiveShadow>
        <boxGeometry args={[5.4, 0.26, 0.85]} />
        <meshStandardMaterial color="#C8B69B" roughness={0.84} />
      </mesh>

      {/* Main Civic Governance Hall */}
      <mesh position={[0, 2.85, -0.35]} castShadow receiveShadow>
        <boxGeometry args={[11.2, 4.8, 6.4]} />
        <meshStandardMaterial color="#EFE7D8" roughness={0.76} />
      </mesh>

      {/* Double-Height Glazed Digital Twin Atrium Centerpiece */}
      <mesh position={[0, 2.9, 2.88]}>
        <boxGeometry args={[3.8, 4.2, 0.2]} />
        <meshStandardMaterial
          color={isDusk ? '#BAE6FD' : '#4C7A9E'}
          emissive={isDusk ? '#38BDF8' : '#1E3A5F'}
          emissiveIntensity={isDusk ? 0.95 : 0.2}
          roughness={0.18}
          metalness={0.45}
        />
      </mesh>

      {/* 4 Classical Civic Portico Columns & Pediment */}
      {[-3.4, -1.3, 1.3, 3.4].map((cx, idx) => (
        <mesh key={idx} position={[cx, 2.65, 3.85]} castShadow>
          <cylinderGeometry args={[0.2, 0.24, 4.4, 12]} />
          <meshStandardMaterial color="#F4EEE3" roughness={0.72} />
        </mesh>
      ))}
      <mesh position={[0, 5.15, 3.4]} castShadow>
        <boxGeometry args={[8.6, 0.72, 1.9]} />
        <meshStandardMaterial color="#D8C8AE" roughness={0.78} />
      </mesh>
      {/* Roof Cornice & Terracotta Crown */}
      <mesh position={[0, 5.45, -0.35]} castShadow>
        <boxGeometry args={[11.8, 0.45, 7.0]} />
        <meshStandardMaterial color="#B45A3C" roughness={0.7} />
      </mesh>

      {/* Architectural Signboard */}
      <mesh position={[0, 5.18, 4.38]}>
        <planeGeometry args={[5.8, 1.12]} />
        <meshStandardMaterial map={textures.panchayatSign} roughness={0.42} />
      </mesh>

      {/* Rooftop Solar Panels & Broadband/Telemetry Mast */}
      <mesh position={[-2.6, 5.95, -0.6]} rotation={[0.22, 0, 0]} castShadow>
        <boxGeometry args={[3.4, 0.1, 2.0]} />
        <meshStandardMaterial map={textures.solarPanel} roughness={0.28} metalness={0.4} />
      </mesh>
      <group position={[3.6, 5.65, -1.4]}>
        <mesh position={[0, 1.75, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.14, 3.5, 8]} />
          <meshStandardMaterial color="#94A3B8" roughness={0.35} metalness={0.8} />
        </mesh>
        <mesh position={[0, 3.1, 0]}>
          <torusGeometry args={[0.38, 0.05, 8, 16]} />
          <meshStandardMaterial color="#0EA5E9" roughness={0.3} metalness={0.5} />
        </mesh>
      </group>

      {/* Ceremonial Flagpole on Plaza Corner */}
      <group position={[-5.4, 0.48, 3.6]}>
        <mesh position={[0, 3.6, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.08, 7.2, 8]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.3} metalness={0.82} />
        </mesh>
        <mesh position={[0.7, 6.75, 0]}>
          <boxGeometry args={[1.3, 0.26, 0.04]} />
          <meshStandardMaterial color="#EA7C2B" roughness={0.7} />
        </mesh>
        <mesh position={[0.7, 6.49, 0]}>
          <boxGeometry args={[1.3, 0.26, 0.04]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.7} />
        </mesh>
        <mesh position={[0.7, 6.23, 0]}>
          <boxGeometry args={[1.3, 0.26, 0.04]} />
          <meshStandardMaterial color="#1F8A4C" roughness={0.7} />
        </mesh>
      </group>
    </group>
  );
}

/** North Elevated Water Storage Tank — ESR with Live Dynamic Fill Gauge (WTR-01) */
function ElevatedWaterTower({
  textures,
  waterLevelPct,
  onSelect,
  onHover,
}: {
  textures: VillageTextureSet;
  waterLevelPct: number;
  onSelect: () => void;
  onHover: (h: boolean) => void;
}) {
  const anchor = LANDMARK_ANCHORS.find((a) => a.assetCode === 'WATER-TANK-001')!;
  const clampedFill = Math.max(0.15, Math.min(1, waterLevelPct / 100));
  const gaugeHeight = 3.4 * clampedFill;
  const gaugeColor = waterLevelPct < 78 ? '#EF4444' : waterLevelPct < 92 ? '#0EA5E9' : '#10B981';

  return (
    <group
      position={[anchor.x, 0, anchor.z]}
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
      <ContactShadowPad width={11.5} depth={11.5} texture={textures.contactShadow} />

      {/* Fenced Utility Compound Slab */}
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[10.8, 0.16, 10.8]} />
        <meshStandardMaterial color="#C9C5BC" roughness={0.86} />
      </mesh>

      {/* Stepped Octagonal Foundation Plinth */}
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[3.9, 4.3, 0.65, 8]} />
        <meshStandardMaterial color="#A8AEB5" roughness={0.85} />
      </mesh>

      {/* 6 Reinforced Concrete Staging Columns */}
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 2.55, 5.2, Math.sin(a) * 2.55]} castShadow receiveShadow>
            <cylinderGeometry args={[0.28, 0.34, 9.4, 10]} />
            <meshStandardMaterial color="#DCE1E6" roughness={0.82} />
          </mesh>
        );
      })}

      {/* 2 Horizontal Concrete Bracing Ring Beams */}
      {[3.8, 7.2].map((ry, idx) => (
        <mesh key={idx} position={[0, ry, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[2.55, 0.22, 8, 24]} />
          <meshStandardMaterial color="#CFD5DC" roughness={0.82} />
        </mesh>
      ))}

      {/* Central Steel Riser & Outlet Pipe Shaft */}
      <mesh position={[0.35, 5.2, 0]} castShadow>
        <cylinderGeometry args={[0.26, 0.26, 9.5, 10]} />
        <meshStandardMaterial color="#2563EB" roughness={0.42} metalness={0.55} />
      </mesh>
      <mesh position={[-0.45, 5.2, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.22, 9.5, 10]} />
        <meshStandardMaterial color="#0284C7" roughness={0.42} metalness={0.55} />
      </mesh>

      {/* Cantilevered Service Catwalk Platform & Safety Handrail */}
      <mesh position={[0, 9.95, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[4.45, 4.0, 0.42, 24]} />
        <meshStandardMaterial color="#B8C0C8" roughness={0.78} />
      </mesh>
      <mesh position={[0, 10.75, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[4.35, 0.06, 8, 28]} />
        <meshStandardMaterial color="#475569" roughness={0.35} metalness={0.75} />
      </mesh>

      {/* Main Cylindrical Overhead Water Storage Drum */}
      <mesh position={[0, 12.25, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[3.7, 3.7, 4.2, 28]} />
        <meshStandardMaterial color="#EAEFF4" roughness={0.68} />
      </mesh>

      {/* Live Dynamic Water-Level Indicator Collar (Driven by Water Simulator) */}
      <mesh position={[0, 10.45 + gaugeHeight / 2, 0]}>
        <cylinderGeometry args={[3.77, 3.77, gaugeHeight, 28, 1, true]} />
        <meshStandardMaterial
          color={gaugeColor}
          emissive={gaugeColor}
          emissiveIntensity={0.28}
          roughness={0.32}
          transparent
          opacity={0.82}
        />
      </mesh>

      {/* Conical Concrete Dome Roof & Vent Cupola */}
      <mesh position={[0, 15.1, 0]} castShadow>
        <coneGeometry args={[3.95, 1.55, 28]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.72} />
      </mesh>
      <mesh position={[0, 16.05, 0]} castShadow>
        <cylinderGeometry args={[0.55, 0.65, 0.6, 12]} />
        <meshStandardMaterial color="#64748B" roughness={0.5} metalness={0.5} />
      </mesh>

      {/* Adjacent Booster Pump & SCADA Valve House */}
      <group position={[-3.3, 0.16, 3.4]}>
        <mesh position={[0, 1.15, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.1, 2.3, 2.6]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.78} />
        </mesh>
        <mesh position={[0, 2.38, 0]} castShadow>
          <boxGeometry args={[3.35, 0.22, 2.85]} />
          <meshStandardMaterial color="#0284C7" roughness={0.55} />
        </mesh>
      </group>
    </group>
  );
}

/** Water Treatment, Slow-Sand Filtration & Recharge Pond Facility (WTR-02) */
function WaterTreatmentFacility({
  textures,
  onSelect,
  onHover,
}: {
  textures: VillageTextureSet;
  onSelect: () => void;
  onHover: (h: boolean) => void;
}) {
  const anchor = LANDMARK_ANCHORS.find((a) => a.assetCode === 'TREATMENT-001')!;

  return (
    <group
      position={[anchor.x, 0, anchor.z]}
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
      <ContactShadowPad width={17.8} depth={15.2} texture={textures.contactShadow} />

      {/* Concrete Utility Yard Pad */}
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <boxGeometry args={[17.4, 0.12, 14.8]} />
        <meshStandardMaterial color="#CBC7BE" roughness={0.86} />
      </mesh>

      {/* Circular Concrete Clarifier Settling Basin */}
      <group position={[-4.2, 0.12, -3.2]}>
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[3.55, 3.7, 1.44, 28]} />
          <meshStandardMaterial color="#CBD2D9" roughness={0.8} />
        </mesh>
        <mesh position={[0, 1.32, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[3.15, 28]} />
          <meshStandardMaterial map={textures.waterSurface} roughness={0.18} metalness={0.15} />
        </mesh>
        {/* Rotating steel scraper bridge */}
        <mesh position={[0, 1.62, 0]} rotation={[0, 0.55, 0]} castShadow>
          <boxGeometry args={[6.9, 0.22, 0.75]} />
          <meshStandardMaterial color="#475569" roughness={0.42} metalness={0.72} />
        </mesh>
        <mesh position={[0, 1.85, 0]} castShadow>
          <cylinderGeometry args={[0.42, 0.42, 0.9, 12]} />
          <meshStandardMaterial color="#0284C7" roughness={0.4} metalness={0.45} />
        </mesh>
      </group>

      {/* Dual Slow-Sand Filtration Basins */}
      {[-4.2, -4.2].map((bx, idx) => (
        <group key={idx} position={[bx + (idx === 0 ? -1.8 : 1.8), 0.12, 3.8]}>
          <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
            <boxGeometry args={[3.2, 1.1, 4.6]} />
            <meshStandardMaterial color="#CBD2D9" roughness={0.82} />
          </mesh>
          <mesh position={[0, 1.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.7, 4.1]} />
            <meshStandardMaterial map={textures.waterSurface} color="#4AAED6" roughness={0.22} metalness={0.1} />
          </mesh>
        </group>
      ))}

      {/* Chlorination & Filtration Pump House */}
      <group position={[3.6, 0.12, -3.5]}>
        <mesh position={[0, 1.75, 0]} castShadow receiveShadow>
          <boxGeometry args={[6.2, 3.5, 4.4]} />
          <meshStandardMaterial color="#ECEAE4" roughness={0.78} />
        </mesh>
        <mesh position={[0, 3.65, 0]} castShadow>
          <boxGeometry args={[6.6, 0.32, 4.8]} />
          <meshStandardMaterial color="#0369A1" roughness={0.55} />
        </mesh>
        {/* External pressurized blue manifold pipes */}
        <mesh position={[-3.3, 1.1, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.18, 0.18, 1.2, 10]} />
          <meshStandardMaterial color="#0284C7" roughness={0.35} metalness={0.55} />
        </mesh>
      </group>

      {/* Stone-Embanked Community Recharge Pond */}
      <group position={[3.6, 0.12, 3.4]}>
        <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
          <boxGeometry args={[6.6, 0.5, 6.0]} />
          <meshStandardMaterial color="#B9AD98" roughness={0.88} />
        </mesh>
        <mesh position={[0, 0.48, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[5.6, 5.0]} />
          <meshStandardMaterial map={textures.waterSurface} color="#2882A8" roughness={0.16} metalness={0.15} />
        </mesh>
      </group>
    </group>
  );
}

/** Community Solar Microgrid Power Plant — 16 Tilted PV Racks + Inverter Cabin (ENG-01) */
function CommunitySolarPlant({
  textures,
  onSelect,
  onHover,
}: {
  textures: VillageTextureSet;
  onSelect: () => void;
  onHover: (h: boolean) => void;
}) {
  const anchor = LANDMARK_ANCHORS.find((a) => a.assetCode === 'SOLAR-001')!;
  const rows = [-4.6, -1.6, 1.4, 4.4];
  const cols = [-6.8, -2.8, 1.2, 5.2];

  return (
    <group
      position={[anchor.x, 0, anchor.z]}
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
      <ContactShadowPad width={20.2} depth={15.8} texture={textures.contactShadow} />

      {/* Compacted Gravel Utility Pad */}
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <boxGeometry args={[19.8, 0.12, 15.2]} />
        <meshStandardMaterial color="#C8C4BA" roughness={0.9} />
      </mesh>

      {/* 16 Tilted Crystalline Solar PV Array Tables */}
      {rows.map((rz, rIdx) =>
        cols.map((cx, cIdx) => {
          // Leave bottom-right corner clear for inverter substation cabin
          if (rIdx === 3 && cIdx === 3) return null;
          return (
            <group key={`${rIdx}-${cIdx}`} position={[cx, 0.12, rz]}>
              {/* Steel mounting legs */}
              {[-1.2, 1.2].map((lx, i) => (
                <mesh key={i} position={[lx, 0.72, 0]} castShadow>
                  <cylinderGeometry args={[0.06, 0.08, 1.4, 6]} />
                  <meshStandardMaterial color="#64748B" roughness={0.4} metalness={0.75} />
                </mesh>
              ))}
              {/* Tilted PV module frame & crystalline cell surface */}
              <mesh position={[0, 1.48, 0]} rotation={[0.42, 0, 0]} castShadow receiveShadow>
                <boxGeometry args={[3.35, 0.1, 2.05]} />
                <meshStandardMaterial
                  map={textures.solarPanel}
                  roughness={0.22}
                  metalness={0.48}
                />
              </mesh>
            </group>
          );
        }),
      )}

      {/* Inverter & LiFePO4 Battery Storage Substation Cabin */}
      <group position={[6.5, 0.12, 4.6]}>
        <mesh position={[0, 1.35, 0]} castShadow receiveShadow>
          <boxGeometry args={[4.4, 2.7, 3.2]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.62} metalness={0.18} />
        </mesh>
        <mesh position={[0, 2.78, 0]} castShadow>
          <boxGeometry args={[4.7, 0.2, 3.5]} />
          <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.5} />
        </mesh>
        {/* Amber high-voltage status accent band */}
        <mesh position={[0, 2.35, 1.62]}>
          <boxGeometry args={[3.8, 0.24, 0.05]} />
          <meshStandardMaterial color="#D97706" roughness={0.45} />
        </mesh>
      </group>

      {/* Perimeter Fence Corner Posts & Wire Rails */}
      {[
        [-9.7, -7.4],
        [9.7, -7.4],
        [-9.7, 7.4],
        [9.7, 7.4],
      ].map(([fx, fz], idx) => (
        <mesh key={idx} position={[fx, 0.85, fz]} castShadow>
          <cylinderGeometry args={[0.08, 0.08, 1.6, 6]} />
          <meshStandardMaterial color="#64748B" roughness={0.45} metalness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

/** 11kV Distribution Transformer Substation (ELC-01) with porcelain HV bushings & live status beacon */
function TransformerSubstation({
  textures,
  outageSimulated,
  onSelect,
  onHover,
}: {
  textures: VillageTextureSet;
  outageSimulated: boolean;
  onSelect: () => void;
  onHover: (h: boolean) => void;
}) {
  const anchor = LANDMARK_ANCHORS.find((a) => a.assetCode === 'TRANSFORMER-001')!;
  const statusColor = outageSimulated ? '#EF4444' : '#F59E0B';

  return (
    <group
      position={[anchor.x, 0, anchor.z]}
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
      <ContactShadowPad width={9.4} depth={8.0} texture={textures.contactShadow} />
      {/* Reinforced Concrete Substation Pad */}
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[8.8, 0.16, 7.4]} />
        <meshStandardMaterial color="#C6C4BC" roughness={0.86} />
      </mesh>
      {/* Twin 250kVA Finned Oil-Cooled Transformer Tanks */}
      {[-1.8, 1.4].map((tx, i) => (
        <group key={i} position={[tx, 0.16, -0.5]}>
          <mesh position={[0, 1.35, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.1, 2.5, 1.8]} />
            <meshStandardMaterial color="#475569" roughness={0.42} metalness={0.62} />
          </mesh>
          {/* Cooling radiator fins */}
          {[-0.65, 0, 0.65].map((fz, fi) => (
            <mesh key={fi} position={[0, 1.35, fz]} castShadow>
              <boxGeometry args={[2.38, 1.9, 0.14]} />
              <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.68} />
            </mesh>
          ))}
          {/* Top conservator drum */}
          <mesh position={[0, 2.9, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.34, 0.34, 1.65, 12]} />
            <meshStandardMaterial color="#64748B" roughness={0.4} metalness={0.65} />
          </mesh>
          {/* 3 Porcelain HV Bushings */}
          {[-0.55, 0, 0.55].map((bx, bi) => (
            <mesh key={bi} position={[bx, 3.05, 0.55]} castShadow>
              <cylinderGeometry args={[0.09, 0.14, 0.95, 10]} />
              <meshStandardMaterial color="#9A3412" roughness={0.35} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Switchgear Control & Metering Cabinet */}
      <mesh position={[0, 1.2, 2.15]} castShadow receiveShadow>
        <boxGeometry args={[3.4, 2.1, 1.2]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.58} metalness={0.22} />
      </mesh>
      {/* Live Grid / Outage Telemetry Beacon */}
      <mesh position={[0, 2.65, 2.15]}>
        <sphereGeometry args={[0.32, 14, 12]} />
        <meshStandardMaterial
          color={statusColor}
          emissive={statusColor}
          emissiveIntensity={outageSimulated ? 1.5 : 0.65}
          roughness={0.25}
        />
      </mesh>
      {/* Perimeter Steel Fence Posts */}
      {[
        [-4.2, -3.5],
        [4.2, -3.5],
        [-4.2, 3.5],
        [4.2, 3.5],
      ].map(([fx, fz], idx) => (
        <mesh key={idx} position={[fx, 0.95, fz]} castShadow>
          <cylinderGeometry args={[0.07, 0.07, 1.8, 6]} />
          <meshStandardMaterial color="#64748B" roughness={0.4} metalness={0.75} />
        </mesh>
      ))}
    </group>
  );
}

/** Solid Waste Segregation & Composting Center (WST-01) */
function WasteCompostingCenter({
  textures,
  onSelect,
  onHover,
}: {
  textures: VillageTextureSet;
  onSelect: () => void;
  onHover: (h: boolean) => void;
}) {
  const anchor = LANDMARK_ANCHORS.find((a) => a.assetCode === 'WASTE-001')!;
  return (
    <group
      position={[anchor.x, 0, anchor.z]}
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
      <ContactShadowPad width={11.4} depth={9.0} texture={textures.contactShadow} />
      {/* Paved Sorting Compound */}
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[10.8, 0.16, 8.4]} />
        <meshStandardMaterial color="#CBC6BC" roughness={0.86} />
      </mesh>
      {/* Open-Truss Material Recovery Facility (MRF) Pavilion */}
      <group position={[-1.8, 0.16, -0.5]}>
        {[-2.8, 2.8].map((px, i) =>
          [-2.2, 2.2].map((pz, j) => (
            <mesh key={`${i}-${j}`} position={[px, 1.8, pz]} castShadow>
              <cylinderGeometry args={[0.1, 0.12, 3.6, 8]} />
              <meshStandardMaterial color="#475569" roughness={0.45} metalness={0.65} />
            </mesh>
          )),
        )}
        <mesh position={[0, 3.72, 0]} rotation={[0.08, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[6.4, 0.16, 5.2]} />
          <meshStandardMaterial color="#0F766E" roughness={0.55} metalness={0.25} />
        </mesh>
        {/* 3 Color-Coded Segregation Bays: Wet Organic (Green), Dry Recyclable (Blue), Residual (Amber) */}
        {[
          { x: -1.8, color: '#16A34A' },
          { x: 0, color: '#0284C7' },
          { x: 1.8, color: '#D97706' },
        ].map((bay, idx) => (
          <mesh key={idx} position={[bay.x, 0.65, 0]} castShadow>
            <boxGeometry args={[1.45, 1.3, 2.6]} />
            <meshStandardMaterial color={bay.color} roughness={0.62} />
          </mesh>
        ))}
      </group>
      {/* Twin Brick NADEP Organic Composting Beds */}
      {[-1.6, 1.6].map((bz, idx) => (
        <group key={idx} position={[3.3, 0.16, bz]}>
          <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.8, 0.9, 2.2]} />
            <meshStandardMaterial color="#B45A3C" roughness={0.84} />
          </mesh>
          <mesh position={[0, 0.92, 0]}>
            <boxGeometry args={[2.3, 0.12, 1.75]} />
            <meshStandardMaterial color="#5C4430" roughness={0.95} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Stormwater Drainage Retention & Culvert Basin (DRN-01) */
function StormwaterDrainageBasin({
  textures,
  onSelect,
  onHover,
}: {
  textures: VillageTextureSet;
  onSelect: () => void;
  onHover: (h: boolean) => void;
}) {
  const anchor = LANDMARK_ANCHORS.find((a) => a.assetCode === 'DRAINAGE-001')!;
  return (
    <group
      position={[anchor.x, 0, anchor.z]}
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
      <ContactShadowPad width={8.8} depth={6.8} texture={textures.contactShadow} />
      {/* Concrete Retention Basin Walls */}
      <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[8.2, 0.7, 6.2]} />
        <meshStandardMaterial color="#AEB5BC" roughness={0.85} />
      </mesh>
      {/* Stormwater Surface */}
      <mesh position={[0, 0.72, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[7.0, 5.0]} />
        <meshStandardMaterial map={textures.waterSurface} color="#2F7DA3" roughness={0.2} metalness={0.14} />
      </mesh>
      {/* Culvert Headwall & Steel Trash-Rack Gate */}
      <mesh position={[3.8, 1.15, 0]} castShadow>
        <boxGeometry args={[0.75, 1.9, 3.2]} />
        <meshStandardMaterial color="#CBD2D9" roughness={0.8} />
      </mesh>
      <mesh position={[3.35, 0.85, 0]}>
        <boxGeometry args={[0.14, 1.1, 2.2]} />
        <meshStandardMaterial color="#475569" roughness={0.4} metalness={0.75} />
      </mesh>
    </group>
  );
}

/** Category-styled architectural building for any custom user-added Infrastructure assets created via CRUD */
function CustomAssetPavilion({
  asset,
  index,
  textures,
  onSelect,
  onHover,
}: {
  asset: InfrastructureAsset;
  index: number;
  textures: VillageTextureSet;
  onSelect: () => void;
  onHover: (h: boolean) => void;
}) {
  const anchor = resolveAssetAnchor(asset, index);
  const roofAccent =
    asset.category === 'water'
      ? '#0284C7'
      : asset.category === 'energy'
        ? '#D97706'
        : asset.category === 'healthcare'
          ? '#DC2626'
          : asset.category === 'education'
            ? '#B45A3C'
            : asset.category === 'waste'
              ? '#15803D'
              : '#0F766E';
  return (
    <group
      position={[anchor.x, 0, anchor.z]}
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
      <ContactShadowPad width={7.2} depth={7.2} texture={textures.contactShadow} />
      <mesh position={[0, 0.15, 0]} receiveShadow>
        <boxGeometry args={[6.8, 0.3, 6.8]} />
        <meshStandardMaterial color="#D6CFC2" roughness={0.85} />
      </mesh>
      <mesh position={[0, 2.0, 0]} castShadow receiveShadow>
        <boxGeometry args={[5.4, 3.4, 5.2]} />
        <meshStandardMaterial color="#ECE6DA" roughness={0.78} />
      </mesh>
      <mesh position={[0, 3.85, 0]} castShadow>
        <boxGeometry args={[5.9, 0.36, 5.7]} />
        <meshStandardMaterial color={roofAccent} roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.5, 2.64]}>
        <boxGeometry args={[1.1, 2.0, 0.08]} />
        <meshStandardMaterial color="#6A4830" roughness={0.72} />
      </mesh>
      {[-1.7, 1.7].map((wx, idx) => (
        <mesh key={idx} position={[wx, 2.1, 2.64]}>
          <boxGeometry args={[1.15, 1.0, 0.08]} />
          <meshStandardMaterial color="#5A89AD" roughness={0.24} metalness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

export function VillageBuildings({
  assets,
  textures,
  lightingMode,
  waterLevelPct,
  outageSimulated,
  onSelectAssetCode,
  onHoverAssetCode,
}: VillageBuildingsProps) {
  const knownCodes = useMemo(() => new Set(LANDMARK_ANCHORS.map((a) => a.assetCode)), []);
  const assetByCode = useMemo(() => {
    const map = new Map<string, InfrastructureAsset>();
    assets.forEach((a) => map.set(a.code, a));
    return map;
  }, [assets]);

  const housingAssets = useMemo(
    () => assets.filter((a) => a.category === 'housing'),
    [assets],
  );
  const customAssets = useMemo(
    () => assets.filter((a) => !knownCodes.has(a.code) && a.category !== 'housing'),
    [assets, knownCodes],
  );

  const transformerAsset = assetByCode.get('TRANSFORMER-001');
  const transformerOutage =
    outageSimulated || transformerAsset?.electricityStatus === 'Outage';

  return (
    <group name="village-architecture">
      {/* Individual SQLite-Backed Residential Houses (HOUSE-001..HOUSE-016 + newly added houses) */}
      <group name="residential-neighborhoods">
        {housingAssets.map((asset, idx) => {
          const spec = resolveHouseVisualSpec(asset, idx);
          return (
            <VillageHouse
              key={asset.code}
              spec={spec}
              textures={textures}
              lightingMode={lightingMode}
              outageSimulated={outageSimulated}
              condition={asset.condition}
              waterStatus={asset.waterStatus}
              electricityStatus={asset.electricityStatus}
              onSelect={() => onSelectAssetCode(asset.code)}
              onHover={(h) => onHoverAssetCode(h ? asset.code : null)}
            />
          );
        })}
      </group>

      {/* Civic & Institutional Core (rendered strictly if present in SQLite) */}
      {assetByCode.has('SCHOOL-001') && (
        <SmartSchoolCampus
          textures={textures}
          lightingMode={lightingMode}
          onSelect={() => onSelectAssetCode('SCHOOL-001')}
          onHover={(h) => onHoverAssetCode(h ? 'SCHOOL-001' : null)}
        />
      )}

      {assetByCode.has('HOSPITAL-001') && (
        <PrimaryHealthCenter
          textures={textures}
          lightingMode={lightingMode}
          onSelect={() => onSelectAssetCode('HOSPITAL-001')}
          onHover={(h) => onHoverAssetCode(h ? 'HOSPITAL-001' : null)}
        />
      )}

      {assetByCode.has('PANCHAYAT-001') && (
        <GramPanchayatHub
          textures={textures}
          lightingMode={lightingMode}
          onSelect={() => onSelectAssetCode('PANCHAYAT-001')}
          onHover={(h) => onHoverAssetCode(h ? 'PANCHAYAT-001' : null)}
        />
      )}

      {/* Water, Energy, Drainage & Waste Utility Facilities */}
      {assetByCode.has('WATER-TANK-001') && (
        <ElevatedWaterTower
          textures={textures}
          waterLevelPct={waterLevelPct}
          onSelect={() => onSelectAssetCode('WATER-TANK-001')}
          onHover={(h) => onHoverAssetCode(h ? 'WATER-TANK-001' : null)}
        />
      )}

      {assetByCode.has('TREATMENT-001') && (
        <WaterTreatmentFacility
          textures={textures}
          onSelect={() => onSelectAssetCode('TREATMENT-001')}
          onHover={(h) => onHoverAssetCode(h ? 'TREATMENT-001' : null)}
        />
      )}

      {assetByCode.has('SOLAR-001') && (
        <CommunitySolarPlant
          textures={textures}
          onSelect={() => onSelectAssetCode('SOLAR-001')}
          onHover={(h) => onHoverAssetCode(h ? 'SOLAR-001' : null)}
        />
      )}

      {assetByCode.has('TRANSFORMER-001') && (
        <TransformerSubstation
          textures={textures}
          outageSimulated={transformerOutage}
          onSelect={() => onSelectAssetCode('TRANSFORMER-001')}
          onHover={(h) => onHoverAssetCode(h ? 'TRANSFORMER-001' : null)}
        />
      )}

      {assetByCode.has('WASTE-001') && (
        <WasteCompostingCenter
          textures={textures}
          onSelect={() => onSelectAssetCode('WASTE-001')}
          onHover={(h) => onHoverAssetCode(h ? 'WASTE-001' : null)}
        />
      )}

      {assetByCode.has('DRAINAGE-001') && (
        <StormwaterDrainageBasin
          textures={textures}
          onSelect={() => onSelectAssetCode('DRAINAGE-001')}
          onHover={(h) => onHoverAssetCode(h ? 'DRAINAGE-001' : null)}
        />
      )}

      {/* Any Custom Non-Housing Assets Added via Infrastructure CRUD */}
      {customAssets.map((asset, idx) => (
        <CustomAssetPavilion
          key={asset.code}
          asset={asset}
          index={idx}
          textures={textures}
          onSelect={() => onSelectAssetCode(asset.code)}
          onHover={(h) => onHoverAssetCode(h ? asset.code : null)}
        />
      ))}
    </group>
  );
}
