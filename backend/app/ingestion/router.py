import shutil
import tempfile
import uuid
from datetime import date
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.security import get_current_user, require_role
from app.core.storage import upload_file
from app.db.session import get_db
from app.ingestion.service import process_dataset
from app.models import Dataset, User
from app.schemas.dataset import DatasetStatusResponse, DatasetUploadResponse

router = APIRouter(prefix="/datasets", tags=["datasets"])

EXT_TO_FILE_TYPE = {
    ".zip": "shapefile",
    ".geojson": "geojson",
    ".json": "geojson",
    ".csv": "csv",
    ".xlsx": "xlsx",
    ".xls": "xlsx",
    ".tif": "orthomosaic",
    ".tiff": "orthomosaic",
    ".dwg": "cad",
    ".dxf": "cad",
    ".pdf": "pdf",
    ".jpg": "image",
    ".jpeg": "image",
    ".png": "image",
    ".mp4": "video",
    ".mov": "video",
}


@router.post("/upload", status_code=202, response_model=DatasetUploadResponse)
async def upload_dataset(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    name: str = Form(...),
    ward: Optional[str] = Form(None),
    survey_date: Optional[date] = Form(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DatasetUploadResponse:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Uploaded file has no filename")

    ext = Path(file.filename).suffix.lower()
    file_type = EXT_TO_FILE_TYPE.get(ext, "unknown")

    dataset = Dataset(
        name=name,
        file_type=file_type,
        original_filename=file.filename,
        file_path="",
        ward=ward,
        survey_date=survey_date,
        uploaded_by=current_user.id,
        status="processing",
    )
    db.add(dataset)
    await db.flush()
    dataset_id = dataset.id

    tmp_dir = Path(tempfile.gettempdir()) / "davangere_uploads"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    local_path = tmp_dir / f"{dataset_id}{ext}"
    with local_path.open("wb") as out:
        shutil.copyfileobj(file.file, out)

    s3_key = f"datasets/{dataset_id}/{file.filename}"
    upload_file(local_path, s3_key)
    dataset.file_path = s3_key
    await db.commit()

    background_tasks.add_task(process_dataset, str(dataset_id), local_path, file.filename)

    return DatasetUploadResponse(id=dataset.id, status=dataset.status, file_type=file_type)


@router.get("")
async def list_datasets(
    status: Optional[str] = None,
    ward: Optional[str] = None,
    limit: int = 100,
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    stmt = select(Dataset).order_by(Dataset.created_at.desc()).limit(min(limit, 500))
    if status is not None:
        stmt = stmt.where(Dataset.status == status)
    if ward is not None:
        stmt = stmt.where(Dataset.ward == ward)
    rows = (await db.execute(stmt)).scalars().all()
    return [
        {
            "id": str(row.id),
            "name": row.name,
            "file_type": row.file_type,
            "original_filename": row.original_filename,
            "ward": row.ward,
            "survey_date": row.survey_date.isoformat() if row.survey_date else None,
            "status": row.status,
            "error_message": row.error_message,
            "metadata": row.metadata_,
            "created_at": row.created_at.isoformat(),
        }
        for row in rows
    ]


@router.get("/{dataset_id}", response_model=DatasetStatusResponse)
async def get_dataset(dataset_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> DatasetStatusResponse:
    dataset = await db.get(Dataset, dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Dataset not found")
    return DatasetStatusResponse(
        id=dataset.id,
        name=dataset.name,
        file_type=dataset.file_type,
        status=dataset.status,
        error_message=dataset.error_message,
        metadata=dataset.metadata_,
    )


@router.delete("/{dataset_id}", status_code=204)
async def delete_dataset(
    dataset_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_role("admin")),
) -> None:
    dataset = await db.get(Dataset, dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Dataset not found")
    await db.delete(dataset)
    await db.commit()
