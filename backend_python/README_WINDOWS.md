# DIGITALTWIN VILLAGE — Portable Python Backend (Windows 11)

This folder provides the full **FastAPI + SQLAlchemy + Pydantic + SQLite + ReportLab** backend mirroring the live Node.js + Express + SQLite backend running inside Google AI Studio Build.

## Why Two Backends?
- **Google AI Studio Build Preview** runs a Node.js runtime on port 3000 (`server.ts` with Express + native `node:sqlite`), so the hosted preview works 100% out-of-the-box with persistent SQLite storage, grounded Gemini/rule-based AI analysis, and client-side PDF export.
- **Local Windows 11 Competition Demo** can run this Python FastAPI + ReportLab backend directly with Python 3.11+ and zero paid dependencies.

## Quick Start on Windows 11 (PowerShell)

```powershell
cd backend_python
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

## Key Endpoints
- Interactive Swagger API Docs: `http://localhost:8000/docs`
- Health check: `GET http://localhost:8000/api/health`
- Water Simulation: `POST http://localhost:8000/api/simulations/water`
- Population Prediction: `GET http://localhost:8000/api/population/predict`
- Infrastructure CRUD: `GET/POST/DELETE http://localhost:8000/api/infrastructure`
- ReportLab PDF Report: `GET http://localhost:8000/api/reports/pdf`
