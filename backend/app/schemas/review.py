import uuid
from datetime import date
from typing import Optional

from pydantic import BaseModel


class ReviewAssignRequest(BaseModel):
    assigned_to: uuid.UUID
    priority: Optional[int] = 3
    due_date: Optional[date] = None


class ReviewUpdateRequest(BaseModel):
    priority: Optional[int] = None
    due_date: Optional[date] = None
    resolution_notes: Optional[str] = None
    status: Optional[str] = None  # propagates to the linked feature's status


class CommentCreateRequest(BaseModel):
    body: str
    attachment_url: Optional[str] = None


class FeatureStatusUpdateRequest(BaseModel):
    status: str


class SurveyRequestCreateRequest(BaseModel):
    lat: float
    lon: float
    reason: Optional[str] = None
