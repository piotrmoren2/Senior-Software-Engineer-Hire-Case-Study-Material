"""HTML pages and their form posts."""
from typing import Annotated

from fastapi import APIRouter, Form, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.templating import Jinja2Templates

from bench_service.domain import analytics, scoring, submissions
from bench_service.domain.schema import MEASURES, METRICS
from bench_service.infrastructure.config import TEMPLATES_DIR
from bench_service.infrastructure.dependencies import StoreDep, SubmittedDeals

router = APIRouter(default_response_class=HTMLResponse)
templates = Jinja2Templates(directory=TEMPLATES_DIR)


@router.get("/")
def index(request: Request, store: StoreDep):
    opts = analytics.filter_options(store.load())
    return templates.TemplateResponse(request, "index.html", {"metrics": METRICS, "opts": opts})


@router.get("/score")
def score_form(request: Request, store: StoreDep):
    return templates.TemplateResponse(request, "score.html", {
        "measures": MEASURES, "review": None, "sectors": analytics.sectors(store.load())})


@router.post("/score")
def score_submit(request: Request, store: StoreDep, submission: SubmittedDeals):
    df = store.load()
    review = submissions.review(submission.result, df, can_add=submission.from_file)
    return templates.TemplateResponse(request, "score.html", {
        "measures": MEASURES, "review": review, "source": submission.source, "sectors": analytics.sectors(df),
        "rules": {"min_peers": scoring.MIN_PEERS, "extreme_percent": round(scoring.EXTREME * 100)}})


@router.get("/contributions")
def contribution_history(request: Request, store: StoreDep, added: int | None = None, undone: int | None = None):
    # The two POSTs below redirect here, so the confirmation is shown by a GET and a reload repeats nothing.
    return templates.TemplateResponse(request, "contributions.html", {
        "contributions": store.contributions(), "added": added, "undone": undone})


@router.post("/contributions")
def contribute(store: StoreDep, payload: Annotated[str, Form()], include_warnings: Annotated[bool, Form()] = False,
               source: Annotated[str | None, Form(max_length=200)] = None):
    try:
        rows = submissions.rows_to_add(payload, include_warnings)
    except ValueError:
        raise HTTPException(status_code=400, detail="The rows to add could not be read.")
    contribution = store.add(rows, source=source)
    added = contribution.id if contribution else 0   # 0: every row was already in the benchmark
    return RedirectResponse(f"{router.url_path_for('contribution_history')}?added={added}", status_code=303)


@router.post("/contributions/{contribution_id}/undo")
def undo_contribution(store: StoreDep, contribution_id: int):
    try:
        store.undo(contribution_id)
    except LookupError:
        raise HTTPException(status_code=404, detail="There is no such contribution.")
    return RedirectResponse(f"{router.url_path_for('contribution_history')}?undone={contribution_id}", status_code=303)
