import type {
  DevelopmentProject,
  InfrastructureAsset,
  VillageSnapshot,
  WaterSimulationResult,
} from './types';

export type DigitalTwinMode = 'normal' | 'health' | 'water' | 'energy' | 'projects';

export interface BoxFootprint {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  blocksWalkthrough: boolean;
}

export interface RoadSegmentSpec {
  id: string;
  kind: 'main' | 'residential' | 'service';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  roadWidth: number;
  hasSidewalk: boolean;
  orientation: 'ns' | 'ew';
}

export interface HousePlotSpec {
  id: string;
  ward: 'NW' | 'SW';
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotationY: number;
  wallColor: string;
  roofColor: string;
  roofStyle: 'gable' | 'hip';
  hasSolarRoof: boolean;
  hasVeranda: boolean;
}

export interface LandmarkAnchor {
  assetCode: string;
  zoneName: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  focusY: number;
  cameraOffset: [number, number, number];
  blocksWalkthrough: boolean;
}

export interface PipeSegmentSpec {
  id: string;
  label: string;
  points: Array<[number, number, number]>;
  kind: 'raw' | 'riser' | 'distribution';
  leaking?: boolean;
}

export interface PowerFeederSpec {
  id: string;
  label: string;
  points: Array<[number, number, number]>;
  kind: 'solar-trunk' | 'civic-feed' | 'residential-solar';
}

export interface StreetlightSpec {
  id: string;
  x: number;
  z: number;
  rotationY: number;
}

export interface TreeSpec {
  x: number;
  z: number;
  scale: number;
  variant: 'neem' | 'banyan' | 'cypress';
  tintHex: string;
}

export interface FarmPlotSpec {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  cropTone: 'emerald' | 'lime' | 'wheat' | 'orchard';
  furrowAxis: 'x' | 'z';
}

export interface WalkthroughSpawn {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface AssetInspectorMetric {
  label: string;
  value: string;
  tone?: 'default' | 'good' | 'warn' | 'critical' | 'accent';
}

export const VILLAGE_BOUNDS = {
  minX: -62,
  maxX: 62,
  minZ: -60,
  maxZ: 60,
} as const;

export const ROUNDABOUT_SPEC = {
  x: 0,
  z: 0,
  outerRadius: 9.2,
  asphaltInnerRadius: 4.5,
  islandRadius: 4.2,
} as const;

/** Architectural Isometric Default View — low-angle spatial depth framing entire master plan */
export const DEFAULT_ISOMETRIC_CAMERA = {
  position: [78, 43, 76] as [number, number, number],
  target: [5, 2.0, -2] as [number, number, number],
  fov: 38,
};

/** Street-level walkthrough starts on the South Main Avenue looking north through the Village Entrance Gate */
export const WALKTHROUGH_SPAWN: WalkthroughSpawn = {
  x: 0,
  y: 2.1,
  z: 55.0,
  yaw: 0,
  pitch: -0.03,
};

/** Connected multi-tier road network */
export const ROAD_SEGMENTS: RoadSegmentSpec[] = [
  {
    id: 'road-main-ns',
    kind: 'main',
    minX: -4.5,
    maxX: 4.5,
    minZ: -56,
    maxZ: 58,
    roadWidth: 6.4,
    hasSidewalk: true,
    orientation: 'ns',
  },
  {
    id: 'road-collector-ew',
    kind: 'main',
    minX: -54,
    maxX: 56,
    minZ: -4.5,
    maxZ: 4.5,
    roadWidth: 6.4,
    hasSidewalk: true,
    orientation: 'ew',
  },
  {
    id: 'road-west-res-ns',
    kind: 'residential',
    minX: -29.5,
    maxX: -24.5,
    minZ: -39,
    maxZ: 40,
    roadWidth: 4.2,
    hasSidewalk: true,
    orientation: 'ns',
  },
  {
    id: 'road-nw-lane-ew',
    kind: 'residential',
    minX: -48,
    maxX: -4.5,
    minZ: -22.2,
    maxZ: -18.2,
    roadWidth: 3.6,
    hasSidewalk: false,
    orientation: 'ew',
  },
  {
    id: 'road-sw-lane-ew',
    kind: 'residential',
    minX: -48,
    maxX: -4.5,
    minZ: 18.2,
    maxZ: 22.2,
    roadWidth: 3.6,
    hasSidewalk: false,
    orientation: 'ew',
  },
  {
    id: 'road-east-service-ns',
    kind: 'service',
    minX: 33.5,
    maxX: 38.0,
    minZ: -39,
    maxZ: 40,
    roadWidth: 4.0,
    hasSidewalk: false,
    orientation: 'ns',
  },
];

export interface UtilityPoleSpec {
  id: string;
  x: number;
  z: number;
  rotationY: number;
}

export interface DrainageChannelSpec {
  id: string;
  x: number;
  z: number;
  width: number;
  length: number;
  orientation: 'ns' | 'ew';
}

export const LANDMARK_ANCHORS: LandmarkAnchor[] = [
  {
    assetCode: 'WTR-01',
    zoneName: 'NW Water Utility Zone',
    x: -14.5,
    z: -31.5,
    width: 11.0,
    depth: 11.0,
    height: 16.5,
    focusY: 7.5,
    cameraOffset: [21, 14, 22],
    blocksWalkthrough: true,
  },
  {
    assetCode: 'WTR-02',
    zoneName: 'East Water Treatment & Recharge Zone',
    x: 49.5,
    z: 14.0,
    width: 17.5,
    depth: 15.0,
    height: 5.5,
    focusY: 2.5,
    cameraOffset: [-20, 15, 22],
    blocksWalkthrough: true,
  },
  {
    assetCode: 'EDU-01',
    zoneName: 'NE Education Campus & Playground',
    x: 19.5,
    z: -29.0,
    width: 19.0,
    depth: 15.0,
    height: 8.2,
    focusY: 4.0,
    cameraOffset: [-20, 16, 25],
    blocksWalkthrough: true,
  },
  {
    assetCode: 'HLT-01',
    zoneName: 'East Healthcare Zone',
    x: 19.5,
    z: 13.5,
    width: 18.0,
    depth: 12.5,
    height: 8.0,
    focusY: 3.8,
    cameraOffset: [-20, 14, 22],
    blocksWalkthrough: true,
  },
  {
    assetCode: 'CIV-01',
    zoneName: 'Central Civic & Panchayat Plaza',
    x: 16.5,
    z: -11.5,
    width: 13.5,
    depth: 9.5,
    height: 7.5,
    focusY: 3.5,
    cameraOffset: [-18, 13, 21],
    blocksWalkthrough: true,
  },
  {
    assetCode: 'ENG-01',
    zoneName: 'SE Clean Energy Solar Zone',
    x: 19.5,
    z: 33.5,
    width: 20.0,
    depth: 15.5,
    height: 4.5,
    focusY: 2.2,
    cameraOffset: [22, 16, 22],
    blocksWalkthrough: true,
  },
  {
    assetCode: 'ELC-01',
    zoneName: 'East 11kV Distribution Transformer Substation',
    x: 47.0,
    z: -10.5,
    width: 9.0,
    depth: 7.6,
    height: 5.2,
    focusY: 2.6,
    cameraOffset: [-18, 13, 20],
    blocksWalkthrough: true,
  },
  {
    assetCode: 'WST-01',
    zoneName: 'SW Solid Waste Segregation & Composting Center',
    x: -46.5,
    z: 46.5,
    width: 11.0,
    depth: 8.6,
    height: 5.2,
    focusY: 2.5,
    cameraOffset: [20, 14, 20],
    blocksWalkthrough: true,
  },
  {
    assetCode: 'DRN-01',
    zoneName: 'SW Stormwater Drainage & Culvert Basin',
    x: -23.0,
    z: 46.5,
    width: 8.4,
    depth: 6.4,
    height: 3.0,
    focusY: 1.5,
    cameraOffset: [18, 12, 18],
    blocksWalkthrough: true,
  },
  {
    assetCode: 'HSG-01',
    zoneName: 'SW & NW Residential Neighborhoods',
    x: -14.5,
    z: 11.5,
    width: 15.0,
    depth: 9.0,
    height: 6.0,
    focusY: 3.0,
    cameraOffset: [22, 16, 22],
    blocksWalkthrough: false,
  },
  {
    assetCode: 'AGR-01',
    zoneName: 'North Cooperative Farmlands',
    x: 22.0,
    z: -48.5,
    width: 24.0,
    depth: 10.0,
    height: 3.8,
    focusY: 1.5,
    cameraOffset: [-22, 18, 24],
    blocksWalkthrough: false,
  },
  {
    assetCode: 'RDS-01',
    zoneName: 'South Village Entrance & Main Avenue',
    x: 0,
    z: 46.5,
    width: 14.5,
    depth: 4.5,
    height: 6.8,
    focusY: 3.2,
    cameraOffset: [16, 10, 19],
    blocksWalkthrough: false,
  },
  {
    assetCode: 'ENG-02',
    zoneName: 'Main Avenue Smart Streetlight Corridor',
    x: 6.0,
    z: 24.0,
    width: 2.8,
    depth: 2.8,
    height: 6.5,
    focusY: 3.5,
    cameraOffset: [16, 11, 16],
    blocksWalkthrough: false,
  },
];

/** Utility 11kV Distribution Electricity Poles along primary corridors */
export const ELECTRICITY_POLES: UtilityPoleSpec[] = [
  { id: 'ep-1', x: 6.2, z: 36, rotationY: 0 },
  { id: 'ep-2', x: 6.2, z: 22, rotationY: 0 },
  { id: 'ep-3', x: 6.2, z: 10, rotationY: 0 },
  { id: 'ep-4', x: 6.2, z: -10, rotationY: 0 },
  { id: 'ep-5', x: 6.2, z: -24, rotationY: 0 },
  { id: 'ep-6', x: 18, z: 6.0, rotationY: Math.PI / 2 },
  { id: 'ep-7', x: 32, z: 6.0, rotationY: Math.PI / 2 },
  { id: 'ep-8', x: 39.2, z: -6.5, rotationY: 0 },
  { id: 'ep-9', x: 39.2, z: 12, rotationY: 0 },
  { id: 'ep-10', x: 39.2, z: 28, rotationY: 0 },
  { id: 'ep-11', x: -12, z: 6.0, rotationY: Math.PI / 2 },
  { id: 'ep-12', x: -23.5, z: 6.0, rotationY: Math.PI / 2 },
  { id: 'ep-13', x: -23.5, z: -12, rotationY: 0 },
  { id: 'ep-14', x: -23.5, z: 24, rotationY: 0 },
];

/** Roadside Stormwater Drainage Channels & Grated Culverts along Main Avenue & Collector */
export const DRAINAGE_CHANNELS: DrainageChannelSpec[] = [
  { id: 'drn-main-w-south', x: -4.85, z: 28.0, width: 0.65, length: 34.0, orientation: 'ns' },
  { id: 'drn-main-e-south', x: 4.85, z: 28.0, width: 0.65, length: 34.0, orientation: 'ns' },
  { id: 'drn-main-w-north', x: -4.85, z: -26.0, width: 0.65, length: 30.0, orientation: 'ns' },
  { id: 'drn-main-e-north', x: 4.85, z: -26.0, width: 0.65, length: 30.0, orientation: 'ns' },
  { id: 'drn-coll-s-west', x: -29.0, z: 4.85, width: 0.6, length: 36.0, orientation: 'ew' },
  { id: 'drn-coll-s-east', x: 29.0, z: 4.85, width: 0.6, length: 36.0, orientation: 'ew' },
];

/** School Playground & Community Park footprints (non-building zones that keep clear of roads & buildings) */
export const PLAYGROUND_SPEC = {
  id: 'school-playground',
  x: 49.0,
  z: -28.0,
  width: 16.0,
  depth: 18.0,
} as const;

export const COMMUNITY_PARK_SPEC = {
  id: 'sw-community-park',
  x: -14.5,
  z: 32.0,
  width: 15.0,
  depth: 14.0,
} as const;

export const ENTRANCE_GATE_SPEC = {
  z: 46.5,
  leftPillarX: -5.4,
  rightPillarX: 5.4,
  pillarSize: 1.45,
  archHeight: 5.8,
  busShelterX: 9.8,
  busShelterZ: 43.2,
} as const;

/** 16 Organized Individual Village Houses across NW & SW Residential Neighborhoods */
export const HOUSE_PLOTS: HousePlotSpec[] = [
  // NW Ward — East of West Residential Lane (facing south onto E-W road)
  {
    id: 'house-nw-1',
    ward: 'NW',
    x: -18.8,
    z: -11.4,
    width: 6.2,
    depth: 5.4,
    height: 4.2,
    rotationY: 0,
    wallColor: '#EFE9DD',
    roofColor: '#B45A3C',
    roofStyle: 'gable',
    hasSolarRoof: true,
    hasVeranda: true,
  },
  {
    id: 'house-nw-2',
    ward: 'NW',
    x: -10.8,
    z: -11.4,
    width: 5.8,
    depth: 5.2,
    height: 4.0,
    rotationY: 0,
    wallColor: '#E8DFCF',
    roofColor: '#9E4B33',
    roofStyle: 'hip',
    hasSolarRoof: false,
    hasVeranda: true,
  },
  // NW Ward — West of West Residential Lane (South row)
  {
    id: 'house-nw-3',
    ward: 'NW',
    x: -35.2,
    z: -11.4,
    width: 6.0,
    depth: 5.2,
    height: 4.2,
    rotationY: 0,
    wallColor: '#EAE4D8',
    roofColor: '#566475',
    roofStyle: 'gable',
    hasSolarRoof: true,
    hasVeranda: true,
  },
  {
    id: 'house-nw-4',
    ward: 'NW',
    x: -43.5,
    z: -11.4,
    width: 5.8,
    depth: 5.2,
    height: 3.9,
    rotationY: 0,
    wallColor: '#F1ECE2',
    roofColor: '#B45A3C',
    roofStyle: 'hip',
    hasSolarRoof: false,
    hasVeranda: false,
  },
  // NW Ward — North Courtyard Block (4 neat houses north of NW cross lane)
  {
    id: 'house-nw-5',
    ward: 'NW',
    x: -35.2,
    z: -27.2,
    width: 6.0,
    depth: 5.0,
    height: 4.1,
    rotationY: 0,
    wallColor: '#ECE4D5',
    roofColor: '#A85237',
    roofStyle: 'gable',
    hasSolarRoof: true,
    hasVeranda: true,
  },
  {
    id: 'house-nw-6',
    ward: 'NW',
    x: -43.5,
    z: -27.2,
    width: 5.8,
    depth: 5.0,
    height: 3.9,
    rotationY: 0,
    wallColor: '#E3DAC9',
    roofColor: '#4F5D6B',
    roofStyle: 'hip',
    hasSolarRoof: false,
    hasVeranda: true,
  },
  {
    id: 'house-nw-7',
    ward: 'NW',
    x: -35.2,
    z: -35.5,
    width: 5.8,
    depth: 5.0,
    height: 4.0,
    rotationY: Math.PI / 2,
    wallColor: '#EFEAE0',
    roofColor: '#B86142',
    roofStyle: 'gable',
    hasSolarRoof: false,
    hasVeranda: true,
  },
  {
    id: 'house-nw-8',
    ward: 'NW',
    x: -43.5,
    z: -35.5,
    width: 5.8,
    depth: 5.0,
    height: 3.8,
    rotationY: 0,
    wallColor: '#E9DFCE',
    roofColor: '#9E4B33',
    roofStyle: 'hip',
    hasSolarRoof: true,
    hasVeranda: false,
  },

  // SW Ward — East of West Residential Lane (facing north onto E-W collector road)
  {
    id: 'house-sw-1',
    ward: 'SW',
    x: -18.8,
    z: 11.4,
    width: 6.2,
    depth: 5.4,
    height: 4.3,
    rotationY: Math.PI,
    wallColor: '#EFE9DC',
    roofColor: '#B45A3C',
    roofStyle: 'gable',
    hasSolarRoof: true,
    hasVeranda: true,
  },
  {
    id: 'house-sw-2',
    ward: 'SW',
    x: -10.8,
    z: 11.4,
    width: 6.0,
    depth: 5.2,
    height: 4.0,
    rotationY: Math.PI,
    wallColor: '#E5DEC9',
    roofColor: '#566475',
    roofStyle: 'hip',
    hasSolarRoof: false,
    hasVeranda: true,
  },
  // SW Ward — West of West Residential Lane (North row)
  {
    id: 'house-sw-3',
    ward: 'SW',
    x: -35.2,
    z: 11.4,
    width: 6.0,
    depth: 5.2,
    height: 4.1,
    rotationY: Math.PI,
    wallColor: '#ECE6DA',
    roofColor: '#A85237',
    roofStyle: 'gable',
    hasSolarRoof: true,
    hasVeranda: true,
  },
  {
    id: 'house-sw-4',
    ward: 'SW',
    x: -43.5,
    z: 11.4,
    width: 5.8,
    depth: 5.0,
    height: 3.9,
    rotationY: Math.PI,
    wallColor: '#F2EDE3',
    roofColor: '#B45A3C',
    roofStyle: 'hip',
    hasSolarRoof: false,
    hasVeranda: false,
  },
  // SW Ward — South Residential Block (4 houses south of SW cross lane)
  {
    id: 'house-sw-5',
    ward: 'SW',
    x: -35.2,
    z: 27.6,
    width: 6.0,
    depth: 5.2,
    height: 4.1,
    rotationY: Math.PI,
    wallColor: '#E9E1D2',
    roofColor: '#4F5D6B',
    roofStyle: 'gable',
    hasSolarRoof: false,
    hasVeranda: true,
  },
  {
    id: 'house-sw-6',
    ward: 'SW',
    x: -43.5,
    z: 27.6,
    width: 5.8,
    depth: 5.0,
    height: 3.9,
    rotationY: Math.PI,
    wallColor: '#EFE9DD',
    roofColor: '#B65D3E',
    roofStyle: 'hip',
    hasSolarRoof: true,
    hasVeranda: true,
  },
  {
    id: 'house-sw-7',
    ward: 'SW',
    x: -35.2,
    z: 36.0,
    width: 6.0,
    depth: 5.0,
    height: 4.0,
    rotationY: Math.PI / 2,
    wallColor: '#E5DCCB',
    roofColor: '#9E4B33',
    roofStyle: 'gable',
    hasSolarRoof: false,
    hasVeranda: true,
  },
  {
    id: 'house-sw-8',
    ward: 'SW',
    x: -43.5,
    z: 36.0,
    width: 5.8,
    depth: 5.0,
    height: 3.8,
    rotationY: Math.PI,
    wallColor: '#EFEAE0',
    roofColor: '#566475',
    roofStyle: 'hip',
    hasSolarRoof: false,
    hasVeranda: false,
  },
];

/** Organized Agricultural Fields along North & Far-East Belts */
export const FARM_PLOTS: FarmPlotSpec[] = [
  { id: 'farm-nw-1', x: -37.5, z: -48.5, width: 20, depth: 11.5, cropTone: 'emerald', furrowAxis: 'x' },
  { id: 'farm-nw-2', x: -16.5, z: -48.5, width: 17, depth: 11.5, cropTone: 'wheat', furrowAxis: 'z' },
  { id: 'farm-ne-1', x: 18.5, z: -48.5, width: 21, depth: 11.5, cropTone: 'lime', furrowAxis: 'x' },
  { id: 'farm-ne-2', x: 43.0, z: -48.5, width: 22, depth: 11.5, cropTone: 'emerald', furrowAxis: 'z' },
  { id: 'farm-se-1', x: 49.5, z: 33.5, width: 17, depth: 15.5, cropTone: 'orchard', furrowAxis: 'x' },
];

/** 3D Water Pipe Network (Water Network Visualization Mode) */
export const WATER_PIPE_SEGMENTS: PipeSegmentSpec[] = [
  {
    id: 'pipe-treatment-to-collector',
    label: 'Treated Water Rising Main (Filtration → Collector)',
    kind: 'raw',
    points: [
      [41.5, 0.55, 11.5],
      [35.8, 0.55, 11.5],
      [35.8, 0.55, -2.6],
      [8.8, 0.55, -2.6],
    ],
  },
  {
    id: 'pipe-collector-to-esr-riser',
    label: 'ESR Riser Main (Leaking Joint — ~19.5% Loss)',
    kind: 'riser',
    leaking: true,
    points: [
      [8.8, 0.55, -2.6],
      [-2.6, 0.55, -2.6],
      [-2.6, 0.55, -31.5],
      [-12.0, 0.55, -31.5],
      [-14.5, 11.2, -31.5],
    ],
  },
  {
    id: 'pipe-esr-to-nw-ward',
    label: 'NW Residential Distribution Loop',
    kind: 'distribution',
    points: [
      [-14.5, 0.55, -26.0],
      [-14.5, 0.55, -20.2],
      [-27.0, 0.55, -20.2],
      [-43.5, 0.55, -20.2],
    ],
  },
  {
    id: 'pipe-nw-to-sw-ward',
    label: 'West Ward Trunk (NW → SW Households)',
    kind: 'distribution',
    points: [
      [-27.0, 0.55, -20.2],
      [-27.0, 0.55, 20.2],
      [-43.5, 0.55, 20.2],
    ],
  },
  {
    id: 'pipe-sw-branch',
    label: 'SW Courtyard Branch Line',
    kind: 'distribution',
    points: [
      [-27.0, 0.55, 20.2],
      [-14.5, 0.55, 20.2],
      [-14.5, 0.55, 14.2],
    ],
  },
  {
    id: 'pipe-esr-to-school',
    label: 'NE School Campus Supply Line',
    kind: 'distribution',
    points: [
      [-2.6, 0.55, -29.0],
      [11.5, 0.55, -29.0],
    ],
  },
  {
    id: 'pipe-civic-and-hospital',
    label: 'Panchayat & Primary Health Center Supply Line',
    kind: 'distribution',
    points: [
      [2.6, 0.55, -11.5],
      [11.0, 0.55, -11.5],
    ],
  },
  {
    id: 'pipe-hospital-branch',
    label: 'Hospital Dedicated Pressurized Feeder',
    kind: 'distribution',
    points: [
      [2.6, 0.55, -11.5],
      [2.6, 0.55, 13.5],
      [11.0, 0.55, 13.5],
    ],
  },
];

/** 3D Energy & Solar Feeder Network (Energy Network Visualization Mode) */
export const ENERGY_FEEDER_SEGMENTS: PowerFeederSpec[] = [
  {
    id: 'feeder-solar-to-main-spine',
    label: 'Solar Microgrid 11kV Inverter Trunk',
    kind: 'solar-trunk',
    points: [
      [19.5, 3.8, 26.5],
      [6.2, 5.2, 26.5],
      [6.2, 5.2, 6.2],
    ],
  },
  {
    id: 'feeder-spine-to-hospital',
    label: 'PHC Solar Cold-Chain Priority Feed',
    kind: 'civic-feed',
    points: [
      [6.2, 5.2, 13.5],
      [11.2, 5.2, 13.5],
    ],
  },
  {
    id: 'feeder-spine-to-panchayat-school',
    label: 'Civic Hub & Smart School Solar Line',
    kind: 'civic-feed',
    points: [
      [6.2, 5.2, 6.2],
      [6.2, 5.2, -11.5],
      [11.0, 5.2, -11.5],
    ],
  },
  {
    id: 'feeder-panchayat-to-school',
    label: 'Smart School Rooftop & Lab Feeder',
    kind: 'civic-feed',
    points: [
      [6.2, 5.2, -11.5],
      [6.2, 5.2, -29.0],
      [11.0, 5.2, -29.0],
    ],
  },
  {
    id: 'feeder-to-water-pumps',
    label: 'Borewell & ESR Pump Solar Drive',
    kind: 'solar-trunk',
    points: [
      [6.2, 5.2, -29.0],
      [-14.5, 5.2, -29.0],
    ],
  },
  {
    id: 'feeder-to-treatment-plant',
    label: 'Water Treatment Plant Power Feed',
    kind: 'civic-feed',
    points: [
      [19.5, 4.8, 26.5],
      [35.8, 5.0, 26.5],
      [35.8, 5.0, 14.0],
      [42.0, 4.5, 14.0],
    ],
  },
  {
    id: 'feeder-rooftop-netmeter',
    label: 'Net-Metered Residential Solar Cluster (173 Homes)',
    kind: 'residential-solar',
    points: [
      [6.2, 5.2, 6.2],
      [-23.5, 5.0, 6.2],
      [-23.5, 5.0, -11.4],
      [-18.8, 5.0, -11.4],
    ],
  },
  {
    id: 'feeder-south-streetlights',
    label: 'South Entrance & Main Spine LED Streetlight Bus',
    kind: 'solar-trunk',
    points: [
      [6.2, 5.2, 26.5],
      [6.2, 5.2, 46.5],
    ],
  },
];

/** Streetlights neatly aligned along sidewalks */
export const STREETLIGHTS: StreetlightSpec[] = [
  // Main Avenue South (East & West sidewalks)
  { id: 'sl-1', x: 5.2, z: 42, rotationY: -Math.PI / 2 },
  { id: 'sl-2', x: -5.2, z: 42, rotationY: Math.PI / 2 },
  { id: 'sl-3', x: 5.2, z: 32, rotationY: -Math.PI / 2 },
  { id: 'sl-4', x: -5.2, z: 32, rotationY: Math.PI / 2 },
  { id: 'sl-5', x: 5.2, z: 22, rotationY: -Math.PI / 2 },
  { id: 'sl-6', x: -5.2, z: 22, rotationY: Math.PI / 2 },
  { id: 'sl-7', x: 5.2, z: 12, rotationY: -Math.PI / 2 },
  { id: 'sl-8', x: -5.2, z: 12, rotationY: Math.PI / 2 },
  // Main Avenue North
  { id: 'sl-9', x: 5.2, z: -12, rotationY: -Math.PI / 2 },
  { id: 'sl-10', x: -5.2, z: -12, rotationY: Math.PI / 2 },
  { id: 'sl-11', x: 5.2, z: -24, rotationY: -Math.PI / 2 },
  { id: 'sl-12', x: -5.2, z: -24, rotationY: Math.PI / 2 },
  { id: 'sl-13', x: 5.2, z: -36, rotationY: -Math.PI / 2 },
  { id: 'sl-14', x: -5.2, z: -36, rotationY: Math.PI / 2 },
  // East-West Collector Road
  { id: 'sl-15', x: -14, z: 5.2, rotationY: Math.PI },
  { id: 'sl-16', x: -22, z: -5.2, rotationY: 0 },
  { id: 'sl-17', x: -36, z: 5.2, rotationY: Math.PI },
  { id: 'sl-18', x: -44, z: -5.2, rotationY: 0 },
  { id: 'sl-19', x: 14, z: 5.2, rotationY: Math.PI },
  { id: 'sl-20', x: 24, z: -5.2, rotationY: 0 },
  { id: 'sl-21', x: 32, z: 5.2, rotationY: Math.PI },
  { id: 'sl-22', x: 44, z: -5.2, rotationY: 0 },
  // Residential Street Lamps
  { id: 'sl-23', x: -24.0, z: -16, rotationY: -Math.PI / 2 },
  { id: 'sl-24', x: -24.0, z: -30, rotationY: -Math.PI / 2 },
  { id: 'sl-25', x: -24.0, z: 16, rotationY: -Math.PI / 2 },
  { id: 'sl-26', x: -24.0, z: 30, rotationY: -Math.PI / 2 },
];

/** Natural green perimeter tree groves & street/park shade trees */
export function buildMasterPlanTrees(): TreeSpec[] {
  const trees: TreeSpec[] = [];
  const palette = ['#4A7641', '#56834B', '#3E6A39', '#618C52', '#47723F'];

  // Curated park, avenue & campus shade trees
  const curated: Array<[number, number, number, 'neem' | 'banyan' | 'cypress']> = [
    // Village Entrance flanking trees
    [-9.5, 49.0, 1.15, 'neem'],
    [11.5, 49.0, 1.12, 'neem'],
    [-13.5, 45.5, 1.0, 'cypress'],
    [15.5, 45.5, 1.0, 'cypress'],
    // SW Community Park shade trees
    [-20.5, 26.5, 1.18, 'banyan'],
    [-8.5, 26.5, 1.08, 'neem'],
    [-20.5, 37.5, 1.1, 'neem'],
    [-8.5, 37.5, 1.2, 'banyan'],
    // Civic Panchayat & School green accents
    [8.2, -16.5, 0.95, 'cypress'],
    [25.5, -11.5, 1.05, 'neem'],
    [30.8, -22.5, 1.1, 'neem'],
    [30.8, -35.5, 1.05, 'neem'],
    [40.5, -18.5, 0.98, 'cypress'],
    [40.5, -38.5, 1.05, 'neem'],
    // Hospital & Treatment Plant green buffers
    [30.5, 8.5, 0.95, 'cypress'],
    [30.5, 19.0, 1.05, 'neem'],
    [41.0, 23.0, 1.02, 'neem'],
    // Residential neighborhood yard trees
    [-22.5, -14.5, 0.9, 'neem'],
    [-7.2, -14.8, 0.88, 'cypress'],
    [-22.5, 14.5, 0.92, 'neem'],
    [-7.2, 14.8, 0.88, 'cypress'],
    [-31.2, -31.5, 0.95, 'neem'],
    [-31.2, 31.8, 0.95, 'neem'],
    [-48.5, -15.5, 1.1, 'banyan'],
    [-48.5, 15.5, 1.1, 'banyan'],
  ];

  curated.forEach(([x, z, scale, variant], i) => {
    trees.push({ x, z, scale, variant, tintHex: palette[i % palette.length] });
  });

  // Deterministic perimeter woodland ring (natural outdoor boundary — never a boxed wall!)
  let seed = 4201;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 92; i++) {
    const angle = (i / 92) * Math.PI * 2 + (rand() - 0.5) * 0.05;
    const radius = 63 + rand() * 24;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    // Keep main south entrance approach clear
    if (z > 42 && Math.abs(x) < 11) continue;
    // Keep north farm road clear
    if (z < -42 && Math.abs(x) < 8) continue;
    const variants: Array<'neem' | 'banyan' | 'cypress'> = ['neem', 'banyan', 'cypress'];
    trees.push({
      x: Number(x.toFixed(2)),
      z: Number(z.toFixed(2)),
      scale: Number((0.92 + rand() * 0.55).toFixed(2)),
      variant: variants[i % variants.length],
      tintHex: palette[Math.floor(rand() * palette.length)],
    });
  }

  return trees;
}

export const MASTER_PLAN_TREES: TreeSpec[] = buildMasterPlanTrees();

/** Returns all solid structure bounding boxes for collision & overlap verification */
export function getAllBuildingFootprints(): BoxFootprint[] {
  const boxes: BoxFootprint[] = [];

  for (const lm of LANDMARK_ANCHORS) {
    if (!lm.blocksWalkthrough) continue;
    boxes.push({
      id: `landmark-${lm.assetCode}`,
      label: lm.zoneName,
      minX: lm.x - lm.width / 2,
      maxX: lm.x + lm.width / 2,
      minZ: lm.z - lm.depth / 2,
      maxZ: lm.z + lm.depth / 2,
      height: lm.height,
      blocksWalkthrough: true,
    });
  }

  for (const h of HOUSE_PLOTS) {
    boxes.push({
      id: h.id,
      label: `Residence ${h.id}`,
      minX: h.x - h.width / 2,
      maxX: h.x + h.width / 2,
      minZ: h.z - h.depth / 2,
      maxZ: h.z + h.depth / 2,
      height: h.height,
      blocksWalkthrough: true,
    });
  }

  // Entrance gate pillars (left & right of the avenue — road center stays open!)
  const halfP = ENTRANCE_GATE_SPEC.pillarSize / 2;
  boxes.push(
    {
      id: 'entrance-pillar-left',
      label: 'Entrance Gate Left Pillar',
      minX: ENTRANCE_GATE_SPEC.leftPillarX - halfP,
      maxX: ENTRANCE_GATE_SPEC.leftPillarX + halfP,
      minZ: ENTRANCE_GATE_SPEC.z - halfP,
      maxZ: ENTRANCE_GATE_SPEC.z + halfP,
      height: ENTRANCE_GATE_SPEC.archHeight,
      blocksWalkthrough: true,
    },
    {
      id: 'entrance-pillar-right',
      label: 'Entrance Gate Right Pillar',
      minX: ENTRANCE_GATE_SPEC.rightPillarX - halfP,
      maxX: ENTRANCE_GATE_SPEC.rightPillarX + halfP,
      minZ: ENTRANCE_GATE_SPEC.z - halfP,
      maxZ: ENTRANCE_GATE_SPEC.z + halfP,
      height: ENTRANCE_GATE_SPEC.archHeight,
      blocksWalkthrough: true,
    },
  );

  return boxes;
}

export function boxesOverlap(
  a: { minX: number; maxX: number; minZ: number; maxZ: number },
  b: { minX: number; maxX: number; minZ: number; maxZ: number },
  margin = 0,
): boolean {
  return (
    a.minX < b.maxX + margin &&
    a.maxX + margin > b.minX &&
    a.minZ < b.maxZ + margin &&
    a.maxZ + margin > b.minZ
  );
}

/** Keeps street-level walkthrough explorer smoothly outside buildings, roundabout island, and village bounds */
export function clampWalkthroughPosition(
  nextX: number,
  nextZ: number,
  playerRadius = 0.85,
): { x: number; z: number } {
  let x = Math.max(VILLAGE_BOUNDS.minX, Math.min(VILLAGE_BOUNDS.maxX, nextX));
  let z = Math.max(VILLAGE_BOUNDS.minZ, Math.min(VILLAGE_BOUNDS.maxZ, nextZ));

  // Keep outside the central landscaped roundabout island
  const distRoundabout = Math.hypot(x - ROUNDABOUT_SPEC.x, z - ROUNDABOUT_SPEC.z);
  const minRoundaboutDist = ROUNDABOUT_SPEC.islandRadius + playerRadius;
  if (distRoundabout < minRoundaboutDist) {
    const angle = distRoundabout < 0.001 ? Math.PI / 2 : Math.atan2(z, x);
    x = Math.cos(angle) * minRoundaboutDist;
    z = Math.sin(angle) * minRoundaboutDist;
  }

  // Push outside any building AABB along minimal penetration axis
  const footprints = getAllBuildingFootprints();
  for (const box of footprints) {
    const minX = box.minX - playerRadius;
    const maxX = box.maxX + playerRadius;
    const minZ = box.minZ - playerRadius;
    const maxZ = box.maxZ + playerRadius;
    if (x > minX && x < maxX && z > minZ && z < maxZ) {
      const dxLeft = Math.abs(x - minX);
      const dxRight = Math.abs(maxX - x);
      const dzTop = Math.abs(z - minZ);
      const dzBottom = Math.abs(maxZ - z);
      const m = Math.min(dxLeft, dxRight, dzTop, dzBottom);
      if (m === dxLeft) x = minX;
      else if (m === dxRight) x = maxX;
      else if (m === dzTop) z = minZ;
      else z = maxZ;
    }
  }

  return { x, z };
}

/** Maps a DevelopmentProject from SQLite to its physical village 3D site coordinates */
export function mapProjectToSite(
  project: DevelopmentProject,
): { x: number; z: number; width: number; depth: number; assetCode: string } {
  const lower = `${project.name} ${project.sector}`.toLowerCase();
  if (lower.includes('pond') || lower.includes('desilt') || lower.includes('filter')) {
    return { x: 49.5, z: 14.0, width: 19.0, depth: 16.5, assetCode: 'WTR-02' };
  }
  if (lower.includes('water') || lower.includes('leak') || lower.includes('hdpe')) {
    return { x: -14.5, z: -31.5, width: 13.0, depth: 13.0, assetCode: 'WTR-01' };
  }
  if (lower.includes('phc') || lower.includes('health') || lower.includes('cold-chain')) {
    return { x: 19.5, z: 13.5, width: 19.5, depth: 14.0, assetCode: 'HLT-01' };
  }
  if (lower.includes('solar') || lower.includes('energy') || lower.includes('microgrid')) {
    return { x: 19.5, z: 33.5, width: 21.5, depth: 17.0, assetCode: 'ENG-01' };
  }
  if (lower.includes('road') || lower.includes('culvert') || lower.includes('drain')) {
    return { x: 0, z: 22.0, width: 11.5, depth: 16.0, assetCode: 'RDS-01' };
  }
  return { x: 16.5, z: -11.5, width: 15.0, depth: 11.0, assetCode: 'CIV-01' };
}

/** Resolves any SQLite InfrastructureAsset to its master-plan anchor (handles user-added custom assets too) */
export function resolveAssetAnchor(
  asset: InfrastructureAsset,
  customIndex = 0,
): LandmarkAnchor {
  const known = LANDMARK_ANCHORS.find((a) => a.assetCode === asset.code);
  if (known) return known;

  // Guaranteed non-overlapping open grass expansion plots for newly added DB infrastructure
  const customSlots: Array<[number, number]> = [
    [28.5, -11.5],
    [47.5, 47.0],
    [-12.5, 47.0],
    [-34.5, 47.0],
    [22.0, 47.0],
    [47.5, -40.0],
  ];
  const slot = customSlots[customIndex % customSlots.length];
  return {
    assetCode: asset.code,
    zoneName: `Village ${asset.category.charAt(0).toUpperCase() + asset.category.slice(1)} Expansion Plot`,
    x: slot[0],
    z: slot[1],
    width: 7.4,
    depth: 7.4,
    height: 6.2,
    focusY: 3.0,
    cameraOffset: [18, 12, 18],
    blocksWalkthrough: true,
  };
}

/** Builds rich domain-specific inspector metrics directly from live SQLite snapshot + Water & Electricity Simulators */
export function buildAssetInspectorMetrics(
  asset: InfrastructureAsset,
  snapshot: VillageSnapshot,
  waterSim: WaterSimulationResult,
): AssetInspectorMetric[] {
  const esrResource = snapshot.waterResources.find((w) => w.sourceType === 'Overhead Tank');
  const pondResource = snapshot.waterResources.find(
    (w) => w.sourceType === 'Check Dam' || w.sourceType === 'Filtration Plant',
  );
  const solarResource = snapshot.energyResources.find((e) => e.sourceType === 'Solar Microgrid');
  const streetResource = snapshot.energyResources.find(
    (e) => e.sourceType === 'Solar Streetlights',
  );
  const relatedProject = snapshot.developmentProjects.find(
    (p) => mapProjectToSite(p).assetCode === asset.code,
  );

  const metrics: AssetInspectorMetric[] = [];

  if (asset.code === 'WTR-01') {
    const cap = snapshot.village.waterStorageCapacityLiters || esrResource?.capacityLiters || 185000;
    const cur = snapshot.village.currentWaterStorageLiters ?? Math.round(cap * 0.43);
    const fillPct = Math.round((cur / Math.max(1, cap)) * 100);
    metrics.push(
      {
        label: 'Tank Storage',
        value: `${cur.toLocaleString()} / ${cap.toLocaleString()} L`,
        tone: fillPct < 45 ? 'critical' : 'accent',
      },
      {
        label: 'Storage Fill / Avail.',
        value: `${fillPct}% fill · ${waterSim.waterAvailabilityPct}% avail.`,
        tone: fillPct < 45 || waterSim.waterAvailabilityPct < 85 ? 'critical' : 'good',
      },
      {
        label: 'Network Loss',
        value: `${waterSim.inputs.distributionLossPct.toFixed(1)}% (${Math.round(waterSim.lossVolumeLpd).toLocaleString()} L/d)`,
        tone: waterSim.inputs.distributionLossPct > 15 ? 'critical' : 'good',
      },
      {
        label: 'Per Household Supply',
        value: `${Math.round(waterSim.effectiveSupplyLpd / Math.max(1, snapshot.village.totalHouseholds))} L/hh/day`,
      },
    );
  } else if (asset.code === 'WTR-02') {
    metrics.push(
      {
        label: 'Treatment & Pond Capacity',
        value: `${(pondResource?.capacityLiters ?? 650000).toLocaleString()} L`,
        tone: 'accent',
      },
      {
        label: 'Daily Filtered Yield',
        value: `${(pondResource?.dailyYieldLiters ?? 85000).toLocaleString()} L/day`,
      },
      {
        label: 'Water Quality',
        value: pondResource?.qualityStatus ?? 'Needs Filtration',
        tone: pondResource?.qualityStatus === 'Potable' ? 'good' : 'warn',
      },
      {
        label: 'Village Daily Balance',
        value:
          waterSim.dailyShortageLpd > 0
            ? `-${Math.round(waterSim.dailyShortageLpd).toLocaleString()} L/d deficit`
            : `+${Math.round(waterSim.dailySurplusLpd).toLocaleString()} L/d surplus`,
        tone: waterSim.dailyShortageLpd > 0 ? 'critical' : 'good',
      },
    );
  } else if (asset.code === 'ELC-01') {
    const peakTx = snapshot.transformers[0];
    const outage = snapshot.village.outageSimulated;
    metrics.push(
      {
        label: 'Grid Feeder Status',
        value: outage ? 'OUTAGE SIMULATED' : peakTx?.status ?? 'Operational',
        tone: outage ? 'critical' : peakTx?.status === 'Overloaded' ? 'warn' : 'good',
      },
      {
        label: 'Peak Transformer Load',
        value: outage ? '0% (Offline)' : `${peakTx?.loadPct ?? 91}% (${peakTx?.temperatureC ?? 74}°C)`,
        tone: outage ? 'critical' : (peakTx?.loadPct ?? 0) >= 88 ? 'warn' : 'good',
      },
      {
        label: 'Grid Supply Capacity',
        value: outage ? '0 kWh/day' : `${snapshot.village.gridSupplyKwh.toLocaleString()} kWh/day`,
        tone: outage ? 'critical' : 'accent',
      },
      {
        label: 'Active Transformers',
        value: `${snapshot.transformers.length} Substations`,
      },
    );
  } else if (asset.code === 'WST-01') {
    const totalKg = snapshot.wasteRecords.reduce((s, r) => s + r.dailyWasteKg, 0) || snapshot.village.dailyWasteKg;
    const diverted = snapshot.wasteRecords.reduce((s, r) => s + r.wetCompostKg + r.dryRecycledKg, 0);
    const pct = totalKg > 0 ? Math.round((diverted / totalKg) * 100) : snapshot.village.wasteRecycledPct;
    metrics.push(
      { label: 'Daily Intake', value: `${Math.round(totalKg).toLocaleString()} kg/day`, tone: 'accent' },
      { label: 'Diversion Rate', value: `${pct}% Compost/Recycled`, tone: pct >= 70 ? 'good' : 'warn' },
      { label: 'Facility Capacity', value: asset.capacityLabel },
      { label: 'Utilization', value: `${asset.utilizationPct}%`, tone: asset.utilizationPct > 85 ? 'warn' : 'good' },
    );
  } else if (asset.code === 'DRN-01') {
    metrics.push(
      { label: 'Drainage Span', value: asset.capacityLabel, tone: 'accent' },
      { label: 'Monsoon Flow Capacity', value: `${asset.utilizationPct}% Utilized`, tone: 'warn' },
      { label: 'Priority Level', value: asset.priority, tone: 'warn' },
      { label: 'Status', value: asset.status },
    );
  } else if (asset.code === 'HLT-01') {
    metrics.push(
      { label: 'Medical Capacity', value: asset.capacityLabel, tone: 'accent' },
      { label: 'Bed & OPD Utilization', value: `${asset.utilizationPct}%`, tone: 'warn' },
      {
        label: 'Population Served',
        value: `${snapshot.village.totalPopulation.toLocaleString()} residents`,
      },
      {
        label: 'Active Upgrade',
        value: relatedProject
          ? `${relatedProject.progressPct}% (${relatedProject.status})`
          : 'Cold-Chain Backup',
        tone: 'good',
      },
    );
  } else if (asset.code === 'EDU-01') {
    const cistern = snapshot.waterResources.find((w) => w.sourceType === 'Rainwater Pond');
    metrics.push(
      { label: 'Student Capacity', value: asset.capacityLabel, tone: 'accent' },
      { label: 'Campus Occupancy', value: `${asset.utilizationPct}%`, tone: 'good' },
      {
        label: 'Rainwater Cistern',
        value: `${(cistern?.capacityLiters ?? 45000).toLocaleString()} L`,
      },
      { label: 'Playground & Sports', value: 'Multi-Sport Court Active', tone: 'good' },
    );
  } else if (asset.code === 'ENG-01') {
    const solarShare =
      snapshot.village.dailyEnergyDemandKwh > 0
        ? (snapshot.village.solarGenerationKwh / snapshot.village.dailyEnergyDemandKwh) * 100
        : 0;
    metrics.push(
      { label: 'Installed Solar Peak', value: `${solarResource?.capacityKw ?? 320} kW`, tone: 'accent' },
      {
        label: 'Daily Generation',
        value: `${snapshot.village.solarGenerationKwh.toLocaleString()} kWh/day`,
        tone: 'good',
      },
      { label: 'Village Solar Share', value: `${solarShare.toFixed(1)}% of demand`, tone: 'good' },
      {
        label: 'Outage Mode',
        value: snapshot.village.outageSimulated ? 'Islanded Microgrid' : 'Grid-Synced',
        tone: snapshot.village.outageSimulated ? 'warn' : 'good',
      },
    );
  } else if (asset.code === 'CIV-01') {
    metrics.push(
      { label: 'Governance Scope', value: `${snapshot.village.totalHouseholds.toLocaleString()} Households`, tone: 'accent' },
      { label: 'Village Population', value: snapshot.village.totalPopulation.toLocaleString() },
      { label: 'Active Dev Projects', value: `${snapshot.developmentProjects.length} Tracked`, tone: 'good' },
      { label: 'Open Smart Alerts', value: `${snapshot.alerts.filter((a) => a.status !== 'Resolved').length} Active` },
    );
  } else if (asset.code === 'HSG-01') {
    const connected = snapshot.households.reduce((s, w) => s + w.pipedWaterConnected, 0);
    const pipedPct = Math.round((connected / Math.max(1, snapshot.village.totalHouseholds)) * 100);
    metrics.push(
      { label: 'Total Households', value: snapshot.village.totalHouseholds.toLocaleString(), tone: 'accent' },
      { label: 'Water per Home', value: `${Math.round(waterSim.effectiveSupplyLpd / Math.max(1, snapshot.village.totalHouseholds))} L/hh/day` },
      { label: 'Solar Rooftop Homes', value: `${snapshot.households.reduce((s, w) => s + w.solarRooftopCount, 0)} Units`, tone: 'good' },
      { label: 'Piped Water Coverage', value: `${pipedPct}% Connected`, tone: pipedPct < 88 ? 'warn' : 'good' },
    );
  } else if (asset.code === 'ENG-02') {
    metrics.push(
      { label: 'Smart LED Poles', value: asset.capacityLabel, tone: 'accent' },
      { label: 'Daily Solar Output', value: `${streetResource?.dailyOutputKwh ?? 72} kWh/day`, tone: 'good' },
      { label: 'Network Uptime', value: `${streetResource?.uptimePct ?? 92.4}%` },
      { label: 'Grid Mode', value: snapshot.village.outageSimulated ? 'Solar Backup Only' : 'Normal' },
    );
  } else {
    metrics.push(
      { label: 'Rated Capacity', value: asset.capacityLabel, tone: 'accent' },
      { label: 'Utilization', value: `${asset.utilizationPct}%` },
      { label: 'Priority Level', value: asset.priority },
      {
        label: 'Active Project',
        value: relatedProject ? `${relatedProject.progressPct}% Complete` : 'Routine O&M',
      },
    );
  }

  return metrics;
}

export function conditionToHex(condition: string): string {
  switch (condition) {
    case 'Optimal':
      return '#10B981';
    case 'Good':
      return '#0EA5E9';
    case 'Moderate':
      return '#F59E0B';
    case 'Critical':
      return '#EF4444';
    default:
      return '#64748B';
  }
}
