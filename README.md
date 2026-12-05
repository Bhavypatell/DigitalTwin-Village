# DIGITALTWIN VILLAGE — AI-Powered Smart Village Digital Twin System

**DIGITALTWIN VILLAGE** is a full-stack, database-synchronized Smart Village Digital Twin platform built for rural governance, infrastructure monitoring, hydrological and electricity planning, waste management, what-if scenario stress-testing, and data-grounded AI advisory.

> **Transparency Note:** The seeded village profile (*Sundarpur Model Village, Anand District, Gujarat*), GPS coordinates, utility readings, and INR capital cost rates represent a realistic demonstration dataset for planning and competition evaluation.

---

## Live Application Previews

### 1. Smart Village Control Room & Smart Alerts
![Overview Control Room](docs/screenshots/overview-dashboard.png)

### 2. Interactive 3D Digital Twin (React Three Fiber + Drei)
![3D Digital Twin Master Plan](docs/screenshots/3d-digital-twin.png)

### 3. Electricity Management & Grid Outage Simulator
![Electricity Management System](docs/screenshots/electricity-simulator.png)

### 4. What-If Policy & Growth Scenario Simulator
![What-If Scenario Simulator](docs/screenshots/whatif-scenario.png)

---

## Key Capabilities (13 Integrated Modules)

1. **Overview Control Room**: Live 3D spatial telemetry focal card, 8 core KPIs, automated SQLite Smart Alerts (with inline *Inspect 3D*, *Acknowledge*, and *Resolve*), 20-year water forecast, sector health, development projects, and transformer monitors.
2. **3D Digital Twin**: Master-planned 3D village built with Three.js, React Three Fiber, and Drei — featuring individual pitched-roof houses, connected roads with roundabout, school & sports playground, hospital with medical cross, Gram Panchayat office, elevated water tank, water treatment facility, 11kV transformer substation, utility poles, solar plant, stormwater drainage basin & roadside channels, waste composting center, agricultural fields, and village entrance archway.
   - Every structure links directly to its **SQLite Database ID** (`#id`).
   - Click any building to inspect live telemetry and **save condition/status updates directly to SQLite**.
   - Filter structures by category, switch visualization layers (*Normal*, *Health*, *Water*, *Energy*, *Projects*), toggle **Dusk mode**, enter **WASD Street-Level Walkthrough**, or trigger a **Live Power Outage**.
3. **GIS Map (OpenStreetMap + Leaflet)**: Village boundary polygon, main road corridors, ward household clusters, water sources, category filters, and 1-click *Inspect in 3D* synchronization.
4. **Population Forecast**: Historical census trajectory + deterministic compound 5-, 10-, and 20-year demographic and household projections persisted to SQLite.
5. **Water Management**: Elevated water tank live storage gauge (capacity, fill %, reserve hours, editable level), household-level water availability by ward, leakage/supply simulator, and saved scenario library.
6. **Electricity Management**: Total demand, household kWh/day estimate, solar microgrid + 11kV grid dispatch curve (24-hour), distribution transformer load balancing, and **live Grid Power Outage Simulation** synced across the 3D scene and Smart Alerts.
7. **Infrastructure Registry**: Full CRUD registry synced with the 3D Digital Twin, GIS Map, and Smart Alerts engine. Adding a new asset renders it automatically in the 3D village and GIS map.
8. **Waste Management**: Ward-level daily waste generation, wet composting, dry recycling, landfill diversion rate, segregation scores, and overloaded ward alerts.
9. **Budget & Development**: Itemized INR BOQ cost estimator (`Quantity × Unit Price`), sector breakdowns, and hydrological scenario cost-benefit matrix.
10. **What-If Scenario Simulator**: Multi-variable stress-testing sliders (population growth shock %, households, water capacity, electricity generation, solar kW, development budget) with auto-calculated infrastructure unit requirements, CAPEX vs. budget overrun analysis, Recharts current-vs-future comparison, SQLite saving, and 1-click **Analyze Scenario with AI**.
11. **AI Assistant**: Server-side Google Gemini integration (`@google/genai`) strictly grounded in live SQLite telemetry, backed by a 100% free **deterministic rule engine** that works even with zero API key configured. Includes 1-click **Generate AI Village Report**.
12. **Reports (PDF Export)**: Instant multi-page A4 executive PDF dossier via `jsPDF` + `jspdf-autotable` covering all 8 system pillars, plus an optional portable Python ReportLab backend in `/backend_python/`.
13. **Settings**: Persistent village profile & utility capacity controls, read-only runtime/security diagnostics, JSON snapshot backup export, and 1-click demonstration dataset reset.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Three.js, `@react-three/fiber`, `@react-three/drei`, Leaflet, Recharts, Lucide React, jsPDF
- **Backend**: Node.js + Express + TypeScript (`tsx`) serving REST APIs and Vite/static frontend on port `3000`
- **Database**: SQLite (`better-sqlite3`, WAL mode) with automatic idempotent schema migrations and seeding (`data/digitaltwin_village.sqlite`)
- **AI Engine**: Server-side `@google/genai` (optional via `GEMINI_API_KEY`) + Deterministic Engineering Rule Engine (zero paid API mandatory)
- **Portable Python Reference Backend**: FastAPI + SQLAlchemy + Pydantic + SQLite + ReportLab in `/backend_python/`

---

## Quick Start on Windows 11 (and macOS / Linux)

### Prerequisites
- **Node.js 20+** (LTS recommended)
- *(Optional)* **Python 3.11+** if you also want to run the standalone FastAPI/ReportLab backend in `/backend_python/`

### 1. Clone & Install
```powershell
git clone https://github.com/Bhavypatell/DigitalTwin-Village.git
cd DigitalTwin-Village
npm install
```

### 2. Configure Environment (Optional for Gemini AI)
Copy `.env.example` to `.env`:
```powershell
copy .env.example .env
```
If you have a Google Gemini API key, add `GEMINI_API_KEY="your-key"` to `.env`. If omitted, the platform automatically runs on its built-in **Deterministic Engineering Rule Engine** with full functionality.

### 3. Start the Application
```powershell
npm run dev
```
Open **http://localhost:3000** in your browser. The SQLite database is automatically created, migrated, and seeded at `data/digitaltwin_village.sqlite`.

### 4. Run Automated Tests & Type-Checking
```powershell
npm test        # 16 unit tests (water, electricity, waste, what-if, alerts, rule engine, 3D geometry)
npm run lint    # Strict TypeScript check (tsc --noEmit)
npm run build   # Production Vite bundle
```

---

## Documentation

- [System Architecture](docs/architecture.md)
- [SQLite Database Schema](docs/database-schema.md)
- [Simulation & Mathematical Methodology](docs/simulation-methodology.md)
