"""Validate hosted identities before opening a network connection."""

import re

from psycopg import ProgrammingError
from psycopg.conninfo import conninfo_to_dict


PRODUCTION_ORIGIN = "https://arcanepoker.pages.dev"
PRODUCTION_PROJECT = "sourcepublicationref"  # Synthetic project for source distribution.
STAGING_ORIGIN = "https://arcane-staging.example"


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


def validate_hosted_database(dsn: str, project: str, *, migration: bool = False, deletion: bool = False) -> None:
    try:
        connection = conninfo_to_dict(dsn)
    except (ProgrammingError, ValueError):
        raise ValueError("Hosted database connection string is invalid") from None
    host = connection.get("host", "")
    user = connection.get("user", "")
    role = "postgres" if migration else "arcane_account_executor" if deletion else "arcane_runtime"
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
