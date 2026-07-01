# ChemMonitor Pro — Website

Marketing and demo website for **ChemMonitor Pro v3.0**, a SCADA-grade Chemical Process Parameter Monitoring System built with Python and Streamlit.

## Pages

| File | Description |
|------|-------------|
| [index.html](index.html) | Home / landing page with live mini-stats and feature overview |
| [dashboard.html](dashboard.html) | Interactive demo dashboard (all 4 plant units) |
| [units.html](units.html) | Per-unit detail pages (Reactor, Boiler, Cooling, Storage) |
| [reports.html](reports.html) | Reports and export interface |
| [about.html](about.html) | Project overview and quick-start guide |

## Project Structure

```
chemmonitor-website/
├── index.html
├── dashboard.html
├── units.html
├── reports.html
├── about.html
├── css/
│   └── style.css          # All styles (SCADA industrial theme)
└── js/
    ├── data.js             # Shared simulation engine, alert logic, localStorage
    ├── main.js             # Home page scripts
    ├── dashboard.js        # Dashboard page scripts
    ├── units.js            # Plant units page scripts
    └── reports.js          # Reports page scripts
```

## Running Locally

Open any `.html` file directly in a browser — no build step or server required.

```bash
# Example using Python's built-in server
python -m http.server 8080
# then visit http://localhost:8080
```

## About ChemMonitor Pro (the App)

The underlying Streamlit application monitors 4 plant units simultaneously:

| Unit | Code | Description |
|------|------|-------------|
| Reactor Unit | R-101 | Chemical Reactor |
| Boiler Unit | B-202 | Steam Boiler |
| Cooling Unit | C-303 | Heat Exchanger |
| Storage Tank | T-404 | Storage Vessel |

**Tracked parameters:** Temperature (°C), Pressure (bar), pH Level, Flow Rate (L/min)

**App tech stack:** Python 3.10+, Streamlit, Plotly, Pandas, SQLite, ReportLab

### App Quick Start

```bash
# 1. Create and activate a virtual environment
python -m venv venv
venv\Scripts\activate       # Windows
source venv/bin/activate    # Mac/Linux

# 2. Install dependencies
pip install -r requirements.txt

# 3. Launch
streamlit run app.py
# Opens at http://localhost:8501
```

## Key Features

- **Real-time monitoring** — auto-refresh every 3–30 seconds across all 4 units
- **Threshold alert engine** — WARNING and CRITICAL alarms with per-section thresholds
- **Simulation modes** — Normal, Degraded, and Fault with adjustable speed multiplier
- **Trend charts** — interactive Plotly time-series with threshold lines
- **SQLite audit trail** — every reading, alert, and maintenance note is persisted
- **PDF & CSV export** — one-click report generation via ReportLab
- **Maintenance log** — operator notes with section tagging

## Parameter Thresholds (defaults)

| Parameter | Safe Range | Warning | Critical |
|-----------|-----------|---------|----------|
| Temperature | 40–90 °C | 90–100 °C | > 100 °C |
| Pressure | 1–5 bar | 5–8 bar | > 8 bar |
| pH Level | 5–9 | 4–5 or 9–10 | < 4 or > 10 |
| Flow Rate | 20–100 L/min | 10–20 or 100–130 L/min | < 10 or > 130 L/min |

> Each plant unit has tuned overrides (e.g. the Boiler safely operates up to 150 °C).

---

© 2026 ChemMonitor Pro · v3.0
