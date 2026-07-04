from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional, Protocol

from shapely.geometry.base import BaseGeometry


@dataclass
class ParsedFeature:
    geometry: BaseGeometry
    attributes: dict
    category: Optional[str] = None
    severity: Optional[int] = None


@dataclass
class ReadResult:
    features: list[ParsedFeature] = field(default_factory=list)
    skipped_rows: int = 0


class DatasetReader(Protocol):
    def can_handle(self, filename: str) -> bool: ...
    def read(self, file_path: Path) -> ReadResult: ...
