import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from geoalchemy2.shape import from_shape
from shapely.geometry import Point
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.security import get_current_user, require_role
from app.db.session import get_db
from app.models import ActivityLog, Comment, Feature, ReviewItem, SurveyRequest, User
from app.query.mentions import create_mention_notifications
from app.schemas.review import (
    CommentCreateRequest,
    FeatureStatusUpdateRequest,
    ReviewAssignRequest,
    ReviewUpdateRequest,
    SurveyRequestCreateRequest,
)

router = APIRouter(tags=["review"])

ALLOWED_STATUSES = {"open", "reviewing", "resolved", "rejected"}


async def _get_feature_or_404(db: AsyncSession, feature_id: uuid.UUID) -> Feature:
    feature = await db.get(Feature, feature_id)
    if feature is None:
        raise HTTPException(status_code=404, detail="Feature not found")
    return feature


@router.get("/features/{feature_id}/review")
async def get_review_for_feature(feature_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> Optional[dict]:
    result = await db.execute(select(ReviewItem).where(ReviewItem.feature_id == feature_id))
    review_item = result.scalar_one_or_none()
    if review_item is None:
        return None
    comments_result = await db.execute(
        select(Comment).where(Comment.review_item_id == review_item.id).order_by(Comment.created_at)
    )
    comments = [
        {
            "id": str(c.id),
            "user_id": str(c.user_id) if c.user_id else None,
            "body": c.body,
            "created_at": c.created_at.isoformat(),
        }
        for c in comments_result.scalars().all()
    ]
    return {
        "id": str(review_item.id),
        "feature_id": str(review_item.feature_id),
        "assigned_to": str(review_item.assigned_to) if review_item.assigned_to else None,
        "priority": review_item.priority,
        "due_date": review_item.due_date.isoformat() if review_item.due_date else None,
        "resolution_notes": review_item.resolution_notes,
        "first_response_at": review_item.first_response_at.isoformat() if review_item.first_response_at else None,
        "resolved_at": review_item.resolved_at.isoformat() if review_item.resolved_at else None,
        "comments": comments,
    }


@router.post("/features/{feature_id}/review", status_code=201)
async def assign_review(
    feature_id: uuid.UUID,
    body: ReviewAssignRequest,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_role("admin")),
) -> dict:
    await _get_feature_or_404(db, feature_id)

    result = await db.execute(select(ReviewItem).where(ReviewItem.feature_id == feature_id))
    review_item = result.scalar_one_or_none()

    if review_item is None:
        review_item = ReviewItem(
            feature_id=feature_id,
            assigned_to=body.assigned_to,
            priority=body.priority,
            due_date=body.due_date,
        )
        db.add(review_item)
    else:
        review_item.assigned_to = body.assigned_to
        review_item.priority = body.priority
        review_item.due_date = body.due_date

    await db.flush()

    db.add(
        ActivityLog(
            feature_id=feature_id,
            user_id=body.assigned_to,
            action="assigned",
            details={"assigned_to": str(body.assigned_to), "priority": body.priority},
        )
    )
    await db.commit()
    return {"id": str(review_item.id), "feature_id": str(feature_id), "assigned_to": str(body.assigned_to)}


@router.patch("/review-items/{review_item_id}")
async def update_review_item(
    review_item_id: uuid.UUID,
    body: ReviewUpdateRequest,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_role("admin", "architect")),
) -> dict:
    review_item = await db.get(ReviewItem, review_item_id)
    if review_item is None:
        raise HTTPException(status_code=404, detail="Review item not found")

    if body.priority is not None:
        review_item.priority = body.priority
    if body.due_date is not None:
        review_item.due_date = body.due_date
    if body.resolution_notes is not None:
        review_item.resolution_notes = body.resolution_notes

    feature = await db.get(Feature, review_item.feature_id)
    if body.status is not None:
        if body.status not in ALLOWED_STATUSES:
            raise HTTPException(status_code=400, detail=f"status must be one of {sorted(ALLOWED_STATUSES)}")
        old_status = feature.status
        feature.status = body.status
        if body.status == "resolved" and review_item.resolved_at is None:
            review_item.resolved_at = datetime.now(timezone.utc)
        db.add(
            ActivityLog(
                feature_id=feature.id,
                action="status_changed",
                details={"from": old_status, "to": body.status},
            )
        )

    review_item.updated_at = datetime.now(timezone.utc)

    db.add(
        ActivityLog(
            feature_id=review_item.feature_id,
            action="review_updated",
            details={
                "priority": review_item.priority,
                "due_date": review_item.due_date.isoformat() if review_item.due_date else None,
            },
        )
    )
    await db.commit()
    return {"id": str(review_item.id), "status": feature.status if feature else None}


@router.post("/review-items/{review_item_id}/comments", status_code=201)
async def add_comment(
    review_item_id: uuid.UUID,
    body: CommentCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    review_item = await db.get(ReviewItem, review_item_id)
    if review_item is None:
        raise HTTPException(status_code=404, detail="Review item not found")

    comment = Comment(
        review_item_id=review_item_id,
        user_id=current_user.id,
        body=body.body,
        attachment_url=body.attachment_url,
    )
    db.add(comment)

    if review_item.first_response_at is None:
        review_item.first_response_at = datetime.now(timezone.utc)

    db.add(
        ActivityLog(
            feature_id=review_item.feature_id,
            user_id=current_user.id,
            action="commented",
            details={"comment_preview": body.body[:200]},
        )
    )

    await create_mention_notifications(db, body.body, review_item.feature_id)

    await db.commit()
    return {"id": str(comment.id), "review_item_id": str(review_item_id)}


@router.patch("/features/{feature_id}/status")
async def update_feature_status(
    feature_id: uuid.UUID,
    body: FeatureStatusUpdateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("admin", "architect")),
) -> dict:
    if body.status not in ALLOWED_STATUSES:
        raise HTTPException(status_code=400, detail=f"status must be one of {sorted(ALLOWED_STATUSES)}")

    feature = await _get_feature_or_404(db, feature_id)
    old_status = feature.status
    feature.status = body.status

    if body.status == "resolved":
        result = await db.execute(select(ReviewItem).where(ReviewItem.feature_id == feature_id))
        review_item = result.scalar_one_or_none()
        if review_item is not None and review_item.resolved_at is None:
            review_item.resolved_at = datetime.now(timezone.utc)

    db.add(
        ActivityLog(
            feature_id=feature_id,
            user_id=current_user.id,
            action="status_changed",
            details={"from": old_status, "to": body.status},
        )
    )
    await db.commit()
    return {"id": str(feature_id), "status": feature.status}


@router.post("/survey-requests", status_code=201)
async def create_survey_request(
    body: SurveyRequestCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    survey_request = SurveyRequest(
        requested_by=current_user.id,
        location=from_shape(Point(body.lon, body.lat), srid=4326),
        reason=body.reason,
    )
    db.add(survey_request)
    await db.commit()
    return {"id": str(survey_request.id), "status": survey_request.status}
