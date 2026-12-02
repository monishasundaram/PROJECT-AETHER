from fastapi.testclient import TestClient

from app.factory import create_app
from tests.helpers import make_settings


def test_health_ok(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
    assert r.json()["database"] == "ok"


def test_health_reports_a_database_that_is_down():
    app = create_app(make_settings(database_url="sqlite:////definitely/not/a/dir/x.db", auto_create_tables=False))
    with TestClient(app) as c:
        r = c.get("/health")
    assert r.status_code == 503
    assert r.json()["database"] == "error"


def test_unknown_route_uses_the_standard_error_shape(client):
    r = client.get("/nope")
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "http_error"