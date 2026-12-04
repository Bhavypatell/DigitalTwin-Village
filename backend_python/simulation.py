"""Deterministic Python hydrological and demographic simulation engine."""

from typing import Any, Dict, List


def project_population(current_pop: int, annual_growth_pct: float, years: int) -> int:
    rate = max(-5.0, min(15.0, annual_growth_pct)) / 100.0
    return round(max(0, current_pop) * ((1.0 + rate) ** max(0, years)))


def run_water_simulation(
    population: int,
    consumption_per_person_lpd: float,
    available_supply_lpd: int,
    distribution_loss_pct: float,
    annual_growth_rate_pct: float,
    base_year: int = 2026,
) -> Dict[str, Any]:
    loss = max(0.0, min(75.0, distribution_loss_pct))
    efficiency = max(0.05, 1.0 - (loss / 100.0))

    net_demand = round(population * consumption_per_person_lpd)
    effective_supply = round(available_supply_lpd * efficiency)
    loss_volume = round(available_supply_lpd - effective_supply)
    gross_required = round(net_demand / efficiency)
    shortage = max(0, net_demand - effective_supply)
    surplus = max(0, effective_supply - net_demand)
    availability_pct = (
        100.0 if net_demand == 0 else round(min(150.0, (effective_supply / net_demand) * 100.0), 1)
    )

    if availability_pct < 75:
        stress = "Critical Deficit"
    elif availability_pct < 92:
        stress = "Stressed"
    elif availability_pct < 105:
        stress = "Watch"
    else:
        stress = "Secure"

    forecasts: List[Dict[str, Any]] = []
    for h in (0, 5, 10, 20):
        proj_pop = project_population(population, annual_growth_rate_pct, h)
        f_demand = round(proj_pop * consumption_per_person_lpd)
        f_gross = round(f_demand / efficiency)
        f_short = max(0, f_demand - effective_supply)
        f_avail = 100.0 if f_demand == 0 else round(min(150.0, (effective_supply / f_demand) * 100.0), 1)
        forecasts.append(
            {
                "horizonYears": h,
                "year": base_year + h,
                "projectedPopulation": proj_pop,
                "netDemandLpd": f_demand,
                "requiredGrossLpd": f_gross,
                "effectiveSupplyLpd": effective_supply,
                "shortageLpd": f_short,
                "availabilityPct": f_avail,
            }
        )

    recommendations: List[str] = []
    if loss > 15.0:
        recoverable = round(available_supply_lpd * ((loss - 10.0) / 100.0))
        recommendations.append(
            f"Pipeline leak repair lowering losses from {loss:.1f}% to 10% recovers {recoverable:,} L/day."
        )
    if shortage > 0:
        extra_gross = round(shortage / efficiency)
        recommendations.append(
            f"Add at least {extra_gross:,} L/day gross supply capacity to close the {shortage:,} L/day deficit."
        )
    if not recommendations:
        recommendations.append(
            f"Current supply is secure ({availability_pct}% availability); deploy smart flow meters to keep losses low."
        )

    return {
        "netDailyDemandLpd": net_demand,
        "grossRequiredSupplyLpd": gross_required,
        "effectiveSupplyLpd": effective_supply,
        "lossVolumeLpd": loss_volume,
        "dailyShortageLpd": shortage,
        "dailySurplusLpd": surplus,
        "waterAvailabilityPct": availability_pct,
        "stressCategory": stress,
        "forecasts": forecasts,
        "recommendations": recommendations,
    }
