from fastapi import APIRouter

from app.api.deps import DbDep, UserDep
from app.models import UserSettings
from app.schemas.settings import SettingsOut, SettingsPut
from app.services import user_settings as service

router = APIRouter(prefix="/settings", tags=["settings"])


def _out(row: UserSettings) -> SettingsOut:
    return SettingsOut(revision=row.revision, data=row.data, updated_at=row.updated_at)


@router.get("", response_model=SettingsOut)
def read_settings(db: DbDep, user: UserDep) -> SettingsOut:
    return _out(service.get_settings(db, user))


@router.put("", response_model=SettingsOut)
def write_settings(body: SettingsPut, db: DbDep, user: UserDep) -> SettingsOut:
    return _out(service.put_settings(db, user, body))