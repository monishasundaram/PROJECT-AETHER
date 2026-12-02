import math
import uuid
from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import AfterValidator, Field, StringConstraints, field_validator, model_validator

from .common import CamelModel

MAX_OBJECTS = 24


def _no_control_chars(value: str) -> str:
    if any(ord(c) < 32 or ord(c) == 127 for c in value):
        raise ValueError("must not contain control characters")
    return value


Name = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=80),
    AfterValidator(_no_control_chars),
]
ModelId = Annotated[str, StringConstraints(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9._:-]+$")]
Coordinate = Annotated[float, Field(ge=-50, le=50, allow_inf_nan=False)]
QuatComponent = Annotated[float, Field(ge=-1.0001, le=1.0001, allow_inf_nan=False)]
Scale = Annotated[float, Field(ge=0.05, le=20, allow_inf_nan=False)]
Spread = Annotated[float, Field(ge=0.25, le=2.5, allow_inf_nan=False)]


class ExplodePayload(CamelModel):
    mode: Literal["authored", "radial", "axial"] = "authored"
    axis: Literal["x", "y", "z"] = "y"
    spread: Spread = 1.0


class SceneObjectPayload(CamelModel):
    model_id: ModelId
    position: Annotated[list[Coordinate], Field(min_length=3, max_length=3)]
    quaternion: Annotated[list[QuatComponent], Field(min_length=4, max_length=4)]
    scale: Scale
    exploded: bool = False
    explode: ExplodePayload = Field(default_factory=ExplodePayload)

    @field_validator("quaternion")
    @classmethod
    def _must_be_unit(cls, value: list[float]) -> list[float]:
        norm = math.sqrt(sum(c * c for c in value))
        if not 0.95 <= norm <= 1.05:
            raise ValueError("quaternion must be a unit quaternion")
        return value


class WorkspacePayload(CamelModel):
    schema_version: Literal[1]
    objects: Annotated[list[SceneObjectPayload], Field(max_length=MAX_OBJECTS)]


class WorkspaceCreate(CamelModel):
    name: Name
    payload: WorkspacePayload


class WorkspaceUpdate(CamelModel):
    base_revision: int = Field(ge=1)
    name: Name | None = None
    payload: WorkspacePayload | None = None

    @model_validator(mode="after")
    def _needs_a_change(self) -> "WorkspaceUpdate":
        if self.name is None and self.payload is None:
            raise ValueError("provide a new name, a new payload, or both")
        return self


class WorkspaceSummary(CamelModel):
    id: uuid.UUID
    name: str
    revision: int
    object_count: int
    created_at: datetime
    updated_at: datetime


class WorkspaceOut(WorkspaceSummary):
    payload: dict[str, Any]