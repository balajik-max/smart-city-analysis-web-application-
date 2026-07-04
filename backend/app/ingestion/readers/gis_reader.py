from pathlib import Path

import geopandas as gpd

from app.ingestion.readers.base import ParsedFeature, ReadResult
from app.ingestion.utils import extract_category_and_severity, row_to_attributes


class GISReader:
    extensions = {".geojson", ".json", ".zip"}

    def can_handle(self, filename: str) -> bool:
        return Path(filename).suffix.lower() in self.extensions

    def read(self, file_path: Path) -> ReadResult:
        suffix = file_path.suffix.lower()
        read_path = f"zip://{file_path}" if suffix == ".zip" else str(file_path)

        try:
            gdf = gpd.read_file(read_path)
        except Exception as exc:
            raise ValueError(
                f"Could not parse GIS file: {exc}. If uploading a Shapefile, "
                "zip the .shp/.dbf/.shx/.prj files together and upload the .zip."
            ) from exc

        if gdf.empty:
            raise ValueError("GIS file contains no features")

        if gdf.crs is not None and gdf.crs.to_epsg() != 4326:
            gdf = gdf.to_crs(epsg=4326)

        features: list[ParsedFeature] = []
        for _, row in gdf.iterrows():
            geometry = row.geometry
            if geometry is None or geometry.is_empty:
                continue
            attrs = row_to_attributes(row.drop(labels="geometry").to_dict())
            category, severity = extract_category_and_severity(attrs)
            features.append(ParsedFeature(geometry=geometry, attributes=attrs, category=category, severity=severity))

        if not features:
            raise ValueError("GIS file parsed but contained no valid geometries")

        return ReadResult(features=features)
