from typing import Optional

from app.ingestion.readers.base import DatasetReader
from app.ingestion.readers.gis_reader import GISReader
from app.ingestion.readers.stub_readers import CADReader, MediaReader, OrthomosaicReader, PDFReader
from app.ingestion.readers.table_reader import TableReader

READERS: list[DatasetReader] = [
    GISReader(),
    TableReader(),
    OrthomosaicReader(),
    CADReader(),
    MediaReader(),
    PDFReader(),
]


def get_reader(filename: str) -> Optional[DatasetReader]:
    for reader in READERS:
        if reader.can_handle(filename):
            return reader
    return None
