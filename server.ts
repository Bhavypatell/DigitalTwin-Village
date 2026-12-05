import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { getDb, getVillageSnapshot, resetDemoDatabase } from './server/db';
import {
  buildDefaultElectricityInput,
  computeVillageKPIs,
  computeWaterStorageMetrics,
  runElectricitySimulation,
  runPopulationProjection,
  runWasteAnalysis,
  runWaterSimulation,
  summarizeBudget,
} from './src/lib/simulation';
import { runDeterministicVillageAdvisor } from './src/lib/ruleEngine';
import type { WaterSimulationInput } from './src/lib/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_CATEGORIES = new Set([
  'water',
  'education',
  'healthcare',
  'energy',
  'roads',
  'housing',
  'agriculture',
  'civic',
  'waste',
]);
const ALLOWED_CONDITIONS = new Set(['Optimal', 'Good', 'Moderate', 'Critical']);
const ALLOWED_PRIORITIES = new Set(['Low', 'Medium', 'High', 'Urgent']);
const ALLOWED_STATUSES = new Set(['Operational', 'Planned', 'In Progress', 'Maintenance Required']);
const ALLOWED_TX_STATUSES = new Set(['Operational', 'Overloaded', 'Fault', 'Offline']);
const ALLOWED_WASTE_STATUSES = new Set(['Optimal', 'Attention Needed', 'Overloaded']);
const ALLOWED_ALERT_STATUSES = new Set(['Open', 'Acknowledged', 'Resolved']);
const ALLOWED_SECTORS = new Set([
  'Water Supply',
  'Energy & Solar',
  'Roads & Drainage',
  'Education & Health',
  'Digital & Civic',
]);

function hasGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY' && key !== 'YOUR_GEMINI_API_KEY');
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeText(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen) || fallback;
}

async function startServer() {
  getDb();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'DIGITALTWIN VILLAGE API',
      database: 'sqlite',
      geminiConfigured: hasGeminiKey(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/snapshot', (_req, res) => {
    try {
      const snapshot = getVillageSnapshot(hasGeminiKey());
      res.json(snapshot);
    } catch (err) {
      console.error('GET /api/snapshot error:', err);
      res.status(500).json({ error: 'Failed to load village digital twin snapshot.' });
    }
  });

  app.put('/api/village', (req, res) => {
    try {
      const db = getDb();
      const current = getVillageSnapshot(hasGeminiKey()).village;
      const body = req.body ?? {};

      const name = sanitizeText(body.name, 90, current.name);
      const district = sanitizeText(body.district, 60, current.district);
      const state = sanitizeText(body.state, 60, current.state);
      const totalPopulation = Math.round(clampNum(body.totalPopulation, 200, 200000, current.totalPopulation));
      const totalHouseholds = Math.round(clampNum(body.totalHouseholds, 50, 50000, current.totalHouseholds));
      const annualGrowthRatePct = clampNum(body.annualGrowthRatePct, -2, 10, current.annualGrowthRatePct);
      const dailyWaterSupplyLiters = Math.round(
        clampNum(body.dailyWaterSupplyLiters, 5000, 10000000, current.dailyWaterSupplyLiters),
      );
      const perCapitaWaterLiters = clampNum(body.perCapitaWaterLiters, 20, 250, current.perCapitaWaterLiters);
      const distributionLossPct = clampNum(body.distributionLossPct, 0, 60, current.distributionLossPct);
      const waterStorageCapacityLiters = Math.round(
        clampNum(body.waterStorageCapacityLiters, 20000, 5000000, current.waterStorageCapacityLiters),
      );
      const currentWaterStorageLiters = Math.round(
        clampNum(body.currentWaterStorageLiters, 0, waterStorageCapacityLiters, current.currentWaterStorageLiters),
      );
      const dailyEnergyDemandKwh = clampNum(body.dailyEnergyDemandKwh, 100, 500000, current.dailyEnergyDemandKwh);
      const solarGenerationKwh = clampNum(body.solarGenerationKwh, 0, 500000, current.solarGenerationKwh);
      const gridSupplyKwh = clampNum(body.gridSupplyKwh, 0, 500000, current.gridSupplyKwh);
      const outageSimulated =
        typeof body.outageSimulated === 'boolean' ? (body.outageSimulated ? 1 : 0) : current.outageSimulated ? 1 : 0;
      const allocatedBudgetInr = Math.round(
        clampNum(body.allocatedBudgetInr, 500000, 500000000, current.allocatedBudgetInr),
      );
      const dailyWasteKg = clampNum(body.dailyWasteKg, 50, 50000, current.dailyWasteKg);
      const wasteRecycledPct = clampNum(body.wasteRecycledPct, 0, 100, current.wasteRecycledPct);
      const now = new Date().toISOString();

      db.prepare(`
        UPDATE villages SET
          name = ?,
          district = ?,
          state = ?,
          total_population = ?,
          total_households = ?,
          annual_growth_rate_pct = ?,
          daily_water_supply_liters = ?,
          per_capita_water_liters = ?,
          distribution_loss_pct = ?,
          water_storage_capacity_liters = ?,
          current_water_storage_liters = ?,
          daily_energy_demand_kwh = ?,
          solar_generation_kwh = ?,
          grid_supply_kwh = ?,
          outage_simulated = ?,
          allocated_budget_inr = ?,
          daily_waste_kg = ?,
          waste_recycled_pct = ?,
          updated_at = ?
        WHERE id = ?
      `).run(
        name,
        district,
        state,
        totalPopulation,
        totalHouseholds,
        annualGrowthRatePct,
        dailyWaterSupplyLiters,
        perCapitaWaterLiters,
        distributionLossPct,
        waterStorageCapacityLiters,
        currentWaterStorageLiters,
        dailyEnergyDemandKwh,
        solarGenerationKwh,
        gridSupplyKwh,
        outageSimulated,
        allocatedBudgetInr,
        dailyWasteKg,
        wasteRecycledPct,
        now,
        current.id,
      );

      db.prepare(`
        UPDATE population_records
        SET population = ?, households = ?, growth_rate_pct = ?
        WHERE village_id = ? AND year = 2026
      `).run(totalPopulation, totalHouseholds, annualGrowthRatePct, current.id);

      res.json(getVillageSnapshot(hasGeminiKey()));
    } catch (err) {
      console.error('PUT /api/village error:', err);
      res.status(500).json({ error: 'Failed to update village baseline.' });
    }
  });

  // Infrastructure CRUD (synchronized with 3D Digital Twin & GIS Map)
  app.get('/api/infrastructure', (_req, res) => {
    try {
      res.json({ infrastructure: getVillageSnapshot(hasGeminiKey()).infrastructure });
    } catch (err) {
      console.error('GET /api/infrastructure error:', err);
      res.status(500).json({ error: 'Failed to fetch infrastructure registry.' });
    }
  });

  app.post('/api/infrastructure', (req, res) => {
    try {
      const db = getDb();
      const snapshot = getVillageSnapshot(hasGeminiKey());
      const body = req.body ?? {};
      const name = sanitizeText(body.name, 120);
      if (!name) {
        res.status(400).json({ error: 'Asset name is required.' });
        return;
      }

      const category = ALLOWED_CATEGORIES.has(body.category) ? body.category : 'civic';
      const condition = ALLOWED_CONDITIONS.has(body.condition) ? body.condition : 'Good';
      const priority = ALLOWED_PRIORITIES.has(body.priority) ? body.priority : 'Medium';
      const status = ALLOWED_STATUSES.has(body.status) ? body.status : 'Operational';
      const defaultScore =
        condition === 'Optimal' ? 92 : condition === 'Good' ? 82 : condition === 'Moderate' ? 65 : 42;
      const conditionScore = Math.round(clampNum(body.conditionScore, 0, 100, defaultScore));
      const utilizationPct = clampNum(body.utilizationPct, 0, 100, 75);
      const capacityLabel = sanitizeText(body.capacityLabel, 80, 'Standard Unit');
      const latitude = clampNum(body.latitude, 22.55, 22.58, snapshot.village.latitude + (Math.random() - 0.5) * 0.004);
      const longitude = clampNum(body.longitude, 72.91, 72.95, snapshot.village.longitude + (Math.random() - 0.5) * 0.004);
      const sceneX = clampNum(body.sceneX, -52, 52, Number(((Math.random() - 0.5) * 32).toFixed(1)));
      const sceneZ = clampNum(body.sceneZ, -48, 48, Number(((Math.random() - 0.5) * 30).toFixed(1)));
      const notes = sanitizeText(body.notes, 400, '');
      const code = sanitizeText(
        body.code,
        16,
        `${category.slice(0, 3).toUpperCase()}-${String(snapshot.infrastructure.length + 1).padStart(2, '0')}`,
      );
      const lastInspected = new Date().toISOString().slice(0, 10);

      const insertRes = db
        .prepare(`
          INSERT INTO infrastructure (
            village_id, code, name, category, condition, condition_score, priority, status,
            capacity_label, utilization_pct, latitude, longitude, scene_x, scene_z, notes, last_inspected
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          snapshot.village.id,
          code,
          name,
          category,
          condition,
          conditionScore,
          priority,
          status,
          capacityLabel,
          utilizationPct,
          latitude,
          longitude,
          sceneX,
          sceneZ,
          notes,
          lastInspected,
        );

      const newId = Number(insertRes.lastInsertRowid);
      db.prepare(`
        INSERT INTO village_assets (village_id, infrastructure_id, asset_type, model_variant, scene_x, scene_y, scene_z, rotation_y)
        VALUES (?, ?, ?, ?, ?, 0, ?, 0)
      `).run(snapshot.village.id, newId, category, code, sceneX, sceneZ);

      res.status(201).json({
        id: newId,
        snapshot: getVillageSnapshot(hasGeminiKey()),
      });
    } catch (err) {
      console.error('POST /api/infrastructure error:', err);
      res.status(500).json({ error: 'Failed to create infrastructure asset.' });
    }
  });

  app.put('/api/infrastructure/:id', (req, res) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid infrastructure asset ID.' });
        return;
      }

      const existing = db.prepare('SELECT * FROM infrastructure WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Infrastructure asset not found.' });
        return;
      }

      const body = req.body ?? {};
      const name = sanitizeText(body.name, 120, String(existing.name));
      const category = ALLOWED_CATEGORIES.has(body.category) ? body.category : String(existing.category);
      const condition = ALLOWED_CONDITIONS.has(body.condition) ? body.condition : String(existing.condition);
      const priority = ALLOWED_PRIORITIES.has(body.priority) ? body.priority : String(existing.priority);
      const status = ALLOWED_STATUSES.has(body.status) ? body.status : String(existing.status);
      const conditionScore = Math.round(clampNum(body.conditionScore, 0, 100, Number(existing.condition_score)));
      const utilizationPct = clampNum(body.utilizationPct, 0, 100, Number(existing.utilization_pct));
      const capacityLabel = sanitizeText(body.capacityLabel, 80, String(existing.capacity_label));
      const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : String(existing.notes ?? '');
      const lastInspected = new Date().toISOString().slice(0, 10);

      db.prepare(`
        UPDATE infrastructure SET
          name = ?, category = ?, condition = ?, condition_score = ?, priority = ?,
          status = ?, capacity_label = ?, utilization_pct = ?, notes = ?, last_inspected = ?
        WHERE id = ?
      `).run(name, category, condition, conditionScore, priority, status, capacityLabel, utilizationPct, notes, lastInspected, id);

      res.json({ snapshot: getVillageSnapshot(hasGeminiKey()) });
    } catch (err) {
      console.error('PUT /api/infrastructure/:id error:', err);
      res.status(500).json({ error: 'Failed to update infrastructure asset.' });
    }
  });

  app.delete('/api/infrastructure/:id', (req, res) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid infrastructure asset ID.' });
        return;
      }
      db.prepare('DELETE FROM village_assets WHERE infrastructure_id = ?').run(id);
      db.prepare('DELETE FROM infrastructure WHERE id = ?').run(id);
      res.json({ snapshot: getVillageSnapshot(hasGeminiKey()) });
    } catch (err) {
      console.error('DELETE /api/infrastructure/:id error:', err);
      res.status(500).json({ error: 'Failed to delete infrastructure asset.' });
    }
  });

  // Electricity Transformers API
  app.put('/api/transformers/:id', (req, res) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid transformer ID.' });
        return;
      }
      const existing = db.prepare('SELECT * FROM transformers WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Transformer not found.' });
        return;
      }
      const body = req.body ?? {};
      const loadPct = clampNum(body.loadPct, 0, 130, Number(existing.load_pct));
      const temperatureC = clampNum(body.temperatureC, 20, 120, Number(existing.temperature_c));
      const status = ALLOWED_TX_STATUSES.has(body.status) ? body.status : String(existing.status);
      const condition = ALLOWED_CONDITIONS.has(body.condition) ? body.condition : String(existing.condition);
      const lastServiced = new Date().toISOString().slice(0, 10);

      db.prepare(`
        UPDATE transformers SET load_pct = ?, temperature_c = ?, status = ?, condition = ?, last_serviced = ?
        WHERE id = ?
      `).run(loadPct, temperatureC, status, condition, lastServiced, id);

      res.json({ snapshot: getVillageSnapshot(hasGeminiKey()) });
    } catch (err) {
      console.error('PUT /api/transformers/:id error:', err);
      res.status(500).json({ error: 'Failed to update transformer telemetry.' });
    }
  });

  // Waste Management Records API
  app.post('/api/waste', (req, res) => {
    try {
      const db = getDb();
      const snapshot = getVillageSnapshot(hasGeminiKey());
      const body = req.body ?? {};
      const wardName = sanitizeText(body.wardName, 80);
      if (!wardName) {
        res.status(400).json({ error: 'Ward name is required.' });
        return;
      }
      const dailyWasteKg = clampNum(body.dailyWasteKg, 10, 5000, 300);
      const wetCompostKg = clampNum(body.wetCompostKg, 0, dailyWasteKg, Math.round(dailyWasteKg * 0.45));
      const dryRecycledKg = clampNum(body.dryRecycledKg, 0, Math.max(0, dailyWasteKg - wetCompostKg), Math.round(dailyWasteKg * 0.25));
      const landfillKg = Math.max(0, Number((dailyWasteKg - wetCompostKg - dryRecycledKg).toFixed(1)));
      const collectionCoveragePct = clampNum(body.collectionCoveragePct, 10, 100, 88);
      const segregationScore = clampNum(body.segregationScore, 0, 100, 76);
      const status = ALLOWED_WASTE_STATUSES.has(body.status)
        ? body.status
        : landfillKg / Math.max(1, dailyWasteKg) > 0.4
          ? 'Overloaded'
          : 'Optimal';
      const now = new Date().toISOString();

      db.prepare(`
        INSERT INTO waste_records (
          village_id, ward_name, daily_waste_kg, wet_compost_kg, dry_recycled_kg,
          landfill_kg, collection_coverage_pct, segregation_score, status, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        snapshot.village.id,
        wardName,
        dailyWasteKg,
        wetCompostKg,
        dryRecycledKg,
        landfillKg,
        collectionCoveragePct,
        segregationScore,
        status,
        now,
      );

      res.status(201).json({ snapshot: getVillageSnapshot(hasGeminiKey()) });
    } catch (err) {
      console.error('POST /api/waste error:', err);
      res.status(500).json({ error: 'Failed to create waste record.' });
    }
  });

  app.put('/api/waste/:id', (req, res) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid waste record ID.' });
        return;
      }
      const existing = db.prepare('SELECT * FROM waste_records WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Waste record not found.' });
        return;
      }
      const body = req.body ?? {};
      const dailyWasteKg = clampNum(body.dailyWasteKg, 10, 5000, Number(existing.daily_waste_kg));
      const wetCompostKg = clampNum(body.wetCompostKg, 0, dailyWasteKg, Number(existing.wet_compost_kg));
      const dryRecycledKg = clampNum(body.dryRecycledKg, 0, Math.max(0, dailyWasteKg - wetCompostKg), Number(existing.dry_recycled_kg));
      const landfillKg = Math.max(0, Number((dailyWasteKg - wetCompostKg - dryRecycledKg).toFixed(1)));
      const collectionCoveragePct = clampNum(body.collectionCoveragePct, 10, 100, Number(existing.collection_coverage_pct));
      const segregationScore = clampNum(body.segregationScore, 0, 100, Number(existing.segregation_score));
      const status = ALLOWED_WASTE_STATUSES.has(body.status)
        ? body.status
        : landfillKg / Math.max(1, dailyWasteKg) > 0.4
          ? 'Overloaded'
          : segregationScore < 70
            ? 'Attention Needed'
            : 'Optimal';
      const now = new Date().toISOString();

      db.prepare(`
        UPDATE waste_records SET
          daily_waste_kg = ?, wet_compost_kg = ?, dry_recycled_kg = ?, landfill_kg = ?,
          collection_coverage_pct = ?, segregation_score = ?, status = ?, updated_at = ?
        WHERE id = ?
      `).run(dailyWasteKg, wetCompostKg, dryRecycledKg, landfillKg, collectionCoveragePct, segregationScore, status, now, id);

      res.json({ snapshot: getVillageSnapshot(hasGeminiKey()) });
    } catch (err) {
      console.error('PUT /api/waste/:id error:', err);
      res.status(500).json({ error: 'Failed to update waste record.' });
    }
  });

  // Smart Alerts Resolution API
  app.get('/api/alerts', (_req, res) => {
    try {
      res.json({ alerts: getVillageSnapshot(hasGeminiKey()).alerts });
    } catch (err) {
      console.error('GET /api/alerts error:', err);
      res.status(500).json({ error: 'Failed to fetch smart alerts.' });
    }
  });

  app.put('/api/alerts/:id', (req, res) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid alert ID.' });
        return;
      }
      const status = req.body?.status;
      if (!ALLOWED_ALERT_STATUSES.has(status)) {
        res.status(400).json({ error: 'Alert status must be Open, Acknowledged, or Resolved.' });
        return;
      }
      const now = new Date().toISOString();
      db.prepare('UPDATE alerts SET status = ?, updated_at = ? WHERE id = ?').run(status, now, id);
      res.json({ snapshot: getVillageSnapshot(hasGeminiKey()) });
    } catch (err) {
      console.error('PUT /api/alerts/:id error:', err);
      res.status(500).json({ error: 'Failed to update alert status.' });
    }
  });

  // Simulation Scenarios
  app.post('/api/simulations', (req, res) => {
    try {
      const db = getDb();
      const snapshot = getVillageSnapshot(hasGeminiKey());
      const body = req.body ?? {};
      const name = sanitizeText(body.name, 90, 'Custom Village Scenario');
      const description = sanitizeText(body.description, 300, 'Saved planning scenario');
      const simInput: WaterSimulationInput = {
        population: Math.round(clampNum(body.population, 200, 200000, snapshot.village.totalPopulation)),
        consumptionPerPersonLpd: clampNum(body.consumptionPerPersonLpd, 20, 250, snapshot.village.perCapitaWaterLiters),
        availableSupplyLpd: Math.round(clampNum(body.availableSupplyLpd, 5000, 10000000, snapshot.village.dailyWaterSupplyLiters)),
        distributionLossPct: clampNum(body.distributionLossPct, 0, 60, snapshot.village.distributionLossPct),
        annualGrowthRatePct: clampNum(body.annualGrowthRatePct, -2, 10, snapshot.village.annualGrowthRatePct),
      };
      const estimatedCapexInr = Math.round(clampNum(body.estimatedCapexInr, 0, 500000000, 0));
      const result = runWaterSimulation(simInput);
      const now = new Date().toISOString();

      const insertRes = db
        .prepare(`
          INSERT INTO simulation_scenarios (
            village_id, name, description, population_input, consumption_per_person_lpd,
            available_supply_lpd, distribution_loss_pct, annual_growth_rate_pct,
            estimated_capex_inr, daily_demand_lpd, daily_shortage_lpd, availability_pct, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          snapshot.village.id,
          name,
          description,
          result.inputs.population,
          result.inputs.consumptionPerPersonLpd,
          result.inputs.availableSupplyLpd,
          result.inputs.distributionLossPct,
          result.inputs.annualGrowthRatePct,
          estimatedCapexInr,
          result.netDailyDemandLpd,
          result.dailyShortageLpd,
          result.waterAvailabilityPct,
          now,
        );

      const scenarioId = Number(insertRes.lastInsertRowid);
      db.prepare(`
        INSERT INTO simulation_results (village_id, scenario_id, simulation_type, inputs_json, outputs_json, created_at)
        VALUES (?, ?, 'water_demand', ?, ?, ?)
      `).run(snapshot.village.id, scenarioId, JSON.stringify(simInput), JSON.stringify(result), now);

      res.status(201).json({
        id: scenarioId,
        result,
        snapshot: getVillageSnapshot(hasGeminiKey()),
      });
    } catch (err) {
      console.error('POST /api/simulations error:', err);
      res.status(500).json({ error: 'Failed to save simulation scenario.' });
    }
  });

  app.delete('/api/simulations/:id', (req, res) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid scenario ID.' });
        return;
      }
      db.prepare('DELETE FROM simulation_scenarios WHERE id = ?').run(id);
      res.json({ snapshot: getVillageSnapshot(hasGeminiKey()) });
    } catch (err) {
      console.error('DELETE /api/simulations/:id error:', err);
      res.status(500).json({ error: 'Failed to delete scenario.' });
    }
  });

  // Budget items CRUD
  app.post('/api/budget', (req, res) => {
    try {
      const db = getDb();
      const snapshot = getVillageSnapshot(hasGeminiKey());
      const body = req.body ?? {};
      const itemName = sanitizeText(body.itemName, 140);
      if (!itemName) {
        res.status(400).json({ error: 'Budget item name is required.' });
        return;
      }
      const scenarioName = sanitizeText(body.scenarioName, 80, 'Resilient Smart Village');
      const sector = ALLOWED_SECTORS.has(body.sector) ? body.sector : 'Water Supply';
      const unit = sanitizeText(body.unit, 30, 'unit');
      const quantity = clampNum(body.quantity, 0.1, 100000, 1);
      const unitPriceInr = clampNum(body.unitPriceInr, 100, 500000000, 100000);
      const expectedBenefitScore = clampNum(body.expectedBenefitScore, 1, 100, 80);
      const notes = sanitizeText(body.notes, 300, 'Estimated planning cost');

      db.prepare(`
        INSERT INTO budget_items (
          village_id, scenario_name, sector, item_name, unit, quantity, unit_price_inr,
          expected_benefit_score, is_estimate, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(
        snapshot.village.id,
        scenarioName,
        sector,
        itemName,
        unit,
        quantity,
        unitPriceInr,
        expectedBenefitScore,
        notes,
      );

      res.status(201).json({ snapshot: getVillageSnapshot(hasGeminiKey()) });
    } catch (err) {
      console.error('POST /api/budget error:', err);
      res.status(500).json({ error: 'Failed to create budget item.' });
    }
  });

  app.delete('/api/budget/:id', (req, res) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid budget item ID.' });
        return;
      }
      db.prepare('DELETE FROM budget_items WHERE id = ?').run(id);
      res.json({ snapshot: getVillageSnapshot(hasGeminiKey()) });
    } catch (err) {
      console.error('DELETE /api/budget/:id error:', err);
      res.status(500).json({ error: 'Failed to delete budget item.' });
    }
  });

  // Settings: Reset Demo Data
  app.post('/api/settings/reset-demo', (_req, res) => {
    try {
      resetDemoDatabase();
      res.json({ snapshot: getVillageSnapshot(hasGeminiKey()) });
    } catch (err) {
      console.error('POST /api/settings/reset-demo error:', err);
      res.status(500).json({ error: 'Failed to reset demonstration dataset.' });
    }
  });

  // AI Village Assistant (Backend-Only Gemini API + Deterministic Rule Engine Fallback)
  app.post('/api/ai/analyze', async (req, res) => {
    try {
      const db = getDb();
      const snapshot = getVillageSnapshot(hasGeminiKey());
      const body = req.body ?? {};
      const prompt = sanitizeText(body.prompt, 1200);
      if (!prompt) {
        res.status(400).json({ error: 'Please enter a village planning question.' });
        return;
      }

      const mode = body.mode === 'rule-based' ? 'rule-based' : 'auto';
      const reportMode = Boolean(body.reportMode);
      const waterInput: WaterSimulationInput | undefined = body.waterSimulation
        ? {
            population: Math.round(clampNum(body.waterSimulation.population, 200, 200000, snapshot.village.totalPopulation)),
            consumptionPerPersonLpd: clampNum(body.waterSimulation.consumptionPerPersonLpd, 20, 250, snapshot.village.perCapitaWaterLiters),
            availableSupplyLpd: Math.round(clampNum(body.waterSimulation.availableSupplyLpd, 5000, 10000000, snapshot.village.dailyWaterSupplyLiters)),
            distributionLossPct: clampNum(body.waterSimulation.distributionLossPct, 0, 60, snapshot.village.distributionLossPct),
            annualGrowthRatePct: clampNum(body.waterSimulation.annualGrowthRatePct, -2, 10, snapshot.village.annualGrowthRatePct),
          }
        : undefined;

      let responseText = '';
      let engine: 'gemini' | 'rule-based' = 'rule-based';
      let modelName = 'DigitalTwin Deterministic Analyst v2.0';
      let fallbackReason: string | undefined;

      if (mode === 'auto' && hasGeminiKey()) {
        try {
          const ai = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY,
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
          });
          const waterSim = runWaterSimulation(
            waterInput ?? {
              population: snapshot.village.totalPopulation,
              consumptionPerPersonLpd: snapshot.village.perCapitaWaterLiters,
              availableSupplyLpd: snapshot.village.dailyWaterSupplyLiters,
              distributionLossPct: snapshot.village.distributionLossPct,
              annualGrowthRatePct: snapshot.village.annualGrowthRatePct,
            },
          );
          const storage = computeWaterStorageMetrics(snapshot.village, waterSim);
          const elecSim = runElectricitySimulation(buildDefaultElectricityInput(snapshot));
          const wasteSim = runWasteAnalysis(snapshot.village, snapshot.wasteRecords);
          const popProj = runPopulationProjection(
            snapshot.village.totalPopulation,
            snapshot.village.totalHouseholds,
            snapshot.village.annualGrowthRatePct,
            snapshot.village.perCapitaWaterLiters,
          );
          const kpis = computeVillageKPIs(snapshot);
          const budget = summarizeBudget(snapshot.budgetItems);

          const contextPayload = {
            notice: 'Demonstration Dataset (Sundarpur Model Village — simulated planning estimates)',
            village: snapshot.village,
            kpis: {
              developmentScore: kpis.developmentScore,
              waterAvailabilityPct: waterSim.waterAvailabilityPct,
              dailyWaterShortageLpd: waterSim.dailyShortageLpd,
              storageFillPct: storage.storageFillPct,
              reserveHours: storage.reserveHours,
              litersPerHouseholdDay: storage.litersPerHouseholdDay,
              electricityAvailabilityPct: elecSim.availabilityPct,
              electricityShortageKwh: elecSim.shortageKwh,
              renewableSharePct: elecSim.renewableSharePct,
              outageSimulated: elecSim.outageActive,
              peakTransformerLoadPct: elecSim.peakTransformerLoadPct,
              wastePerformanceScore: wasteSim.performanceScore,
              wasteDiversionPct: wasteSim.diversionRatePct,
            },
            householdsByWard: snapshot.households,
            transformers: snapshot.transformers,
            wasteRecords: snapshot.wasteRecords,
            openAlerts: snapshot.alerts.filter((a) => a.status !== 'Resolved').map((a) => ({
              code: a.code,
              title: a.title,
              severity: a.severity,
              category: a.category,
            })),
            waterForecasts: waterSim.forecasts,
            populationProjection: {
              year5: popProj.year5Population,
              year10: popProj.year10Population,
              year20: popProj.year20Population,
            },
            infrastructure: snapshot.infrastructure.map((a) => ({
              id: a.id,
              code: a.code,
              name: a.name,
              category: a.category,
              condition: a.condition,
              conditionScore: a.conditionScore,
              priority: a.priority,
              status: a.status,
              notes: a.notes,
            })),
            budgetTotalInr: budget.totalCostInr,
            allocatedBudgetInr: snapshot.village.allocatedBudgetInr,
            developmentProjects: snapshot.developmentProjects,
          };

          const geminiResult = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `Village Digital Twin Context (JSON):\n${JSON.stringify(contextPayload)}\n\n${
              reportMode
                ? 'Generate a structured competition-ready Executive Smart Village Report with sections for Water, Electricity, Infrastructure Maintenance, Waste Management, Budget Alignment, and a 12-Month Action Plan.'
                : `User Planning Question: ${prompt}`
            }`,
            config: {
              systemInstruction:
                'You are the Senior Smart Village Digital Twin Engineer for DIGITALTWIN VILLAGE. Answer strictly using the provided SQLite JSON telemetry. Use crisp markdown headings and bullet points with exact numbers, asset codes (e.g., WTR-01, ELC-01), and transparent calculations. Never fabricate real-world survey claims; acknowledge that figures come from the demonstration digital twin dataset.',
            },
          });

          if (geminiResult.text && geminiResult.text.trim().length > 0) {
            responseText = geminiResult.text.trim();
            engine = 'gemini';
            modelName = 'gemini-4-hydrogen';
          }
        } catch (geminiErr) {
          console.warn('Gemini call failed, switching to deterministic rule engine:', geminiErr);
          fallbackReason = 'Gemini API temporarily unavailable — answered with deterministic rule engine.';
        }
      } else if (mode === 'auto' && !hasGeminiKey()) {
        fallbackReason = 'GEMINI_API_KEY not configured — answered with built-in deterministic rule engine.';
      }

      if (!responseText) {
        const ruleRes = runDeterministicVillageAdvisor(prompt, snapshot, waterInput, { reportMode });
        responseText = ruleRes.response;
        engine = ruleRes.engine;
        modelName = ruleRes.modelName;
      }

      const now = new Date().toISOString();
      const insertRes = db
        .prepare(`
          INSERT INTO ai_recommendations (village_id, prompt, response, engine, model_name, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `)
        .run(snapshot.village.id, prompt, responseText, engine, modelName, now);

      res.json({
        id: Number(insertRes.lastInsertRowid),
        prompt,
        response: responseText,
        engine,
        modelName,
        fallbackReason,
        createdAt: now,
        snapshot: getVillageSnapshot(hasGeminiKey()),
      });
    } catch (err) {
      console.error('POST /api/ai/analyze error:', err);
      res.status(500).json({ error: 'Failed to analyze village planning query.' });
    }
  });

  // Frontend middleware (Vite in dev, static dist in production)
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`DIGITALTWIN VILLAGE running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
