import uuid

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.orm.exc import StaleDataError

from app.errors import ApiError
from app.models import User, Workspace
from app.schemas.workspace import WorkspaceCreate, WorkspaceUpdate

_CONFLICT = ApiError(
    409, "revision_conflict", "This workspace was changed somewhere else. Reload it, then save again."
)


def _name_taken() -> ApiError:
    return ApiError(409, "name_taken", "You already have a workspace with that name.")


def list_workspaces(db: Session, user: User) -> list[Workspace]:
    stmt = (
        select(Workspace)
        .where(Workspace.user_id == user.id)
        .order_by(Workspace.updated_at.desc(), Workspace.created_at.desc())
    )
    return list(db.scalars(stmt))


def get_workspace(db: Session, user: User, workspace_id: uuid.UUID) -> Workspace:
    """Someone else's workspace looks exactly like one that doesn't exist."""
    ws = db.scalar(select(Workspace).where(Workspace.id == workspace_id, Workspace.user_id == user.id))
    if ws is None:
        raise ApiError(404, "not_found", "Workspace not found.")
    return ws


def create_workspace(db: Session, user: User, data: WorkspaceCreate, max_per_user: int) -> Workspace:
    count = db.scalar(select(func.count()).select_from(Workspace).where(Workspace.user_id == user.id)) or 0
    if count >= max_per_user:
        raise ApiError(409, "limit_reached", f"You can keep at most {max_per_user} workspaces. Delete one first.")

    ws = Workspace(
        user_id=user.id,
        name=data.name,
        payload=data.payload.model_dump(by_alias=True, mode="json"),
        schema_version=data.payload.schema_version,
    )
    db.add(ws)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _name_taken() from None
    return ws


def update_workspace(db: Session, user: User, workspace_id: uuid.UUID, data: WorkspaceUpdate) -> Workspace:
    ws = get_workspace(db, user, workspace_id)
    if data.base_revision != ws.revision:
        raise _CONFLICT

    if data.name is not None:
        ws.name = data.name
    if data.payload is not None:
        ws.payload = data.payload.model_dump(by_alias=True, mode="json")
        ws.schema_version = data.payload.schema_version

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _name_taken() from None
    except StaleDataError:  # a concurrent save slipped in between our check and our write
        db.rollback()
        raise _CONFLICT from None
    return ws


def delete_workspace(db: Session, user: User, workspace_id: uuid.UUID) -> None:
    ws = get_workspace(db, user, workspace_id)
    db.delete(ws)
    db.commit()