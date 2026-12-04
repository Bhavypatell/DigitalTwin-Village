"""ReportLab PDF report generator for DIGITALTWIN VILLAGE (Windows local backend)."""

from io import BytesIO
from typing import Any, Dict, List
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def build_village_pdf_bytes(
    village: Dict[str, Any],
    water_sim: Dict[str, Any],
    infrastructure: List[Dict[str, Any]],
    budget_items: List[Dict[str, Any]],
    scenarios: List[Dict[str, Any]],
) -> bytes:
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, leftMargin=36, rightMargin=36, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()
    story = []

    story.append(Paragraph("DIGITALTWIN VILLAGE — Smart Village Development Report", styles["Title"]))
    story.append(
        Paragraph(
            f"{village['name']} ({village['district']}, {village['state']}) — Demonstration Dataset & Planning Estimates",
            styles["Normal"],
        )
    )
    story.append(Spacer(1, 14))

    # Overview table
    story.append(Paragraph("1. Village Overview & Hydrological Summary", styles["Heading2"]))
    overview_data = [
        ["Metric", "Value"],
        ["Population / Households", f"{village['total_population']:,} / {village['total_households']:,}"],
        ["Annual Growth Rate", f"{village['annual_growth_rate_pct']}%"],
        ["Net Daily Water Demand", f"{water_sim['netDailyDemandLpd']:,} L/day"],
        ["Effective Water Supply", f"{water_sim['effectiveSupplyLpd']:,} L/day"],
        ["Daily Shortage", f"{water_sim['dailyShortageLpd']:,} L/day"],
        ["Water Availability", f"{water_sim['waterAvailabilityPct']}% ({water_sim['stressCategory']})"],
    ]
    t1 = Table(overview_data, colWidths=[220, 290])
    t1.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0E7490")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(t1)
    story.append(Spacer(1, 14))

    # Infrastructure table
    story.append(Paragraph("2. Infrastructure Condition Audit", styles["Heading2"]))
    infra_rows = [["Code", "Asset Name", "Category", "Condition", "Score", "Priority"]]
    for item in infrastructure:
        infra_rows.append(
            [
                item["code"],
                item["name"],
                item["category"],
                item["condition"],
                f"{item['condition_score']}/100",
                item["priority"],
            ]
        )
    t2 = Table(infra_rows, colWidths=[56, 175, 70, 70, 55, 65])
    t2.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(t2)
    story.append(Spacer(1, 14))

    # Budget Estimates
    story.append(Paragraph("3. Capital Budget Planning Estimates (INR)", styles["Heading2"]))
    bud_rows = [["Scenario", "Sector", "Item (Estimate)", "Qty", "Total (INR)"]]
    grand_total = 0.0
    for b in budget_items:
        total = b["quantity"] * b["unit_price_inr"]
        grand_total += total
        bud_rows.append(
            [b["scenario_name"], b["sector"], b["item_name"], f"{b['quantity']} {b['unit']}", f"INR {total:,.0f}"]
        )
    bud_rows.append(["", "", "Grand Total (Estimate)", "", f"INR {grand_total:,.0f}"])
    t3 = Table(bud_rows, colWidths=[110, 95, 165, 60, 85])
    t3.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0E7490")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(t3)
    story.append(Spacer(1, 14))

    # Recommendations
    story.append(Paragraph("4. Calculated Recommendations", styles["Heading2"]))
    for idx, rec in enumerate(water_sim["recommendations"], start=1):
        story.append(Paragraph(f"{idx}. {rec}", styles["Normal"]))
        story.append(Spacer(1, 4))

    if scenarios:
        story.append(Spacer(1, 10))
        story.append(Paragraph("5. Saved Simulation Scenarios", styles["Heading2"]))
        sc_rows = [["Scenario", "Availability %", "Shortage (L/d)", "Est. CAPEX (INR)"]]
        for s in scenarios:
            sc_rows.append(
                [s["name"], f"{s['availability_pct']}%", f"{s['daily_shortage_lpd']:,}", f"INR {s['estimated_capex_inr']:,}"]
            )
        t4 = Table(sc_rows, colWidths=[180, 95, 110, 125])
        t4.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                    ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                    ("PADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(t4)

    doc.build(story)
    return buffer.getvalue()
