import uuid
from datetime import date
from typing import Optional

from pydantic import BaseModel


class SummarizeRequest(BaseModel):
    ward: Optional[str] = None
    dataset_id: Optional[uuid.UUID] = None


class AskRequest(BaseModel):
    question: str
    ward: Optional[str] = None
    category: Optional[str] = None


class PrioritizeRequest(BaseModel):
    ward: Optional[str] = None


class CompareRequest(BaseModel):
    ward: Optional[str] = None
    period_a_start: date
    period_a_end: date
    period_b_start: date
    period_b_end: date


class PredictRequest(BaseModel):
    ward: Optional[str] = None


class ReportRequest(BaseModel):
    ward: Optional[str] = None
    dataset_id: Optional[uuid.UUID] = None


class AIResponse(BaseModel):
    answer: str
    grounded_row_count: int
