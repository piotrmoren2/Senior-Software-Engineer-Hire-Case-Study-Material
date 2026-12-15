"""The deal benchmarking API. Run with: uvicorn bench_service.main:app --reload --port 5000

It serves JSON only. The screens are the React app in ../frontend, which calls /api.
"""
from fastapi import FastAPI
from fastapi.responses import RedirectResponse

from bench_service import api

app = FastAPI(title="Deal Benchmarking")
app.include_router(api.router, prefix="/api")


@app.get("/", include_in_schema=False)
def root() -> RedirectResponse:
    return RedirectResponse("/docs")
