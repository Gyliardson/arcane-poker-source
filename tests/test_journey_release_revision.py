"""Compatibility writer behavior at the normal Journey transaction boundary."""

import json
from pathlib import Path

import pytest

from arcane_poker.progression import journey_manager as sessions
from arcane_poker.progression.journey_manager import JourneySessionManager
from arcane_poker.progression.models import JourneyStage


def draft(manager, seed=424242):
    state = manager.start_new_journey(seed)
    state = manager.pick_starter_core(state["starter"]["core_offers"][0]["core_id"])
    for _ in range(3):
        state = manager.pick_starter_draft(state["starter"]["draft_offers"][0]["power_id"])
    return manager._slot("expedition").run


def test_legacy_writer_defers_new_rules_until_pending_choice_is_resolved(tmp_path, monkeypatch):
    monkeypatch.setattr(sessions, "DEFAULT_JOURNEY_REVISION", sessions.LEGACY_JOURNEY_REVISION)
    manager = JourneySessionManager(tmp_path)
    run = draft(manager)
    run.stage = JourneyStage.ACT_COMPLETE
    manager.advance_to_next_act()
    run.act_map.current_node_id = run.act_map.boss_node_id
    run.stage = JourneyStage.PREP
    manager._persist()
    original = manager.build_payload()
    assert manager.snapshots.read("expedition")["schema_version"] == sessions.LEGACY_JOURNEY_REVISION
    assert {item["wager_id"] for item in original["prep"]["available_wagers"]} == {
        "aposta_duelista", "contrato_pressao",
    }
    assert original["prep"]["services"] == []

    monkeypatch.setattr(sessions, "DEFAULT_JOURNEY_REVISION", sessions.CURRENT_JOURNEY_REVISION)
    recovered = JourneySessionManager(tmp_path)
    assert recovered.build_payload()["prep"] == original["prep"]
    recovered.start_duel("contrato_pressao")
    assert recovered.snapshots.read("expedition")["schema_version"] == sessions.LEGACY_JOURNEY_REVISION
    assert recovered.build_payload()["build"]["fragments"] == original["build"]["fragments"]

    # Crossing out of a settled chamber enables the successor's rule set.
    run = recovered._slot("expedition").run
    recovered._slot("expedition").active_match = None
    run.stage = JourneyStage.ACT_COMPLETE
    recovered.advance_to_next_act()
    assert recovered.snapshots.read("expedition")["schema_version"] == sessions.CURRENT_JOURNEY_REVISION


@pytest.mark.parametrize("case", (
    "opening-arcana", "opening-contract", "reserve", "adaptation", "channeling", "spoils",
))
def test_compatibility_writer_preserves_native_snapshot_on_save(tmp_path, monkeypatch, case):
    monkeypatch.setattr(sessions, "DEFAULT_JOURNEY_REVISION", sessions.LEGACY_JOURNEY_REVISION)
    fixture = Path(__file__).parent / "fixtures" / "snapshot_compatibility" / f"expedition-v2-{case}.json"
    snapshot = json.loads(fixture.read_text(encoding="utf-8"))["snapshot"]
    empty = JourneySessionManager(tmp_path)
    empty.snapshots.write("expedition", snapshot)

    manager = JourneySessionManager(tmp_path)
    before = manager.build_payload()
    assert before["active"]
    manager._persist()
    assert manager.snapshots.read("expedition") == snapshot
    resumed = JourneySessionManager(tmp_path).build_payload()
    assert resumed == before


def test_future_journey_revision_is_rejected_without_overwriting_snapshot(tmp_path):
    manager = JourneySessionManager(tmp_path)
    snapshot = {"schema_version": sessions.CURRENT_JOURNEY_REVISION + 1, "journey_id": "future"}
    manager.snapshots.write("expedition", snapshot)
    restored = JourneySessionManager(tmp_path)
    assert restored.snapshot_recovery("expedition").kind == "incompatible_snapshot"
    assert restored.snapshots.read("expedition") == snapshot
