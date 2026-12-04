from pathlib import Path

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, inspect

import app.models  # noqa: F401
from app.database import Base
from tests.helpers import HEADERS_A, running_app, scene

BACKEND = Path(__file__).resolve().parents[1]


def alembic_config(url: str) -> Config:
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "migrations"))
    cfg.set_main_option("sqlalchemy.url", url)
    cfg.attributes["configure_logger"] = False
    return cfg


@pytest.fixture
def db_url(tmp_path):
    return f"sqlite:///{(tmp_path / 'migrated.db').as_posix()}"


def table_names(url: str) -> set[str]:
    engine = create_engine(url)
    try:
        return set(inspect(engine).get_table_names())
    finally:
        engine.dispose()


def test_there_is_a_single_migration_head():
    assert len(ScriptDirectory.from_config(alembic_config("sqlite://")).get_heads()) == 1


def test_upgrade_creates_the_schema(db_url):
    command.upgrade(alembic_config(db_url), "head")
    assert {"users", "workspaces", "user_settings", "alembic_version"} <= table_names(db_url)

    engine = create_engine(db_url)
    try:
        inspector = inspect(engine)
        assert any(c["name"] == "uq_workspace_user_name" for c in inspector.get_unique_constraints("workspaces"))
        assert any(i["name"] == "ix_workspaces_user_id" for i in inspector.get_indexes("workspaces"))
    finally:
        engine.dispose()


def test_migrations_match_the_models(db_url):
    """If this fails, a model changed without a migration (or the reverse). The diff shows what differs."""
    command.upgrade(alembic_config(db_url), "head")
    engine = create_engine(db_url)
    try:
        with engine.connect() as connection:
            ctx = MigrationContext.configure(connection, opts={"compare_type": True})
            assert compare_metadata(ctx, Base.metadata) == []
    finally:
        engine.dispose()


def test_downgrade_removes_everything(db_url):
    cfg = alembic_config(db_url)
    command.upgrade(cfg, "head")
    command.downgrade(cfg, "base")
    assert table_names(db_url) <= {"alembic_version"}


def test_a_migrated_database_works_with_the_app(db_url):
    command.upgrade(alembic_config(db_url), "head")
    with running_app(database_url=db_url, auto_create_tables=False) as client:
        r = client.post("/api/v1/workspaces", json={"name": "Migrated", "payload": scene(1)}, headers=HEADERS_A)
        assert r.status_code == 201
        assert client.get("/api/v1/workspaces", headers=HEADERS_A).json()[0]["name"] == "Migrated"