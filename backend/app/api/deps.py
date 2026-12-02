from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Header, Request
from sqlalchemy.orm import Session

from app.errors import ApiError
from app.models import User
from app.services.security import is_valid_device_key
from app.services.users import get_or_create_user


def get_db(request: Request) -> Iterator[Session]:
    with request.app.state.session_factory() as session:
        yield session


DbDep = Annotated[Session, Depends(get_db)]


def current_user(db: DbDep, x_device_key: Annotated[str | None, Header()] = None) -> User:
    if not x_device_key or not is_valid_device_key(x_device_key):
        raise ApiError(
            401,
            "invalid_device_key",
            "Missing or invalid X-Device-Key header (32 to 128 characters from A-Z, a-z, 0-9, _ and -).",
        )
    return get_or_create_user(db, x_device_key)


UserDep = Annotated[User, Depends(current_user)]