from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from tests.helpers import running_app


@pytest.fixture
def client() -> Iterator[TestClient]:
    with running_app() as c:
        yield c