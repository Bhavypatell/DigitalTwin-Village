import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  allocateExpansionSlot,
  bumpSyncVersion,
  generateNextAssetCode,
  getCurrentSyncVersion,
  getDb,
  getInfrastructureAssetByIdOrCode,
  getVillageSnapshot,
  getVillageSnapshotWithAlertDiff,
  resetDemoDatabase,
  withTransaction,
  type AlertSyncDiff,
} from './server/db';
import { realtimeBroker } from './server/realtime';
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
import type {
  AssetCategory,
  ElectricitySupplyStatus,
  RealtimeEventType,
  WaterSimulationInput,
  WaterSimulationResult,
  WaterSupplyStatus,
} from './src/lib/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_CATEGORIES = new Set<AssetCategory>([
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
const ALLOWED_WATER_STATUSES = new Set<WaterSupplyStatus>([
  'Available',
  'Low Pressure',
  'Shortage',
  'Disconnected',
]);
const ALLOWED_ELECTRICITY_STATUSES = new Set<ElectricitySupplyStatus>([
  'Connected',
  'Solar Backup',
  'Voltage Drop',
  'Outage',
]);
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

function broadcastAlertDiff(version: number, diff: AlertSyncDiff): void {
  for (const alert of diff.createdAlerts) {
    realtimeBroker.broadcast('alert.created', version, { alert });
  }
  for (const alert of diff.resolvedAlerts) {
    realtimeBroker.broadcast('alert.resolved', version, { alert });
  }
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
      syncVersion: getCurrentSyncVersion(),
      connectedClients: realtimeBroker.getClientCount(),
      lastEventId: realtimeBroker.getLastEventId(),
      geminiConfigured: hasGeminiKey(),
      timestamp: new Date().toISOString(),
    });
  });

  // Real-Time Server-Sent Events (SSE) stream for all connected Digital Twin modules & tabs
  app.get('/api/events', (req, res) => {
    realtimeBroker.handleConnection(req, res, getCurrentSyncVersion());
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

  // Authoritative Village Baseline Update (Water / Electricity / Population / Settings)
  app.put('/api/village', (req, res) => {
    try {
      const db = getDb();
      const body = req.body ?? {};
      const geminiReady = hasGeminiKey();

      const txResult = withTransaction(db, () => {
        const current = getVillageSnapshot(geminiReady).village;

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

        const version = bumpSyncVersion(db, current.id);
        const { snapshot, alertDiff } = getVillageSnapshotWithAlertDiff(geminiReady);

        // Determine domain event types to emit
        const eventsToEmit: RealtimeEventType[] = [];
        if (
          body.dailyWaterSupplyLiters !== undefined ||
          body.perCapitaWaterLiters !== undefined ||
          body.distributionLossPct !== undefined ||
          body.waterStorageCapacityLiters !== undefined ||
          body.currentWaterStorageLiters !== undefined
        ) {
          eventsToEmit.push('water.updated');
        }
        if (
          body.dailyEnergyDemandKwh !== undefined ||
          body.solarGenerationKwh !== undefined ||
          body.gridSupplyKwh !== undefined ||
          body.outageSimulated !== undefined
        ) {
          eventsToEmit.push('electricity.updated');
        }
        if (
          body.totalPopulation !== undefined ||
          body.totalHouseholds !== undefined ||
          body.annualGrowthRatePct !== undefined
        ) {
          eventsToEmit.push('population.updated');
        }
        if (eventsToEmit.length === 0) {
          eventsToEmit.push('water.updated');
        }

        return { version, snapshot, alertDiff, eventsToEmit };
      });

      for (const evtType of txResult.eventsToEmit) {
        realtimeBroker.broadcast(evtType, txResult.version, {
          village: txResult.snapshot.village,
          snapshot: txResult.snapshot,
        });
      }
      broadcastAlertDiff(txResult.version, txResult.alertDiff);

      res.json(txResult.snapshot);
    } catch (err) {
      console.error('PUT /api/village error:', err);
      res.status(500).json({ error: 'Failed to update village baseline.' });
    }
  });

  // Infrastructure CRUD (Single Source of Truth for 3D Village, GIS Map, Dashboard, Alerts, AI)
  app.get('/api/infrastructure', (_req, res) => {
    try {
      const snapshot = getVillageSnapshot(hasGeminiKey());
      res.json({
        syncVersion: snapshot.syncVersion,
        infrastructure: snapshot.infrastructure,
      });
    } catch (err) {
      console.error('GET /api/infrastructure error:', err);
      res.status(500).json({ error: 'Failed to fetch infrastructure registry.' });
    }
  });

  // Fetch single authoritative asset by numeric ID OR persistent code (e.g. GET /api/infrastructure/HOUSE-001)
  app.get('/api/infrastructure/:id', (req, res) => {
    try {
      const record = getInfrastructureAssetByIdOrCode(req.params.id);
      if (!record) {
        res.status(404).json({ error: `Infrastructure asset "${req.params.id}" not found.` });
        return;
      }
      res.json({
        ok: true,
        syncVersion: record.syncVersion,
        asset: record.asset,
        relatedAlerts: record.relatedAlerts,
      });
    } catch (err) {
      console.error('GET /api/infrastructure/:id error:', err);
      res.status(500).json({ error: 'Failed to fetch infrastructure asset details.' });
    }
  });

  app.post('/api/infrastructure', (req, res) => {
    try {
      const db = getDb();
      const body = req.body ?? {};
      const name = sanitizeText(body.name, 120);
      if (!name) {
        res.status(400).json({ error: 'Asset name is required.' });
        return;
      }
      const geminiReady = hasGeminiKey();

      const txResult = withTransaction(db, () => {
        const currentSnap = getVillageSnapshot(geminiReady);
        const villageId = currentSnap.village.id;

        const category: AssetCategory = ALLOWED_CATEGORIES.has(body.category) ? body.category : 'civic';
        const condition = ALLOWED_CONDITIONS.has(body.condition) ? body.condition : 'Good';
        const priority = ALLOWED_PRIORITIES.has(body.priority) ? body.priority : 'Medium';
        const status = ALLOWED_STATUSES.has(body.status) ? body.status : 'Operational';
        const waterStatus: WaterSupplyStatus = ALLOWED_WATER_STATUSES.has(body.waterStatus)
          ? body.waterStatus
          : 'Available';
        const electricityStatus: ElectricitySupplyStatus = ALLOWED_ELECTRICITY_STATUSES.has(body.electricityStatus)
          ? body.electricityStatus
          : 'Connected';

        const requestedCode = sanitizeText(body.code, 24).toUpperCase();
        const code = requestedCode || generateNextAssetCode(db, villageId, category);

        // Enforce unique persistent infrastructure code
        const duplicate = db
          .prepare('SELECT id FROM infrastructure WHERE village_id = ? AND UPPER(code) = UPPER(?)')
          .get(villageId, code);
        if (duplicate) {
          return { conflict: `Infrastructure asset ID "${code}" already exists.` as const };
        }

        const defaultScore =
          condition === 'Optimal' ? 92 : condition === 'Good' ? 82 : condition === 'Moderate' ? 65 : 42;
        const conditionScore = Math.round(clampNum(body.conditionScore, 0, 100, defaultScore));
        const utilizationPct = clampNum(body.utilizationPct, 0, 120, 75);
        const occupants = Math.round(
          clampNum(body.occupants, 0, 5000, category === 'housing' ? 4 : 0),
        );
        const hasSolarRoof = typeof body.hasSolarRoof === 'boolean' ? (body.hasSolarRoof ? 1 : 0) : 0;

        const slot = allocateExpansionSlot(db, villageId);
        const wardName = sanitizeText(body.wardName, 80, slot.wardName);
        const capacityLabel = sanitizeText(
          body.capacityLabel,
          80,
          category === 'housing'
            ? `${occupants} Residents${hasSolarRoof ? ' · 2 kW Solar' : ''}`
            : 'Standard Unit',
        );
        const latitude =
          body.latitude !== undefined ? clampNum(body.latitude, 22.55, 22.58, slot.lat) : slot.lat;
        const longitude =
          body.longitude !== undefined ? clampNum(body.longitude, 72.91, 72.95, slot.lng) : slot.lng;
        const sceneX =
          body.sceneX !== undefined ? clampNum(body.sceneX, -58, 58, slot.sceneX) : slot.sceneX;
        const sceneZ =
          body.sceneZ !== undefined ? clampNum(body.sceneZ, -56, 56, slot.sceneZ) : slot.sceneZ;
        const notes = sanitizeText(body.notes, 400, '');
        const now = new Date().toISOString();
        const lastInspected = now.slice(0, 10);

        const insertRes = db
          .prepare(`
            INSERT INTO infrastructure (
              village_id, code, name, category, condition, condition_score, priority, status,
              water_status, electricity_status, ward_name, occupants, has_solar_roof,
              capacity_label, utilization_pct, latitude, longitude, scene_x, scene_z,
              notes, last_inspected, version, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
          `)
          .run(
            villageId,
            code,
            name,
            category,
            condition,
            conditionScore,
            priority,
            status,
            waterStatus,
            electricityStatus,
            wardName,
            occupants,
            hasSolarRoof,
            capacityLabel,
            utilizationPct,
            latitude,
            longitude,
            sceneX,
            sceneZ,
            notes,
            lastInspected,
            now,
          );

        const newId = Number(insertRes.lastInsertRowid);
        db.prepare(`
          INSERT INTO village_assets (village_id, infrastructure_id, asset_type, model_variant, scene_x, scene_y, scene_z, rotation_y)
          VALUES (?, ?, ?, ?, ?, 0, ?, 0)
        `).run(villageId, newId, category, code, sceneX, sceneZ);

        // Keep village household & population totals synchronized when adding a residential house
        if (category === 'housing') {
          db.prepare(
            'UPDATE villages SET total_households = total_households + 1, total_population = total_population + ? WHERE id = ?',
          ).run(Math.max(1, occupants), villageId);
          db.prepare(
            'UPDATE population_records SET households = households + 1, population = population + ? WHERE village_id = ? AND year = 2026',
          ).run(Math.max(1, occupants), villageId);
        }

        const version = bumpSyncVersion(db, villageId);
        const { snapshot, alertDiff } = getVillageSnapshotWithAlertDiff(geminiReady);
        const createdAsset = snapshot.infrastructure.find((a) => a.id === newId) ?? null;

        return { conflict: null, newId, createdAsset, version, snapshot, alertDiff };
      });

      if (txResult.conflict) {
        res.status(409).json({ error: txResult.conflict });
        return;
      }

      realtimeBroker.broadcast('infrastructure.created', txResult.version, {
        asset: txResult.createdAsset,
        village: txResult.snapshot.village,
        alerts: txResult.snapshot.alerts,
      });
      if (txResult.createdAsset?.category === 'housing') {
        realtimeBroker.broadcast('population.updated', txResult.version, {
          village: txResult.snapshot.village,
        });
      }
      broadcastAlertDiff(txResult.version, txResult.alertDiff);

      res.status(201).json({
        ok: true,
        id: txResult.newId,
        version: txResult.version,
        asset: txResult.createdAsset,
        snapshot: txResult.snapshot,
      });
    } catch (err) {
      console.error('POST /api/infrastructure error:', err);
      res.status(500).json({ error: 'Failed to create infrastructure asset.' });
    }
  });

  app.put('/api/infrastructure/:id', (req, res) => {
    try {
      const db = getDb();
      const param = String(req.params.id).trim();
      const isNumeric = /^\d+$/.test(param);
      const body = req.body ?? {};
      const geminiReady = hasGeminiKey();

      const txResult = withTransaction(db, () => {
        const existing = (
          isNumeric
            ? db.prepare('SELECT * FROM infrastructure WHERE id = ?').get(Number(param))
            : db.prepare('SELECT * FROM infrastructure WHERE UPPER(code) = UPPER(?)').get(param)
        ) as Record<string, unknown> | undefined;

        if (!existing) {
          return { status: 404 as const, error: 'Infrastructure asset not found.' };
        }

        // Optimistic concurrency guard if client sends expectedVersion
        const currentAssetVersion = Number(existing.version ?? 1);
        if (
          body.expectedVersion !== undefined &&
          Number(body.expectedVersion) !== currentAssetVersion
        ) {
          return {
            status: 409 as const,
            error: `Version conflict: asset ${existing.code} was updated by another session (v${currentAssetVersion}).`,
          };
        }

        const id = Number(existing.id);
        const villageId = Number(existing.village_id);
        const name = sanitizeText(body.name, 120, String(existing.name));
        const category = ALLOWED_CATEGORIES.has(body.category)
          ? body.category
          : String(existing.category);
        const condition = ALLOWED_CONDITIONS.has(body.condition)
          ? body.condition
          : String(existing.condition);
        const priority = ALLOWED_PRIORITIES.has(body.priority)
          ? body.priority
          : String(existing.priority);
        const status = ALLOWED_STATUSES.has(body.status) ? body.status : String(existing.status);
        const waterStatus: WaterSupplyStatus = ALLOWED_WATER_STATUSES.has(body.waterStatus)
          ? body.waterStatus
          : ((existing.water_status ? String(existing.water_status) : 'Available') as WaterSupplyStatus);
        const electricityStatus: ElectricitySupplyStatus = ALLOWED_ELECTRICITY_STATUSES.has(
          body.electricityStatus,
        )
          ? body.electricityStatus
          : ((existing.electricity_status
              ? String(existing.electricity_status)
              : 'Connected') as ElectricitySupplyStatus);
        const wardName = sanitizeText(body.wardName, 80, String(existing.ward_name ?? 'Central Zone'));
        const occupants = Math.round(clampNum(body.occupants, 0, 5000, Number(existing.occupants ?? 0)));
        const hasSolarRoof =
          typeof body.hasSolarRoof === 'boolean'
            ? body.hasSolarRoof
              ? 1
              : 0
            : Number(existing.has_solar_roof ?? 0);
        const conditionScore = Math.round(
          clampNum(body.conditionScore, 0, 100, Number(existing.condition_score)),
        );
        const utilizationPct = clampNum(body.utilizationPct, 0, 120, Number(existing.utilization_pct));
        const capacityLabel = sanitizeText(body.capacityLabel, 80, String(existing.capacity_label));
        const notes =
          typeof body.notes === 'string'
            ? body.notes.trim().slice(0, 400)
            : String(existing.notes ?? '');
        const now = new Date().toISOString();
        const lastInspected = now.slice(0, 10);

        const waterChanged = waterStatus !== String(existing.water_status ?? 'Available');
        const electricityChanged =
          electricityStatus !== String(existing.electricity_status ?? 'Connected');

        db.prepare(`
          UPDATE infrastructure SET
            name = ?, category = ?, condition = ?, condition_score = ?, priority = ?,
            status = ?, water_status = ?, electricity_status = ?, ward_name = ?,
            occupants = ?, has_solar_roof = ?, capacity_label = ?, utilization_pct = ?,
            notes = ?, last_inspected = ?, version = COALESCE(version, 1) + 1, updated_at = ?
          WHERE id = ?
        `).run(
          name,
          category,
          condition,
          conditionScore,
          priority,
          status,
          waterStatus,
          electricityStatus,
          wardName,
          occupants,
          hasSolarRoof,
          capacityLabel,
          utilizationPct,
          notes,
          lastInspected,
          now,
          id,
        );

        const version = bumpSyncVersion(db, villageId);
        const { snapshot, alertDiff } = getVillageSnapshotWithAlertDiff(geminiReady);
        const updatedAsset = snapshot.infrastructure.find((a) => a.id === id) ?? null;

        return {
          status: 200 as const,
          version,
          updatedAsset,
          waterChanged,
          electricityChanged,
          snapshot,
          alertDiff,
        };
      });

      if (txResult.status !== 200) {
        res.status(txResult.status).json({ error: txResult.error });
        return;
      }

      realtimeBroker.broadcast('infrastructure.updated', txResult.version, {
        asset: txResult.updatedAsset,
        alerts: txResult.snapshot.alerts,
      });
      if (txResult.waterChanged && txResult.updatedAsset) {
        realtimeBroker.broadcast('water.updated', txResult.version, {
          assetId: txResult.updatedAsset.id,
          assetCode: txResult.updatedAsset.code,
          waterStatus: txResult.updatedAsset.waterStatus,
          asset: txResult.updatedAsset,
        });
      }
      if (txResult.electricityChanged && txResult.updatedAsset) {
        realtimeBroker.broadcast('electricity.updated', txResult.version, {
          assetId: txResult.updatedAsset.id,
          assetCode: txResult.updatedAsset.code,
          electricityStatus: txResult.updatedAsset.electricityStatus,
          asset: txResult.updatedAsset,
        });
      }
      broadcastAlertDiff(txResult.version, txResult.alertDiff);

      res.json({
        ok: true,
        version: txResult.version,
        asset: txResult.updatedAsset,
        snapshot: txResult.snapshot,
      });
    } catch (err) {
      console.error('PUT /api/infrastructure/:id error:', err);
      res.status(500).json({ error: 'Failed to update infrastructure asset.' });
    }
  });

  app.delete('/api/infrastructure/:id', (req, res) => {
    try {
      const db = getDb();
      const param = String(req.params.id).trim();
      const isNumeric = /^\d+$/.test(param);
      const geminiReady = hasGeminiKey();

      const txResult = withTransaction(db, () => {
        const existing = (
          isNumeric
            ? db.prepare('SELECT * FROM infrastructure WHERE id = ?').get(Number(param))
            : db.prepare('SELECT * FROM infrastructure WHERE UPPER(code) = UPPER(?)').get(param)
        ) as Record<string, unknown> | undefined;

        if (!existing) {
          return { status: 404 as const, error: 'Infrastructure asset not found.' };
        }

        const id = Number(existing.id);
        const villageId = Number(existing.village_id);
        const code = String(existing.code);
        const category = String(existing.category);
        const occupants = Math.max(0, Number(existing.occupants ?? 0));

        // Clean up asset-linked alerts and spatial records atomically
        db.prepare('DELETE FROM alerts WHERE related_asset_id = ? OR UPPER(related_asset_code) = UPPER(?)').run(
          id,
          code,
        );
        db.prepare('DELETE FROM village_assets WHERE infrastructure_id = ?').run(id);
        db.prepare('DELETE FROM infrastructure WHERE id = ?').run(id);

        if (category === 'housing') {
          db.prepare(
            'UPDATE villages SET total_households = MAX(1, total_households - 1), total_population = MAX(100, total_population - ?) WHERE id = ?',
          ).run(occupants, villageId);
          db.prepare(
            'UPDATE population_records SET households = MAX(1, households - 1), population = MAX(100, population - ?) WHERE village_id = ? AND year = 2026',
          ).run(occupants, villageId);
        }

        const version = bumpSyncVersion(db, villageId);
        const { snapshot, alertDiff } = getVillageSnapshotWithAlertDiff(geminiReady);

        return { status: 200 as const, id, code, category, version, snapshot, alertDiff };
      });

      if (txResult.status !== 200) {
        res.status(txResult.status).json({ error: txResult.error });
        return;
      }

      realtimeBroker.broadcast('infrastructure.deleted', txResult.version, {
        id: txResult.id,
        code: txResult.code,
        village: txResult.snapshot.village,
        alerts: txResult.snapshot.alerts,
      });
      if (txResult.category === 'housing') {
        realtimeBroker.broadcast('population.updated', txResult.version, {
          village: txResult.snapshot.village,
        });
      }
      broadcastAlertDiff(txResult.version, txResult.alertDiff);

      res.json({
        ok: true,
        id: txResult.id,
        code: txResult.code,
        version: txResult.version,
        snapshot: txResult.snapshot,
      });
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
      const body = req.body ?? {};
      const geminiReady = hasGeminiKey();

      const txResult = withTransaction(db, () => {
        const existing = db.prepare('SELECT * FROM transformers WHERE id = ?').get(id) as
          | Record<string, unknown>
          | undefined;
        if (!existing) {
          return { status: 404 as const, error: 'Transformer not found.' };
        }
        const villageId = Number(existing.village_id);
        const loadPct = clampNum(body.loadPct, 0, 130, Number(existing.load_pct));
        const temperatureC = clampNum(body.temperatureC, 20, 120, Number(existing.temperature_c));
        const status = ALLOWED_TX_STATUSES.has(body.status) ? body.status : String(existing.status);
        const condition = ALLOWED_CONDITIONS.has(body.condition) ? body.condition : String(existing.condition);
        const lastServiced = new Date().toISOString().slice(0, 10);

        db.prepare(`
          UPDATE transformers SET load_pct = ?, temperature_c = ?, status = ?, condition = ?, last_serviced = ?
          WHERE id = ?
        `).run(loadPct, temperatureC, status, condition, lastServiced, id);

        const version = bumpSyncVersion(db, villageId);
        const { snapshot, alertDiff } = getVillageSnapshotWithAlertDiff(geminiReady);
        return { status: 200 as const, version, snapshot, alertDiff };
      });

      if (txResult.status !== 200) {
        res.status(txResult.status).json({ error: txResult.error });
        return;
      }

      realtimeBroker.broadcast('electricity.updated', txResult.version, {
        transformers: txResult.snapshot.transformers,
        snapshot: txResult.snapshot,
      });
      broadcastAlertDiff(txResult.version, txResult.alertDiff);

      res.json({ ok: true, version: txResult.version, snapshot: txResult.snapshot });
    } catch (err) {
      console.error('PUT /api/transformers/:id error:', err);
      res.status(500).json({ error: 'Failed to update transformer telemetry.' });
    }
  });

  // Waste Management Records API
  app.post('/api/waste', (req, res) => {
    try {
      const db = getDb();
      const body = req.body ?? {};
      const wardName = sanitizeText(body.wardName, 80);
      if (!wardName) {
        res.status(400).json({ error: 'Ward name is required.' });
        return;
      }
      const geminiReady = hasGeminiKey();

      const txResult = withTransaction(db, () => {
        const villageId = getVillageSnapshot(geminiReady).village.id;
        const dailyWasteKg = clampNum(body.dailyWasteKg, 10, 5000, 300);
        const wetCompostKg = clampNum(body.wetCompostKg, 0, dailyWasteKg, Math.round(dailyWasteKg * 0.45));
        const dryRecycledKg = clampNum(
          body.dryRecycledKg,
          0,
          Math.max(0, dailyWasteKg - wetCompostKg),
          Math.round(dailyWasteKg * 0.25),
        );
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
          villageId,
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

        const version = bumpSyncVersion(db, villageId);
        const { snapshot, alertDiff } = getVillageSnapshotWithAlertDiff(geminiReady);
        return { version, snapshot, alertDiff };
      });

      realtimeBroker.broadcast('infrastructure.updated', txResult.version, {
        snapshot: txResult.snapshot,
      });
      broadcastAlertDiff(txResult.version, txResult.alertDiff);

      res.status(201).json({ ok: true, version: txResult.version, snapshot: txResult.snapshot });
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
      const body = req.body ?? {};
      const geminiReady = hasGeminiKey();

      const txResult = withTransaction(db, () => {
        const existing = db.prepare('SELECT * FROM waste_records WHERE id = ?').get(id) as
          | Record<string, unknown>
          | undefined;
        if (!existing) {
          return { status: 404 as const, error: 'Waste record not found.' };
        }
        const villageId = Number(existing.village_id);
        const dailyWasteKg = clampNum(body.dailyWasteKg, 10, 5000, Number(existing.daily_waste_kg));
        const wetCompostKg = clampNum(body.wetCompostKg, 0, dailyWasteKg, Number(existing.wet_compost_kg));
        const dryRecycledKg = clampNum(
          body.dryRecycledKg,
          0,
          Math.max(0, dailyWasteKg - wetCompostKg),
          Number(existing.dry_recycled_kg),
        );
        const landfillKg = Math.max(0, Number((dailyWasteKg - wetCompostKg - dryRecycledKg).toFixed(1)));
        const collectionCoveragePct = clampNum(
          body.collectionCoveragePct,
          10,
          100,
          Number(existing.collection_coverage_pct),
        );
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
        `).run(
          dailyWasteKg,
          wetCompostKg,
          dryRecycledKg,
          landfillKg,
          collectionCoveragePct,
          segregationScore,
          status,
          now,
          id,
        );

        const version = bumpSyncVersion(db, villageId);
        const { snapshot, alertDiff } = getVillageSnapshotWithAlertDiff(geminiReady);
        return { status: 200 as const, version, snapshot, alertDiff };
      });

      if (txResult.status !== 200) {
        res.status(txResult.status).json({ error: txResult.error });
        return;
      }

      realtimeBroker.broadcast('infrastructure.updated', txResult.version, {
        snapshot: txResult.snapshot,
      });
      broadcastAlertDiff(txResult.version, txResult.alertDiff);

      res.json({ ok: true, version: txResult.version, snapshot: txResult.snapshot });
    } catch (err) {
      console.error('PUT /api/waste/:id error:', err);
      res.status(500).json({ error: 'Failed to update waste record.' });
    }
  });

  // Smart Alerts Resolution API
  app.get('/api/alerts', (_req, res) => {
    try {
      const snapshot = getVillageSnapshot(hasGeminiKey());
      res.json({ syncVersion: snapshot.syncVersion, alerts: snapshot.alerts });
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
      const geminiReady = hasGeminiKey();

      const txResult = withTransaction(db, () => {
        const existing = db.prepare('SELECT village_id FROM alerts WHERE id = ?').get(id) as
          | { village_id: number }
          | undefined;
        if (!existing) {
          return { status: 404 as const, error: 'Alert not found.' };
        }
        const now = new Date().toISOString();
        db.prepare('UPDATE alerts SET status = ?, updated_at = ? WHERE id = ?').run(status, now, id);
        const version = bumpSyncVersion(db, existing.village_id);
        const snapshot = getVillageSnapshot(geminiReady);
        const alert = snapshot.alerts.find((a) => a.id === id) ?? null;
        return { status: 200 as const, version, alert, snapshot };
      });

      if (txResult.status !== 200) {
        res.status(txResult.status).json({ error: txResult.error });
        return;
      }

      realtimeBroker.broadcast(
        status === 'Resolved' ? 'alert.resolved' : 'alert.created',
        txResult.version,
        { alert: txResult.alert, alerts: txResult.snapshot.alerts },
      );

      res.json({ ok: true, version: txResult.version, snapshot: txResult.snapshot });
    } catch (err) {
      console.error('PUT /api/alerts/:id error:', err);
      res.status(500).json({ error: 'Failed to update alert status.' });
    }
  });

  // Backend-Authoritative Water Shortage Simulation Execution (Syncs Dashboard, 3D, GIS, Alerts & AI!)
  app.post('/api/simulations/run', (req, res) => {
    try {
      const db = getDb();
      const body = req.body ?? {};
      const geminiReady = hasGeminiKey();

      const txResult = withTransaction(db, () => {
        const current = getVillageSnapshot(geminiReady);
        const village = current.village;

        const simInput: WaterSimulationInput = {
          population: Math.round(clampNum(body.population, 200, 200000, village.totalPopulation)),
          consumptionPerPersonLpd: clampNum(
            body.consumptionPerPersonLpd,
            20,
            250,
            village.perCapitaWaterLiters,
          ),
          availableSupplyLpd: Math.round(
            clampNum(body.availableSupplyLpd, 5000, 10000000, village.dailyWaterSupplyLiters),
          ),
          distributionLossPct: clampNum(body.distributionLossPct, 0, 60, village.distributionLossPct),
          annualGrowthRatePct: clampNum(body.annualGrowthRatePct, -2, 10, village.annualGrowthRatePct),
        };
        const label = sanitizeText(
          body.label,
          90,
          simInput.availableSupplyLpd < village.dailyWaterSupplyLiters
            ? 'Water Shortage Stress Simulation'
            : 'Water Supply Balance Simulation',
        );
        const result = runWaterSimulation(simInput);
        const now = new Date().toISOString();

        // Mark prior active water simulations inactive, then store this run as active
        db.prepare(
          "UPDATE simulation_results SET is_active = 0 WHERE village_id = ? AND simulation_type = 'water'",
        ).run(village.id);

        const ins = db
          .prepare(`
            INSERT INTO simulation_results (village_id, scenario_id, simulation_type, label, is_active, inputs_json, outputs_json, created_at)
            VALUES (?, NULL, 'water', ?, 1, ?, ?, ?)
          `)
          .run(village.id, label, JSON.stringify(simInput), JSON.stringify(result), now);

        const version = bumpSyncVersion(db, village.id);
        const { snapshot, alertDiff } = getVillageSnapshotWithAlertDiff(geminiReady);

        return {
          simulationId: Number(ins.lastInsertRowid),
          label,
          result,
          version,
          snapshot,
          alertDiff,
        };
      });

      realtimeBroker.broadcast('simulation.completed', txResult.version, {
        simulationId: txResult.simulationId,
        simulationType: 'water',
        label: txResult.label,
        activeWaterSimulation: txResult.snapshot.activeWaterSimulation,
        alerts: txResult.snapshot.alerts,
      });
      broadcastAlertDiff(txResult.version, txResult.alertDiff);

      res.status(201).json({
        ok: true,
        simulationId: txResult.simulationId,
        version: txResult.version,
        result: txResult.result,
        activeWaterSimulation: txResult.snapshot.activeWaterSimulation,
        snapshot: txResult.snapshot,
      });
    } catch (err) {
      console.error('POST /api/simulations/run error:', err);
      res.status(500).json({ error: 'Failed to run village water simulation.' });
    }
  });

  // Clear active simulation overlay and return Dashboard/3D/Alerts to measured baseline
  app.delete('/api/simulations/active', (_req, res) => {
    try {
      const db = getDb();
      const geminiReady = hasGeminiKey();

      const txResult = withTransaction(db, () => {
        const villageId = getVillageSnapshot(geminiReady).village.id;
        db.prepare(
          "UPDATE simulation_results SET is_active = 0 WHERE village_id = ? AND simulation_type = 'water'",
        ).run(villageId);
        const version = bumpSyncVersion(db, villageId);
        const { snapshot, alertDiff } = getVillageSnapshotWithAlertDiff(geminiReady);
        return { version, snapshot, alertDiff };
      });

      realtimeBroker.broadcast('simulation.completed', txResult.version, {
        simulationType: 'water',
        activeWaterSimulation: null,
        alerts: txResult.snapshot.alerts,
      });
      broadcastAlertDiff(txResult.version, txResult.alertDiff);

      res.json({ ok: true, version: txResult.version, snapshot: txResult.snapshot });
    } catch (err) {
      console.error('DELETE /api/simulations/active error:', err);
      res.status(500).json({ error: 'Failed to clear active simulation.' });
    }
  });

  // Save Simulation Scenario
  app.post('/api/simulations', (req, res) => {
    try {
      const db = getDb();
      const body = req.body ?? {};
      const geminiReady = hasGeminiKey();

      const txResult = withTransaction(db, () => {
        const current = getVillageSnapshot(geminiReady);
        const name = sanitizeText(body.name, 90, 'Custom Village Scenario');
        const description = sanitizeText(body.description, 300, 'Saved planning scenario');
        const simInput: WaterSimulationInput = {
          population: Math.round(clampNum(body.population, 200, 200000, current.village.totalPopulation)),
          consumptionPerPersonLpd: clampNum(
            body.consumptionPerPersonLpd,
            20,
            250,
            current.village.perCapitaWaterLiters,
          ),
          availableSupplyLpd: Math.round(
            clampNum(body.availableSupplyLpd, 5000, 10000000, current.village.dailyWaterSupplyLiters),
          ),
          distributionLossPct: clampNum(body.distributionLossPct, 0, 60, current.village.distributionLossPct),
          annualGrowthRatePct: clampNum(body.annualGrowthRatePct, -2, 10, current.village.annualGrowthRatePct),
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
            current.village.id,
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
        db.prepare(
          "UPDATE simulation_results SET is_active = 0 WHERE village_id = ? AND simulation_type = 'water'",
        ).run(current.village.id);
        db.prepare(`
          INSERT INTO simulation_results (village_id, scenario_id, simulation_type, label, is_active, inputs_json, outputs_json, created_at)
          VALUES (?, ?, 'water', ?, 1, ?, ?, ?)
        `).run(current.village.id, scenarioId, name, JSON.stringify(simInput), JSON.stringify(result), now);

        const version = bumpSyncVersion(db, current.village.id);
        const { snapshot, alertDiff } = getVillageSnapshotWithAlertDiff(geminiReady);
        return { scenarioId, result, version, snapshot, alertDiff };
      });

      realtimeBroker.broadcast('simulation.completed', txResult.version, {
        scenarioId: txResult.scenarioId,
        activeWaterSimulation: txResult.snapshot.activeWaterSimulation,
        snapshot: txResult.snapshot,
      });
      broadcastAlertDiff(txResult.version, txResult.alertDiff);

      res.status(201).json({
        ok: true,
        id: txResult.scenarioId,
        version: txResult.version,
        result: txResult.result,
        snapshot: txResult.snapshot,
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
      const geminiReady = hasGeminiKey();
      const txResult = withTransaction(db, () => {
        const villageId = getVillageSnapshot(geminiReady).village.id;
        db.prepare('DELETE FROM simulation_scenarios WHERE id = ?').run(id);
        const version = bumpSyncVersion(db, villageId);
        const snapshot = getVillageSnapshot(geminiReady);
        return { version, snapshot };
      });

      realtimeBroker.broadcast('simulation.completed', txResult.version, {
        snapshot: txResult.snapshot,
      });
      res.json({ ok: true, version: txResult.version, snapshot: txResult.snapshot });
    } catch (err) {
      console.error('DELETE /api/simulations/:id error:', err);
      res.status(500).json({ error: 'Failed to delete scenario.' });
    }
  });

  // Budget items CRUD
  app.post('/api/budget', (req, res) => {
    try {
      const db = getDb();
      const body = req.body ?? {};
      const itemName = sanitizeText(body.itemName, 140);
      if (!itemName) {
        res.status(400).json({ error: 'Budget item name is required.' });
        return;
      }
      const geminiReady = hasGeminiKey();

      const txResult = withTransaction(db, () => {
        const villageId = getVillageSnapshot(geminiReady).village.id;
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
          villageId,
          scenarioName,
          sector,
          itemName,
          unit,
          quantity,
          unitPriceInr,
          expectedBenefitScore,
          notes,
        );

        const version = bumpSyncVersion(db, villageId);
        const { snapshot, alertDiff } = getVillageSnapshotWithAlertDiff(geminiReady);
        return { version, snapshot, alertDiff };
      });

      realtimeBroker.broadcast('infrastructure.updated', txResult.version, {
        snapshot: txResult.snapshot,
      });
      broadcastAlertDiff(txResult.version, txResult.alertDiff);

      res.status(201).json({ ok: true, version: txResult.version, snapshot: txResult.snapshot });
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
      const geminiReady = hasGeminiKey();

      const txResult = withTransaction(db, () => {
        const villageId = getVillageSnapshot(geminiReady).village.id;
        db.prepare('DELETE FROM budget_items WHERE id = ?').run(id);
        const version = bumpSyncVersion(db, villageId);
        const { snapshot, alertDiff } = getVillageSnapshotWithAlertDiff(geminiReady);
        return { version, snapshot, alertDiff };
      });

      realtimeBroker.broadcast('infrastructure.updated', txResult.version, {
        snapshot: txResult.snapshot,
      });
      broadcastAlertDiff(txResult.version, txResult.alertDiff);

      res.json({ ok: true, version: txResult.version, snapshot: txResult.snapshot });
    } catch (err) {
      console.error('DELETE /api/budget/:id error:', err);
      res.status(500).json({ error: 'Failed to delete budget item.' });
    }
  });

  // Settings: Reset Demo Data
  app.post('/api/settings/reset-demo', (_req, res) => {
    try {
      resetDemoDatabase();
      const snapshot = getVillageSnapshot(hasGeminiKey());
      realtimeBroker.broadcast('snapshot.reset', snapshot.syncVersion, { snapshot });
      res.json({ ok: true, version: snapshot.syncVersion, snapshot });
    } catch (err) {
      console.error('POST /api/settings/reset-demo error:', err);
      res.status(500).json({ error: 'Failed to reset demonstration dataset.' });
    }
  });

  // AI Village Assistant (Always reads fresh SQLite state + latest backend simulation results)
  app.post('/api/ai/analyze', async (req, res) => {
    try {
      const db = getDb();
      const geminiReady = hasGeminiKey();
      const snapshot = getVillageSnapshot(geminiReady);
      const body = req.body ?? {};
      const prompt = sanitizeText(body.prompt, 1200);
      if (!prompt) {
        res.status(400).json({ error: 'Please enter a village planning question.' });
        return;
      }

      const mode = body.mode === 'rule-based' ? 'rule-based' : 'auto';
      const reportMode = Boolean(body.reportMode);

      // Prefer active backend-stored simulation from SQLite; fall back to measured baseline
      const activeSimInputs =
        snapshot.activeWaterSimulation && snapshot.activeWaterSimulation.simulationType === 'water'
          ? (snapshot.activeWaterSimulation.inputs as WaterSimulationInput)
          : undefined;

      const waterInput: WaterSimulationInput = activeSimInputs ?? {
        population: snapshot.village.totalPopulation,
        consumptionPerPersonLpd: snapshot.village.perCapitaWaterLiters,
        availableSupplyLpd: snapshot.village.dailyWaterSupplyLiters,
        distributionLossPct: snapshot.village.distributionLossPct,
        annualGrowthRatePct: snapshot.village.annualGrowthRatePct,
      };

      let responseText = '';
      let engine: 'gemini' | 'rule-based' = 'rule-based';
      let modelName = 'DigitalTwin Deterministic Analyst v2.1';
      let fallbackReason: string | undefined;

      if (mode === 'auto' && geminiReady) {
        try {
          const ai = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY,
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
          });
          const baselineWaterSim = runWaterSimulation({
            population: snapshot.village.totalPopulation,
            consumptionPerPersonLpd: snapshot.village.perCapitaWaterLiters,
            availableSupplyLpd: snapshot.village.dailyWaterSupplyLiters,
            distributionLossPct: snapshot.village.distributionLossPct,
            annualGrowthRatePct: snapshot.village.annualGrowthRatePct,
          });
          const activeSimulatedWater =
            snapshot.activeWaterSimulation?.simulationType === 'water'
              ? (snapshot.activeWaterSimulation.outputs as WaterSimulationResult)
              : null;
          const storage = computeWaterStorageMetrics(
            snapshot.village,
            activeSimulatedWater ?? baselineWaterSim,
          );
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
            notice: 'Authoritative SQLite Digital Twin State — Sundarpur Model Village',
            syncVersion: snapshot.syncVersion,
            measured_sample_baseline: {
              village: snapshot.village,
              waterBalance: {
                netDailyDemandLpd: baselineWaterSim.netDailyDemandLpd,
                effectiveSupplyLpd: baselineWaterSim.effectiveSupplyLpd,
                dailyShortageLpd: baselineWaterSim.dailyShortageLpd,
                waterAvailabilityPct: baselineWaterSim.waterAvailabilityPct,
                storageFillPct: storage.storageFillPct,
              },
              electricityBalance: {
                availabilityPct: elecSim.availabilityPct,
                shortageKwh: elecSim.shortageKwh,
                renewableSharePct: elecSim.renewableSharePct,
                outageSimulated: elecSim.outageActive,
                peakTransformerLoadPct: elecSim.peakTransformerLoadPct,
              },
              wastePerformanceScore: wasteSim.performanceScore,
            },
            active_backend_simulation: snapshot.activeWaterSimulation
              ? {
                  label: snapshot.activeWaterSimulation.label,
                  isSimulated: true,
                  inputs: snapshot.activeWaterSimulation.inputs,
                  outputs: {
                    dailyShortageLpd: activeSimulatedWater?.dailyShortageLpd,
                    waterAvailabilityPct: activeSimulatedWater?.waterAvailabilityPct,
                    stressCategory: activeSimulatedWater?.stressCategory,
                  },
                }
              : null,
            kpis: {
              developmentScore: kpis.developmentScore,
              housesRegistered: kpis.housesCount,
              waterDisruptedAssetsCount: kpis.waterDisruptedAssetsCount,
              electricityDisruptedAssetsCount: kpis.electricityDisruptedAssetsCount,
            },
            openAlerts: snapshot.alerts
              .filter((a) => a.status !== 'Resolved')
              .map((a) => ({
                code: a.code,
                title: a.title,
                severity: a.severity,
                category: a.category,
                relatedAssetCode: a.relatedAssetCode,
              })),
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
              status: a.status,
              waterStatus: a.waterStatus,
              electricityStatus: a.electricityStatus,
              wardName: a.wardName,
              notes: a.notes,
            })),
            budgetTotalInr: budget.totalCostInr,
            allocatedBudgetInr: snapshot.village.allocatedBudgetInr,
            developmentProjects: snapshot.developmentProjects,
          };

          const geminiResult = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `Authoritative SQLite Digital Twin Context (JSON):\n${JSON.stringify(contextPayload)}\n\n${
              reportMode
                ? 'Generate a structured competition-ready Executive Smart Village Report clearly separating Measured/Sample Baseline values from Active Simulated values.'
                : `User Planning Question: ${prompt}`
            }`,
            config: {
              systemInstruction:
                'You are the Senior Smart Village Digital Twin Engineer for DIGITALTWIN VILLAGE. Answer strictly using the provided SQLite JSON telemetry. Use exact persistent asset IDs (e.g., HOUSE-001, WATER-TANK-001, SCHOOL-001, HOSPITAL-001, TRANSFORMER-001). Always explicitly distinguish measured/sample baseline metrics from simulated projection metrics.',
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
      } else if (mode === 'auto' && !geminiReady) {
        fallbackReason = 'GEMINI_API_KEY not configured — answered with built-in deterministic rule engine.';
      }

      if (!responseText) {
        const ruleRes = runDeterministicVillageAdvisor(prompt, snapshot, waterInput, { reportMode });
        responseText = ruleRes.response;
        engine = ruleRes.engine;
        modelName = ruleRes.modelName;
      }

      const now = new Date().toISOString();
      const currentVillageRow = db
        .prepare('SELECT id FROM villages ORDER BY id ASC LIMIT 1')
        .get() as { id: number } | undefined;
      const targetVillageId = currentVillageRow?.id ?? snapshot.village.id;

      const insertRes = db
        .prepare(`
          INSERT INTO ai_recommendations (village_id, prompt, response, engine, model_name, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `)
        .run(targetVillageId, prompt, responseText, engine, modelName, now);

      const freshSnapshot = getVillageSnapshot(geminiReady);
      res.json({
        ok: true,
        id: Number(insertRes.lastInsertRowid),
        prompt,
        response: responseText,
        engine,
        modelName,
        fallbackReason,
        createdAt: now,
        snapshot: freshSnapshot,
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
