from pathlib import Path

import pandas as pd
from shapely.geometry import Point

from app.ingestion.readers.base import ParsedFeature, ReadResult
from app.ingestion.utils import extract_category_and_severity, row_to_attributes

LAT_NAMES = {"lat", "latitude", "y"}
LON_NAMES = {"lon", "lng", "long", "longitude", "x"}


class TableReader:
    extensions = {".csv", ".xlsx", ".xls"}

    def can_handle(self, filename: str) -> bool:
        return Path(filename).suffix.lower() in self.extensions

    def read(self, file_path: Path) -> ReadResult:
        suffix = file_path.suffix.lower()
        df = pd.read_csv(file_path) if suffix == ".csv" else pd.read_excel(file_path)

        lat_col = next((c for c in df.columns if str(c).strip().lower() in LAT_NAMES), None)
        lon_col = next((c for c in df.columns if str(c).strip().lower() in LON_NAMES), None)
        if lat_col is None or lon_col is None:
            raise ValueError(
                f"Could not detect latitude/longitude columns. Found columns: {list(df.columns)}"
            )

        features: list[ParsedFeature] = []
        skipped = 0
        for _, row in df.iterrows():
            lat, lon = row[lat_col], row[lon_col]
            if pd.isna(lat) or pd.isna(lon):
                skipped += 1
                continue
            try:
                geometry = Point(float(lon), float(lat))
            except (TypeError, ValueError):
                skipped += 1
                continue
            attrs = row_to_attributes(row.to_dict())
            category, severity = extract_category_and_severity(attrs)
            features.append(ParsedFeature(geometry=geometry, attributes=attrs, category=category, severity=severity))

        if not features:
            raise ValueError("No rows had valid latitude/longitude values")

        return ReadResult(features=features, skipped_rows=skipped)
