from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.session import get_db
from app.models import Dataset, Feature, ReviewItem

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

HIGH_SEVERITY_THRESHOLD = 4


def _apply_ward_filter(stmt, ward: Optional[str]):
    if ward is not None:
        stmt = stmt.join(Dataset, Dataset.id == Feature.dataset_id).where(Dataset.ward == ward)
    return stmt


@router.get("/summary")
async def dashboard_summary(ward: Optional[str] = None, db: AsyncSession = Depends(get_db)) -> dict:
    stmt = select(
        func.count().label("total"),
        func.count().filter(Feature.status.in_(["open", "reviewing"])).label("active"),
        func.count().filter(Feature.status == "resolved").label("resolved"),
        func.count().filter(Feature.severity >= HIGH_SEVERITY_THRESHOLD).label("high_priority"),
    )
    stmt = _apply_ward_filter(stmt, ward)
    row = (await db.execute(stmt)).one()
    return {
        "total": row.total,
        "active": row.active,
        "resolved": row.resolved,
        "high_priority": row.high_priority,
    }


@router.get("/ward-stats")
async def ward_stats(db: AsyncSession = Depends(get_db)) -> list[dict]:
    stmt = (
        select(Dataset.ward, func.count(Feature.id).label("count"))
        .join(Feature, Feature.dataset_id == Dataset.id)
        .where(Dataset.ward.is_not(None))
        .group_by(Dataset.ward)
        .order_by(Dataset.ward)
    )
    rows = (await db.execute(stmt)).all()
    return [{"ward": row.ward, "count": row.count} for row in rows]


@router.get("/monthly")
async def monthly_comparison(ward: Optional[str] = None, db: AsyncSession = Depends(get_db)) -> list[dict]:
    month = func.date_trunc("month", Feature.created_at).label("month")
    stmt = select(month, func.count().label("count"))
    stmt = _apply_ward_filter(stmt, ward)
    stmt = stmt.group_by(month).order_by(month)
    rows = (await db.execute(stmt)).all()
    return [{"month": row.month.date().isoformat(), "count": row.count} for row in rows]


@router.get("/category-stats")
async def category_stats(ward: Optional[str] = None, db: AsyncSession = Depends(get_db)) -> list[dict]:
    category_expr = func.coalesce(Feature.category, "Uncategorized")
    stmt = select(category_expr.label("category"), func.count().label("count")).select_from(Feature)
    stmt = _apply_ward_filter(stmt, ward)
    stmt = stmt.group_by(category_expr).order_by(func.count().desc()).limit(12)
    rows = (await db.execute(stmt)).all()
    return [{"category": row.category, "count": row.count} for row in rows]


@router.get("/monthly-trend")
async def monthly_trend(ward: Optional[str] = None, db: AsyncSession = Depends(get_db)) -> list[dict]:
    detected_month = func.date_trunc("month", Feature.created_at).label("month")
    detected_stmt = select(detected_month, func.count().label("count")).select_from(Feature)
    detected_stmt = _apply_ward_filter(detected_stmt, ward)
    detected_stmt = detected_stmt.group_by(detected_month)
    detected_rows = (await db.execute(detected_stmt)).all()

    resolved_month = func.date_trunc("month", ReviewItem.resolved_at).label("month")
    resolved_stmt = (
        select(resolved_month, func.count().label("count"))
        .select_from(Feature)
        .join(ReviewItem, ReviewItem.feature_id == Feature.id)
        .where(ReviewItem.resolved_at.is_not(None))
    )
    resolved_stmt = _apply_ward_filter(resolved_stmt, ward)
    resolved_stmt = resolved_stmt.group_by(resolved_month)
    resolved_rows = (await db.execute(resolved_stmt)).all()

    by_month: dict[str, dict[str, int]] = {}
    for row in detected_rows:
        key = row.month.date().isoformat()
        by_month.setdefault(key, {"detected": 0, "resolved": 0})["detected"] = row.count
    for row in resolved_rows:
        key = row.month.date().isoformat()
        by_month.setdefault(key, {"detected": 0, "resolved": 0})["resolved"] = row.count

    return [
        {"month": month, "detected": counts["detected"], "resolved": counts["resolved"]}
        for month, counts in sorted(by_month.items())
    ]


@router.get("/response-times")
async def response_times(ward: Optional[str] = None, db: AsyncSession = Depends(get_db)) -> dict:
    response_hours = func.extract("epoch", ReviewItem.first_response_at - Feature.created_at) / 3600.0
    resolution_hours = func.extract("epoch", ReviewItem.resolved_at - Feature.created_at) / 3600.0

    stmt = (
        select(
            func.avg(response_hours).label("avg_response_hours"),
            func.avg(resolution_hours).label("avg_resolution_hours"),
            func.count().filter(ReviewItem.first_response_at.is_not(None)).label("responded_count"),
            func.count().filter(ReviewItem.resolved_at.is_not(None)).label("resolved_count"),
        )
        .select_from(Feature)
        .join(ReviewItem, ReviewItem.feature_id == Feature.id)
    )
    stmt = _apply_ward_filter(stmt, ward)
    row = (await db.execute(stmt)).one()
    return {
        "avg_response_hours": round(row.avg_response_hours, 1) if row.avg_response_hours is not None else None,
        "avg_resolution_hours": round(row.avg_resolution_hours, 1) if row.avg_resolution_hours is not None else None,
        "responded_count": row.responded_count,
        "resolved_count": row.resolved_count,
    }


@router.get("/health-score")
async def health_score(ward: Optional[str] = None, db: AsyncSession = Depends(get_db)) -> dict:
    settings = get_settings()

    stmt = select(
        func.count().label("total"),
        func.count().filter(Feature.status == "resolved").label("resolved"),
        func.count().filter(
            (Feature.severity >= HIGH_SEVERITY_THRESHOLD) & (Feature.status.in_(["open", "reviewing"]))
        ).label("high_severity_open"),
    )
    stmt = _apply_ward_filter(stmt, ward)
    row = (await db.execute(stmt)).one()

    if row.total == 0:
        return {"score": None, "reason": "no features found for this scope", "breakdown": {}}

    resolution_rate = row.resolved / row.total
    high_severity_open_ratio = row.high_severity_open / row.total

    rt_stmt = (
        select(func.avg(func.extract("epoch", ReviewItem.resolved_at - Feature.created_at) / 3600.0))
        .select_from(Feature)
        .join(ReviewItem, ReviewItem.feature_id == Feature.id)
    )
    rt_stmt = _apply_ward_filter(rt_stmt, ward)
    avg_resolution_hours = (await db.execute(rt_stmt)).scalar()
    # Normalize: 0 hours -> 1.0 (best), settings.health_score_resolution_target_hours or slower -> 0.0
    if avg_resolution_hours is None:
        resolution_speed_score = 0.5  # no data yet, neutral
    else:
        target = settings.health_score_resolution_target_hours
        resolution_speed_score = max(0.0, min(1.0, 1 - (avg_resolution_hours / target)))

    weights = {
        "resolution_rate": settings.health_score_weight_resolution_rate,
        "low_high_severity_backlog": settings.health_score_weight_low_severity_backlog,
        "resolution_speed": settings.health_score_weight_resolution_speed,
    }
    total_weight = sum(weights.values())

    score = (
        resolution_rate * weights["resolution_rate"]
        + (1 - high_severity_open_ratio) * weights["low_high_severity_backlog"]
        + resolution_speed_score * weights["resolution_speed"]
    ) / total_weight * 100

    return {
        "score": round(score, 1),
        "breakdown": {
            "resolution_rate": round(resolution_rate, 3),
            "high_severity_open_ratio": round(high_severity_open_ratio, 3),
            "resolution_speed_score": round(resolution_speed_score, 3),
            "avg_resolution_hours": round(avg_resolution_hours, 1) if avg_resolution_hours is not None else None,
        },
        "weights": weights,
    }


@router.get("/features-list")
async def features_list(
    ward: Optional[str] = None,
    category: Optional[str] = None,
    status: Optional[str] = None,
    file_type: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: AsyncSession = Depends(get_db),
) -> dict:
    stmt = select(
        Feature.id,
        Feature.category,
        Feature.severity,
        Feature.status,
        Feature.attributes,
        Feature.dataset_id,
        Feature.created_at,
        Dataset.ward,
        Dataset.file_type,
    ).join(Dataset, Dataset.id == Feature.dataset_id)

    if ward is not None:
        stmt = stmt.where(Dataset.ward == ward)
    if file_type is not None:
        stmt = stmt.where(Dataset.file_type == file_type)
    if category is not None:
        stmt = stmt.where(Feature.category == category)
    if status is not None:
        stmt = stmt.where(Feature.status == status)

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = (await db.execute(count_stmt)).scalar_one()

    stmt = stmt.order_by(Feature.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    rows = (await db.execute(stmt)).all()

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": str(row.id),
                "category": row.category,
                "severity": row.severity,
                "status": row.status,
                "attributes": row.attributes,
                "dataset_id": str(row.dataset_id) if row.dataset_id else None,
                "ward": row.ward,
                "file_type": row.file_type,
                "created_at": row.created_at.isoformat(),
            }
            for row in rows
        ],
    }
