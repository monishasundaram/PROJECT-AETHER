from fastapi import APIRouter

from . import account, settings, workspaces

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(workspaces.router)
api_router.include_router(settings.router)
api_router.include_router(account.router)