import json
from datetime import datetime
from typing import Any

from pydantic import Field, field_validator

from .common import CamelModel

MAX_SETTINGS_BYTES = 16_384
SETTINGS_VERSION = 1


class SettingsPut(CamelModel):
    """0 means "I have nothing saved in the cloud yet"."""

    base_revision: int = Field(ge=0)
    data: dict[str, Any]

    @field_validator("data")
    @classmethod
    def _check_data(cls, value: dict[str, Any]) -> dict[str, Any]:
        if value.get("version") != SETTINGS_VERSION:
            raise ValueError(f"data.version must be {SETTINGS_VERSION}")
        # allow_nan=False raises ValueError for NaN/Infinity, which pydantic reports as a validation error.
        if len(json.dumps(value, separators=(",", ":"), allow_nan=False)) > MAX_SETTINGS_BYTES:
            raise ValueError("settings are too large")
        return value


class SettingsOut(CamelModel):
    revision: int
    data: dict[str, Any]
    updated_at: datetime