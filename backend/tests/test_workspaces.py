import time

import pytest
from fastapi.testclient import TestClient

from tests.helpers import HEADERS_A, HEADERS_B, running_app, scene

URL = "/api/v1/workspaces"


def create(client: TestClient, name: str = "Layout A", headers=HEADERS_A, objects: int = 1):
    return client.post(URL, json={"name": name, "payload": scene(objects)}, headers=headers)


def test_create_then_list_and_get(client):
    r = create(client)
    assert r.status_code == 201
    ws = r.json()
    assert ws["name"] == "Layout A"
    assert ws["revision"] == 1
    assert ws["objectCount"] == 1
    assert ws["payload"]["objects"][0]["modelId"] == "single-cylinder-engine"

    listed = client.get(URL, headers=HEADERS_A).json()
    assert [w["id"] for w in listed] == [ws["id"]]
    assert "payload" not in listed[0]

    got = client.get(f"{URL}/{ws['id']}", headers=HEADERS_A).json()
    assert got["payload"] == ws["payload"]


def test_name_is_trimmed(client):
    assert create(client, "  Padded  ").json()["name"] == "Padded"


def test_unknown_fields_are_not_stored(client):
    s = scene(1)
    s["junk"] = 1
    s["objects"][0]["junk"] = 2
    body = client.post(URL, json={"name": "x", "payload": s}, headers=HEADERS_A).json()
    assert "junk" not in body["payload"]
    assert "junk" not in body["payload"]["objects"][0]


def test_duplicate_names_conflict_per_user_only(client):
    assert create(client, "Same").status_code == 201
    dup = create(client, "Same")
    assert dup.status_code == 409
    assert dup.json()["error"]["code"] == "name_taken"
    assert create(client, "Same", headers=HEADERS_B).status_code == 201


def test_other_users_cannot_see_or_change_a_workspace(client):
    ws = create(client).json()
    url = f"{URL}/{ws['id']}"
    assert client.get(url, headers=HEADERS_B).status_code == 404
    assert client.patch(url, json={"baseRevision": 1, "name": "Mine now"}, headers=HEADERS_B).status_code == 404
    assert client.delete(url, headers=HEADERS_B).status_code == 404
    assert client.get(URL, headers=HEADERS_B).json() == []
    assert client.get(url, headers=HEADERS_A).status_code == 200  # untouched


def test_patch_bumps_the_revision_and_detects_stale_writes(client):
    ws = create(client).json()
    url = f"{URL}/{ws['id']}"

    renamed = client.patch(url, json={"baseRevision": 1, "name": "Renamed"}, headers=HEADERS_A)
    assert renamed.status_code == 200
    assert renamed.json()["revision"] == 2
    assert renamed.json()["name"] == "Renamed"

    stale = client.patch(url, json={"baseRevision": 1, "payload": scene(2)}, headers=HEADERS_A)
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "revision_conflict"

    ok = client.patch(url, json={"baseRevision": 2, "payload": scene(2)}, headers=HEADERS_A)
    assert ok.status_code == 200
    assert ok.json()["revision"] == 3
    assert ok.json()["objectCount"] == 2


def test_renaming_onto_an_existing_name_conflicts(client):
    create(client, "A")
    b = create(client, "B").json()
    r = client.patch(f"{URL}/{b['id']}", json={"baseRevision": 1, "name": "A"}, headers=HEADERS_A)
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "name_taken"


def test_patch_needs_at_least_one_change(client):
    ws = create(client).json()
    r = client.patch(f"{URL}/{ws['id']}", json={"baseRevision": 1}, headers=HEADERS_A)
    assert r.status_code == 422


def test_delete(client):
    ws = create(client).json()
    url = f"{URL}/{ws['id']}"
    assert client.delete(url, headers=HEADERS_A).status_code == 204
    assert client.get(url, headers=HEADERS_A).status_code == 404
    assert client.get(URL, headers=HEADERS_A).json() == []


def test_list_is_newest_change_first(client):
    a = create(client, "A").json()
    time.sleep(0.02)
    create(client, "B")
    time.sleep(0.02)
    client.patch(f"{URL}/{a['id']}", json={"baseRevision": 1, "name": "A2"}, headers=HEADERS_A)
    assert [w["name"] for w in client.get(URL, headers=HEADERS_A).json()] == ["A2", "B"]


@pytest.mark.parametrize(
    "mutate",
    [
        lambda s: s["objects"][0].update(scale=99),
        lambda s: s["objects"][0].update(position=[0, 0]),
        lambda s: s["objects"][0].update(position=[999, 0, 0]),
        lambda s: s["objects"][0].update(quaternion=[0, 0, 0, 2]),
        lambda s: s["objects"][0].update(modelId="bad id!"),
        lambda s: s["objects"][0]["explode"].update(mode="sideways"),
        lambda s: s.update(schemaVersion=2),
        lambda s: s.update(objects=s["objects"] * 25),
    ],
)
def test_rejects_invalid_scenes(client, mutate):
    s = scene(1)
    mutate(s)
    r = client.post(URL, json={"name": "x", "payload": s}, headers=HEADERS_A)
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "validation_error"


def test_rejects_nan_coordinates(client):
    raw = (
        '{"name":"x","payload":{"schemaVersion":1,"objects":[{"modelId":"m",'
        '"position":[NaN,0,0],"quaternion":[0,0,0,1],"scale":1}]}}'
    )
    r = client.post(URL, content=raw, headers={**HEADERS_A, "Content-Type": "application/json"})
    assert r.status_code == 422


@pytest.mark.parametrize("name", ["", "   ", "line\nbreak", "x" * 81])
def test_rejects_bad_names(client, name):
    assert create(client, name).status_code == 422


def test_validation_errors_say_where_the_problem_is(client):
    s = scene(1)
    s["objects"][0]["scale"] = 99
    r = client.post(URL, json={"name": "x", "payload": s}, headers=HEADERS_A)
    paths = [d["path"] for d in r.json()["error"]["details"]]
    assert any(p.endswith("scale") for p in paths)


def test_workspace_limit_per_user():
    with running_app(max_workspaces_per_user=2) as c:
        assert create(c, "A").status_code == 201
        assert create(c, "B").status_code == 201
        r = create(c, "C")
        assert r.status_code == 409
        assert r.json()["error"]["code"] == "limit_reached"
        assert create(c, "C", headers=HEADERS_B).status_code == 201  # limits are per user


def test_oversized_bodies_are_rejected():
    with running_app(max_body_bytes=1024) as c:
        r = c.post(URL, json={"name": "x", "payload": scene(24)}, headers=HEADERS_A)
    assert r.status_code == 413
    assert r.json()["error"]["code"] == "payload_too_large"