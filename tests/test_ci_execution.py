import json
from argparse import Namespace
from datetime import UTC, datetime, timedelta

import pytest

from scripts import ci_execution


def test_plans_are_explicit_and_do_not_contact_providers():
    assert ci_execution.execute(Namespace(plan=True, mode="local"))["hosted"] is None
    assert ci_execution.execute(Namespace(plan=True, mode="hybrid"))["hosted"] == "audit"
    assert ci_execution.execute(Namespace(plan=True, mode="cloud"))["hosted"] == "full"
    assert not ci_execution.execute(Namespace(plan=True, mode="cloud"))["automatic_fallback"]


def test_budget_rejects_overage_expiry_and_duplicate_reservations(tmp_path):
    now = datetime.now(UTC)
    ledger = tmp_path / "budget.json"
    ledger.write_text(json.dumps({"verified_at": now.isoformat(), "available_mills": 250}))
    candidate = "a" * 40
    with pytest.raises(ValueError, match="remaining allowance"):
        ci_execution.budget_reservation(ledger, candidate, "full", now)
    ticket = ci_execution.budget_reservation(ledger, candidate, "audit", now)
    assert json.loads(ledger.read_text())["reservations"] == [
        {"id": ticket, "commit": candidate, "scope": "audit", "cost_mills": 72},
    ]
    with pytest.raises(ValueError, match="already has a reservation"):
        ci_execution.budget_reservation(ledger, candidate, "audit", now)
    with pytest.raises(ValueError, match="invalid or expired"):
        ci_execution.budget_reservation(ledger, "b" * 40, "audit", now + timedelta(hours=2))


def test_hybrid_local_failure_stops_before_hosted_dispatch(monkeypatch):
    from contextlib import nullcontext

    args = Namespace(plan=False, mode="hybrid", ref="codex/reviewed", cpus=3, memory=4096, budget=None)
    monkeypatch.setattr(ci_execution.ci, "trusted_commit", lambda _: "a" * 40)
    monkeypatch.setattr(ci_execution, "check_hosted", lambda *_: None)
    monkeypatch.setattr(ci_execution.ci, "host_lock", lambda *a, **k: nullcontext())
    monkeypatch.setattr(ci_execution.ci, "claim_slot", lambda *_: None)
    monkeypatch.setattr(ci_execution.ci, "ensure_local_docker", lambda: None)
    monkeypatch.setattr(ci_execution.ci, "check_limits", lambda *_: None)
    monkeypatch.setattr(ci_execution, "budget_reservation", lambda *_: pytest.fail("unexpected hosted reservation"))

    def local_failed(*_):
        raise RuntimeError("runner offline")

    monkeypatch.setattr(ci_execution.ci, "run_restricted", local_failed)
    with pytest.raises(RuntimeError, match="offline"):
        ci_execution.execute(args)
