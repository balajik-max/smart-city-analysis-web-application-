import datetime
import math
from typing import Optional

import numpy as np
import pandas as pd

CATEGORY_KEYS = {"category", "type", "issue_type", "issue"}
SEVERITY_KEYS = {"severity", "severity_level", "priority"}


def to_jsonable(value):
    if value is None:
        return None
    if isinstance(value, float) and math.isnan(value):
        return None
    if isinstance(value, np.integer):
        return int(value)
    if isinstance(value, np.floating):
        v = float(value)
        return None if math.isnan(v) else v
    if isinstance(value, np.bool_):
        return bool(value)
    if isinstance(value, (pd.Timestamp, datetime.date, datetime.datetime)):
        return value.isoformat()
    if isinstance(value, dict):
        return {k: to_jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [to_jsonable(v) for v in value]
    return value


def row_to_attributes(row: dict) -> dict:
    return {str(k): to_jsonable(v) for k, v in row.items()}


def extract_category_and_severity(attributes: dict) -> tuple[Optional[str], Optional[int]]:
    category = None
    severity = None
    for key, value in attributes.items():
        key_lower = key.strip().lower()
        if category is None and key_lower in CATEGORY_KEYS and value is not None:
            category = str(value)
        if severity is None and key_lower in SEVERITY_KEYS and value is not None:
            try:
                severity = int(value)
            except (TypeError, ValueError):
                severity = None
    return category, severity
