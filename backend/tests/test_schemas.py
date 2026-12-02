import pytest
from pydantic import ValidationError

from app.schemas.workspace import SceneObjectPayload, WorkspaceCreate, WorkspaceUpdate
from tests.helpers import scene


def test_quaternion_must_be_a_unit_quaternion():
    with pytest.raises(ValidationError):
        SceneObjectPayload(model_id="m", position=[0, 0, 0], quaternion=[0, 0, 0, 0], scale=1)


def test_accepts_camel_and_snake_case_names():
    a = SceneObjectPayload(modelId="m", position=[0, 0, 0], quaternion=[0, 0, 0, 1], scale=1)
    b = SceneObjectPayload(model_id="m", position=[0, 0, 0], quaternion=[0, 0, 0, 1], scale=1)
    assert a == b


def test_update_requires_something_to_change():
    with pytest.raises(ValidationError):
        WorkspaceUpdate(base_revision=1)


def test_name_is_stripped_and_checked():
    assert WorkspaceCreate(name="  hello  ", payload=scene(0)).name == "hello"
    for bad in ["", "   ", "line\nbreak", "x" * 81]:
        with pytest.raises(ValidationError):
            WorkspaceCreate(name=bad, payload=scene(0))