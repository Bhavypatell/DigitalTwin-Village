import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { evaluateSmartAlerts } from '../src/lib/simulation';
import type {
  ActiveSimulationRecord,
  AIRecommendationRecord,
  AssetCategory,
  BudgetItem,
  DevelopmentProject,
  ElectricitySupplyStatus,
  EnergyResource,
  HouseholdWardRecord,
  InfrastructureAsset,
  PopulationRecord,
  SimulationScenario,
  SmartAlert,
  TransformerUnit,
  VillageProfile,
  VillageSnapshot,
  WasteRecord,
  WaterResource,
  WaterSupplyStatus,
} from '../src/lib/types';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = process.env.SQLITE_DB_PATH
  ? path.resolve(process.cwd(), process.env.SQLITE_DB_PATH)
  : path.join(DATA_DIR, 'digitaltwin_village.sqlite');

let dbInstance: DatabaseSync | null = null;
let txDepth = 0;

/** Canonical migration mapping from legacy demo codes to persistent standard Digital Twin IDs */
const LEGACY_CODE_MIGRATIONS: ReadonlyArray<[string, string]> = [
  ['WTR-01', 'WATER-TANK-001'],
  ['WTR-02', 'TREATMENT-001'],
  ['EDU-01', 'SCHOOL-001'],
  ['HLT-01', 'HOSPITAL-001'],
  ['CIV-01', 'PANCHAYAT-001'],
  ['ENG-01', 'SOLAR-001'],
  ['ELC-01', 'TRANSFORMER-001'],
  ['WST-01', 'WASTE-001'],
  ['DRN-01', 'DRAINAGE-001'],
  ['AGR-01', 'FARM-001'],
  ['RDS-01', 'ROAD-001'],
  ['ENG-02', 'STREETLIGHT-001'],
];

/** 16 Master-Plan Individual Houses (HOUSE-001 .. HOUSE-016) stored authoritatively in SQLite */
interface SeedHouseDef {
  code: string;
  name: string;
  wardName: string;
  occupants: number;
  hasSolarRoof: boolean;
  waterStatus: WaterSupplyStatus;
  electricityStatus: ElectricitySupplyStatus;
  condition: InfrastructureAsset['condition'];
  conditionScore: number;
  priority: InfrastructureAsset['priority'];
  status: InfrastructureAsset['status'];
  sceneX: number;
  sceneZ: number;
  latitude: number;
  longitude: number;
  notes: string;
}

const SEED_HOUSES: SeedHouseDef[] = [
  { code: 'HOUSE-001', name: 'Patel Residence (NW Plot 1)', wardName: 'Ward 1 — Central Square', occupants: 5, hasSolarRoof: true, waterStatus: 'Available', electricityStatus: 'Connected', condition: 'Optimal', conditionScore: 91, priority: 'Low', status: 'Operational', sceneX: -18.8, sceneZ: -11.4, latitude: 22.5651, longitude: 72.9277, notes: 'Piped water active, 2 kW net-metered rooftop solar connected.' },
  { code: 'HOUSE-002', name: 'Desai Residence (NW Plot 2)', wardName: 'Ward 1 — Central Square', occupants: 4, hasSolarRoof: false, waterStatus: 'Available', electricityStatus: 'Connected', condition: 'Good', conditionScore: 84, priority: 'Low', status: 'Operational', sceneX: -10.8, sceneZ: -11.4, latitude: 22.5651, longitude: 72.9282, notes: 'Standard municipal piped water and 230V residential feeder active.' },
  { code: 'HOUSE-003', name: 'Mehta Residence (NW Plot 3)', wardName: 'Ward 2 — North School Quarter', occupants: 5, hasSolarRoof: true, waterStatus: 'Available', electricityStatus: 'Connected', condition: 'Optimal', conditionScore: 89, priority: 'Low', status: 'Operational', sceneX: -35.2, sceneZ: -11.4, latitude: 22.5651, longitude: 72.9267, notes: 'Solar rooftop active with smart water sub-meter.' },
  { code: 'HOUSE-004', name: 'Shah Residence (NW Plot 4)', wardName: 'Ward 2 — North School Quarter', occupants: 4, hasSolarRoof: false, waterStatus: 'Low Pressure', electricityStatus: 'Connected', condition: 'Good', conditionScore: 78, priority: 'Medium', status: 'Operational', sceneX: -43.5, sceneZ: -11.4, latitude: 22.5651, longitude: 72.9261, notes: 'Tail-end pipe pressure drops during 7–9 AM peak draw.' },
  { code: 'HOUSE-005', name: 'Raval Residence (NW Plot 5)', wardName: 'Ward 2 — North School Quarter', occupants: 5, hasSolarRoof: true, waterStatus: 'Available', electricityStatus: 'Connected', condition: 'Good', conditionScore: 85, priority: 'Low', status: 'Operational', sceneX: -35.2, sceneZ: -27.2, latitude: 22.5660, longitude: 72.9267, notes: 'Courtyard rainwater recharge pit connected.' },
  { code: 'HOUSE-006', name: 'Joshi Residence (NW Plot 6)', wardName: 'Ward 2 — North School Quarter', occupants: 4, hasSolarRoof: false, waterStatus: 'Available', electricityStatus: 'Connected', condition: 'Good', conditionScore: 81, priority: 'Low', status: 'Operational', sceneX: -43.5, sceneZ: -27.2, latitude: 22.5660, longitude: 72.9261, notes: 'Standard piped supply and smart energy meter active.' },
  { code: 'HOUSE-007', name: 'Solanki Residence (NW Plot 7)', wardName: 'Ward 2 — North School Quarter', occupants: 6, hasSolarRoof: false, waterStatus: 'Available', electricityStatus: 'Connected', condition: 'Good', conditionScore: 80, priority: 'Low', status: 'Operational', sceneX: -35.2, sceneZ: -35.4, latitude: 22.5665, longitude: 72.9267, notes: 'Close to North ESR feeder; steady water head.' },
  { code: 'HOUSE-008', name: 'Parmar Residence (NW Plot 8)', wardName: 'Ward 2 — North School Quarter', occupants: 5, hasSolarRoof: true, waterStatus: 'Available', electricityStatus: 'Solar Backup', condition: 'Optimal', conditionScore: 90, priority: 'Low', status: 'Operational', sceneX: -43.5, sceneZ: -35.4, latitude: 22.5665, longitude: 72.9261, notes: 'Hybrid solar inverter keeps essentials online during grid voltage dips.' },
  { code: 'HOUSE-009', name: 'Chauhan Residence (SW Plot 1)', wardName: 'Ward 4 — South Solar Colony', occupants: 5, hasSolarRoof: true, waterStatus: 'Available', electricityStatus: 'Connected', condition: 'Optimal', conditionScore: 92, priority: 'Low', status: 'Operational', sceneX: -18.8, sceneZ: 11.4, latitude: 22.5638, longitude: 72.9277, notes: 'South Solar Colony model residence with net metering.' },
  { code: 'HOUSE-010', name: 'Bhatt Residence (SW Plot 2)', wardName: 'Ward 4 — South Solar Colony', occupants: 4, hasSolarRoof: false, waterStatus: 'Available', electricityStatus: 'Connected', condition: 'Good', conditionScore: 83, priority: 'Low', status: 'Operational', sceneX: -10.8, sceneZ: 11.4, latitude: 22.5638, longitude: 72.9282, notes: 'Connected to South main water line and LED street grid.' },
  { code: 'HOUSE-011', name: 'Trivedi Residence (SW Plot 3)', wardName: 'Ward 3 — East Canal Belt', occupants: 5, hasSolarRoof: true, waterStatus: 'Low Pressure', electricityStatus: 'Connected', condition: 'Moderate', conditionScore: 71, priority: 'Medium', status: 'Operational', sceneX: -35.2, sceneZ: 11.4, latitude: 22.5638, longitude: 72.9267, notes: 'Scheduled for HDPE branch pressure booster retrofit.' },
  { code: 'HOUSE-012', name: 'Vaghela Residence (SW Plot 4)', wardName: 'Ward 3 — East Canal Belt', occupants: 6, hasSolarRoof: false, waterStatus: 'Available', electricityStatus: 'Connected', condition: 'Good', conditionScore: 79, priority: 'Low', status: 'Operational', sceneX: -43.5, sceneZ: 11.4, latitude: 22.5638, longitude: 72.9261, notes: 'Metered tap connection active.' },
  { code: 'HOUSE-013', name: 'Kulkarni Residence (SW Plot 5)', wardName: 'Ward 4 — South Solar Colony', occupants: 4, hasSolarRoof: true, waterStatus: 'Available', electricityStatus: 'Connected', condition: 'Optimal', conditionScore: 88, priority: 'Low', status: 'Operational', sceneX: -35.2, sceneZ: 27.2, latitude: 22.5629, longitude: 72.9267, notes: 'Solar rooftop and greywater kitchen garden reuse active.' },
  { code: 'HOUSE-014', name: 'Nayak Residence (SW Plot 6)', wardName: 'Ward 4 — South Solar Colony', occupants: 5, hasSolarRoof: false, waterStatus: 'Available', electricityStatus: 'Connected', condition: 'Good', conditionScore: 82, priority: 'Low', status: 'Operational', sceneX: -43.5, sceneZ: 27.2, latitude: 22.5629, longitude: 72.9261, notes: 'Connected to SW lane distribution main.' },
  { code: 'HOUSE-015', name: 'Jadeja Residence (SW Plot 7)', wardName: 'Ward 4 — South Solar Colony', occupants: 5, hasSolarRoof: false, waterStatus: 'Available', electricityStatus: 'Connected', condition: 'Good', conditionScore: 80, priority: 'Low', status: 'Operational', sceneX: -35.2, sceneZ: 35.4, latitude: 22.5624, longitude: 72.9267, notes: 'Adjacent to SW community park; clean drainage hookup.' },
  { code: 'HOUSE-016', name: 'Gohil Residence (SW Plot 8)', wardName: 'Ward 4 — South Solar Colony', occupants: 4, hasSolarRoof: true, waterStatus: 'Available', electricityStatus: 'Connected', condition: 'Optimal', conditionScore: 89, priority: 'Low', status: 'Operational', sceneX: -43.5, sceneZ: 35.4, latitude: 22.5624, longitude: 72.9261, notes: 'Solar rooftop array with smart bi-directional meter.' },
];

/** Guaranteed non-overlapping grass expansion coordinates for dynamically created houses & assets */
const EXPANSION_PLOT_SLOTS: ReadonlyArray<{ sceneX: number; sceneZ: number; lat: number; lng: number; wardName: string }> = [
  { sceneX: 28.5, sceneZ: -11.5, lat: 22.5651, lng: 72.9306, wardName: 'Ward 1 — Central Square' },
  { sceneX: -12.5, sceneZ: 47.0, lat: 22.5618, lng: 72.9280, wardName: 'Ward 4 — South Solar Colony' },
  { sceneX: -34.5, sceneZ: 47.0, lat: 22.5618, lng: 72.9267, wardName: 'Ward 4 — South Solar Colony' },
  { sceneX: 47.5, sceneZ: 47.0, lat: 22.5618, lng: 72.9322, wardName: 'Ward 3 — East Canal Belt' },
  { sceneX: 22.0, sceneZ: 47.0, lat: 22.5618, lng: 72.9302, wardName: 'Ward 4 — South Solar Colony' },
  { sceneX: 47.5, sceneZ: -40.0, lat: 22.5668, lng: 72.9322, wardName: 'Ward 2 — North School Quarter' },
  { sceneX: -52.5, sceneZ: -11.4, lat: 22.5651, lng: 72.9255, wardName: 'Ward 2 — North School Quarter' },
  { sceneX: -52.5, sceneZ: 11.4, lat: 22.5638, lng: 72.9255, wardName: 'Ward 3 — East Canal Belt' },
  { sceneX: -52.5, sceneZ: 27.2, lat: 22.5629, lng: 72.9255, wardName: 'Ward 4 — South Solar Colony' },
  { sceneX: -52.5, sceneZ: -27.2, lat: 22.5660, lng: 72.9255, wardName: 'Ward 2 — North School Quarter' },
];

export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  const isOuter = txDepth === 0;
  txDepth += 1;
  if (isOuter) {
    db.exec('BEGIN IMMEDIATE');
  }
  try {
    const result = fn();
    if (isOuter) {
      db.exec('COMMIT');
    }
    return result;
  } catch (err) {
    if (isOuter) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Ignore secondary rollback error
      }
    }
    throw err;
  } finally {
    txDepth -= 1;
  }
}

export function bumpSyncVersion(db: DatabaseSync, villageId: number): number {
  const now = new Date().toISOString();
  db.prepare('UPDATE villages SET sync_version = COALESCE(sync_version, 1) + 1, updated_at = ? WHERE id = ?').run(
    now,
    villageId,
  );
  const row = db.prepare('SELECT sync_version FROM villages WHERE id = ?').get(villageId) as { sync_version: number } | undefined;
  return Number(row?.sync_version ?? 1);
}

export function getCurrentSyncVersion(): number {
  const db = getDb();
  const row = db.prepare('SELECT sync_version FROM villages ORDER BY id ASC LIMIT 1').get() as
    | { sync_version: number }
    | undefined;
  return Number(row?.sync_version ?? 1);
}

export function allocateExpansionSlot(
  db: DatabaseSync,
  villageId: number,
): { sceneX: number; sceneZ: number; lat: number; lng: number; wardName: string } {
  const existing = db
    .prepare('SELECT scene_x, scene_z FROM infrastructure WHERE village_id = ?')
    .all(villageId) as Array<{ scene_x: number; scene_z: number }>;

  for (const slot of EXPANSION_PLOT_SLOTS) {
    const occupied = existing.some(
      (r) => Math.hypot(Number(r.scene_x) - slot.sceneX, Number(r.scene_z) - slot.sceneZ) < 5.2,
    );
    if (!occupied) return slot;
  }
  const fallbackIndex = existing.length;
  const x = -52 + (fallbackIndex % 6) * 8.5;
  const z = 52;
  return {
    sceneX: x,
    sceneZ: z,
    lat: Number((22.5615 + (fallbackIndex % 5) * 0.0002).toFixed(5)),
    lng: Number((72.9255 + (fallbackIndex % 6) * 0.0005).toFixed(5)),
    wardName: 'Ward 4 — South Solar Colony',
  };
}

export function generateNextAssetCode(
  db: DatabaseSync,
  villageId: number,
  category: AssetCategory,
): string {
  const prefixMap: Record<AssetCategory, string> = {
    housing: 'HOUSE',
    water: 'WATER',
    energy: 'ENERGY',
    education: 'SCHOOL',
    healthcare: 'HOSPITAL',
    roads: 'ROAD',
    agriculture: 'FARM',
    civic: 'CIVIC',
    waste: 'WASTE',
  };
  const prefix = prefixMap[category] ?? 'ASSET';
  const rows = db
    .prepare('SELECT code FROM infrastructure WHERE village_id = ?')
    .all(villageId) as Array<{ code: string }>;
  const existing = new Set(rows.map((r) => String(r.code).toUpperCase()));

  let seq = 1;
  while (existing.has(`${prefix}-${String(seq).padStart(3, '0')}`)) {
    seq += 1;
  }
  return `${prefix}-${String(seq).padStart(3, '0')}`;
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  initializeSchema(db);
  migrateSchema(db);
  seedIfEmpty(db);
  seedMissingUpgradedRecords(db);
  migrateCanonicalAssetIdsAndHouses(db);
  dbInstance = db;
  return db;
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS villages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      district TEXT NOT NULL,
      state TEXT NOT NULL,
      is_demo_data INTEGER NOT NULL DEFAULT 1,
      area_sq_km REAL NOT NULL,
      total_population INTEGER NOT NULL,
      total_households INTEGER NOT NULL,
      annual_growth_rate_pct REAL NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      daily_water_supply_liters INTEGER NOT NULL,
      per_capita_water_liters REAL NOT NULL,
      distribution_loss_pct REAL NOT NULL,
      water_storage_capacity_liters INTEGER NOT NULL DEFAULT 185000,
      current_water_storage_liters INTEGER NOT NULL DEFAULT 79500,
      daily_energy_demand_kwh REAL NOT NULL,
      solar_generation_kwh REAL NOT NULL,
      grid_supply_kwh REAL NOT NULL DEFAULT 1840,
      outage_simulated INTEGER NOT NULL DEFAULT 0,
      allocated_budget_inr INTEGER NOT NULL DEFAULT 11000000,
      daily_waste_kg REAL NOT NULL DEFAULT 1455,
      waste_recycled_pct REAL NOT NULL DEFAULT 68,
      sync_version INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS households (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      village_id INTEGER NOT NULL,
      ward_name TEXT NOT NULL,
      household_count INTEGER NOT NULL,
      piped_water_connected INTEGER NOT NULL,
      solar_rooftop_count INTEGER NOT NULL,
      avg_members REAL NOT NULL,
      FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS infrastructure (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      village_id INTEGER NOT NULL,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      condition TEXT NOT NULL,
      condition_score INTEGER NOT NULL,
      priority TEXT NOT NULL,
      status TEXT NOT NULL,
      water_status TEXT NOT NULL DEFAULT 'Available',
      electricity_status TEXT NOT NULL DEFAULT 'Connected',
      ward_name TEXT NOT NULL DEFAULT 'Central Zone',
      occupants INTEGER NOT NULL DEFAULT 0,
      has_solar_roof INTEGER NOT NULL DEFAULT 0,
      capacity_label TEXT NOT NULL,
      utilization_pct REAL NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      scene_x REAL NOT NULL,
      scene_z REAL NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      last_inspected TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS village_assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      village_id INTEGER NOT NULL,
      infrastructure_id INTEGER,
      asset_type TEXT NOT NULL,
      model_variant TEXT NOT NULL,
      scene_x REAL NOT NULL,
      scene_y REAL NOT NULL DEFAULT 0,
      scene_z REAL NOT NULL,
      rotation_y REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE CASCADE,
      FOREIGN KEY (infrastructure_id) REFERENCES infrastructure(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS water_resources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      village_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      source_type TEXT NOT NULL,
      capacity_liters INTEGER NOT NULL,
      daily_yield_liters INTEGER NOT NULL,
      quality_status TEXT NOT NULL,
      condition TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS energy_resources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      village_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      source_type TEXT NOT NULL,
      capacity_kw REAL NOT NULL,
      daily_output_kwh REAL NOT NULL,
      uptime_pct REAL NOT NULL,
      condition TEXT NOT NULL,
      FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS transformers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      village_id INTEGER NOT NULL,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      zone TEXT NOT NULL,
      capacity_kva INTEGER NOT NULL,
      load_pct REAL NOT NULL,
      temperature_c REAL NOT NULL,
      status TEXT NOT NULL,
      condition TEXT NOT NULL,
      households_served INTEGER NOT NULL,
      last_serviced TEXT NOT NULL,
      FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS waste_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      village_id INTEGER NOT NULL,
      ward_name TEXT NOT NULL,
      daily_waste_kg REAL NOT NULL,
      wet_compost_kg REAL NOT NULL,
      dry_recycled_kg REAL NOT NULL,
      landfill_kg REAL NOT NULL,
      collection_coverage_pct REAL NOT NULL,
      segregation_score REAL NOT NULL,
      status TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      village_id INTEGER NOT NULL,
      code TEXT NOT NULL,
      title TEXT NOT NULL,
      detail TEXT NOT NULL,
      severity TEXT NOT NULL,
      category TEXT NOT NULL,
      related_asset_id INTEGER,
      related_asset_code TEXT,
      status TEXT NOT NULL DEFAULT 'Open',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(village_id, code),
      FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE CASCADE,
      FOREIGN KEY (related_asset_id) REFERENCES infrastructure(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS population_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      village_id INTEGER NOT NULL,
      year INTEGER NOT NULL,
      population INTEGER NOT NULL,
      households INTEGER NOT NULL,
      growth_rate_pct REAL NOT NULL,
      is_projected INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS development_projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      village_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      sector TEXT NOT NULL,
      status TEXT NOT NULL,
      progress_pct REAL NOT NULL,
      estimated_cost_inr INTEGER NOT NULL,
      target_beneficiaries INTEGER NOT NULL,
      target_completion TEXT NOT NULL,
      FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS budget_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      village_id INTEGER NOT NULL,
      scenario_name TEXT NOT NULL,
      sector TEXT NOT NULL,
      item_name TEXT NOT NULL,
      unit TEXT NOT NULL,
      quantity REAL NOT NULL,
      unit_price_inr REAL NOT NULL,
      expected_benefit_score REAL NOT NULL,
      is_estimate INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS simulation_scenarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      village_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      population_input INTEGER NOT NULL,
      consumption_per_person_lpd REAL NOT NULL,
      available_supply_lpd INTEGER NOT NULL,
      distribution_loss_pct REAL NOT NULL,
      annual_growth_rate_pct REAL NOT NULL,
      estimated_capex_inr INTEGER NOT NULL,
      daily_demand_lpd INTEGER NOT NULL,
      daily_shortage_lpd INTEGER NOT NULL,
      availability_pct REAL NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS simulation_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      village_id INTEGER NOT NULL,
      scenario_id INTEGER,
      simulation_type TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      inputs_json TEXT NOT NULL,
      outputs_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE CASCADE,
      FOREIGN KEY (scenario_id) REFERENCES simulation_scenarios(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS ai_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      village_id INTEGER NOT NULL,
      prompt TEXT NOT NULL,
      response TEXT NOT NULL,
      engine TEXT NOT NULL,
      model_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE CASCADE
    );
  `);
}

/** Idempotent column migrations for existing SQLite databases created before this upgrade */
function migrateSchema(db: DatabaseSync): void {
  const vCols = new Set(
    (db.prepare('PRAGMA table_info(villages)').all() as Array<{ name: string }>).map((c) => c.name),
  );
  const villageMigrations: Array<[string, string]> = [
    ['water_storage_capacity_liters', 'INTEGER NOT NULL DEFAULT 185000'],
    ['current_water_storage_liters', 'INTEGER NOT NULL DEFAULT 79500'],
    ['grid_supply_kwh', 'REAL NOT NULL DEFAULT 1840'],
    ['outage_simulated', 'INTEGER NOT NULL DEFAULT 0'],
    ['allocated_budget_inr', 'INTEGER NOT NULL DEFAULT 11000000'],
    ['daily_waste_kg', 'REAL NOT NULL DEFAULT 1455'],
    ['waste_recycled_pct', 'REAL NOT NULL DEFAULT 68'],
    ['sync_version', 'INTEGER NOT NULL DEFAULT 1'],
  ];
  for (const [colName, colDef] of villageMigrations) {
    if (!vCols.has(colName)) {
      db.exec(`ALTER TABLE villages ADD COLUMN ${colName} ${colDef};`);
    }
  }

  const iCols = new Set(
    (db.prepare('PRAGMA table_info(infrastructure)').all() as Array<{ name: string }>).map((c) => c.name),
  );
  const infraMigrations: Array<[string, string]> = [
    ['water_status', "TEXT NOT NULL DEFAULT 'Available'"],
    ['electricity_status', "TEXT NOT NULL DEFAULT 'Connected'"],
    ['ward_name', "TEXT NOT NULL DEFAULT 'Central Zone'"],
    ['occupants', 'INTEGER NOT NULL DEFAULT 0'],
    ['has_solar_roof', 'INTEGER NOT NULL DEFAULT 0'],
    ['version', 'INTEGER NOT NULL DEFAULT 1'],
    ['updated_at', "TEXT NOT NULL DEFAULT ''"],
  ];
  for (const [colName, colDef] of infraMigrations) {
    if (!iCols.has(colName)) {
      db.exec(`ALTER TABLE infrastructure ADD COLUMN ${colName} ${colDef};`);
    }
  }

  const sCols = new Set(
    (db.prepare('PRAGMA table_info(simulation_results)').all() as Array<{ name: string }>).map((c) => c.name),
  );
  if (!sCols.has('label')) {
    db.exec("ALTER TABLE simulation_results ADD COLUMN label TEXT NOT NULL DEFAULT '';");
  }
  if (!sCols.has('is_active')) {
    db.exec('ALTER TABLE simulation_results ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;');
  }

  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_infrastructure_village_code ON infrastructure(village_id, code);');
}

function seedIfEmpty(db: DatabaseSync): void {
  const existing = db.prepare('SELECT COUNT(*) as count FROM villages').get() as { count: number };
  if (existing.count > 0) return;

  const now = new Date().toISOString();

  const insertVillage = db.prepare(`
    INSERT INTO villages (
      name, district, state, is_demo_data, area_sq_km,
      total_population, total_households, annual_growth_rate_pct,
      latitude, longitude, daily_water_supply_liters, per_capita_water_liters,
      distribution_loss_pct, water_storage_capacity_liters, current_water_storage_liters,
      daily_energy_demand_kwh, solar_generation_kwh, grid_supply_kwh, outage_simulated,
      allocated_budget_inr, daily_waste_kg, waste_recycled_pct, sync_version, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  const villageRes = insertVillage.run(
    'Sundarpur Model Village',
    'Anand District',
    'Gujarat',
    1,
    6.4,
    4850,
    1042,
    1.85,
    22.5645,
    72.9289,
    365000,
    70,
    19.5,
    185000,
    79500,
    3240,
    1480,
    1840,
    0,
    11000000,
    1455,
    68,
    now,
  );
  const villageId = Number(villageRes.lastInsertRowid);

  const insertHousehold = db.prepare(`
    INSERT INTO households (village_id, ward_name, household_count, piped_water_connected, solar_rooftop_count, avg_members)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const wards: Array<[string, number, number, number, number]> = [
    ['Ward 1 — Central Square', 284, 268, 44, 4.5],
    ['Ward 2 — North School Quarter', 246, 224, 38, 4.7],
    ['Ward 3 — East Canal Belt', 268, 212, 29, 4.8],
    ['Ward 4 — South Solar Colony', 244, 232, 62, 4.6],
  ];
  for (const w of wards) {
    insertHousehold.run(villageId, w[0], w[1], w[2], w[3], w[4]);
  }

  const insertInfra = db.prepare(`
    INSERT INTO infrastructure (
      village_id, code, name, category, condition, condition_score, priority, status,
      water_status, electricity_status, ward_name, occupants, has_solar_roof,
      capacity_label, utilization_pct, latitude, longitude, scene_x, scene_z, notes, last_inspected, version, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const insertAsset = db.prepare(`
    INSERT INTO village_assets (village_id, infrastructure_id, asset_type, model_variant, scene_x, scene_y, scene_z, rotation_y)
    VALUES (?, ?, ?, ?, ?, 0, ?, 0)
  `);

  const infraSeed: Array<[
    string, string, string, string, number, string, string, WaterSupplyStatus, ElectricitySupplyStatus, string, number, number,
    string, number, number, number, number, number, string, string,
  ]> = [
    [
      'WATER-TANK-001', 'North Elevated Water Tank', 'water', 'Critical', 44, 'Urgent', 'Maintenance Required',
      'Low Pressure', 'Connected', 'NW Water Utility Zone', 0, 0,
      '140,000 L ESR', 96, 22.5664, 72.9272, -14.5, -31.5,
      'Riser main joint leakage driving ~19.5% network loss; valve retrofit scheduled.', '2026-11-18',
    ],
    [
      'SCHOOL-001', 'Sundarpur Smart Primary & High School', 'education', 'Good', 86, 'Medium', 'Operational',
      'Available', 'Solar Backup', 'NE Education Campus', 520, 1,
      '520 Students', 84, 22.5658, 72.9304, 19.5, -29.0,
      'Digital classrooms active; rooftop rainwater harvesting functional.', '2026-11-10',
    ],
    [
      'HOSPITAL-001', 'Primary Health & Telemedicine Center', 'healthcare', 'Moderate', 68, 'High', 'In Progress',
      'Available', 'Solar Backup', 'East Healthcare Zone', 18, 1,
      '18 Beds · 24x7 OPD', 89, 22.5636, 72.9311, 19.5, 13.5,
      'Cold-chain backup battery replacement underway; ambulance bay paved.', '2026-11-24',
    ],
    [
      'SOLAR-001', 'Community Solar Microgrid Array', 'energy', 'Optimal', 93, 'Low', 'Operational',
      'Available', 'Solar Backup', 'SE Clean Energy Zone', 0, 1,
      '320 kW Peak', 78, 22.5624, 72.9268, 19.5, 33.5,
      'Generates ~1,480 kWh/day; powers borewell pumps and LED streetlighting.', '2026-11-28',
    ],
    [
      'PANCHAYAT-001', 'Gram Panchayat & Digital Twin Hub', 'civic', 'Optimal', 91, 'Low', 'Operational',
      'Available', 'Connected', 'Central Civic Plaza', 24, 1,
      'Civic Command & GIS', 72, 22.5646, 72.9290, 16.5, -11.5,
      'Central community governance hall, broadband hub, and citizen service desk.', '2026-11-29',
    ],
    [
      'TREATMENT-001', 'East Recharge Pond & Filtration Unit', 'water', 'Critical', 49, 'Urgent', 'Maintenance Required',
      'Low Pressure', 'Connected', 'East Water Treatment Zone', 0, 0,
      '85,000 L/day Yield', 92, 22.5649, 72.9324, 49.5, 14.0,
      'Desilting and slow-sand filtration media renewal needed before summer peak.', '2026-11-15',
    ],
    [
      'ROAD-001', 'Main Market Spine & Entrance Corridor', 'roads', 'Moderate', 64, 'High', 'In Progress',
      'Available', 'Connected', 'South Main Avenue', 0, 0,
      '3.8 km Paved + Drains', 81, 22.5645, 72.9288, 0, 46.5,
      'Asphalt resurfacing complete; roadside curb & entrance signage active.', '2026-11-21',
    ],
    [
      'FARM-001', 'Drip-Irrigated Cooperative Farmlands', 'agriculture', 'Good', 82, 'Medium', 'Operational',
      'Available', 'Solar Backup', 'North Cooperative Farmlands', 0, 0,
      '142 Hectares', 76, 22.5671, 72.9298, 22.0, -48.5,
      'Soil moisture sensors piloted on 35% of plots; canal lining reduces seepage.', '2026-11-19',
    ],
    [
      'STREETLIGHT-001', 'Smart LED Streetlight Network', 'energy', 'Good', 84, 'Low', 'Operational',
      'Available', 'Solar Backup', 'Main Avenue Corridor', 0, 1,
      '118 Poles (Solar + Grid)', 91, 22.5651, 72.9281, 6.0, 24.0,
      'Automated dusk-to-dawn dimming active; 9 poles awaiting battery swaps.', '2026-11-26',
    ],
    [
      'TRANSFORMER-001', '11kV Distribution Transformer Substation', 'energy', 'Moderate', 66, 'High', 'Operational',
      'Available', 'Voltage Drop', 'East Substation Yard', 0, 0,
      '500 kVA Dual Feeder', 89, 22.5630, 72.9301, 47.0, -10.5,
      'Evening peak transformer load hits 91% on TX-01; solar load shifting recommended.', '2026-11-27',
    ],
    [
      'DRAINAGE-001', 'Stormwater Drainage & Culvert Network', 'roads', 'Moderate', 62, 'High', 'In Progress',
      'Available', 'Connected', 'SW Drainage Basin', 0, 0,
      '4.2 km Roadside Channels', 78, 22.5642, 72.9285, -23.0, 46.5,
      'Precast concrete side drains installed along Main Avenue; monsoon desilting due.', '2026-11-23',
    ],
    [
      'WASTE-001', 'Solid Waste Segregation & Composting Center', 'waste', 'Good', 77, 'Medium', 'Operational',
      'Available', 'Connected', 'SW Waste Recovery Zone', 0, 0,
      '2.0 Ton/day MRF + NADEP', 82, 22.5621, 72.9258, -46.5, 46.5,
      'Processes wet organic compost and sorted dry plastics; Ward 3 segregation improving.', '2026-11-25',
    ],
  ];

  for (const row of infraSeed) {
    const res = insertInfra.run(villageId, ...row, now);
    const infraId = Number(res.lastInsertRowid);
    insertAsset.run(villageId, infraId, row[2], row[0], row[16], row[17]);
  }

  for (const h of SEED_HOUSES) {
    const res = insertInfra.run(
      villageId,
      h.code,
      h.name,
      'housing',
      h.condition,
      h.conditionScore,
      h.priority,
      h.status,
      h.waterStatus,
      h.electricityStatus,
      h.wardName,
      h.occupants,
      h.hasSolarRoof ? 1 : 0,
      `${h.occupants} Residents${h.hasSolarRoof ? ' · 2 kW Solar' : ''}`,
      75,
      h.latitude,
      h.longitude,
      h.sceneX,
      h.sceneZ,
      h.notes,
      '2026-11-28',
      now,
    );
    insertAsset.run(villageId, Number(res.lastInsertRowid), 'housing', h.code, h.sceneX, h.sceneZ);
  }

  // Water Resources
  const insertWater = db.prepare(`
    INSERT INTO water_resources (village_id, name, source_type, capacity_liters, daily_yield_liters, quality_status, condition, latitude, longitude)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const waterSeed: Array<[string, string, number, number, string, string, number, number]> = [
    ['North Elevated Storage Tank (ESR-1)', 'Overhead Tank', 140000, 140000, 'Potable', 'Critical', 22.5664, 72.9272],
    ['Deep Borewell Cluster A & B', 'Borewell', 180000, 140000, 'Potable', 'Good', 22.5654, 72.9261],
    ['East Community Check Dam & Pond', 'Check Dam', 650000, 85000, 'Needs Filtration', 'Critical', 22.5649, 72.9324],
    ['School Rooftop Rainwater Cistern', 'Rainwater Pond', 45000, 12000, 'Seasonal', 'Good', 22.5658, 72.9304],
  ];
  for (const w of waterSeed) {
    insertWater.run(villageId, ...w);
  }

  // Energy Resources
  const insertEnergy = db.prepare(`
    INSERT INTO energy_resources (village_id, name, source_type, capacity_kw, daily_output_kwh, uptime_pct, condition)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const energySeed: Array<[string, string, number, number, number, string]> = [
    ['South Solar Microgrid Array', 'Solar Microgrid', 320, 1320, 98.4, 'Optimal'],
    ['Rooftop Net-Metered Solar (173 Homes)', 'Solar Microgrid', 86, 160, 96.2, 'Good'],
    ['11kV Rural Distribution Feeder', 'Grid Feeder', 600, 1840, 94.1, 'Moderate'],
    ['Autonomous Solar Streetlights (118 Units)', 'Solar Streetlights', 18, 72, 92.4, 'Good'],
  ];
  for (const e of energySeed) {
    insertEnergy.run(villageId, ...e);
  }

  // Population Records
  const insertPop = db.prepare(`
    INSERT INTO population_records (village_id, year, population, households, growth_rate_pct, is_projected)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const popSeed: Array<[number, number, number, number, number]> = [
    [2016, 4040, 855, 1.72, 0],
    [2018, 4182, 888, 1.75, 0],
    [2020, 4336, 925, 1.80, 0],
    [2022, 4498, 964, 1.82, 0],
    [2024, 4672, 1004, 1.85, 0],
    [2026, 4850, 1042, 1.85, 0],
  ];
  for (const p of popSeed) {
    insertPop.run(villageId, ...p);
  }

  // Development Projects
  const insertProj = db.prepare(`
    INSERT INTO development_projects (village_id, name, sector, status, progress_pct, estimated_cost_inr, target_beneficiaries, target_completion)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const projSeed: Array<[string, string, string, number, number, number, string]> = [
    ['HDPE Water Leak Rehabilitation (Phase 1)', 'Water Supply', 'In Progress', 58, 1850000, 4850, '2027-03'],
    ['East Pond Desilting & Slow-Sand Filter', 'Water Supply', 'Planned', 15, 1120000, 3200, '2027-06'],
    ['PHC Solar Cold-Chain & Telemedicine Upgrade', 'Healthcare', 'In Progress', 74, 940000, 4850, '2027-01'],
    ['Main Spine Culvert & Stormwater Drainage', 'Roads & Drainage', 'In Progress', 62, 2400000, 4100, '2027-04'],
    ['Community Solar Microgrid +120 kW Expansion', 'Energy & Solar', 'Planned', 20, 4200000, 4850, '2027-09'],
  ];
  for (const pr of projSeed) {
    insertProj.run(villageId, ...pr);
  }

  // Budget Items
  const insertBudget = db.prepare(`
    INSERT INTO budget_items (village_id, scenario_name, sector, item_name, unit, quantity, unit_price_inr, expected_benefit_score, is_estimate, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const budgetSeed: Array<[string, string, string, string, number, number, number, string]> = [
    ['Baseline Stabilization', 'Water Supply', 'HDPE Distribution Pipe Replacement', 'km', 4.5, 320000, 92, 'Estimated civil rate — targets 10% loss reduction'],
    ['Baseline Stabilization', 'Water Supply', 'Bulk Smart Flow Meters & Pressure Valves', 'units', 12, 35000, 86, 'Estimated telemetry hardware & installation'],
    ['Baseline Stabilization', 'Roads & Drainage', 'Precast Stormwater Culverts & Side Drains', 'km', 1.8, 780000, 78, 'Estimated rural PWD schedule rate'],
    ['Resilient Smart Village', 'Water Supply', 'Secondary 100,000 L Elevated Tank + Filtration', 'unit', 1, 2250000, 95, 'Estimated turnkey civil + filtration package'],
    ['Resilient Smart Village', 'Energy & Solar', 'Solar Microgrid Expansion + LiFePO4 Storage', 'kW', 100, 48000, 89, 'Estimated solar EPC rate including inverter'],
    ['Resilient Smart Village', 'Education & Health', 'PHC Telemedicine & Solar Cold-Chain Kit', 'package', 1, 860000, 88, 'Estimated diagnostic & backup battery suite'],
    ['Resilient Smart Village', 'Digital & Civic', 'LoRaWAN Tank Level & Soil Moisture Sensors', 'nodes', 24, 14500, 81, 'Estimated open-source IoT telemetry nodes'],
  ];
  for (const b of budgetSeed) {
    insertBudget.run(villageId, ...b);
  }

  // Simulation Scenarios
  const insertScenario = db.prepare(`
    INSERT INTO simulation_scenarios (
      village_id, name, description, population_input, consumption_per_person_lpd,
      available_supply_lpd, distribution_loss_pct, annual_growth_rate_pct,
      estimated_capex_inr, daily_demand_lpd, daily_shortage_lpd, availability_pct, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const scenariosSeed: Array<[string, string, number, number, number, number, number, number, number, number, number]> = [
    [
      'Current Baseline (2026)',
      'Existing 365,000 L/day supply with 19.5% network loss and no new storage.',
      4850, 70, 365000, 19.5, 1.85, 0, 339500, 45675, 86.5,
    ],
    [
      'Leak Reduction Only',
      'Rehabilitate HDPE pipelines to lower distribution loss from 19.5% to 9.5%.',
      4850, 70, 365000, 9.5, 1.85, 1860000, 339500, 9175, 97.3,
    ],
    [
      'Resilient 2036 Expansion',
      'Combine leak repair (9% loss) with +110,000 L/day filtration & overhead tank.',
      4850, 70, 475000, 9.0, 1.85, 4550000, 339500, 0, 127.3,
    ],
  ];
  for (const sc of scenariosSeed) {
    insertScenario.run(villageId, ...sc, now);
  }
}

/** Idempotently seeds transformers and waste_records if empty */
function seedMissingUpgradedRecords(db: DatabaseSync): void {
  const v = db.prepare('SELECT id FROM villages ORDER BY id ASC LIMIT 1').get() as { id: number } | undefined;
  if (!v) return;
  const villageId = v.id;
  const now = new Date().toISOString();

  const txCount = db.prepare('SELECT COUNT(*) as count FROM transformers WHERE village_id = ?').get(villageId) as { count: number };
  if (txCount.count === 0) {
    const insertTx = db.prepare(`
      INSERT INTO transformers (village_id, code, name, zone, capacity_kva, load_pct, temperature_c, status, condition, households_served, last_serviced)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const txSeed: Array<[string, string, string, number, number, number, string, string, number, string]> = [
      ['TX-01', 'Main Market 250 kVA Transformer', 'Central & West Residential', 250, 91, 74, 'Overloaded', 'Moderate', 482, '2026-10-12'],
      ['TX-02', 'North School & ESR Pump 160 kVA Unit', 'North Campus & Water Utility', 160, 74, 58, 'Operational', 'Good', 246, '2026-11-02'],
      ['TX-03', 'East PHC & Canal Feeder 160 kVA Unit', 'East Health & Canal Belt', 160, 79, 63, 'Operational', 'Good', 314, '2026-10-28'],
    ];
    for (const t of txSeed) {
      insertTx.run(villageId, ...t);
    }
  }

  const wasteCount = db.prepare('SELECT COUNT(*) as count FROM waste_records WHERE village_id = ?').get(villageId) as { count: number };
  if (wasteCount.count === 0) {
    const insertWaste = db.prepare(`
      INSERT INTO waste_records (
        village_id, ward_name, daily_waste_kg, wet_compost_kg, dry_recycled_kg,
        landfill_kg, collection_coverage_pct, segregation_score, status, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const wasteSeed: Array<[string, number, number, number, number, number, number, string]> = [
      ['Ward 1 — Central Square', 385, 192, 104, 89, 95, 84, 'Optimal'],
      ['Ward 2 — North School Quarter', 330, 158, 86, 86, 91, 79, 'Optimal'],
      ['Ward 3 — East Canal Belt', 415, 132, 82, 201, 77, 56, 'Overloaded'],
      ['Ward 4 — South Solar Colony', 325, 168, 92, 65, 93, 86, 'Optimal'],
    ];
    for (const w of wasteSeed) {
      insertWaste.run(villageId, ...w, now);
    }
  }
}

/**
 * Idempotently migrates pre-existing SQLite files from legacy codes (WTR-01, HSG-01, etc.)
 * to persistent canonical IDs (WATER-TANK-001, SCHOOL-001, HOSPITAL-001, TRANSFORMER-001, HOUSE-001..HOUSE-016).
 */
function migrateCanonicalAssetIdsAndHouses(db: DatabaseSync): void {
  const v = db.prepare('SELECT id FROM villages ORDER BY id ASC LIMIT 1').get() as { id: number } | undefined;
  if (!v) return;
  const villageId = v.id;
  const now = new Date().toISOString();

  withTransaction(db, () => {
    const checkCode = db.prepare('SELECT id FROM infrastructure WHERE village_id = ? AND code = ?');
    const renameInfra = db.prepare(
      'UPDATE infrastructure SET code = ?, updated_at = ? WHERE village_id = ? AND code = ?',
    );
    const renameAlertRef = db.prepare(
      'UPDATE alerts SET related_asset_code = ?, updated_at = ? WHERE village_id = ? AND related_asset_code = ?',
    );
    const renameAssetModel = db.prepare(
      'UPDATE village_assets SET model_variant = ? WHERE village_id = ? AND model_variant = ?',
    );

    for (const [legacyCode, canonicalCode] of LEGACY_CODE_MIGRATIONS) {
      const hasLegacy = checkCode.get(villageId, legacyCode);
      const hasCanonical = checkCode.get(villageId, canonicalCode);
      if (hasLegacy && !hasCanonical) {
        renameInfra.run(canonicalCode, now, villageId, legacyCode);
        renameAlertRef.run(canonicalCode, now, villageId, legacyCode);
        renameAssetModel.run(canonicalCode, villageId, legacyCode);
        // Clean legacy critical alert codes so auto-alerts regenerate under canonical code
        db.prepare('DELETE FROM alerts WHERE village_id = ? AND code = ?').run(
          villageId,
          `ALT-CRIT-${legacyCode}`,
        );
      }
    }

    // Remove legacy aggregate HSG-01 row if present and replace with individual HOUSE-001..HOUSE-016
    const hasLegacyHousing = checkCode.get(villageId, 'HSG-01');
    if (hasLegacyHousing) {
      db.prepare('DELETE FROM infrastructure WHERE village_id = ? AND code = ?').run(villageId, 'HSG-01');
    }

    // Ensure all 16 individual houses exist ONLY when no HOUSE-* rows have been seeded yet
    const houseCount = db
      .prepare("SELECT COUNT(*) as count FROM infrastructure WHERE village_id = ? AND category = 'housing'")
      .get(villageId) as { count: number };

    if (houseCount.count === 0) {
      const insertInfra = db.prepare(`
        INSERT INTO infrastructure (
          village_id, code, name, category, condition, condition_score, priority, status,
          water_status, electricity_status, ward_name, occupants, has_solar_roof,
          capacity_label, utilization_pct, latitude, longitude, scene_x, scene_z, notes, last_inspected, version, updated_at
        ) VALUES (?, ?, ?, 'housing', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 75, ?, ?, ?, ?, ?, '2026-11-28', 1, ?)
      `);
      const insertAsset = db.prepare(`
        INSERT INTO village_assets (village_id, infrastructure_id, asset_type, model_variant, scene_x, scene_y, scene_z, rotation_y)
        VALUES (?, ?, 'housing', ?, ?, 0, ?, 0)
      `);

      for (const h of SEED_HOUSES) {
        if (!checkCode.get(villageId, h.code)) {
          const res = insertInfra.run(
            villageId,
            h.code,
            h.name,
            h.condition,
            h.conditionScore,
            h.priority,
            h.status,
            h.waterStatus,
            h.electricityStatus,
            h.wardName,
            h.occupants,
            h.hasSolarRoof ? 1 : 0,
            `${h.occupants} Residents${h.hasSolarRoof ? ' · 2 kW Solar' : ''}`,
            h.latitude,
            h.longitude,
            h.sceneX,
            h.sceneZ,
            h.notes,
            now,
          );
          insertAsset.run(villageId, Number(res.lastInsertRowid), h.code, h.sceneX, h.sceneZ);
        }
      }
    }

    // Ensure every infrastructure row has a non-empty updated_at
    db.prepare("UPDATE infrastructure SET updated_at = ? WHERE village_id = ? AND (updated_at IS NULL OR updated_at = '')").run(
      now,
      villageId,
    );
  });
}

export function resetDemoDatabase(): void {
  const db = getDb();
  withTransaction(db, () => {
    db.exec(`
      DELETE FROM alerts;
      DELETE FROM ai_recommendations;
      DELETE FROM simulation_results;
      DELETE FROM simulation_scenarios;
      DELETE FROM budget_items;
      DELETE FROM development_projects;
      DELETE FROM population_records;
      DELETE FROM waste_records;
      DELETE FROM transformers;
      DELETE FROM energy_resources;
      DELETE FROM water_resources;
      DELETE FROM village_assets;
      DELETE FROM infrastructure;
      DELETE FROM households;
      DELETE FROM villages;
    `);
    seedIfEmpty(db);
    seedMissingUpgradedRecords(db);
  });
}

function mapInfraRow(r: Record<string, unknown>): InfrastructureAsset {
  return {
    id: Number(r.id),
    villageId: Number(r.village_id),
    code: String(r.code),
    name: String(r.name),
    category: r.category as InfrastructureAsset['category'],
    condition: r.condition as InfrastructureAsset['condition'],
    conditionScore: Number(r.condition_score),
    priority: r.priority as InfrastructureAsset['priority'],
    status: r.status as InfrastructureAsset['status'],
    waterStatus: (r.water_status ? String(r.water_status) : 'Available') as WaterSupplyStatus,
    electricityStatus: (r.electricity_status ? String(r.electricity_status) : 'Connected') as ElectricitySupplyStatus,
    wardName: String(r.ward_name ?? 'Central Zone'),
    occupants: Number(r.occupants ?? 0),
    hasSolarRoof: Boolean(r.has_solar_roof),
    capacityLabel: String(r.capacity_label),
    utilizationPct: Number(r.utilization_pct),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    sceneX: Number(r.scene_x),
    sceneZ: Number(r.scene_z),
    notes: String(r.notes ?? ''),
    lastInspected: String(r.last_inspected),
    version: Number(r.version ?? 1),
    updatedAt: String(r.updated_at || r.last_inspected || new Date().toISOString()),
  };
}

function mapAlertRow(r: Record<string, unknown>): SmartAlert {
  return {
    id: Number(r.id),
    villageId: Number(r.village_id),
    code: String(r.code),
    title: String(r.title),
    detail: String(r.detail),
    severity: r.severity as SmartAlert['severity'],
    category: String(r.category),
    relatedAssetId: r.related_asset_id !== null && r.related_asset_id !== undefined ? Number(r.related_asset_id) : null,
    relatedAssetCode: r.related_asset_code ? String(r.related_asset_code) : null,
    status: r.status as SmartAlert['status'],
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function getInfrastructureAssetByIdOrCode(idOrCode: string | number): {
  asset: InfrastructureAsset;
  relatedAlerts: SmartAlert[];
  syncVersion: number;
} | null {
  const db = getDb();
  const isNumeric = typeof idOrCode === 'number' || /^\d+$/.test(String(idOrCode));
  const row = (
    isNumeric
      ? db.prepare('SELECT * FROM infrastructure WHERE id = ? LIMIT 1').get(Number(idOrCode))
      : db.prepare('SELECT * FROM infrastructure WHERE UPPER(code) = UPPER(?) LIMIT 1').get(String(idOrCode).trim())
  ) as Record<string, unknown> | undefined;

  if (!row) return null;
  const asset = mapInfraRow(row);
  const alertRows = db
    .prepare(
      `SELECT * FROM alerts WHERE village_id = ? AND (related_asset_id = ? OR UPPER(related_asset_code) = UPPER(?))
       ORDER BY CASE status WHEN 'Open' THEN 0 WHEN 'Acknowledged' THEN 1 ELSE 2 END, id DESC`,
    )
    .all(asset.villageId, asset.id, asset.code) as Array<Record<string, unknown>>;

  return {
    asset,
    relatedAlerts: alertRows.map(mapAlertRow),
    syncVersion: getCurrentSyncVersion(),
  };
}

function readRawSnapshot(db: DatabaseSync, geminiConfigured: boolean): VillageSnapshot {
  const v = db.prepare('SELECT * FROM villages ORDER BY id ASC LIMIT 1').get() as Record<string, unknown>;
  const syncVersion = Number(v.sync_version ?? 1);

  const village: VillageProfile = {
    id: Number(v.id),
    name: String(v.name),
    district: String(v.district),
    state: String(v.state),
    isDemoData: Boolean(v.is_demo_data),
    areaSqKm: Number(v.area_sq_km),
    totalPopulation: Number(v.total_population),
    totalHouseholds: Number(v.total_households),
    annualGrowthRatePct: Number(v.annual_growth_rate_pct),
    latitude: Number(v.latitude),
    longitude: Number(v.longitude),
    dailyWaterSupplyLiters: Number(v.daily_water_supply_liters),
    perCapitaWaterLiters: Number(v.per_capita_water_liters),
    distributionLossPct: Number(v.distribution_loss_pct),
    waterStorageCapacityLiters: Number(v.water_storage_capacity_liters ?? 185000),
    currentWaterStorageLiters: Number(v.current_water_storage_liters ?? 79500),
    dailyEnergyDemandKwh: Number(v.daily_energy_demand_kwh),
    solarGenerationKwh: Number(v.solar_generation_kwh),
    gridSupplyKwh: Number(v.grid_supply_kwh ?? 1840),
    outageSimulated: Boolean(v.outage_simulated),
    allocatedBudgetInr: Number(v.allocated_budget_inr ?? 11000000),
    dailyWasteKg: Number(v.daily_waste_kg ?? 1455),
    wasteRecycledPct: Number(v.waste_recycled_pct ?? 68),
    syncVersion,
    updatedAt: String(v.updated_at),
  };

  const hhRows = db
    .prepare('SELECT * FROM households WHERE village_id = ? ORDER BY id ASC')
    .all(village.id) as Array<Record<string, unknown>>;
  const households: HouseholdWardRecord[] = hhRows.map((r) => ({
    id: Number(r.id),
    villageId: Number(r.village_id),
    wardName: String(r.ward_name),
    householdCount: Number(r.household_count),
    pipedWaterConnected: Number(r.piped_water_connected),
    solarRooftopCount: Number(r.solar_rooftop_count),
    avgMembers: Number(r.avg_members),
  }));

  const infraRows = db
    .prepare('SELECT * FROM infrastructure WHERE village_id = ? ORDER BY condition_score ASC, code ASC')
    .all(village.id) as Array<Record<string, unknown>>;
  const infrastructure: InfrastructureAsset[] = infraRows.map(mapInfraRow);

  const waterRows = db
    .prepare('SELECT * FROM water_resources WHERE village_id = ? ORDER BY id ASC')
    .all(village.id) as Array<Record<string, unknown>>;
  const waterResources: WaterResource[] = waterRows.map((r) => ({
    id: Number(r.id),
    villageId: Number(r.village_id),
    name: String(r.name),
    sourceType: r.source_type as WaterResource['sourceType'],
    capacityLiters: Number(r.capacity_liters),
    dailyYieldLiters: Number(r.daily_yield_liters),
    qualityStatus: r.quality_status as WaterResource['qualityStatus'],
    condition: r.condition as WaterResource['condition'],
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
  }));

  const energyRows = db
    .prepare('SELECT * FROM energy_resources WHERE village_id = ? ORDER BY id ASC')
    .all(village.id) as Array<Record<string, unknown>>;
  const energyResources: EnergyResource[] = energyRows.map((r) => ({
    id: Number(r.id),
    villageId: Number(r.village_id),
    name: String(r.name),
    sourceType: r.source_type as EnergyResource['sourceType'],
    capacityKw: Number(r.capacity_kw),
    dailyOutputKwh: Number(r.daily_output_kwh),
    uptimePct: Number(r.uptime_pct),
    condition: r.condition as EnergyResource['condition'],
  }));

  const txRows = db
    .prepare('SELECT * FROM transformers WHERE village_id = ? ORDER BY id ASC')
    .all(village.id) as Array<Record<string, unknown>>;
  const transformers: TransformerUnit[] = txRows.map((r) => ({
    id: Number(r.id),
    villageId: Number(r.village_id),
    code: String(r.code),
    name: String(r.name),
    zone: String(r.zone),
    capacityKva: Number(r.capacity_kva),
    loadPct: Number(r.load_pct),
    temperatureC: Number(r.temperature_c),
    status: r.status as TransformerUnit['status'],
    condition: r.condition as TransformerUnit['condition'],
    householdsServed: Number(r.households_served),
    lastServiced: String(r.last_serviced),
  }));

  const wasteRows = db
    .prepare('SELECT * FROM waste_records WHERE village_id = ? ORDER BY id ASC')
    .all(village.id) as Array<Record<string, unknown>>;
  const wasteRecords: WasteRecord[] = wasteRows.map((r) => ({
    id: Number(r.id),
    villageId: Number(r.village_id),
    wardName: String(r.ward_name),
    dailyWasteKg: Number(r.daily_waste_kg),
    wetCompostKg: Number(r.wet_compost_kg),
    dryRecycledKg: Number(r.dry_recycled_kg),
    landfillKg: Number(r.landfill_kg),
    collectionCoveragePct: Number(r.collection_coverage_pct),
    segregationScore: Number(r.segregation_score),
    status: r.status as WasteRecord['status'],
    updatedAt: String(r.updated_at),
  }));

  const popRows = db
    .prepare('SELECT * FROM population_records WHERE village_id = ? ORDER BY year ASC')
    .all(village.id) as Array<Record<string, unknown>>;
  const populationRecords: PopulationRecord[] = popRows.map((r) => ({
    id: Number(r.id),
    villageId: Number(r.village_id),
    year: Number(r.year),
    population: Number(r.population),
    households: Number(r.households),
    growthRatePct: Number(r.growth_rate_pct),
    isProjected: Boolean(r.is_projected),
  }));

  const projectRows = db
    .prepare('SELECT * FROM development_projects WHERE village_id = ? ORDER BY id ASC')
    .all(village.id) as Array<Record<string, unknown>>;
  const developmentProjects: DevelopmentProject[] = projectRows.map((r) => ({
    id: Number(r.id),
    villageId: Number(r.village_id),
    name: String(r.name),
    sector: String(r.sector),
    status: r.status as DevelopmentProject['status'],
    progressPct: Number(r.progress_pct),
    estimatedCostInr: Number(r.estimated_cost_inr),
    targetBeneficiaries: Number(r.target_beneficiaries),
    targetCompletion: String(r.target_completion),
  }));

  const budgetRows = db
    .prepare('SELECT * FROM budget_items WHERE village_id = ? ORDER BY id DESC')
    .all(village.id) as Array<Record<string, unknown>>;
  const budgetItems: BudgetItem[] = budgetRows.map((r) => ({
    id: Number(r.id),
    villageId: Number(r.village_id),
    scenarioName: String(r.scenario_name),
    sector: r.sector as BudgetItem['sector'],
    itemName: String(r.item_name),
    unit: String(r.unit),
    quantity: Number(r.quantity),
    unitPriceInr: Number(r.unit_price_inr),
    expectedBenefitScore: Number(r.expected_benefit_score),
    isEstimate: Boolean(r.is_estimate),
    notes: String(r.notes ?? ''),
  }));

  const scenRows = db
    .prepare('SELECT * FROM simulation_scenarios WHERE village_id = ? ORDER BY id DESC')
    .all(village.id) as Array<Record<string, unknown>>;
  const scenarios: SimulationScenario[] = scenRows.map((r) => ({
    id: Number(r.id),
    villageId: Number(r.village_id),
    name: String(r.name),
    description: String(r.description),
    populationInput: Number(r.population_input),
    consumptionPerPersonLpd: Number(r.consumption_per_person_lpd),
    availableSupplyLpd: Number(r.available_supply_lpd),
    distributionLossPct: Number(r.distribution_loss_pct),
    annualGrowthRatePct: Number(r.annual_growth_rate_pct),
    estimatedCapexInr: Number(r.estimated_capex_inr),
    dailyDemandLpd: Number(r.daily_demand_lpd),
    dailyShortageLpd: Number(r.daily_shortage_lpd),
    availabilityPct: Number(r.availability_pct),
    createdAt: String(r.created_at),
  }));

  const activeSimRow = db
    .prepare(
      `SELECT * FROM simulation_results
       WHERE village_id = ? AND simulation_type = 'water' AND is_active = 1
       ORDER BY id DESC LIMIT 1`,
    )
    .get(village.id) as Record<string, unknown> | undefined;

  let activeWaterSimulation: ActiveSimulationRecord | null = null;
  if (activeSimRow) {
    try {
      activeWaterSimulation = {
        id: Number(activeSimRow.id),
        villageId: Number(activeSimRow.village_id),
        simulationType: 'water',
        label: String(activeSimRow.label || 'Active Water Simulation'),
        isSimulated: true,
        inputs: JSON.parse(String(activeSimRow.inputs_json)),
        outputs: JSON.parse(String(activeSimRow.outputs_json)),
        createdAt: String(activeSimRow.created_at),
      };
    } catch {
      activeWaterSimulation = null;
    }
  }

  const recRows = db
    .prepare('SELECT * FROM ai_recommendations WHERE village_id = ? ORDER BY id DESC LIMIT 16')
    .all(village.id) as Array<Record<string, unknown>>;
  const recommendations: AIRecommendationRecord[] = recRows.map((r) => ({
    id: Number(r.id),
    villageId: Number(r.village_id),
    prompt: String(r.prompt),
    response: String(r.response),
    engine: r.engine as 'gemini' | 'rule-based',
    modelName: String(r.model_name),
    createdAt: String(r.created_at),
  }));

  const alertRows = db
    .prepare(
      `SELECT * FROM alerts WHERE village_id = ?
       ORDER BY CASE status WHEN 'Open' THEN 0 WHEN 'Acknowledged' THEN 1 ELSE 2 END,
                CASE severity WHEN 'Critical' THEN 0 WHEN 'Warning' THEN 1 ELSE 2 END,
                id DESC`,
    )
    .all(village.id) as Array<Record<string, unknown>>;
  const alerts: SmartAlert[] = alertRows.map(mapAlertRow);

  return {
    syncVersion,
    village,
    households,
    infrastructure,
    waterResources,
    energyResources,
    transformers,
    wasteRecords,
    alerts,
    populationRecords,
    developmentProjects,
    budgetItems,
    scenarios,
    activeWaterSimulation,
    recommendations,
    runtime: {
      databaseEngine: 'SQLite (WAL persistent local file)',
      geminiConfigured,
      demoDataNotice:
        'Demonstration Dataset — Sundarpur Model Village (Simulated Coordinates & Planning Cost Estimates)',
    },
  };
}

export interface AlertSyncDiff {
  createdAlerts: SmartAlert[];
  resolvedAlerts: SmartAlert[];
}

/** Keeps SQLite alerts synchronized with real village telemetry and returns newly created/resolved alerts for SSE broadcast */
export function syncAutoAlerts(db: DatabaseSync, snapshot: VillageSnapshot): AlertSyncDiff {
  const evaluated = evaluateSmartAlerts(snapshot);
  const now = new Date().toISOString();
  const villageId = snapshot.village.id;

  const existingRows = db
    .prepare('SELECT * FROM alerts WHERE village_id = ?')
    .all(villageId) as Array<Record<string, unknown>>;
  const existingByCode = new Map(existingRows.map((r) => [String(r.code), r]));
  const activeCodes = new Set(evaluated.map((e) => e.code));

  const insertStmt = db.prepare(`
    INSERT INTO alerts (
      village_id, code, title, detail, severity, category,
      related_asset_id, related_asset_code, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?)
  `);
  const updateStmt = db.prepare(`
    UPDATE alerts SET
      title = ?, detail = ?, severity = ?, category = ?,
      related_asset_id = ?, related_asset_code = ?, updated_at = ?
    WHERE id = ?
  `);
  const reopenStmt = db.prepare(`
    UPDATE alerts SET
      title = ?, detail = ?, severity = ?, category = ?,
      related_asset_id = ?, related_asset_code = ?, status = 'Open', updated_at = ?
    WHERE id = ?
  `);
  const autoResolveStmt = db.prepare(`
    UPDATE alerts SET status = 'Resolved', updated_at = ?
    WHERE id = ? AND status != 'Resolved'
  `);

  const createdAlerts: SmartAlert[] = [];
  const resolvedAlerts: SmartAlert[] = [];

  for (const item of evaluated) {
    const prev = existingByCode.get(item.code);
    if (!prev) {
      const res = insertStmt.run(
        villageId,
        item.code,
        item.title,
        item.detail,
        item.severity,
        item.category,
        item.relatedAssetId,
        item.relatedAssetCode,
        now,
        now,
      );
      const inserted = db.prepare('SELECT * FROM alerts WHERE id = ?').get(Number(res.lastInsertRowid)) as
        | Record<string, unknown>
        | undefined;
      if (inserted) createdAlerts.push(mapAlertRow(inserted));
    } else if (
      String(prev.status) === 'Resolved' &&
      (item.code.startsWith('ALT-WATER-') || item.code.startsWith('ALT-ELEC-') || item.code.startsWith('ALT-SIM-'))
    ) {
      // Re-trigger alert if a previously fixed disruption recurs
      reopenStmt.run(
        item.title,
        item.detail,
        item.severity,
        item.category,
        item.relatedAssetId,
        item.relatedAssetCode,
        now,
        Number(prev.id),
      );
      const reopened = db.prepare('SELECT * FROM alerts WHERE id = ?').get(Number(prev.id)) as
        | Record<string, unknown>
        | undefined;
      if (reopened) createdAlerts.push(mapAlertRow(reopened));
    } else {
      updateStmt.run(
        item.title,
        item.detail,
        item.severity,
        item.category,
        item.relatedAssetId,
        item.relatedAssetCode,
        now,
        Number(prev.id),
      );
    }
  }

  // Automatically resolve alerts whose underlying trigger condition is now fixed
  for (const row of existingRows) {
    const code = String(row.code);
    if (!activeCodes.has(code) && String(row.status) !== 'Resolved') {
      autoResolveStmt.run(now, Number(row.id));
      const updated = db.prepare('SELECT * FROM alerts WHERE id = ?').get(Number(row.id)) as
        | Record<string, unknown>
        | undefined;
      if (updated) resolvedAlerts.push(mapAlertRow(updated));
    }
  }

  return { createdAlerts, resolvedAlerts };
}

export function getVillageSnapshot(geminiConfigured: boolean): VillageSnapshot {
  const db = getDb();
  const raw = readRawSnapshot(db, geminiConfigured);
  syncAutoAlerts(db, raw);
  return readRawSnapshot(db, geminiConfigured);
}

export function getVillageSnapshotWithAlertDiff(geminiConfigured: boolean): {
  snapshot: VillageSnapshot;
  alertDiff: AlertSyncDiff;
} {
  const db = getDb();
  const raw = readRawSnapshot(db, geminiConfigured);
  const alertDiff = syncAutoAlerts(db, raw);
  const snapshot = readRawSnapshot(db, geminiConfigured);
  return { snapshot, alertDiff };
}
