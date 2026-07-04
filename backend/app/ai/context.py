import uuid
from datetime import date, datetime
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Comment, Dataset, Feature, ReviewItem

MAX_CONTEXT_ROWS = 300


async def fetch_feature_rows(
    db: AsyncSession,
    ward: Optional[str] = None,
    category: Optional[str] = None,
    status: Optional[str] = None,
    dataset_id: Optional[uuid.UUID] = None,
    created_after: Optional[date] = None,
    created_before: Optional[date] = None,
    limit: int = MAX_CONTEXT_ROWS,
) -> list[dict]:
    stmt = select(
        Feature.id,
        Feature.category,
        Feature.severity,
        Feature.status,
        Feature.attributes,
        Feature.created_at,
        Dataset.ward,
    ).join(Dataset, Dataset.id == Feature.dataset_id, isouter=True)

    if ward is not None:
        stmt = stmt.where(Dataset.ward == ward)
    if category is not None:
        stmt = stmt.where(Feature.category == category)
    if status is not None:
        stmt = stmt.where(Feature.status == status)
    if dataset_id is not None:
        stmt = stmt.where(Feature.dataset_id == dataset_id)
    if created_after is not None:
        stmt = stmt.where(Feature.created_at >= created_after)
    if created_before is not None:
        stmt = stmt.where(Feature.created_at < created_before)

    stmt = stmt.order_by(Feature.created_at.desc()).limit(limit)
    rows = (await db.execute(stmt)).all()

    return [
        {
            "id": str(row.id),
            "ward": row.ward,
            "category": row.category,
            "severity": row.severity,
            "status": row.status,
            "attributes": row.attributes,
            "created_at": row.created_at.isoformat() if isinstance(row.created_at, datetime) else row.created_at,
        }
        for row in rows
    ]


def format_rows_as_context(rows: list[dict]) -> str:
    if not rows:
        return "No matching rows were found in the database for this request."
    lines = [
        f"- id={r['id']} ward={r['ward']} category={r['category']} severity={r['severity']} "
        f"status={r['status']} created_at={r['created_at']} attributes={r['attributes']}"
        for r in rows
    ]
    return f"{len(rows)} feature record(s) from the database:\n" + "\n".join(lines)


async def fetch_feature_with_comments(db: AsyncSession, feature_id: uuid.UUID) -> Optional[dict]:
    feature = await db.get(Feature, feature_id)
    if feature is None:
        return None

    review_result = await db.execute(select(ReviewItem).where(ReviewItem.feature_id == feature_id))
    review_item = review_result.scalar_one_or_none()

    comments: list[dict] = []
    if review_item is not None:
        comments_result = await db.execute(
            select(Comment).where(Comment.review_item_id == review_item.id).order_by(Comment.created_at)
        )
        comments = [
            {"body": c.body, "created_at": c.created_at.isoformat()} for c in comments_result.scalars().all()
        ]

    return {
        "id": str(feature.id),
        "category": feature.category,
        "severity": feature.severity,
        "status": feature.status,
        "attributes": feature.attributes,
        "created_at": feature.created_at.isoformat(),
        "review_notes": review_item.resolution_notes if review_item else None,
        "comments": comments,
    }
