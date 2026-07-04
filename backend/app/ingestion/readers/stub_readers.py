from pathlib import Path

from app.ingestion.readers.base import ReadResult


class _StubReader:
    extensions: set[str] = set()
    label = "this format"

    def can_handle(self, filename: str) -> bool:
        return Path(filename).suffix.lower() in self.extensions

    def read(self, file_path: Path) -> ReadResult:
        raise NotImplementedError(f"{self.label} ingestion is not yet implemented")


class OrthomosaicReader(_StubReader):
    extensions = {".tif", ".tiff"}
    label = "Orthomosaic (GeoTIFF)"


class CADReader(_StubReader):
    extensions = {".dwg", ".dxf"}
    label = "CAD"


class MediaReader(_StubReader):
    extensions = {".jpg", ".jpeg", ".png", ".mp4", ".mov"}
    label = "Media (image/video)"


class PDFReader(_StubReader):
    extensions = {".pdf"}
    label = "PDF"
