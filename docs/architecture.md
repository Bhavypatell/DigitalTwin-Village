# System Architecture — DIGITALTWIN VILLAGE

## 1. High-Level Architecture

DIGITALTWIN VILLAGE uses a unified full-stack architecture optimized for zero-friction deployment on Windows 11 laptops and cloud previews alike:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    React 19 + TypeScript + Tailwind SPA                 │
│  ┌──────────────┐  ┌────────────────────┐  ┌─────────────────────────┐ │
│  │ 3D Digital   │  │ OpenStreetMap GIS  │  │ Recharts Dashboards &   │ │
│  │ Twin (R3F +  │  │ (Leaflet Overlay)  │  │ Water/Elec/Waste/WhatIf │ │
│  │ Three.js)    │  │                    │  │ Simulators + jsPDF      │ │
│  └──────┬───────┘  └─────────┬──────────┘  └────────────┬────────────┘ │
│         └────────────────────┼──────────────────────────┘              │
│                              ▼                                          │
│                   Typed REST Client (src/lib/api.ts)                    │
└──────────────────────────────┬──────────────────────────────────────────┘
                               │ HTTP JSON (/api/*)
┌──────────────────────────────▼──────────────────────────────────────────┐
│                 Express API Server (server.ts, Port 3000)               │
│  ┌───────────────────────┐  ┌────────────────────────────────────────┐ │
│  │ Validation & Security │  │ AI Advisory Proxy (/api/ai/analyze)    │ │
│  │ Clamping, Type Checks │  │ 1. Server-side @google/genai (if key)  │ │
│  │ Parameterized SQL     │  │ 2. Deterministic Rule Engine fallback  │ │
│  └───────────┬───────────┘  └────────────────────────────────────────┘ │
│              ▼                                                          │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ SQLite Data Layer (server/db.ts · better-sqlite3 · WAL Mode)      │ │
│  │ Idempotent Migrations · Auto-Synced Smart Alerts · Seeding        │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
```

## 2. Database-to-3D Synchronization Lifecycle

1. **Single Source of Truth**: Every building and utility asset (`WTR-01`, `ELC-01`, `DRN-01`, `WST-01`, `EDU-01`, `HLT-01`, etc.) is stored in SQLite (`infrastructure_assets`) with a unique integer `id`, `code`, `category`, `condition`, `condition_score`, `status`, `latitude`, `longitude`, `scene_x`, and `scene_z`.
2. **Master Plan Anchor Resolution (`src/lib/villageMasterPlan.ts`)**: Core village landmarks bind deterministically to their architectural coordinates on the 3D master plan. Newly added custom assets are automatically placed on collision-free expansion parcels verified by unit tests (`villageMasterPlan.test.ts`).
3. **Bi-Directional Live Updates**:
   - Editing an asset inside the **3D Digital Twin** inspector or **Infrastructure Registry** sends `PUT /api/infrastructure/:id`.
   - `server/db.ts` updates SQLite and immediately executes `syncAutoAlerts()` to create, update, or auto-resolve corresponding Smart Alerts.
   - The returned `VillageSnapshot` refreshes the 3D scene status beacons, Overview KPIs, GIS markers, and AI grounding telemetry simultaneously.
4. **Power Outage Coupling**: Toggling **Simulate Power Outage** in either the 3D viewport or the Electricity module updates `villages.outage_simulated` in SQLite. The 3D scene immediately dims grid-only streetlights and house windows (keeping solar-equipped buildings illuminated), switches transformer indicators to fault red, and raises a Critical `ALT-ELEC-OUTAGE` smart alert.

## 3. 3D Rendering Optimization for Standard Laptops

- **Instanced Geometry**: Streetlights, residential roofs/walls, trees, and agricultural crops use instancing or shared reusable `THREE.BufferGeometry` and `THREE.MeshStandardMaterial` instances to keep draw calls low.
- **Adaptive WebGL Safety**: Automatically detects software WebGL renderers (`SwiftShader`/`llvmpipe`), caps `dpr`, switches to on-demand rendering (`frameloop="demand"`), and disables expensive shadow maps on low-end GPUs while preserving crisp shadows and dusk lighting on dedicated NVIDIA/integrated GPUs.
- **Zero Backdrop-Blur Overlays**: HUD panels over the `<canvas>` use crisp opaque/translucent dark surfaces without heavy CSS `backdrop-filter` passes over WebGL frames.

## 4. Security & Grounding Posture

- **Server-Side AI Key Isolation**: `GEMINI_API_KEY` is read exclusively in `server.ts` from environment variables; it is never exposed to browser bundles or stored in client state.
- **Parameterized SQL**: Every SQLite query in `server/db.ts` uses bound parameters (`?`) to prevent SQL injection.
- **Input Validation & Clamping**: All numeric ranges, enum fields (`category`, `condition`, `priority`, `status`), and string lengths are validated server-side before persistence.
- **Safe DOM Manipulation**: Leaflet map popups are constructed using `document.createElement` and `textContent` rather than raw HTML interpolation.
