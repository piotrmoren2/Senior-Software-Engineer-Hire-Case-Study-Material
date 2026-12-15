"""HTML pages and their form posts."""
import json
from typing import Annotated

import pandas as pd
from fastapi import APIRouter, Form, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.templating import Jinja2Templates

from bench_service.domain import analytics
from bench_service.domain.schema import METRICS
from bench_service.infrastructure.config import TEMPLATES_DIR
from bench_service.infrastructure.dependencies import StoreDep, SubmittedDeals

router = APIRouter(default_response_class=HTMLResponse)
templates = Jinja2Templates(directory=TEMPLATES_DIR)


@router.get("/")
def index(request: Request, store: StoreDep):
    opts = analytics.filter_options(store.load())
    return templates.TemplateResponse(request, "index.html", {"metrics": METRICS, "opts": opts})


@router.get("/score")
def score_form(request: Request, store: StoreDep, added: int | None = None):
    # /contribute redirects here with ?added=N, so the confirmation is shown by a GET
    msg = f"Added {added} row(s) to the benchmark." if added is not None else None
    return templates.TemplateResponse(request, "score.html", {
        "metrics": METRICS, "results": None, "msg": msg, "sectors": analytics.sectors(store.load())})


@router.post("/score")
def score_submit(request: Request, store: StoreDep, new: SubmittedDeals):
    df = store.load()
    return templates.TemplateResponse(request, "score.html", {
        "metrics": METRICS, "results": analytics.score_deals(new, df),
        "payload": new.to_json(orient="records"), "sectors": analytics.sectors(df)})


@router.post("/contribute")
def contribute(store: StoreDep, payload: Annotated[str, Form()]):
    added = store.append(pd.DataFrame(json.loads(payload)))
    # Post/Redirect/Get: reloading the confirmation page must not send this POST again
    return RedirectResponse(f"{router.url_path_for('score_form')}?added={added}", status_code=303)
