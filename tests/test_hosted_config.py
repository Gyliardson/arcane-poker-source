import pytest

pytest.importorskip("psycopg")

from arcane_poker.api.app import create_app
from arcane_poker.api.hosted_config import (
    PRODUCTION_ORIGIN,
    PRODUCTION_PROJECT,
    STAGING_ORIGIN,
    validate_hosted_database,
    validate_hosted_identity,
)


STAGING_PROJECT = "abcdefghijklmnopqrst"


@pytest.mark.parametrize("environment, origin, project", [
    ("production", PRODUCTION_ORIGIN, PRODUCTION_PROJECT),
    ("staging", STAGING_ORIGIN, STAGING_PROJECT),
])
def test_hosted_origin_and_auth_project_are_bound(environment, origin, project):
    auth = f"https://{project}.supabase.co"
    validate_hosted_identity(environment, origin, auth, project)
    for invalid_origin in ("https://unrelated-preview.example", origin + "/"):
        with pytest.raises(ValueError, match="origin"):
            validate_hosted_identity(environment, invalid_origin, auth, project)
    other = STAGING_PROJECT if environment == "production" else PRODUCTION_PROJECT
    with pytest.raises(ValueError, match="different hosted environment"):
        validate_hosted_identity(environment, origin, f"https://{other}.supabase.co", other)
    with pytest.raises(ValueError, match="Auth URL"):
        validate_hosted_identity(environment, origin, f"https://{other}.supabase.co", project)


def test_hosted_database_needs_the_right_role_project_and_tls():
    base = "host=source-snapshot.pooler.supabase.com dbname=postgres password=fixture sslmode=verify-full"
    runtime = f"{base} port=6543 user=arcane_runtime.{STAGING_PROJECT}"
    deletion = f"{base} port=6543 user=arcane_account_executor.{STAGING_PROJECT}"
    admin = f"{base} port=5432 user=postgres.{STAGING_PROJECT}"
    validate_hosted_database(runtime, STAGING_PROJECT)
    validate_hosted_database(deletion, STAGING_PROJECT, deletion=True)
    validate_hosted_database(admin, STAGING_PROJECT, migration=True)
    for dsn in (runtime.replace(STAGING_PROJECT, PRODUCTION_PROJECT), admin,
                runtime + " hostaddr=127.0.0.1", runtime + " service=unsafe",
                runtime.replace("verify-full", "require")):
        with pytest.raises(ValueError, match="role, project, or TLS"):
            validate_hosted_database(dsn, STAGING_PROJECT)
    with pytest.raises(ValueError, match="role, project, or TLS"):
        validate_hosted_database(runtime, STAGING_PROJECT, migration=True)
    for dsn in (runtime, deletion.replace(STAGING_PROJECT, PRODUCTION_PROJECT)):
        with pytest.raises(ValueError, match="role, project, or TLS"):
            validate_hosted_database(dsn, STAGING_PROJECT, deletion=True)


def test_render_cannot_start_local_tools(monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    for mode in ("local", "isolated"):
        with pytest.raises(ValueError, match="must use web mode"):
            create_app(mode=mode)
    with pytest.raises(KeyError):
        create_app(mode="web")
