import pytest
from sqlalchemy import func, select

from app.models import User
from app.services.security import hash_device_key, is_valid_device_key
from tests.helpers import HEADERS_A, KEY_A


def test_accepts_well_formed_keys():
    assert is_valid_device_key("A" * 32)
    assert is_valid_device_key("abc-DEF_123" * 4)
    assert is_valid_device_key(KEY_A)


@pytest.mark.parametrize("bad", ["", "short", "a" * 31, "a" * 129, "a" * 31 + "!", "a" * 31 + " ", "a" * 32 + "\n"])
def test_rejects_malformed_keys(bad):
    assert not is_valid_device_key(bad)


def test_hash_is_stable_hex_and_does_not_contain_the_key():
    h = hash_device_key(KEY_A)
    assert h == hash_device_key(KEY_A)
    assert len(h) == 64 and all(c in "0123456789abcdef" for c in h)
    assert KEY_A not in h
    assert h != hash_device_key("b" * 43)


def test_missing_or_bad_key_is_rejected(client):
    r = client.get("/api/v1/workspaces")
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "invalid_device_key"
    assert client.get("/api/v1/workspaces", headers={"X-Device-Key": "short"}).status_code == 401


def test_a_device_is_created_once_and_only_its_hash_is_stored(client):
    client.get("/api/v1/workspaces", headers=HEADERS_A)
    client.get("/api/v1/workspaces", headers=HEADERS_A)
    with client.app.state.session_factory() as db:
        assert db.scalar(select(func.count()).select_from(User)) == 1
        assert db.scalar(select(User.key_hash)) == hash_device_key(KEY_A)