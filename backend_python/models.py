"""SQLAlchemy ORM models mirroring all 12 DIGITALTWIN VILLAGE database entities."""

from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, Float, ForeignKey, Integer, String, Text, create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

DATABASE_URL = "sqlite:///./digitaltwin_village_py.sqlite"

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class Village(Base):
    __tablename__ = "villages"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    district = Column(String(100), nullable=False)
    state = Column(String(100), nullable=False)
    is_demo_data = Column(Boolean, default=True, nullable=False)
    area_sq_km = Column(Float, nullable=False)
    total_population = Column(Integer, nullable=False)
    total_households = Column(Integer, nullable=False)
    annual_growth_rate_pct = Column(Float, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    daily_water_supply_liters = Column(Integer, nullable=False)
    per_capita_water_liters = Column(Float, nullable=False)
    distribution_loss_pct = Column(Float, nullable=False)
    daily_energy_demand_kwh = Column(Float, nullable=False)
    solar_generation_kwh = Column(Float, nullable=False)
    updated_at = Column(String(40), default=utc_now_iso, nullable=False)


class Household(Base):
    __tablename__ = "households"
    id = Column(Integer, primary_key=True, index=True)
    village_id = Column(Integer, ForeignKey("villages.id", ondelete="CASCADE"), nullable=False)
    ward_name = Column(String(120), nullable=False)
    household_count = Column(Integer, nullable=False)
    piped_water_connected = Column(Integer, nullable=False)
    solar_rooftop_count = Column(Integer, nullable=False)
    avg_members = Column(Float, nullable=False)


class Infrastructure(Base):
    __tablename__ = "infrastructure"
    id = Column(Integer, primary_key=True, index=True)
    village_id = Column(Integer, ForeignKey("villages.id", ondelete="CASCADE"), nullable=False)
    code = Column(String(24), nullable=False)
    name = Column(String(120), nullable=False)
    category = Column(String(40), nullable=False)
    condition = Column(String(24), nullable=False)
    condition_score = Column(Integer, nullable=False)
    priority = Column(String(24), nullable=False)
    status = Column(String(40), nullable=False)
    capacity_label = Column(String(80), nullable=False)
    utilization_pct = Column(Float, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    scene_x = Column(Float, nullable=False)
    scene_z = Column(Float, nullable=False)
    notes = Column(Text, default="", nullable=False)
    last_inspected = Column(String(24), nullable=False)


class VillageAsset(Base):
    __tablename__ = "village_assets"
    id = Column(Integer, primary_key=True, index=True)
    village_id = Column(Integer, ForeignKey("villages.id", ondelete="CASCADE"), nullable=False)
    infrastructure_id = Column(Integer, ForeignKey("infrastructure.id", ondelete="SET NULL"))
    asset_type = Column(String(40), nullable=False)
    model_variant = Column(String(40), nullable=False)
    scene_x = Column(Float, nullable=False)
    scene_y = Column(Float, default=0.0, nullable=False)
    scene_z = Column(Float, nullable=False)
    rotation_y = Column(Float, default=0.0, nullable=False)


class WaterResource(Base):
    __tablename__ = "water_resources"
    id = Column(Integer, primary_key=True, index=True)
    village_id = Column(Integer, ForeignKey("villages.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(120), nullable=False)
    source_type = Column(String(40), nullable=False)
    capacity_liters = Column(Integer, nullable=False)
    daily_yield_liters = Column(Integer, nullable=False)
    quality_status = Column(String(40), nullable=False)
    condition = Column(String(24), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)


class EnergyResource(Base):
    __tablename__ = "energy_resources"
    id = Column(Integer, primary_key=True, index=True)
    village_id = Column(Integer, ForeignKey("villages.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(120), nullable=False)
    source_type = Column(String(40), nullable=False)
    capacity_kw = Column(Float, nullable=False)
    daily_output_kwh = Column(Float, nullable=False)
    uptime_pct = Column(Float, nullable=False)
    condition = Column(String(24), nullable=False)


class PopulationRecord(Base):
    __tablename__ = "population_records"
    id = Column(Integer, primary_key=True, index=True)
    village_id = Column(Integer, ForeignKey("villages.id", ondelete="CASCADE"), nullable=False)
    year = Column(Integer, nullable=False)
    population = Column(Integer, nullable=False)
    households = Column(Integer, nullable=False)
    growth_rate_pct = Column(Float, nullable=False)
    is_projected = Column(Boolean, default=False, nullable=False)


class DevelopmentProject(Base):
    __tablename__ = "development_projects"
    id = Column(Integer, primary_key=True, index=True)
    village_id = Column(Integer, ForeignKey("villages.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(140), nullable=False)
    sector = Column(String(60), nullable=False)
    status = Column(String(30), nullable=False)
    progress_pct = Column(Float, nullable=False)
    estimated_cost_inr = Column(Integer, nullable=False)
    target_beneficiaries = Column(Integer, nullable=False)
    target_completion = Column(String(20), nullable=False)


class BudgetItem(Base):
    __tablename__ = "budget_items"
    id = Column(Integer, primary_key=True, index=True)
    village_id = Column(Integer, ForeignKey("villages.id", ondelete="CASCADE"), nullable=False)
    scenario_name = Column(String(80), nullable=False)
    sector = Column(String(60), nullable=False)
    item_name = Column(String(140), nullable=False)
    unit = Column(String(24), nullable=False)
    quantity = Column(Float, nullable=False)
    unit_price_inr = Column(Float, nullable=False)
    expected_benefit_score = Column(Float, nullable=False)
    is_estimate = Column(Boolean, default=True, nullable=False)
    notes = Column(Text, default="", nullable=False)


class SimulationScenario(Base):
    __tablename__ = "simulation_scenarios"
    id = Column(Integer, primary_key=True, index=True)
    village_id = Column(Integer, ForeignKey("villages.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(100), nullable=False)
    description = Column(Text, default="", nullable=False)
    population_input = Column(Integer, nullable=False)
    consumption_per_person_lpd = Column(Float, nullable=False)
    available_supply_lpd = Column(Integer, nullable=False)
    distribution_loss_pct = Column(Float, nullable=False)
    annual_growth_rate_pct = Column(Float, nullable=False)
    estimated_capex_inr = Column(Integer, nullable=False)
    daily_demand_lpd = Column(Integer, nullable=False)
    daily_shortage_lpd = Column(Integer, nullable=False)
    availability_pct = Column(Float, nullable=False)
    created_at = Column(String(40), default=utc_now_iso, nullable=False)


class SimulationResult(Base):
    __tablename__ = "simulation_results"
    id = Column(Integer, primary_key=True, index=True)
    village_id = Column(Integer, ForeignKey("villages.id", ondelete="CASCADE"), nullable=False)
    scenario_id = Column(Integer, ForeignKey("simulation_scenarios.id", ondelete="SET NULL"))
    simulation_type = Column(String(40), nullable=False)
    inputs_json = Column(Text, nullable=False)
    outputs_json = Column(Text, nullable=False)
    created_at = Column(String(40), default=utc_now_iso, nullable=False)


class AIRecommendation(Base):
    __tablename__ = "ai_recommendations"
    id = Column(Integer, primary_key=True, index=True)
    village_id = Column(Integer, ForeignKey("villages.id", ondelete="CASCADE"), nullable=False)
    prompt = Column(Text, nullable=False)
    response = Column(Text, nullable=False)
    engine = Column(String(30), nullable=False)
    model_name = Column(String(60), nullable=False)
    created_at = Column(String(40), default=utc_now_iso, nullable=False)
