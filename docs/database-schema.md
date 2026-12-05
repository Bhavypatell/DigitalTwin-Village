# SQLite Database Schema — DIGITALTWIN VILLAGE

Database File: `data/digitaltwin_village.sqlite`  
Engine: SQLite 3 (`better-sqlite3`) configured with `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`.

All schema upgrades run idempotently on server startup (`migrateSchema()` + `seedMissingUpgradedRecords()` in `server/db.ts`), ensuring existing local databases upgrade seamlessly without data loss.

---

## Tables Overview

| Table | Purpose |
| :--- | :--- |
| `villages` | Core village identity, population, water supply & ESR tank storage, electricity/solar/grid capacities, outage toggle, waste baselines, and fiscal budget ceiling |
| `households` | Ward-level residential clusters (`household_count`, `piped_water_connected`, `solar_rooftop_count`, `avg_members`) |
| `infrastructure_assets` | Master registry of all 3D & GIS-mapped structures with unique DB `id`, `code`, `category`, `condition`, `condition_score`, `priority`, `status`, GPS & 3D coordinates |
| `water_resources` | Overhead tanks, borewells, check dams, recharge ponds, and daily yields |
| `energy_resources` | Solar microgrids, rooftop arrays, grid feeders, streetlights, and uptime metrics |
| `transformers` | 11kV distribution transformer substations (`capacity_kva`, `load_pct`, `temperature_c`, `status`, `condition`, `households_served`) |
| `waste_records` | Ward-level daily solid waste generation, wet composting, dry recycling, landfill volume, collection coverage, and segregation score |
| `alerts` | Persisted Smart Alerts auto-evaluated from live telemetry with user-managed resolution workflow (`Open`, `Acknowledged`, `Resolved`) |
| `population_records` | Historical and projected village population census time-series |
| `development_projects` | Capital works tracker (`sector`, `status`, `progress_pct`, `estimated_cost_inr`, `target_beneficiaries`) |
| `budget_items` | Itemized INR BOQ planning estimates (`scenario_name`, `sector`, `quantity`, `unit_price_inr`, `expected_benefit_score`) |
| `simulation_scenarios` | Saved hydrological & What-If scenarios for cross-comparison |
| `ai_recommendations` | Persisted audit log of AI Assistant & Deterministic Rule Engine responses |

---

## Core Entity Relationships

- `villages (1)` ─── `< (N)` `infrastructure_assets` (synced to 3D Digital Twin & GIS Map by `id` and `code`)
- `villages (1)` ─── `< (N)` `households` (feeds Household-Level Water Availability & GIS ward clusters)
- `villages (1)` ─── `< (N)` `transformers` (feeds Electricity Management & overload alerts)
- `villages (1)` ─── `< (N)` `waste_records` (feeds Waste Diversion KPI & overloaded ward alerts)
- `infrastructure_assets (0..1)` ─── `< (N)` `alerts.related_asset_id` (enables 1-click *Inspect 3D* from any Smart Alert)

---

## Seeded 3D-Linked Core Infrastructure Codes (13 Assets)

| Code | Asset Name | Category |
| :--- | :--- | :--- |
| `WTR-01` | North Elevated Water Tank (ESR) | `water` |
| `WTR-02` | East Recharge Pond & Filtration Unit | `water` |
| `EDU-01` | Sundarpur Smart Primary & High School | `education` |
| `HLT-01` | Primary Health & Telemedicine Center | `healthcare` |
| `ENG-01` | Community Solar Microgrid Array | `energy` |
| `ENG-02` | Solar LED Streetlight Network | `energy` |
| `ELC-01` | 11kV Distribution Transformer Substation | `energy` |
| `RDS-01` | Main Market Spine & Culvert Corridor | `roads` |
| `DRN-01` | Stormwater Drainage & Culvert Network | `roads` |
| `HSG-01` | West & North Residential Clusters | `housing` |
| `AGR-01` | Drip-Irrigated Demonstration Farms | `agriculture` |
| `CIV-01` | Gram Panchayat & Digital Seva Kendra | `civic` |
| `WST-01` | Village Composting & Recycling Center | `waste` |
