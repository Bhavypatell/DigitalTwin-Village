import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { getDb, getVillageSnapshot } from './server/db';
import {
  calculateBudgetSummary,
  clampNumber,
  computeVillageKPIs,
  runPopulationProjection,
  runWaterSimulation,
} from './src/lib/simulation';
import { generateDeterministicVillageAnalysis } from './src/lib/ruleEngine';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_CATEGORIES = new Set([
  'water',
  'education',
  'healthcare',
  'energy',
  'roads',
  'housing',
  'agriculture',
  'civic',
]);
const ALLOWED_CONDITIONS = new Set(['Optimal', 'Good', 'Moderate', 'Critical']);
const ALLOWED_PRIORITIES = new Set(['Low', 'Medium', 'High', 'Urgent']);
const ALLOWED_STATUSES = new Set([
  'Operational',
  'Planned',
  'In Progress',
  'Maintenance Required',
]);
const ALLOWED_BUDGET_SECTORS = new Set([
  'Water Supply',
  'Energy & Solar',
  'Roads & Drainage',
  'Education & Health',
  'Digital & Civic',
]);

function hasUsableGeminiKey(): boolean {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  return key.length > 10 && key !== 'MY_GEMINI_API_KEY';
}

function createGeminiClient(): GoogleGenAI | null {
  if (!hasUsableGeminiKey()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function cleanText(value: unknown, maxLen: number): string {
  return String(value ?? '')
    .trim()
    .slice(0, maxLen);
}

function parsePositiveId(raw: unknown): number | null {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

async function startServer() {
  // Initialize SQLite immediately on boot
  getDb();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      database: 'sqlite',
      geminiConfigured: hasUsableGeminiKey(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/snapshot', (_req, res) => {
    try {
      const snapshot = getVillageSnapshot(hasUsableGeminiKey());
      res.json(snapshot);
    } catch (error) {
      console.error('Failed to load snapshot:', error);
      res.status(500).json({ error: 'Unable to load village data.' });
    }
  });

  app.put('/api/village', (req, res) => {
    try {
      const db = getDb();
      const body = req.body ?? {};
      const current = getVillageSnapshot(hasUsableGeminiKey()).village;

      const totalPopulation = Math.round(
        clampNumber(Number(body.totalPopulation ?? current.totalPopulation), 100, 500000),
      );
      const totalHouseholds = Math.round(
        clampNumber(Number(body.totalHouseholds ?? current.totalHouseholds), 20, 150000),
      );
      const annualGrowthRatePct = Number(
        clampNumber(Number(body.annualGrowthRatePct ?? current.annualGrowthRatePct), -2, 12).toFixed(2),
      );
      const dailyWaterSupplyLiters = Math.round(
        clampNumber(
          Number(body.dailyWaterSupplyLiters ?? current.dailyWaterSupplyLiters),
          1000,
          100000000,
        ),
      );
      const perCapitaWaterLiters = Number(
        clampNumber(Number(body.perCapitaWaterLiters ?? current.perCapitaWaterLiters), 20, 300).toFixed(1),
      );
      const distributionLossPct = Number(
        clampNumber(Number(body.distributionLossPct ?? current.distributionLossPct), 0, 75).toFixed(1),
      );
      const dailyEnergyDemandKwh = Number(
        clampNumber(Number(body.dailyEnergyDemandKwh ?? current.dailyEnergyDemandKwh), 50, 500000).toFixed(1),
      );
      const solarGenerationKwh = Number(
        clampNumber(Number(body.solarGenerationKwh ?? current.solarGenerationKwh), 0, 500000).toFixed(1),
      );

      db.prepare(
        `UPDATE villages
         SET total_population = ?, total_households = ?, annual_growth_rate_pct = ?,
             daily_water_supply_liters = ?, per_capita_water_liters = ?, distribution_loss_pct = ?,
             daily_energy_demand_kwh = ?, solar_generation_kwh = ?, updated_at = ?
         WHERE id = ?`,
      ).run(
        totalPopulation,
        totalHouseholds,
        annualGrowthRatePct,
        dailyWaterSupplyLiters,
        perCapitaWaterLiters,
        distributionLossPct,
        dailyEnergyDemandKwh,
        solarGenerationKwh,
        new Date().toISOString(),
        current.id,
      );

      res.json(getVillageSnapshot(hasUsableGeminiKey()));
    } catch (error) {
      console.error('Failed to update village:', error);
      res.status(400).json({ error: 'Invalid village parameters.' });
    }
  });

  // Infrastructure CRUD
  app.post('/api/infrastructure', (req, res) => {
    try {
      const db = getDb();
      const snapshot = getVillageSnapshot(hasUsableGeminiKey());
      const body = req.body ?? {};

      const name = cleanText(body.name, 120);
      const code = cleanText(body.code || `AST-${Date.now().toString().slice(-3)}`, 24);
      const category = ALLOWED_CATEGORIES.has(body.category) ? body.category : null;
      const condition = ALLOWED_CONDITIONS.has(body.condition) ? body.condition : null;
      const priority = ALLOWED_PRIORITIES.has(body.priority) ? body.priority : null;
      const status = ALLOWED_STATUSES.has(body.status) ? body.status : null;
      const capacityLabel = cleanText(body.capacityLabel || 'Standard Unit', 64);
      const notes = cleanText(body.notes || '', 400);

      if (!name || !category || !condition || !priority || !status) {
        res.status(400).json({
          error: 'Name, valid category, condition, priority, and status are required.',
        });
        return;
      }

      const conditionScore = Math.round(
        clampNumber(
          Number(
            body.conditionScore ??
              (condition === 'Optimal'
                ? 92
                : condition === 'Good'
                  ? 80
                  : condition === 'Moderate'
                    ? 64
                    : 40),
          ),
          0,
          100,
        ),
      );
      const utilizationPct = Number(clampNumber(Number(body.utilizationPct ?? 75), 0, 120).toFixed(1));
      const latitude = Number(
        clampNumber(
          Number(body.latitude ?? snapshot.village.latitude + (Math.random() - 0.5) * 0.004),
          -90,
          90,
        ).toFixed(5),
      );
      const longitude = Number(
        clampNumber(
          Number(body.longitude ?? snapshot.village.longitude + (Math.random() - 0.5) * 0.004),
          -180,
          180,
        ).toFixed(5),
      );
      const sceneX = Number(clampNumber(Number(body.sceneX ?? (Math.random() - 0.5) * 34), -35, 35).toFixed(1));
      const sceneZ = Number(clampNumber(Number(body.sceneZ ?? (Math.random() - 0.5) * 34), -35, 35).toFixed(1));
      const lastInspected = cleanText(body.lastInspected || new Date().toISOString().slice(0, 10), 20);

      const inserted = db
        .prepare(
          `INSERT INTO infrastructure (
            village_id, code, name, category, condition, condition_score, priority, status,
            capacity_label, utilization_pct, latitude, longitude, scene_x, scene_z, notes, last_inspected
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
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

      const newId = Number(inserted.lastInsertRowid);
      db.prepare(
        `INSERT INTO village_assets (village_id, infrastructure_id, asset_type, model_variant, scene_x, scene_y, scene_z, rotation_y)
         VALUES (?, ?, ?, ?, ?, 0, ?, 0)`,
      ).run(snapshot.village.id, newId, category, code, sceneX, sceneZ);

      res.status(201).json({
        id: newId,
        snapshot: getVillageSnapshot(hasUsableGeminiKey()),
      });
    } catch (error) {
      console.error('Error creating infrastructure:', error);
      res.status(500).json({ error: 'Unable to save infrastructure asset.' });
    }
  });

  app.put('/api/infrastructure/:id', (req, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid infrastructure ID.' });
        return;
      }

      const db = getDb();
      const existing = db.prepare('SELECT * FROM infrastructure WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Infrastructure asset not found.' });
        return;
      }

      const body = req.body ?? {};
      const name = cleanText(body.name ?? existing.name, 120);
      const code = cleanText(body.code ?? existing.code, 24);
      const category = ALLOWED_CATEGORIES.has(body.category) ? body.category : String(existing.category);
      const condition = ALLOWED_CONDITIONS.has(body.condition)
        ? body.condition
        : String(existing.condition);
      const priority = ALLOWED_PRIORITIES.has(body.priority) ? body.priority : String(existing.priority);
      const status = ALLOWED_STATUSES.has(body.status) ? body.status : String(existing.status);
      const conditionScore = Math.round(
        clampNumber(Number(body.conditionScore ?? existing.condition_score), 0, 100),
      );
      const capacityLabel = cleanText(body.capacityLabel ?? existing.capacity_label, 64);
      const utilizationPct = Number(
        clampNumber(Number(body.utilizationPct ?? existing.utilization_pct), 0, 120).toFixed(1),
      );
      const notes = cleanText(body.notes ?? existing.notes, 400);
      const lastInspected = cleanText(body.lastInspected ?? new Date().toISOString().slice(0, 10), 20);

      if (!name) {
        res.status(400).json({ error: 'Asset name cannot be empty.' });
        return;
      }

      db.prepare(
        `UPDATE infrastructure
         SET code = ?, name = ?, category = ?, condition = ?, condition_score = ?,
             priority = ?, status = ?, capacity_label = ?, utilization_pct = ?,
             notes = ?, last_inspected = ?
         WHERE id = ?`,
      ).run(
        code,
        name,
        category,
        condition,
        conditionScore,
        priority,
        status,
        capacityLabel,
        utilizationPct,
        notes,
        lastInspected,
        id,
      );

      res.json({ snapshot: getVillageSnapshot(hasUsableGeminiKey()) });
    } catch (error) {
      console.error('Error updating infrastructure:', error);
      res.status(500).json({ error: 'Unable to update infrastructure asset.' });
    }
  });

  app.delete('/api/infrastructure/:id', (req, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid infrastructure ID.' });
        return;
      }
      const db = getDb();
      const result = db.prepare('DELETE FROM infrastructure WHERE id = ?').run(id);
      if (result.changes === 0) {
        res.status(404).json({ error: 'Infrastructure asset not found.' });
        return;
      }
      res.json({ snapshot: getVillageSnapshot(hasUsableGeminiKey()) });
    } catch (error) {
      console.error('Error deleting infrastructure:', error);
      res.status(500).json({ error: 'Unable to delete infrastructure asset.' });
    }
  });

  // Budget CRUD
  app.post('/api/budget', (req, res) => {
    try {
      const db = getDb();
      const snapshot = getVillageSnapshot(hasUsableGeminiKey());
      const body = req.body ?? {};

      const itemName = cleanText(body.itemName, 120);
      const scenarioName = cleanText(body.scenarioName || 'Resilient Smart Village', 80);
      const sector = ALLOWED_BUDGET_SECTORS.has(body.sector) ? body.sector : null;
      const unit = cleanText(body.unit || 'unit', 24);
      const quantity = Number(body.quantity);
      const unitPriceInr = Number(body.unitPriceInr);
      const expectedBenefitScore = Math.round(
        clampNumber(Number(body.expectedBenefitScore ?? 75), 1, 100),
      );
      const notes = cleanText(body.notes || 'Planning estimate', 300);

      if (
        !itemName ||
        !sector ||
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        !Number.isFinite(unitPriceInr) ||
        unitPriceInr < 0
      ) {
        res.status(400).json({
          error: 'Item name, valid sector, positive quantity, and non-negative unit price are required.',
        });
        return;
      }

      const inserted = db
        .prepare(
          `INSERT INTO budget_items (
            village_id, scenario_name, sector, item_name, unit, quantity, unit_price_inr,
            expected_benefit_score, is_estimate, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        )
        .run(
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

      res.status(201).json({
        id: Number(inserted.lastInsertRowid),
        snapshot: getVillageSnapshot(hasUsableGeminiKey()),
      });
    } catch (error) {
      console.error('Error creating budget item:', error);
      res.status(500).json({ error: 'Unable to save budget item.' });
    }
  });

  app.delete('/api/budget/:id', (req, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid budget item ID.' });
        return;
      }
      const db = getDb();
      const result = db.prepare('DELETE FROM budget_items WHERE id = ?').run(id);
      if (result.changes === 0) {
        res.status(404).json({ error: 'Budget item not found.' });
        return;
      }
      res.json({ snapshot: getVillageSnapshot(hasUsableGeminiKey()) });
    } catch (error) {
      console.error('Error deleting budget item:', error);
      res.status(500).json({ error: 'Unable to delete budget item.' });
    }
  });

  // Water Simulation & Scenario Persistence
  app.post('/api/scenarios', (req, res) => {
    try {
      const db = getDb();
      const snapshot = getVillageSnapshot(hasUsableGeminiKey());
      const body = req.body ?? {};
      const name = cleanText(body.name, 90);
      const description = cleanText(body.description || '', 260);
      const estimatedCapexInr = Math.max(0, Math.round(Number(body.estimatedCapexInr ?? 0)));

      if (!name) {
        res.status(400).json({ error: 'Scenario name is required.' });
        return;
      }

      const simResult = runWaterSimulation({
        population: Number(body.population ?? snapshot.village.totalPopulation),
        consumptionPerPersonLpd: Number(
          body.consumptionPerPersonLpd ?? snapshot.village.perCapitaWaterLiters,
        ),
        availableSupplyLpd: Number(body.availableSupplyLpd ?? snapshot.village.dailyWaterSupplyLiters),
        distributionLossPct: Number(body.distributionLossPct ?? snapshot.village.distributionLossPct),
        annualGrowthRatePct: Number(body.annualGrowthRatePct ?? snapshot.village.annualGrowthRatePct),
      });

      const now = new Date().toISOString();
      const inserted = db
        .prepare(
          `INSERT INTO simulation_scenarios (
            village_id, name, description, population_input, consumption_per_person_lpd,
            available_supply_lpd, distribution_loss_pct, annual_growth_rate_pct,
            estimated_capex_inr, daily_demand_lpd, daily_shortage_lpd, availability_pct, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          snapshot.village.id,
          name,
          description,
          simResult.inputs.population,
          simResult.inputs.consumptionPerPersonLpd,
          simResult.inputs.availableSupplyLpd,
          simResult.inputs.distributionLossPct,
          simResult.inputs.annualGrowthRatePct,
          estimatedCapexInr,
          simResult.netDailyDemandLpd,
          simResult.dailyShortageLpd,
          simResult.waterAvailabilityPct,
          now,
        );

      const scenarioId = Number(inserted.lastInsertRowid);
      db.prepare(
        `INSERT INTO simulation_results (village_id, scenario_id, simulation_type, inputs_json, outputs_json, created_at)
         VALUES (?, ?, 'water', ?, ?, ?)`,
      ).run(
        snapshot.village.id,
        scenarioId,
        JSON.stringify(simResult.inputs),
        JSON.stringify(simResult),
        now,
      );

      res.status(201).json({
        id: scenarioId,
        simulation: simResult,
        snapshot: getVillageSnapshot(hasUsableGeminiKey()),
      });
    } catch (error) {
      console.error('Error saving scenario:', error);
      res.status(500).json({ error: 'Unable to save simulation scenario.' });
    }
  });

  app.delete('/api/scenarios/:id', (req, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid scenario ID.' });
        return;
      }
      const db = getDb();
      const result = db.prepare('DELETE FROM simulation_scenarios WHERE id = ?').run(id);
      if (result.changes === 0) {
        res.status(404).json({ error: 'Scenario not found.' });
        return;
      }
      res.json({ snapshot: getVillageSnapshot(hasUsableGeminiKey()) });
    } catch (error) {
      console.error('Error deleting scenario:', error);
      res.status(500).json({ error: 'Unable to delete scenario.' });
    }
  });

  // Grounded AI Village Assistant (Gemini API + Deterministic Rule-Based Engine)
  app.post('/api/ai/analyze', async (req, res) => {
    try {
      const db = getDb();
      const body = req.body ?? {};
      const prompt = cleanText(body.prompt, 800);
      const preferMode = body.mode === 'rule-based' ? 'rule-based' : 'auto';
      const activeWaterSim = body.waterSimulation ?? undefined;

      if (!prompt) {
        res.status(400).json({ error: 'Please enter a question for the Village Assistant.' });
        return;
      }

      const snapshot = getVillageSnapshot(hasUsableGeminiKey());
      const waterSim = runWaterSimulation(
        activeWaterSim ?? {
          population: snapshot.village.totalPopulation,
          consumptionPerPersonLpd: snapshot.village.perCapitaWaterLiters,
          availableSupplyLpd: snapshot.village.dailyWaterSupplyLiters,
          distributionLossPct: snapshot.village.distributionLossPct,
          annualGrowthRatePct: snapshot.village.annualGrowthRatePct,
        },
      );
      const popProj = runPopulationProjection(
        snapshot.village.totalPopulation,
        snapshot.village.totalHouseholds,
        snapshot.village.annualGrowthRatePct,
        snapshot.village.perCapitaWaterLiters,
      );
      const kpis = computeVillageKPIs(
        snapshot.village,
        snapshot.infrastructure,
        snapshot.developmentProjects.map((p) => p.progressPct),
      );
      const budget = calculateBudgetSummary(snapshot.budgetItems, snapshot.village.totalPopulation);

      let responseText = '';
      let engine: 'gemini' | 'rule-based' = 'rule-based';
      let modelName = 'Deterministic Rule Engine v1';
      let fallbackReason: string | undefined;

      const ai = preferMode === 'auto' ? createGeminiClient() : null;

      if (ai) {
        try {
          const groundedContext = {
            village: snapshot.village,
            kpis,
            waterSimulation: waterSim,
            populationProjection: {
              current: popProj.currentPopulation,
              year5: popProj.year5Population,
              year10: popProj.year10Population,
              year20: popProj.year20Population,
            },
            criticalInfrastructure: snapshot.infrastructure.filter(
              (a) => a.condition === 'Critical' || a.priority === 'Urgent',
            ),
            allInfrastructureCount: snapshot.infrastructure.length,
            budgetSummary: {
              totalBudgetInr: budget.totalBudgetInr,
              costPerBeneficiaryInr: budget.costPerBeneficiaryInr,
              weightedBenefitScore: budget.weightedBenefitScore,
              sectorBreakdown: budget.sectorBreakdown,
            },
            savedScenarios: snapshot.scenarios,
          };

          const geminiRes = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `Village Digital Twin Verified Data Context (JSON):\n${JSON.stringify(groundedContext)}\n\nUser Question:\n${prompt}`,
            config: {
              systemInstruction:
                'You are the Senior Civil & Smart-Village Planning Analyst for DIGITALTWIN VILLAGE. ' +
                'Strictly base every number, percentage, cost, and infrastructure citation on the provided JSON context. ' +
                'NEVER invent statistics, external census numbers, or unverified claims. ' +
                'Clearly distinguish demonstration data and cost estimates when referencing them. ' +
                'Respond concisely with structured sections and actionable engineering recommendations in plain text (no raw markdown tables).',
            },
          });

          if (geminiRes.text && geminiRes.text.trim().length > 0) {
            responseText = geminiRes.text.trim();
            engine = 'gemini';
            modelName = 'gemini-4-hydrogen';
          }
        } catch (geminiErr) {
          console.error('Gemini API unavailable, switching to deterministic rule engine:', geminiErr);
          fallbackReason =
            'Gemini API request could not complete; generated using the deterministic analytical rule engine.';
        }
      }

      if (!responseText) {
        responseText = generateDeterministicVillageAnalysis(prompt, {
          village: snapshot.village,
          infrastructure: snapshot.infrastructure,
          projects: snapshot.developmentProjects,
          budgetItems: snapshot.budgetItems,
          scenarios: snapshot.scenarios,
          latestWaterSimulation: activeWaterSim,
        });
        engine = 'rule-based';
        modelName = 'Deterministic Rule Engine v1';
      }

      const createdAt = new Date().toISOString();
      const inserted = db
        .prepare(
          `INSERT INTO ai_recommendations (village_id, prompt, response, engine, model_name, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(snapshot.village.id, prompt, responseText, engine, modelName, createdAt);

      res.json({
        record: {
          id: Number(inserted.lastInsertRowid),
          villageId: snapshot.village.id,
          prompt,
          response: responseText,
          engine,
          modelName,
          createdAt,
        },
        fallbackReason,
        snapshot: getVillageSnapshot(hasUsableGeminiKey()),
      });
    } catch (error) {
      console.error('AI analysis route failed:', error);
      res.status(500).json({ error: 'Unable to complete analysis.' });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DIGITALTWIN VILLAGE server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
