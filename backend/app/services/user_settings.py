from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.orm.exc import StaleDataError

from app.errors import ApiError
from app.models import User, UserSettings
from app.schemas.settings import SettingsPut

_CONFLICT = ApiError(
    409, "revision_conflict", "Your cloud settings changed somewhere else. Download them first, then upload again."
)


def get_settings(db: Session, user: User) -> UserSettings:
    row = db.get(UserSettings, user.id)
    if row is None:
        raise ApiError(404, "no_settings", "No settings are saved for this device yet.")
    return row


def put_settings(db: Session, user: User, body: SettingsPut) -> UserSettings:
    row = db.get(UserSettings, user.id)

    if row is None:
        if body.base_revision != 0:
            raise _CONFLICT
        row = UserSettings(user_id=user.id, data=body.data)
        db.add(row)
    else:
        if body.base_revision != row.revision:
            raise _CONFLICT
        row.data = body.data

    try:
        db.commit()
    except (IntegrityError, StaleDataError):
        db.rollback()
        raise _CONFLICT from None
    return row