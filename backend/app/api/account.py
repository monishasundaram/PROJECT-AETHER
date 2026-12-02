from fastapi import APIRouter, Response

from app.api.deps import DbDep, UserDep

router = APIRouter(tags=["account"])


@router.delete("/account", status_code=204, response_class=Response)
def delete_account(db: DbDep, user: UserDep) -> Response:
    """Erases this device's workspaces, settings and identity. The key simply starts fresh next time."""
    db.delete(user)
    db.commit()
    return Response(status_code=204)