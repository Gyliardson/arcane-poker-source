"""Request telemetry carries only fixed labels and a trusted correlation ID."""

from datetime import datetime
from io import StringIO
import json
from uuid import UUID, uuid4

from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.testclient import TestClient
import pytest

from arcane_poker.api.app import create_app
from arcane_poker.api.observability import RequestObservability, request_logger
from arcane_poker.config.balance import GAME_VERSION, RULES_VERSION
from arcane_poker.lab.power_catalog import GRIMOIRE_VERSION

_EDGE_KEY = "synthetic-observability-test-edge-key"
_RENDER_SHA = "0123456789abcdef0123456789abcdef01234567"
_ORIGIN = "https://arcane.example.test"


@pytest.fixture
def log_output(monkeypatch):
    output = StringIO()
    monkeypatch.setattr(request_logger.handlers[0], "stream", output)
    return output


@pytest.fixture
def web_client(monkeypatch):
    pytest.importorskip("jwt")
    pytest.importorskip("psycopg_pool")
    from arcane_poker.persistence.postgres import PostgresPlayerStore

    monkeypatch.setenv("ARCANE_WEB_ORIGIN", _ORIGIN)
    monkeypatch.setenv("ARCANE_EDGE_KEY", _EDGE_KEY)
    monkeypatch.setenv("ARCANE_SUPABASE_URL", "https://arcanetest.supabase.co")
    monkeypatch.setenv("ARCANE_DATABASE_URL", "postgresql://localhost/arcane_observability")
    monkeypatch.setenv("ARCANE_ACCOUNT_DELETE_DATABASE_URL", "postgresql://localhost/arcane_observability_deletion")
    monkeypatch.setenv("RENDER_GIT_COMMIT", _RENDER_SHA)
    monkeypatch.setattr(PostgresPlayerStore, "readiness", lambda self: None)
    # Do not enter the lifespan or open the database pool.
    return TestClient(create_app(mode="web"))


def test_api_logs_templates_and_status_without_private_input(tmp_path, log_output):
    app = create_app(mode="isolated", data_dir=tmp_path, session_key="synthetic-preview-key-over-32-bytes")
    client = TestClient(app)
    spoofed_id = str(uuid4())
    owner_id = str(uuid4())
    markers = {
        "owner": owner_id, "query": "private-query-marker", "token": "private-token-marker",
        "cookie": "private-cookie-marker", "seed": "123456789234567890", "payload": "private-payload-marker",
    }
    missing = client.get(f"/api/players/{owner_id}?q={markers['query']}", headers={
        "X-Request-Id": spoofed_id, "Authorization": f"Bearer {markers['token']}",
        "Cookie": f"custom={markers['cookie']}",
    })
    invalid = client.post("/api/settings", json={"master_volume": markers["payload"], "seed": int(markers["seed"])})
    oversized = client.post("/api/settings", content="A" * 16_385)
    for response in [missing, invalid, oversized]:
        assert UUID(response.headers["x-request-id"]).version == 4
        assert response.headers["x-request-id"] != spoofed_id
        assert float(response.headers["server-timing"].removeprefix("arcane_api;dur=")) >= 0
        assert response.headers["cache-control"] == "no-store"

    raw = log_output.getvalue()
    assert all(value not in raw for value in [*markers.values(), spoofed_id])
    rows = [json.loads(line) for line in raw.splitlines()]
    assert len(rows) == 3
    for row, response, status, route, method in zip(
        rows, [missing, invalid, oversized], [404, 422, 413],
        ["/api/{unmatched:path}", "/api/settings", "unresolved"], ["GET", "POST", "POST"], strict=True,
    ):
        assert set(row) == {"timestamp", "request_id", "method", "route", "status", "duration_ms",
                            "error_code", "release", "game_version"}
        assert datetime.fromisoformat(row["timestamp"]).utcoffset().total_seconds() == 0
        assert row["request_id"] == response.headers["x-request-id"]
        assert row["method"] == method and row["route"] == route and row["status"] == response.status_code == status
        assert row["error_code"] and row["duration_ms"] >= 0
        assert row["release"] == "isolated" and row["game_version"] == GAME_VERSION


def test_web_correlates_only_unique_uuid_from_authenticated_edge(web_client, log_output):
    request_id = str(uuid4())
    edge_headers = {"X-Arcane-Edge-Key": _EDGE_KEY, "X-Request-Id": request_id}
    ready = web_client.get("/api/ready", headers=edge_headers)
    denied = web_client.get("/api/ready", headers={"X-Request-Id": request_id})
    duplicate = web_client.get("/api/ready", headers=[*edge_headers.items(), ("X-Request-Id", str(uuid4()))])
    duplicate_edge = web_client.get("/api/ready", headers=[*edge_headers.items(), ("X-Arcane-Edge-Key", _EDGE_KEY)])
    invalid = web_client.get("/api/ready", headers={**edge_headers, "X-Request-Id": "private-spoofed-identifier"})

    assert ready.json() == {
        "status": "ready", "release": _RENDER_SHA, "game_version": GAME_VERSION,
        "rules_version": GRIMOIRE_VERSION, "classic_rules_version": RULES_VERSION,
        "strategic_rules_version": GRIMOIRE_VERSION,
    }
    assert ready.headers["x-request-id"] == request_id
    assert ready.headers["cache-control"] == "private, no-store"
    assert denied.status_code == 403
    assert denied.headers["cache-control"] == "no-store"
    assert duplicate_edge.status_code == 403
    for response in [denied, duplicate, duplicate_edge, invalid]:
        assert response.headers["x-request-id"] != request_id
        assert UUID(response.headers["x-request-id"]).version == 4
    rows = [json.loads(line) for line in log_output.getvalue().splitlines()]
    assert [row["request_id"] for row in rows] == [
        response.headers["x-request-id"] for response in [ready, denied, duplicate, duplicate_edge, invalid]
    ]
    assert all(row["release"] == _RENDER_SHA for row in rows)
    assert "private-spoofed-identifier" not in log_output.getvalue()
    assert _EDGE_KEY not in log_output.getvalue()


def test_api_scope_excludes_frontend_and_normalizes_unmatched_methods(tmp_path, log_output):
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("test frontend", encoding="utf-8")
    app = create_app(data_dir=tmp_path / "data", checkpoint_dir=tmp_path / "checkpoints", frontend_dist_dir=dist)
    client = TestClient(app)

    browser = client.get("/")
    assert browser.text == "test frontend"
    assert "x-request-id" not in browser.headers and "server-timing" not in browser.headers
    assert log_output.getvalue() == ""

    mismatched = client.request("PRIVATE-METHOD-MARKER", "/api/private-path-marker")
    row = json.loads(log_output.getvalue())
    assert row["method"] == "OTHER" and row["route"] == "unresolved"
    assert row["status"] == mismatched.status_code == 405
    assert row["request_id"] == mismatched.headers["x-request-id"]


def test_web_log_distinguishes_interrupted_stream_from_completed_http_200(log_output):
    app = FastAPI()
    secret = "private-stream-error-marker"

    @app.get("/api/stream/{kind}")
    def stream(kind: str):
        async def body():
            yield b"first chunk"
            if kind == "interrupted":
                raise RuntimeError(secret)
            yield b" and last chunk"

        return StreamingResponse(body())

    app.add_middleware(RequestObservability, routes=app.routes, release="local-web")
    client = TestClient(app, raise_server_exceptions=False)
    complete = client.get("/api/stream/complete")
    interrupted = client.get("/api/stream/interrupted")

    assert complete.status_code == interrupted.status_code == 200
    assert complete.content == b"first chunk and last chunk"
    assert secret not in interrupted.text
    raw = log_output.getvalue()
    assert secret not in raw
    rows = [json.loads(line) for line in raw.splitlines()]
    assert [row["request_id"] for row in rows] == [complete.headers["x-request-id"], interrupted.headers["x-request-id"]]
    assert [row["route"] for row in rows] == ["/api/stream/{kind}"] * 2
    assert [row["status"] for row in rows] == [200, 200]
    assert [row["error_code"] for row in rows] == [None, "response_interrupted"]


def test_web_storage_and_unhandled_errors_remain_safe(web_client, log_output, monkeypatch):
    from arcane_poker.api.web_runtime import SupabaseIdentity
    from arcane_poker.persistence.postgres import PostgresPlayerStore, StorageBusy

    secret = "private-exception-detail-synthetic"
    for error, status, code, retry_after in [
        (StorageBusy(secret), 503, "capacity_exhausted", "2"),
        (OSError(secret), 503, "storage_unavailable", None),
        (RuntimeError(secret), 500, "unhandled_exception", None),
    ]:
        def fail(self, error=error):
            raise error

        monkeypatch.setattr(PostgresPlayerStore, "readiness", fail)
        result = web_client.get("/api/ready", headers={"X-Arcane-Edge-Key": _EDGE_KEY})
        assert result.status_code == status
        assert result.headers.get("retry-after") == retry_after
        assert result.headers["cache-control"] == "private, no-store"
        assert secret not in result.text
        row = json.loads(log_output.getvalue().splitlines()[-1])
        assert row["request_id"] == result.headers["x-request-id"]
        assert row["status"] == status and row["error_code"] == code

    def identity_unavailable(self, request):
        raise OSError(secret)

    monkeypatch.setattr(SupabaseIdentity, "principal", identity_unavailable)
    identity_failure = web_client.get("/api/bootstrap", headers={
        "X-Arcane-Edge-Key": _EDGE_KEY, "Authorization": "Bearer private-token-marker",
    })
    assert identity_failure.status_code == 503
    assert identity_failure.json()["message_key"] == "errors.serviceUnavailable"
    raw = log_output.getvalue()
    assert json.loads(raw.splitlines()[-1])["error_code"] == "identity_unavailable"
    assert len(raw.splitlines()) == 4
    assert secret not in raw
    assert "private-token-marker" not in raw
