import uuid

from fastapi import APIRouter, Request, Response

from app.api.deps import DbDep, UserDep
from app.models import Workspace
from app.schemas.workspace import WorkspaceCreate, WorkspaceOut, WorkspaceSummary, WorkspaceUpdate
from app.services import workspaces as service

router = APIRouter(prefix="/workspaces", tags=["workspaces"])


def _summary_fields(ws: Workspace) -> dict:
    objects = ws.payload.get("objects", []) if isinstance(ws.payload, dict) else []
    return {
        "id": ws.id,
        "name": ws.name,
        "revision": ws.revision,
        "object_count": len(objects),
        "created_at": ws.created_at,
        "updated_at": ws.updated_at,
    }


def _summary(ws: Workspace) -> WorkspaceSummary:
    return WorkspaceSummary(**_summary_fields(ws))


def _out(ws: Workspace) -> WorkspaceOut:
    return WorkspaceOut(**_summary_fields(ws), payload=ws.payload)


@router.get("", response_model=list[WorkspaceSummary])
def list_workspaces(db: DbDep, user: UserDep) -> list[WorkspaceSummary]:
    return [_summary(ws) for ws in service.list_workspaces(db, user)]


@router.post("", response_model=WorkspaceOut, status_code=201)
def create_workspace(body: WorkspaceCreate, request: Request, db: DbDep, user: UserDep) -> WorkspaceOut:
    limit = request.app.state.settings.max_workspaces_per_user
    return _out(service.create_workspace(db, user, body, limit))


@router.get("/{workspace_id}", response_model=WorkspaceOut)
def read_workspace(workspace_id: uuid.UUID, db: DbDep, user: UserDep) -> WorkspaceOut:
    return _out(service.get_workspace(db, user, workspace_id))


@router.patch("/{workspace_id}", response_model=WorkspaceOut)
def update_workspace(workspace_id: uuid.UUID, body: WorkspaceUpdate, db: DbDep, user: UserDep) -> WorkspaceOut:
    return _out(service.update_workspace(db, user, workspace_id, body))


@router.delete("/{workspace_id}", status_code=204, response_class=Response)
def delete_workspace(workspace_id: uuid.UUID, db: DbDep, user: UserDep) -> Response:
    service.delete_workspace(db, user, workspace_id)
    return Response(status_code=204)