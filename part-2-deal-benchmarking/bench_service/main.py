"""The web app. Run with: uvicorn bench_service.main:app --reload --port 5000"""
from fastapi import FastAPI

from bench_service import api, pages

app = FastAPI(title="Deal Benchmarking")

# Two groups of routes, one rule: JSON lives under /api, HTML pages live at the top level.
app.include_router(pages.router, include_in_schema=False)
app.include_router(api.router, prefix="/api")
