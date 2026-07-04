import re
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Notification, User

MENTION_RE = re.compile(r"@([\w.+-]+)")


async def create_mention_notifications(session: AsyncSession, body: str, link_feature_id: uuid.UUID) -> None:
    tokens = set(MENTION_RE.findall(body))
    for token in tokens:
        result = await session.execute(select(User).where(User.email.ilike(f"{token}@%")))
        user = result.scalar_one_or_none()
        if user is None:
            continue
        session.add(
            Notification(
                user_id=user.id,
                message="You were mentioned in a comment",
                link_feature_id=link_feature_id,
            )
        )
