import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.client import GROUNDING_INSTRUCTION, ask_claude
from app.ai.context import fetch_feature_rows, fetch_feature_with_comments, format_rows_as_context
from app.db.session import get_db
from app.models import Dataset, Feature
from app.schemas.ai import (
    AIResponse,
    AskRequest,
    CompareRequest,
    PredictRequest,
    PrioritizeRequest,
    ReportRequest,
    SummarizeRequest,
)

router = APIRouter(prefix="/ai", tags=["ai"])


def _wrap_ai_error(exc: Exception) -> HTTPException:
    return HTTPException(status_code=503, detail=str(exc))


@router.post("/summarize", response_model=AIResponse)
async def summarize(body: SummarizeRequest, db: AsyncSession = Depends(get_db)) -> AIResponse:
    rows = await fetch_feature_rows(db, ward=body.ward, dataset_id=body.dataset_id)
    context = format_rows_as_context(rows)
    prompt = (
        f"{context}\n\n"
        "Summarize the survey findings above in a few clear paragraphs: what issues were found, "
        "how severe they are, and any notable patterns by category."
    )
    try:
        answer = await ask_claude(GROUNDING_INSTRUCTION, prompt)
    except Exception as exc:
        raise _wrap_ai_error(exc) from exc
    return AIResponse(answer=answer, grounded_row_count=len(rows))


@router.post("/ask", response_model=AIResponse)
async def ask(body: AskRequest, db: AsyncSession = Depends(get_db)) -> AIResponse:
    rows = await fetch_feature_rows(db, ward=body.ward, category=body.category)
    context = format_rows_as_context(rows)
    prompt = f"{context}\n\nQuestion: {body.question}"
    try:
        answer = await ask_claude(GROUNDING_INSTRUCTION, prompt)
    except Exception as exc:
        raise _wrap_ai_error(exc) from exc
    return AIResponse(answer=answer, grounded_row_count=len(rows))


@router.post("/prioritize", response_model=AIResponse)
async def prioritize(body: PrioritizeRequest, db: AsyncSession = Depends(get_db)) -> AIResponse:
    rows = await fetch_feature_rows(db, ward=body.ward, status="open")
    context = format_rows_as_context(rows)
    prompt = (
        f"{context}\n\n"
        "Rank these open issues by impact, using their real severity, category, and age (created_at) shown above. "
        "List them most-impactful first and briefly explain the reasoning for each ranking."
    )
    try:
        answer = await ask_claude(GROUNDING_INSTRUCTION, prompt)
    except Exception as exc:
        raise _wrap_ai_error(exc) from exc
    return AIResponse(answer=answer, grounded_row_count=len(rows))


@router.post("/recommend/{feature_id}", response_model=AIResponse)
async def recommend(feature_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> AIResponse:
    feature = await fetch_feature_with_comments(db, feature_id)
    if feature is None:
        raise HTTPException(status_code=404, detail="Feature not found")

    prompt = (
        f"Feature record from the database:\n{feature}\n\n"
        "Recommend a concrete engineering action to address this issue, based only on the data above."
    )
    try:
        answer = await ask_claude(GROUNDING_INSTRUCTION, prompt)
    except Exception as exc:
        raise _wrap_ai_error(exc) from exc
    labeled_answer = f"AI suggestion — requires engineer approval:\n\n{answer}"
    return AIResponse(answer=labeled_answer, grounded_row_count=1)


@router.post("/compare", response_model=AIResponse)
async def compare(body: CompareRequest, db: AsyncSession = Depends(get_db)) -> AIResponse:
    rows_a = await fetch_feature_rows(
        db, ward=body.ward, created_after=body.period_a_start, created_before=body.period_a_end
    )
    rows_b = await fetch_feature_rows(
        db, ward=body.ward, created_after=body.period_b_start, created_before=body.period_b_end
    )
    context = (
        f"Period A ({body.period_a_start} to {body.period_a_end}): {format_rows_as_context(rows_a)}\n\n"
        f"Period B ({body.period_b_start} to {body.period_b_end}): {format_rows_as_context(rows_b)}"
    )
    prompt = f"{context}\n\nDescribe the trend between Period A and Period B: what changed, improved, or worsened."
    try:
        answer = await ask_claude(GROUNDING_INSTRUCTION, prompt)
    except Exception as exc:
        raise _wrap_ai_error(exc) from exc
    return AIResponse(answer=answer, grounded_row_count=len(rows_a) + len(rows_b))


@router.post("/predict", response_model=AIResponse)
async def predict(body: PredictRequest, db: AsyncSession = Depends(get_db)) -> AIResponse:
    month = func.date_trunc("month", Feature.created_at).label("month")
    stmt = select(month, func.count().label("count")).select_from(Feature)
    if body.ward is not None:
        stmt = stmt.join(Dataset, Dataset.id == Feature.dataset_id).where(Dataset.ward == body.ward)
    stmt = stmt.group_by(month).order_by(month)
    rows = (await db.execute(stmt)).all()
    trend = [{"month": r.month.date().isoformat(), "count": r.count} for r in rows]

    prompt = (
        f"Monthly feature counts from the database: {trend}\n\n"
        "Based only on this trend data, describe the likely future maintenance risk. "
        "Clearly label this as an estimate, not a guarantee."
    )
    try:
        answer = await ask_claude(GROUNDING_INSTRUCTION, prompt)
    except Exception as exc:
        raise _wrap_ai_error(exc) from exc
    labeled_answer = f"Estimate only — not a guarantee:\n\n{answer}"
    return AIResponse(answer=labeled_answer, grounded_row_count=len(trend))


@router.post("/report", response_model=AIResponse)
async def generate_report(body: ReportRequest, db: AsyncSession = Depends(get_db)) -> AIResponse:
    rows = await fetch_feature_rows(db, ward=body.ward, dataset_id=body.dataset_id)
    context = format_rows_as_context(rows)
    prompt = (
        f"{context}\n\n"
        "Write a formal written survey report in Markdown, using only the data above. Include sections for: "
        "Overview, Key Findings, Issues by Category, High-Severity Items, and Recommended Next Steps."
    )
    try:
        answer = await ask_claude(GROUNDING_INSTRUCTION, prompt, max_tokens=3000)
    except Exception as exc:
        raise _wrap_ai_error(exc) from exc
    return AIResponse(answer=answer, grounded_row_count=len(rows))
