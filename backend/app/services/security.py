import hashlib
import re

# The web client sends 43 characters (32 random bytes, base64url). Anything shorter has too little entropy.
_KEY_PATTERN = re.compile(r"[A-Za-z0-9_-]{32,128}")


def is_valid_device_key(key: str) -> bool:
    return _KEY_PATTERN.fullmatch(key) is not None


def hash_device_key(key: str) -> str:
    """The key is a long random secret, so a fast hash is enough (no password-style stretching needed)."""
    return hashlib.sha256(key.encode("utf-8")).hexdigest()