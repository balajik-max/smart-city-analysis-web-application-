import uuid
from typing import Optional

from pydantic import BaseModel


class DatasetUploadResponse(BaseModel):
    id: uuid.UUID
    status: str
    file_type: str


class DatasetStatusResponse(BaseModel):
    id: uuid.UUID
    name: str
    file_type: str
    status: str
    error_message: Optional[str] = None
    metadata: Optional[dict] = None
