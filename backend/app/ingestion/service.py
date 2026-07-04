import asyncio
from pathlib import Path

from geoalchemy2.shape import from_shape

from app.db.session import AsyncSessionLocal
from app.ingestion.registry import get_reader
from app.models import ActivityLog, Dataset, Feature


async def process_dataset(dataset_id: str, local_path: Path, original_filename: str) -> None:
    async with AsyncSessionLocal() as session:
        try:
            reader = get_reader(original_filename)
            if reader is None:
                raise ValueError(f"Unsupported file type for '{original_filename}'")

            result = await asyncio.to_thread(reader.read, local_path)

            feature_rows = [
                Feature(
                    dataset_id=dataset_id,
                    category=pf.category,
                    geom=from_shape(pf.geometry, srid=4326),
                    attributes=pf.attributes,
                    severity=pf.severity,
                )
                for pf in result.features
            ]
            session.add_all(feature_rows)
            await session.flush()

            for feature in feature_rows:
                session.add(
                    ActivityLog(
                        feature_id=feature.id,
                        action="created",
                        details={"source": "ingestion", "dataset_id": str(dataset_id)},
                    )
                )

            dataset = await session.get(Dataset, dataset_id)
            dataset.status = "ready"
            dataset.metadata_ = {
                **(dataset.metadata_ or {}),
                "feature_count": len(feature_rows),
                "skipped_rows": result.skipped_rows,
            }
            await session.commit()
        except Exception as exc:
            await session.rollback()
            dataset = await session.get(Dataset, dataset_id)
            if dataset is not None:
                dataset.status = "failed"
                dataset.error_message = str(exc)[:2000]
                await session.commit()
        finally:
            local_path.unlink(missing_ok=True)
