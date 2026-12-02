import pytest

from tests.helpers import HEADERS_A, HEADERS_B

URL = "/api/v1/settings"


def data(sensitivity: float = 1.2) -> dict:
    return {"version": 1, "gesture": {"sensitivity": sensitivity}}


def test_nothing_saved_yet_is_a_404_with_its_own_code(client):
    r = client.get(URL, headers=HEADERS_A)
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "no_settings"


def test_first_save_then_update(client):
    first = client.put(URL, json={"baseRevision": 0, "data": data(1.2)}, headers=HEADERS_A)
    assert first.status_code == 200
    assert first.json()["revision"] == 1

    got = client.get(URL, headers=HEADERS_A).json()
    assert got["data"] == data(1.2)

    second = client.put(URL, json={"baseRevision": 1, "data": data(1.4)}, headers=HEADERS_A)
    assert second.status_code == 200
    assert second.json()["revision"] == 2
    assert client.get(URL, headers=HEADERS_A).json()["data"] == data(1.4)


def test_stale_or_impossible_revisions_conflict(client):
    client.put(URL, json={"baseRevision": 0, "data": data()}, headers=HEADERS_A)
    stale = client.put(URL, json={"baseRevision": 0, "data": data(1.3)}, headers=HEADERS_A)
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "revision_conflict"

    # Claiming a revision that does not exist yet, for a user with nothing saved.
    assert client.put(URL, json={"baseRevision": 3, "data": data()}, headers=HEADERS_B).status_code == 409


@pytest.mark.parametrize(
    "bad",
    [
        {"gesture": {}},  # no version
        {"version": 2},
        {"version": 1, "blob": "x" * 20_000},  # too large
    ],
)
def test_rejects_invalid_settings(client, bad):
    r = client.put(URL, json={"baseRevision": 0, "data": bad}, headers=HEADERS_A)
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "validation_error"


def test_rejects_non_object_data(client):
    assert client.put(URL, json={"baseRevision": 0, "data": [1, 2]}, headers=HEADERS_A).status_code == 422


def test_settings_belong_to_one_device(client):
    client.put(URL, json={"baseRevision": 0, "data": data()}, headers=HEADERS_A)
    assert client.get(URL, headers=HEADERS_B).status_code == 404