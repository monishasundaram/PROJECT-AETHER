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

def test_cors_allows_the_desktop_app_origin(client):
    r = client.options(
        "/api/v1/workspaces",
        headers={
            "Origin": "app://aether",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "x-device-key",
        },
    )
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] == "app://aether"


def test_cors_rejects_unknown_origins(client):
    r = client.options(
        "/api/v1/workspaces",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"},
    )
    assert "access-control-allow-origin" not in r.headers