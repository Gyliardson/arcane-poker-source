"""Validate hosted identities before opening a network connection."""

import re

from psycopg import ProgrammingError
from psycopg.conninfo import conninfo_to_dict

PRODUCTION_ORIGIN = "https://arcanepoker.pages.dev"
PRODUCTION_PROJECT = "sourcepublicationref"  # Synthetic project for source distribution.
STAGING_ORIGIN = "https://arcane-staging.example"
STAGING_MIGRATION_ROLE = "arcane_migration"


def validate_hosted_identity(environment: str, origin: str, auth_url: str, project: str) -> None:
    if environment not in {"production", "staging"}:
        raise ValueError("Hosted environment must be production or staging")
    if not re.fullmatch(r"[a-z0-9]{20}", project):
        raise ValueError("Hosted environment requires an explicit Supabase project reference")
    production = environment == "production"
    if origin != (PRODUCTION_ORIGIN if production else STAGING_ORIGIN):
        raise ValueError("Pages origin does not match the hosted environment")
    if production != (project == PRODUCTION_PROJECT):
        raise ValueError("Supabase project belongs to a different hosted environment")
    if auth_url != f"https://{project}.supabase.co":
        raise ValueError("Supabase Auth URL does not match the hosted project")


def validate_hosted_database(
    dsn: str, project: str, *, migration: bool = False, deletion: bool = False, visitor_role: str | None = None,
    staging_migration: bool = False,
) -> None:
    if staging_migration and (not migration or deletion or visitor_role is not None or project == PRODUCTION_PROJECT):
        raise ValueError("Expected the dedicated schema role in staging")
    if visitor_role is not None and (migration or deletion or project == PRODUCTION_PROJECT
                                     or visitor_role not in {"arcane_visitor_runner", "arcane_visitor_observer"}):
        raise ValueError("Expected a dedicated staging visitor role")
    try:
        connection = conninfo_to_dict(dsn)
    except (ProgrammingError, ValueError):
        raise ValueError("Hosted database connection string is invalid") from None
    host = connection.get("host", "")
    user = connection.get("user", "")
    if staging_migration:
        role = STAGING_MIGRATION_ROLE
    else:
        role = visitor_role or ("postgres" if migration else "arcane_account_executor" if deletion else "arcane_runtime")
    expected_port = "5432" if migration else "6543"
    direct = host == f"db.{project}.supabase.co" and user == role and connection.get("port") == "5432"
    pooled = (
        re.fullmatch(r"[a-z0-9-]+\.pooler\.supabase\.com", host)
        and user == f"{role}.{project}" and connection.get("port") == expected_port
    )
    if (not (direct or pooled) or connection.get("dbname") != "postgres"
            or connection.get("sslmode") != "verify-full"
            or not connection.get("password") or {"service", "hostaddr"} & connection.keys()):
        raise ValueError("Hosted database role, project, or TLS policy does not match the environment")
