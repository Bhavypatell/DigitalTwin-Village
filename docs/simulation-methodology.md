# Simulation & Mathematical Methodology — DIGITALTWIN VILLAGE

All simulation engines live in pure, unit-tested TypeScript (`src/lib/simulation.ts`, tested via `npm test`) so every chart, KPI, Smart Alert, and AI recommendation is 100% deterministic and auditable.

---

## 1. Hydrological & Water Storage Model

Given population $P$, per-capita demand $d$ (LPCD), gross daily water supply $S_{\text{gross}}$ (L/day), and network distribution leakage rate $\ell \in [0, 1]$:

- **Net Daily Water Demand**:
  $$D_{\text{net}} = P \times d$$
- **Effective Delivered Supply**:
  $$S_{\text{eff}} = S_{\text{gross}} \times (1 - \ell)$$
- **Distribution Loss Volume**:
  $$L_{\text{vol}} = S_{\text{gross}} \times \ell$$
- **Daily Deficit / Surplus**:
  $$\text{Shortage} = \max(0, D_{\text{net}} - S_{\text{eff}}), \qquad \text{Surplus} = \max(0, S_{\text{eff}} - D_{\text{net}})$$
- **Water Availability (%)**:
  $$\text{Availability} = \frac{S_{\text{eff}}}{D_{\text{net}}} \times 100$$
- **Elevated Tank Reserve Hours**:
  $$\text{Reserve Hours} = \frac{V_{\text{current}}}{D_{\text{net}} / 24}$$
  A Low Water Storage alert triggers automatically whenever fill ratio $V_{\text{current}} / V_{\text{capacity}} < 50\%$ (Critical below $35\%$).

---

## 2. Compound Population Growth Model

Given baseline population $P_0$ and annual compound growth rate $r$ (%):

$$P(t) = \text{round}\left(P_0 \times \left(1 + \frac{r}{100}\right)^t\right)$$

Evaluated at $t \in \{0, 5, 10, 20\}$ years to forecast future household counts and gross water extraction needs.

---

## 3. Electricity & Grid Outage Model

Given households $H$, average household load $e_h$ (kWh/HH/day), civic & agricultural load $E_{\text{civic}}$, solar generation $E_{\text{solar}}$, and 11kV grid feed $E_{\text{grid}}$:

- **Total Daily Demand**:
  $$E_{\text{demand}} = H \cdot e_h + E_{\text{civic}}$$
- **Available Supply (Normal vs. Outage)**:
  $$E_{\text{avail}} = \begin{cases} E_{\text{solar}} \times 0.85 & \text{if Grid Outage Simulated (islanded microgrid)} \\ E_{\text{solar}} + E_{\text{grid}} & \text{under Normal Grid Operation} \end{cases}$$
- **Renewable Contribution (%)**:
  $$\text{Solar Share} = \min\left(100,\; \frac{E_{\text{solar,eff}}}{E_{\text{demand}}} \times 100\right)$$
- **Transformer Stress**: Any transformer with `loadPct >= 88%` triggers a Warning/Critical overload alert.

---

## 4. Solid Waste Diversion & Performance Model

Across tracked wards with daily waste $W_i$, wet composted $C_i$, dry recycled $R_i$, and collection coverage $K_i$:

- **Landfill Waste**: $W_{\text{landfill}} = \max(0, \sum W_i - \sum C_i - \sum R_i)$
- **Diversion Rate (%)**: $\text{Diversion} = \frac{\sum C_i + \sum R_i}{\sum W_i} \times 100$
- **Composite Waste Performance Score (0–100)**:
  $$\text{Score} = 0.50 \cdot \text{Diversion} + 0.30 \cdot \overline{\text{Coverage}} + 0.20 \cdot \overline{\text{Segregation}}$$

---

## 5. What-If Scenario CAPEX & Infrastructure Expansion

When simulating a population shock $+\Delta P\%$ alongside custom water, grid, solar, and budget sliders:
- Computes future water and electricity shortfalls.
- Automatically sizes required new **100 kL Elevated Water Tanks**, **250 kVA Transformers**, **School Classrooms** (1 per ~120 new residents), **PHC Health Beds** (1 per ~350 new residents), **Compost Units** (1 per ~300 kg/day extra waste), and **Additional Solar Capacity (kW)** (at ~4.6 kWh/kW/day).
- Sums illustrative planning CAPEX rates against `developmentBudgetInr` to detect remaining reserve or budget overruns.

---

## 6. Composite Village Development Score (0–100)

$$\text{Development Score} = 0.28 \cdot \min(100, \text{Water\%}) + 0.25 \cdot \text{InfraHealth} + 0.20 \cdot \min(100, \text{Elec\%}) + 0.14 \cdot \text{WasteScore} + 0.13 \cdot \text{ProjectProgress\%}$$
