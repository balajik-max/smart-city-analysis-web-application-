import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models import ActivityLog, Notification

router = APIRouter(tags=["activity"])


@router.get("/activity-log")
async def list_activity(
    feature_id: Optional[uuid.UUID] = None,
    limit: int = 100,
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    stmt = select(ActivityLog).order_by(ActivityLog.created_at.desc()).limit(min(limit, 500))
    if feature_id is not None:
        stmt = stmt.where(ActivityLog.feature_id == feature_id)
    rows = (await db.execute(stmt)).scalars().all()
    return [
        {
            "id": str(row.id),
            "feature_id": str(row.feature_id) if row.feature_id else None,
            "user_id": str(row.user_id) if row.user_id else None,
            "action": row.action,
            "details": row.details,
            "created_at": row.created_at.isoformat(),
        }
        for row in rows
    ]


@router.get("/notifications")
async def list_notifications(
    user_id: uuid.UUID, unread_only: bool = False, db: AsyncSession = Depends(get_db)
) -> list[dict]:
    stmt = select(Notification).where(Notification.user_id == user_id).order_by(Notification.created_at.desc())
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))
    rows = (await db.execute(stmt)).scalars().all()
    return [
        {
            "id": str(row.id),
            "message": row.message,
            "link_feature_id": str(row.link_feature_id) if row.link_feature_id else None,
            "is_read": row.is_read,
            "created_at": row.created_at.isoformat(),
        }
        for row in rows
    ]


@router.get("/notifications/unread-count")
async def unread_count(user_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> dict:
    stmt = select(func.count()).select_from(Notification).where(
        Notification.user_id == user_id, Notification.is_read.is_(False)
    )
    count = (await db.execute(stmt)).scalar_one()
    return {"unread_count": count}


@router.patch("/notifications/{notification_id}/read")
async def mark_notification_read(notification_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> dict:
    notification = await db.get(Notification, notification_id)
    if notification is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    notification.is_read = True
    await db.commit()
    return {"id": str(notification.id), "is_read": True}
