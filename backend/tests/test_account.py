from tests.helpers import HEADERS_A, HEADERS_B, scene

WORKSPACES = "/api/v1/workspaces"
SETTINGS = "/api/v1/settings"


def test_deleting_the_account_erases_only_that_devices_data(client):
    for headers in (HEADERS_A, HEADERS_B):
        client.post(WORKSPACES, json={"name": "Mine", "payload": scene(1)}, headers=headers)
        client.put(SETTINGS, json={"baseRevision": 0, "data": {"version": 1}}, headers=headers)

    assert client.delete("/api/v1/account", headers=HEADERS_A).status_code == 204

    assert client.get(WORKSPACES, headers=HEADERS_A).json() == []
    assert client.get(SETTINGS, headers=HEADERS_A).status_code == 404
    assert len(client.get(WORKSPACES, headers=HEADERS_B).json()) == 1
    assert client.get(SETTINGS, headers=HEADERS_B).status_code == 200


def test_the_same_key_can_start_over_after_deleting(client):
    client.post(WORKSPACES, json={"name": "Old", "payload": scene(0)}, headers=HEADERS_A)
    client.delete("/api/v1/account", headers=HEADERS_A)
    assert client.post(WORKSPACES, json={"name": "Old", "payload": scene(0)}, headers=HEADERS_A).status_code == 201