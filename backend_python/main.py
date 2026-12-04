"""Portable FastAPI + SQLAlchemy + ReportLab backend for local Windows 11 execution."""

import os
from typing import Optional
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from models import (
    Base,
    BudgetItem,
    Infrastructure,
    SimulationScenario,
    Village,
    engine,
    SessionLocal,
)
from report_generator import build_village_pdf_bytes
from simulation import project_population, run_water_simulation

load_dotenv()
Base.metadata.create_all(bind=engine)

app = FastAPI(title="DIGITALTWIN VILLAGE API (Portable Python Backend)", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type"],
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def ensure_seed_data(db: Session) -> Village:
    village = db.query(Village).first()
    if village:
        return village
    village = Village(
        name="Sundarpur Model Village",
        district="Anand District",
        state="Gujarat",
        is_demo_data=True,
        area_sq_km=6.4,
        total_population=4850,
        total_households=1042,
        annual_growth_rate_pct=1.85,
        latitude=22.5645,
        longitude=72.9289,
        daily_water_supply_liters=365000,
        per_capita_water_liters=70.0,
        distribution_loss_pct=19.5,
        daily_energy_demand_kwh=3240.0,
        solar_generation_kwh=1480.0,
    )
    db.add(village)
    db.commit()
    db.refresh(village)

    db.add_all(
        [
            Infrastructure(
                village_id=village.id,
                code="WTR-01",
                name="North Elevated Water Tank",
                category="water",
                condition="Critical",
                condition_score=44,
                priority="Urgent",
                status="Maintenance Required",
                capacity_label="140,000 L ESR",
                utilization_pct=96.0,
                latitude=22.5664,
                longitude=72.9272,
                scene_x=-16.0,
                scene_z=-14.0,
                notes="Riser main joint leakage driving ~19.5% network loss.",
                last_inspected="2026-11-18",
            ),
            Infrastructure(
                village_id=village.id,
                code="ENG-01",
                name="Community Solar Microgrid Array",
                category="energy",
                condition="Optimal",
                condition_score=93,
                priority="Low",
                status="Operational",
                capacity_label="320 kW Peak",
                utilization_pct=78.0,
                latitude=22.5624,
                longitude=72.9268,
                scene_x=-20.0,
                scene_z=14.0,
                notes="Generates ~1,480 kWh/day.",
                last_inspected="2026-11-28",
            ),
        ]
    )
    db.add(
        BudgetItem(
            village_id=village.id,
            scenario_name="Baseline Stabilization",
            sector="Water Supply",
            item_name="HDPE Distribution Pipe Replacement",
            unit="km",
            quantity=4.5,
            unit_price_inr=320000.0,
            expected_benefit_score=92.0,
            is_estimate=True,
            notes="Estimated rural civil rate",
        )
    )
    db.commit()
    return village


class WaterSimRequest(BaseModel):
    population: int = Field(ge=100, le=500000)
    consumption_per_person_lpd: float = Field(ge=20, le=300)
    available_supply_lpd: int = Field(ge=0, le=100000000)
    distribution_loss_pct: float = Field(ge=0, le=75)
    annual_growth_rate_pct: float = Field(ge=-2, le=12)


class InfrastructureCreate(BaseModel):
    code: str = Field(min_length=2, max_length=24)
    name: str = Field(min_length=2, max_length=120)
    category: str = Field(min_length=2, max_length=40)
    condition: str = Field(min_length=2, max_length=24)
    condition_score: int = Field(ge=0, le=100)
    priority: str = Field(min_length=2, max_length=24)
    status: str = Field(min_length=2, max_length=40)
    capacity_label: str = Field(default="Standard Unit", max_length=80)
    utilization_pct: float = Field(default=75.0, ge=0, le=120)
    notes: Optional[str] = ""


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "backend": "python-fastapi",
        "geminiConfigured": bool(os.getenv("GEMINI_API_KEY")),
    }


@app.post("/api/simulations/water")
def simulate_water(req: WaterSimRequest):
    return run_water_simulation(
        population=req.population,
        consumption_per_person_lpd=req.consumption_per_person_lpd,
        available_supply_lpd=req.available_supply_lpd,
        distribution_loss_pct=req.distribution_loss_pct,
        annual_growth_rate_pct=req.annual_growth_rate_pct,
    )


@app.get("/api/population/predict")
def predict_population(current_population: int = 4850, annual_growth_rate_pct: float = 1.85):
    return {
        "current": current_population,
        "year5": project_population(current_population, annual_growth_rate_pct, 5),
        "year10": project_population(current_population, annual_growth_rate_pct, 10),
        "year20": project_population(current_population, annual_growth_rate_pct, 20),
    }


@app.get("/api/infrastructure")
def list_infrastructure(db: Session = Depends(get_db)):
    village = ensure_seed_data(db)
    items = db.query(Infrastructure).filter(Infrastructure.village_id == village.id).all()
    return [
        {
            "id": i.id,
            "code": i.code,
            "name": i.name,
            "category": i.category,
            "condition": i.condition,
            "conditionScore": i.condition_score,
            "priority": i.priority,
            "status": i.status,
            "capacityLabel": i.capacity_label,
            "utilizationPct": i.utilization_pct,
            "notes": i.notes,
        }
        for i in items
    ]


@app.post("/api/infrastructure", status_code=201)
def create_infrastructure_item(payload: InfrastructureCreate, db: Session = Depends(get_db)):
    village = ensure_seed_data(db)
    row = Infrastructure(
        village_id=village.id,
        code=payload.code,
        name=payload.name,
        category=payload.category,
        condition=payload.condition,
        condition_score=payload.condition_score,
        priority=payload.priority,
        status=payload.status,
        capacity_label=payload.capacity_label,
        utilization_pct=payload.utilization_pct,
        latitude=village.latitude,
        longitude=village.longitude,
        scene_x=0.0,
        scene_z=0.0,
        notes=payload.notes or "",
        last_inspected="2026-12-04",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "name": row.name}


@app.delete("/api/infrastructure/{asset_id}")
def delete_infrastructure_item(asset_id: int, db: Session = Depends(get_db)):
    item = db.query(Infrastructure).filter(Infrastructure.id == asset_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Infrastructure asset not found")
    db.delete(item)
    db.commit()
    return {"deleted": asset_id}


@app.get("/api/reports/pdf")
def download_reportlab_pdf(db: Session = Depends(get_db)):
    village = ensure_seed_data(db)
    infra = db.query(Infrastructure).filter(Infrastructure.village_id == village.id).all()
    budget = db.query(BudgetItem).filter(BudgetItem.village_id == village.id).all()
    scenarios = db.query(SimulationScenario).filter(SimulationScenario.village_id == village.id).all()

    water_sim = run_water_simulation(
        population=village.total_population,
        consumption_per_person_lpd=village.per_capita_water_liters,
        available_supply_lpd=village.daily_water_supply_liters,
        distribution_loss_pct=village.distribution_loss_pct,
        annual_growth_rate_pct=village.annual_growth_rate_pct,
    )

    pdf_bytes = build_village_pdf_bytes(
        village={
            "name": village.name,
            "district": village.district,
            "state": village.state,
            "total_population": village.total_population,
            "total_households": village.total_households,
            "annual_growth_rate_pct": village.annual_growth_rate_pct,
        },
        water_sim=water_sim,
        infrastructure=[
            {
                "code": i.code,
                "name": i.name,
                "category": i.category,
                "condition": i.condition,
                "condition_score": i.condition_score,
                "priority": i.priority,
            }
            for i in infra
        ],
        budget_items=[
            {
                "scenario_name": b.scenario_name,
                "sector": b.sector,
                "item_name": b.item_name,
                "unit": b.unit,
                "quantity": b.quantity,
                "unit_price_inr": b.unit_price_inr,
            }
            for b in budget
        ],
        scenarios=[
            {
                "name": s.name,
                "availability_pct": s.availability_pct,
                "daily_shortage_lpd": s.daily_shortage_lpd,
                "estimated_capex_inr": s.estimated_capex_inr,
            }
            for s in scenarios
        ],
    )

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=DigitalTwin_Village_ReportLab.pdf"},
    )
