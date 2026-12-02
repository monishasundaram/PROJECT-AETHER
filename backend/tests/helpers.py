import os
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

from fastapi.testclient import TestClient

from app.config import Settings
from app.database import Base
from app.factory import create_app

# Set AETHER_TEST_DATABASE_URL to run the same tests against PostgreSQL.
TEST_DB_URL = os.environ.get("AETHER_TEST_DATABASE_URL", "sqlite://")

KEY_A = "a" * 43
KEY_B = "b" * 43
HEADERS_A = {"X-Device-Key": KEY_A}
HEADERS_B = {"X-Device-Key": KEY_B}


def make_settings(**overrides: Any) -> Settings:
    values: dict[str, Any] = {"database_url": TEST_DB_URL, "auto_create_tables": True}
    values.update(overrides)
    return Settings(_env_file=None, **values)


@contextmanager
def running_app(**overrides: Any) -> Iterator[TestClient]:
    app = create_app(make_settings(**overrides))
    try:
        with TestClient(app) as client:
            yield client
    finally:
        Base.metadata.drop_all(app.state.engine)


def scene(objects: int = 1) -> dict[str, Any]:
    return {
        "schemaVersion": 1,
        "objects": [
            {
                "modelId": "single-cylinder-engine",
                "position": [0, 0.8, 0],
                "quaternion": [0, 0, 0, 1],
                "scale": 1,
                "exploded": False,
                "explode": {"mode": "authored", "axis": "y", "spread": 1},
            }
            for _ in range(objects)
        ],
    }