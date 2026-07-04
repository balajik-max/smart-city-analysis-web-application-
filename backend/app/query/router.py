import json
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models import Dataset, Feature, ReviewItem

router = APIRouter(tags=["features"])

MAX_LIMIT = 2000
DEFAULT_LIMIT = 500


def _parse_bbox(bbox: str) -> tuple[float, float, float, float]:
    parts = bbox.split(",")
    if len(parts) != 4:
        raise HTTPException(status_code=400, detail="bbox must be 'minLon,minLat,maxLon,maxLat'")
    try:
        min_lon, min_lat, max_lon, max_lat = (float(p) for p in parts)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="bbox values must be numeric") from exc
    if min_lon >= max_lon or min_lat >= max_lat:
        raise HTTPException(status_code=400, detail="bbox min values must be less than max values")
    return min_lon, min_lat, max_lon, max_lat


@router.get("/features")
async def list_features(
    bbox: str = Query(..., description="minLon,minLat,maxLon,maxLat"),
    ward: Optional[str] = None,
    category: Optional[str] = None,
    status: Optional[str] = None,
    architect: Optional[uuid.UUID] = None,
    file_type: Optional[str] = None,
    limit: int = Query(DEFAULT_LIMIT, ge=1, le=MAX_LIMIT),
    db: AsyncSession = Depends(get_db),
) -> dict:
    min_lon, min_lat, max_lon, max_lat = _parse_bbox(bbox)
    envelope = func.ST_MakeEnvelope(min_lon, min_lat, max_lon, max_lat, 4326)

    stmt = select(
        Feature.id,
        Feature.category,
        Feature.severity,
        Feature.status,
        Feature.attributes,
        Feature.dataset_id,
        Feature.created_at,
        func.ST_AsGeoJSON(Feature.geom).label("geom_json"),
    ).where(func.ST_Intersects(Feature.geom, envelope))

    if ward is not None or file_type is not None:
        stmt = stmt.join(Dataset, Dataset.id == Feature.dataset_id)
        if ward is not None:
            stmt = stmt.where(Dataset.ward == ward)
        if file_type is not None:
            stmt = stmt.where(Dataset.file_type == file_type)

    if category is not None:
        stmt = stmt.where(Feature.category == category)

    if status is not None:
        stmt = stmt.where(Feature.status == status)

    if architect is not None:
        stmt = stmt.join(ReviewItem, ReviewItem.feature_id == Feature.id).where(ReviewItem.assigned_to == architect)

    stmt = stmt.limit(limit)

    result = await db.execute(stmt)
    rows = result.all()

    return {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "id": str(row.id),
                "geometry": json.loads(row.geom_json),
                "properties": {
                    "dataset_id": str(row.dataset_id) if row.dataset_id else None,
                    "category": row.category,
                    "severity": row.severity,
                    "status": row.status,
                    "attributes": row.attributes,
                    "created_at": row.created_at.isoformat(),
                },
            }
            for row in rows
        ],
    }
